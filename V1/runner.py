"""Faire jouer des agents sur une PokerTable (partagé par le web et les simulations)."""
from __future__ import annotations

import logging
from typing import Dict

from engine import Action, IllegalActionError, PokerTable, normalize_action

from .base import Agent

log = logging.getLogger(__name__)


def bot_step(table: PokerTable, agent: Agent):
    """Fait jouer UNE action à l'agent dont c'est le tour.

    Double filet de sécurité : l'action est normalisée (montants bornés...)
    puis validée strictement par le moteur. Si un bot renvoie malgré tout une
    action impossible, il checke (ou se couche) au lieu de bloquer la partie.
    """
    seat = table.to_act
    assert seat is not None, "Aucun joueur n'a la parole"
    obs = table.observation(seat)
    assert obs.legal is not None
    try:
        action = normalize_action(agent.act(obs), obs.legal)
        return table.apply_action(seat, action)
    except IllegalActionError as exc:
        log.warning("Action illégale du bot %s (%s) : remplacée", agent.name, exc)
        safe = Action.check() if obs.legal.can_check else Action.fold()
        return table.apply_action(seat, safe)


def play_hand(table: PokerTable, agents: Dict[int, Agent]) -> dict:
    """Joue une main complète entre agents (aucun humain). Renvoie le log complet."""
    table.start_hand()
    for seat, agent in agents.items():
        if table.seats[seat].in_hand:
            agent.on_hand_start(table.observation(seat))
    while not table.hand_over:
        bot_step(table, agents[table.to_act])  # type: ignore[index]
    result = table.result.to_dict() if table.result else {}
    for seat, agent in agents.items():
        agent.on_hand_end(table.observation(seat), result)
    return table.full_hand_log()
