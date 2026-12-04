"""Session de jeu web : relie le moteur (engine), les bots (Bot) et l'humain.

Aucune règle de poker ni aucune décision de bot n'est codée ici : la session
se contente de router les actions (humain -> moteur, bot -> moteur) et de
produire la vue masquée destinée au navigateur.
"""
from __future__ import annotations

import threading
from typing import Dict, List, Optional

from Bot import Agent, create_agent
from Bot.runner import bot_step
from engine import Action, PokerTable, TableConfig, normalize_action
from engine.hand_log import HandLogger

HUMAN_SEAT = 0
# Siège 1 = robot de gauche (usé, négligé) · siège 2 = robot de droite (poli, froid)
BOT_NAMES = ["Rouille", "Chrome"]


class GameSession:
    def __init__(self, bot_kinds: List[str], starting_stack: int = 2000,
                 small_blind: int = 10, big_blind: int = 20,
                 seed: Optional[int] = None, log_hands: bool = True):
        if len(bot_kinds) != 2:
            raise ValueError("La V3 se joue à trois : vous et deux robots")
        self.lock = threading.Lock()
        players = [("Vous", "human")]
        self.agents: Dict[int, Agent] = {}
        for i, kind in enumerate(bot_kinds, start=1):
            seed_i = None if seed is None else seed * 100 + i
            agent = create_agent(kind, BOT_NAMES[i - 1], seed=seed_i)
            self.agents[i] = agent
            players.append((agent.name, agent.kind))
        self.table = PokerTable(players, TableConfig(
            small_blind=small_blind, big_blind=big_blind,
            starting_stack=starting_stack, seed=seed))
        self.logger = HandLogger(enabled=log_hands, prefix="web")
        self.stats = {"hands": 0, "won": 0, "net": 0, "biggest_pot": 0}
        self._logged_hand = 0

    # ------------------------------------------------------------------ actions
    def next_hand(self) -> None:
        self.table.start_hand()
        self._after_change()

    def human_action(self, data: dict) -> None:
        if self.table.to_act != HUMAN_SEAT:
            raise ValueError("Ce n'est pas votre tour")
        legal = self.table.legal_actions(HUMAN_SEAT)
        action = normalize_action(Action.from_dict(data), legal)
        self.table.apply_action(HUMAN_SEAT, action)
        self._after_change()

    def bot_step(self) -> None:
        seat = self.table.to_act
        if seat is None or seat == HUMAN_SEAT:
            return  # rien à faire (appel en double du navigateur, etc.)
        bot_step(self.table, self.agents[seat])
        self._after_change()

    def _after_change(self) -> None:
        t = self.table
        if t.hand_over and t.result and self._logged_hand != t.hand_id:
            self._logged_hand = t.hand_id
            self.logger.write(t.full_hand_log())
            pot = sum(w["amount"] for w in t.result.winners)
            self.stats["hands"] += 1
            self.stats["net"] += t.result.net.get(HUMAN_SEAT, 0)
            self.stats["biggest_pot"] = max(self.stats["biggest_pot"], pot)
            if any(w["seat"] == HUMAN_SEAT for w in t.result.winners):
                self.stats["won"] += 1

    # ------------------------------------------------------------------ vue
    def view(self) -> dict:
        t = self.table
        obs = t.observation(HUMAN_SEAT)
        if t.hand_over:
            waiting_for = "next_hand"
        elif t.to_act == HUMAN_SEAT:
            waiting_for = "human"
        else:
            waiting_for = "bot"
        return {
            **obs.to_dict(),
            "human_seat": HUMAN_SEAT,
            "hand_over": t.hand_over,
            "waiting_for": waiting_for,
            "result": t.result.to_dict() if t.result else None,
            "stats": {**self.stats, "net_bb": round(self.stats["net"] / t.config.big_blind, 1)},
        }
