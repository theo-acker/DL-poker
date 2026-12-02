"""Observation : la vue d'UN siège sur la partie (information imparfaite).

C'est le SEUL objet que reçoivent les agents (bots) et l'interface. Le moteur
construit l'observation en masquant les cartes privées des autres joueurs ;
un bot ne peut donc pas tricher, même par erreur, et un modèle ML entraîné
sur ces observations verra exactement la même information en production.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import List, Optional, Tuple

from .actions import LegalActions


@dataclass(frozen=True)
class PublicPlayer:
    seat: int
    name: str
    kind: str
    stack: int
    street_bet: int
    total_bet: int
    folded: bool
    all_in: bool
    in_hand: bool
    is_button: bool
    cards: Optional[Tuple[str, ...]]  # None si cachées pour l'observateur


@dataclass(frozen=True)
class Observation:
    hand_id: int
    seat: int                         # siège de l'observateur
    street: str
    hole_cards: Tuple[str, ...]       # cartes de l'observateur
    board: Tuple[str, ...]
    pot_total: int                    # tous les jetons engagés (mises de la rue incluses)
    pots: Tuple[dict, ...]            # pots déjà « ramassés » (principal + side pots)
    current_bet: int
    to_call: int
    small_blind: int
    big_blind: int
    button: int
    to_act: Optional[int]
    players: Tuple[PublicPlayer, ...]
    legal: Optional[LegalActions]     # renseigné seulement si c'est au tour de l'observateur
    history: Tuple[dict, ...]         # historique public de la main

    @property
    def me(self) -> PublicPlayer:
        return self.players[self.seat]

    def to_dict(self) -> dict:
        d = asdict(self)
        d["legal"] = self.legal.to_dict() if self.legal else None
        d["hole_cards"] = list(self.hole_cards)
        d["board"] = list(self.board)
        d["players"] = [
            {**asdict(p), "cards": list(p.cards) if p.cards else None} for p in self.players
        ]
        d["pots"] = list(self.pots)
        d["history"] = list(self.history)
        return d
