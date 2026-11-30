"""Moteur de Texas Hold'em No-Limit : une table, plusieurs mains successives.

Le moteur est PASSIF : il ne choisit jamais d'action. Il expose
    - `legal_actions(seat)`   : ce qui est autorisé
    - `apply_action(seat, a)` : applique une action (validation stricte)
    - `observation(seat)`     : la vue masquée d'un siège
L'orchestration (qui joue quand, humain ou bot) est faite à l'extérieur
(APP/session.py pour le web, scripts/simulate.py pour les simulations).

Règles implémentées :
    - bouton tournant, petite/grosse blinde, cas particulier du heads-up
    - rues preflop / flop / turn / river, ordre de parole
    - mise minimale = grosse blinde ; relance minimale = dernière relance complète
    - tapis (all-in) y compris « relance incomplète » qui ne rouvre PAS les enchères
      pour les joueurs ayant déjà parlé
    - remboursement des mises non suivies en fin de rue
    - pot principal + side pots, showdown, partage et jetons impairs
    - déroulement automatique du board quand plus personne ne peut miser
    - cash game : recave automatique optionnelle des joueurs à 0
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional, Sequence, Tuple

from .actions import Action, ActionType, IllegalActionError, LegalActions
from .cards import Deck
from .evaluator import evaluate, hand_name
from .observation import Observation, PublicPlayer
from .pots import build_pots
from .state import ActionRecord, HandResult, PlayerState, Street


@dataclass
class TableConfig:
    small_blind: int = 10
    big_blind: int = 20
    starting_stack: int = 2000
    auto_rebuy: bool = True     # cash game : un joueur à 0 est recavé à la main suivante
    seed: Optional[int] = None  # graine pour rejouer exactement les mêmes donnes


class PokerTable:
    def __init__(self, players: Sequence[Tuple[str, str]], config: Optional[TableConfig] = None):
        """`players` : liste de (nom, kind). Le siège = l'index dans la liste."""
        if not 2 <= len(players) <= 10:
            raise ValueError("Une table accepte de 2 à 10 joueurs")
        self.config = config or TableConfig()
        self.rng = random.Random(self.config.seed)
        self.seats: List[PlayerState] = [
            PlayerState(seat=i, name=name, kind=kind, stack=self.config.starting_stack)
            for i, (name, kind) in enumerate(players)
        ]
        self.hand_id = 0
        self.button = -1
        self.street = Street.PREFLOP
        self.board: List[str] = []
        self.to_act: Optional[int] = None
        self.current_bet = 0
        self.min_raise_inc = self.config.big_blind
        self.last_full_raise_to = 0
        self.history: List[ActionRecord] = []
        self.result: Optional[HandResult] = None
        self.hand_over = True
        self._deck: Optional[Deck] = None
        self.sb_seat: Optional[int] = None
        self.bb_seat: Optional[int] = None

    # ------------------------------------------------------------------ utilitaires
    @property
    def n(self) -> int:
        return len(self.seats)

    def _next_seat(self, start: int, pred: Callable[[PlayerState], bool]) -> Optional[int]:
        """Premier siège après `start` (sens horaire) qui vérifie `pred`."""
        for i in range(1, self.n + 1):
            s = (start + i) % self.n
            if pred(self.seats[s]):
                return s
        return None

    def _alive(self) -> List[PlayerState]:
        return [p for p in self.seats if p.alive]

    def _actors(self) -> List[PlayerState]:
        return [p for p in self.seats if p.can_act]

    def _commit(self, p: PlayerState, chips: int) -> int:
        chips = min(chips, p.stack)
        p.stack -= chips
        p.street_bet += chips
        p.total_bet += chips
        if p.stack == 0:
            p.all_in = True
        return chips

    def pot_total(self) -> int:
        return sum(p.total_bet for p in self.seats)

    # ------------------------------------------------------------------ début de main
    def start_hand(self, deck: Optional[Deck] = None, button: Optional[int] = None) -> None:
        """Distribue une nouvelle main.
        `deck`   : impose les cartes (tests, rejeu de logs). Ordre de distribution :
                   2 cartes par siège dans l'ordre des sièges, puis brûlée + flop,
                   brûlée + turn, brûlée + river.
        `button` : impose le siège du bouton (rejeu de logs)."""
        if not self.hand_over:
            raise RuntimeError("La main précédente n'est pas terminée")
        cfg = self.config

        for p in self.seats:
            if p.stack == 0 and cfg.auto_rebuy:
                p.stack = cfg.starting_stack
                p.buy_ins += 1
        eligible = [p for p in self.seats if p.stack > 0]
        if len(eligible) < 2:
            raise RuntimeError("Pas assez de joueurs avec des jetons pour jouer une main")

        self.hand_id += 1
        self.history = []
        self.result = None
        self.hand_over = False
        self.board = []
        self.street = Street.PREFLOP
        self._deck = deck or Deck(self.rng)
        for p in self.seats:
            p.hole_cards = []
            p.street_bet = p.total_bet = 0
            p.folded = p.all_in = p.has_acted = False
            p.acted_full_level = 0
            p.in_hand = p.stack > 0
            p.stack_at_start = p.stack

        # Bouton : prochain siège encore en jeu
        if button is not None and self.seats[button].in_hand:
            self.button = button
        else:
            self.button = self._next_seat(self.button, lambda p: p.in_hand)  # type: ignore[assignment]
        for p in self.seats:
            if p.in_hand:
                p.hole_cards = self._deck.deal(2)

        heads_up = len(eligible) == 2
        if heads_up:  # en heads-up, le bouton est petite blinde et parle en premier preflop
            self.sb_seat = self.button
        else:
            self.sb_seat = self._next_seat(self.button, lambda p: p.in_hand)
        self.bb_seat = self._next_seat(self.sb_seat, lambda p: p.in_hand)  # type: ignore[arg-type]

        self._post_blind(self.sb_seat, cfg.small_blind, "small_blind")  # type: ignore[arg-type]
        self._post_blind(self.bb_seat, cfg.big_blind, "big_blind")  # type: ignore[arg-type]

        # La mise à suivre est la grosse blinde complète, même si le BB est court.
        self.current_bet = cfg.big_blind
        self.min_raise_inc = cfg.big_blind
        self.last_full_raise_to = cfg.big_blind

        first = self._next_seat(self.bb_seat, lambda p: p.can_act)  # type: ignore[arg-type]
        self.to_act = first
        if first is None or self._round_complete():
            self._next_street()

    def _post_blind(self, seat: int, amount: int, kind: str) -> None:
        p = self.seats[seat]
        posted = self._commit(p, amount)
        self.history.append(ActionRecord(self.street.value, seat, kind, posted, p.street_bet, p.all_in))

    # ------------------------------------------------------------------ légalité
    def legal_actions(self, seat: Optional[int] = None) -> LegalActions:
        seat = self.to_act if seat is None else seat
        if self.hand_over or seat is None or seat != self.to_act:
            raise IllegalActionError("Ce n'est pas le tour de ce joueur")
        p = self.seats[seat]
        to_call = max(0, self.current_bet - p.street_bet)
        call_amount = min(to_call, p.stack)
        others_can_respond = any(q.can_act for q in self.seats if q.seat != seat)
        reopened = (not p.has_acted) or (self.last_full_raise_to > p.acted_full_level)
        can_raise = p.stack > to_call and others_can_respond and reopened
        max_to = p.street_bet + p.stack
        min_to = min(self.current_bet + self.min_raise_inc, max_to)
        return LegalActions(
            can_fold=True,
            can_check=to_call == 0,
            can_call=to_call > 0,
            call_amount=call_amount,
            can_raise=can_raise,
            raise_type=(ActionType.BET if self.current_bet == 0 else ActionType.RAISE) if can_raise else None,
            min_raise_to=min_to if can_raise else 0,
            max_raise_to=max_to if can_raise else 0,
            current_bet=self.current_bet,
            player_street_bet=p.street_bet,
        )

    # ------------------------------------------------------------------ application
    def apply_action(self, seat: int, action: Action) -> ActionRecord:
        legal = self.legal_actions(seat)  # lève si ce n'est pas son tour
        p = self.seats[seat]
        t = action.type

        if t == ActionType.FOLD:
            p.folded = True
            record = ActionRecord(self.street.value, seat, "fold")

        elif t == ActionType.CHECK:
            if not legal.can_check:
                raise IllegalActionError(f"Impossible de checker : {legal.call_amount} à suivre")
            record = ActionRecord(self.street.value, seat, "check", 0, p.street_bet)

        elif t == ActionType.CALL:
            if not legal.can_call:
                raise IllegalActionError("Rien à suivre : utilisez « check »")
            added = self._commit(p, legal.call_amount)
            record = ActionRecord(self.street.value, seat, "call", added, p.street_bet, p.all_in)

        elif t in (ActionType.BET, ActionType.RAISE):
            if not legal.can_raise:
                raise IllegalActionError("Relance impossible dans cette situation")
            if t != legal.raise_type:
                raise IllegalActionError(
                    f"Action attendue : {legal.raise_type.value if legal.raise_type else '-'}")
            to = action.amount
            if to > legal.max_raise_to:
                raise IllegalActionError(f"Montant supérieur à votre tapis (max {legal.max_raise_to})")
            if to < legal.min_raise_to:
                raise IllegalActionError(f"Relance minimale : {legal.min_raise_to}")
            previous_bet = self.current_bet
            added = self._commit(p, to - p.street_bet)
            raise_size = to - previous_bet
            if raise_size >= self.min_raise_inc:
                # Relance complète : fixe la nouvelle relance minimale et rouvre les enchères
                self.min_raise_inc = raise_size
                self.last_full_raise_to = to
            elif to - self.last_full_raise_to >= self.min_raise_inc:
                # Plusieurs tapis incomplets cumulés valent une relance complète : on rouvre
                self.last_full_raise_to = to
            self.current_bet = max(self.current_bet, to)
            record = ActionRecord(self.street.value, seat, t.value, added, p.street_bet, p.all_in)

        else:  # pragma: no cover
            raise IllegalActionError(f"Action inconnue : {t}")

        p.has_acted = True
        p.acted_full_level = self.last_full_raise_to
        self.history.append(record)
        self._advance(seat)
        return record

    # ------------------------------------------------------------------ déroulement
    def _round_complete(self) -> bool:
        actors = self._actors()
        if all(p.has_acted and p.street_bet == self.current_bet for p in actors):
            return True
        # Un seul joueur peut encore agir et il n'a rien à suivre : personne pour lui répondre
        if len(actors) <= 1 and all(p.street_bet >= self.current_bet for p in actors):
            return True
        return False

    def _advance(self, last_seat: int) -> None:
        alive = self._alive()
        if len(alive) == 1:
            self._return_uncalled()
            self._award_uncontested(alive[0])
            return
        if self._round_complete():
            self._next_street()
        else:
            self.to_act = self._next_seat(last_seat, lambda p: p.can_act)

    def _return_uncalled(self) -> None:
        """Rend au plus gros miseur la part de sa mise que personne n'a suivie."""
        bets = sorted((p.street_bet for p in self.seats if p.in_hand), reverse=True)
        if len(bets) < 2 or bets[0] == bets[1]:
            return
        top = max((p for p in self.seats if p.in_hand), key=lambda p: p.street_bet)
        diff = bets[0] - bets[1]
        top.stack += diff
        top.street_bet -= diff
        top.total_bet -= diff
        top.all_in = top.stack == 0
        self.history.append(ActionRecord(self.street.value, top.seat, "uncalled", diff, top.street_bet))

    def _next_street(self) -> None:
        self._return_uncalled()
        while True:
            for p in self.seats:
                p.street_bet = 0
                p.has_acted = False
                p.acted_full_level = 0
            self.current_bet = 0
            self.min_raise_inc = self.config.big_blind
            self.last_full_raise_to = 0

            if self.street == Street.RIVER:
                self._showdown()
                return
            assert self._deck is not None
            self._deck.deal(1)  # carte brûlée
            if self.street == Street.PREFLOP:
                self.street = Street.FLOP
                self.board += self._deck.deal(3)
            elif self.street == Street.FLOP:
                self.street = Street.TURN
                self.board += self._deck.deal(1)
            else:
                self.street = Street.RIVER
                self.board += self._deck.deal(1)

            if len(self._actors()) >= 2:
                self.to_act = self._next_seat(self.button, lambda p: p.can_act)
                return
            # Moins de 2 joueurs peuvent miser (tapis) : on déroule le board sans enchères.

    # ------------------------------------------------------------------ fin de main
    def _finish(self, showdown: bool, winners: List[dict], revealed: Dict[int, List[str]]) -> None:
        for p in self.seats:
            p.street_bet = 0
        self.result = HandResult(
            showdown=showdown,
            winners=winners,
            revealed=revealed,
            net={p.seat: p.stack - p.stack_at_start for p in self.seats if p.in_hand},
            board=list(self.board),
        )
        self.hand_over = True
        self.to_act = None

    def _award_uncontested(self, winner: PlayerState) -> None:
        amount = self.pot_total()
        winner.stack += amount
        self.history.append(ActionRecord(self.street.value, winner.seat, "win", amount))
        self._finish(False, [{"seat": winner.seat, "amount": amount, "pot_index": 0, "hand_name": None}], {})

    def _showdown(self) -> None:
        self.street = Street.SHOWDOWN
        alive = self._alive()
        ranks = {p.seat: evaluate(p.hole_cards + self.board) for p in alive}
        pots = build_pots({p.seat: p.total_bet for p in self.seats if p.in_hand},
                          {p.seat for p in self.seats if p.in_hand and p.folded})
        winners: List[dict] = []
        for idx, pot in enumerate(pots):
            contenders = pot.eligible or [p.seat for p in alive]
            best = max(ranks[s] for s in contenders)
            pot_winners = [s for s in contenders if ranks[s] == best]
            # Ordre de distribution des jetons impairs : à partir de la gauche du bouton
            pot_winners.sort(key=lambda s: (s - self.button - 1) % self.n)
            share, odd = divmod(pot.amount, len(pot_winners))
            for i, s in enumerate(pot_winners):
                won = share + (1 if i < odd else 0)
                self.seats[s].stack += won
                winners.append({"seat": s, "amount": won, "pot_index": idx,
                                "hand_name": hand_name(best)})
                self.history.append(ActionRecord(Street.SHOWDOWN.value, s, "win", won))
        revealed = {p.seat: list(p.hole_cards) for p in alive}
        self._finish(True, winners, revealed)

    # ------------------------------------------------------------------ vues
    def observation(self, seat: int) -> Observation:
        """Vue masquée pour le siège `seat` (bot ou humain)."""
        revealed = self.result.revealed if (self.result and self.result.showdown) else {}
        players = tuple(
            PublicPlayer(
                seat=p.seat, name=p.name, kind=p.kind, stack=p.stack,
                street_bet=p.street_bet, total_bet=p.total_bet,
                folded=p.folded, all_in=p.all_in, in_hand=p.in_hand,
                is_button=p.seat == self.button,
                cards=tuple(p.hole_cards) if (p.seat == seat or p.seat in revealed) and p.hole_cards else None,
            )
            for p in self.seats
        )
        me = self.seats[seat]
        collected = {p.seat: p.total_bet - p.street_bet for p in self.seats if p.in_hand}
        folded = {p.seat for p in self.seats if p.in_hand and p.folded}
        pots = tuple(pot.to_dict() for pot in build_pots(collected, folded)) if not self.hand_over else ()
        legal = self.legal_actions(seat) if (not self.hand_over and self.to_act == seat) else None
        return Observation(
            hand_id=self.hand_id,
            seat=seat,
            street=self.street.value,
            hole_cards=tuple(me.hole_cards),
            board=tuple(self.board),
            pot_total=self.pot_total() if not self.hand_over else 0,
            pots=pots,
            current_bet=self.current_bet,
            to_call=max(0, self.current_bet - me.street_bet) if not self.hand_over else 0,
            small_blind=self.config.small_blind,
            big_blind=self.config.big_blind,
            button=self.button,
            to_act=self.to_act,
            players=players,
            legal=legal,
            history=tuple(r.to_dict() for r in self.history),
        )

    def full_hand_log(self) -> dict:
        """Log COMPLET (toutes les cartes) d'une main terminée, pour les datasets ML."""
        return {
            "hand_id": self.hand_id,
            "config": {"sb": self.config.small_blind, "bb": self.config.big_blind},
            "button": self.button,
            "players": [
                {"seat": p.seat, "name": p.name, "kind": p.kind, "stack_start": p.stack_at_start,
                 "hole_cards": list(p.hole_cards)}
                for p in self.seats if p.in_hand
            ],
            "board": list(self.board),
            "actions": [r.to_dict() for r in self.history],
            "result": self.result.to_dict() if self.result else None,
        }
