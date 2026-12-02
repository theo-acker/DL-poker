"""Abstraction d'actions : passerelle entre un espace d'actions DISCRET
(ce que produit un modèle ML / un algorithme CFR) et les actions concrètes
du No-Limit (montants entiers quelconques).

    id  | action abstraite
    ----+------------------------------
    0   | FOLD
    1   | CHECK ou CALL
    2   | BET/RAISE 1/2 pot
    3   | BET/RAISE 1 pot
    4   | BET/RAISE 2 pots
    5   | ALL-IN

`legal_mask(obs)` donne le masque binaire des ids jouables (pour masquer les
logits du réseau), `to_action(id, obs)` convertit un id en Action concrète.
"""
from __future__ import annotations

from typing import List

from engine import Action, Observation

FOLD, CHECK_CALL, RAISE_HALF, RAISE_POT, RAISE_2POT, ALL_IN = range(6)
N_ACTIONS = 6
ACTION_NAMES = ["fold", "check/call", "raise 1/2 pot", "raise pot", "raise 2 pots", "all-in"]
_POT_FRACTIONS = {RAISE_HALF: 0.5, RAISE_POT: 1.0, RAISE_2POT: 2.0}


def _raise_to_for_fraction(obs: Observation, fraction: float) -> int:
    """Montant TO d'une relance de `fraction` x pot (pot après avoir suivi)."""
    pot_after_call = obs.pot_total + obs.to_call
    return obs.current_bet + int(round(fraction * pot_after_call))


def legal_mask(obs: Observation) -> List[int]:
    legal = obs.legal
    if legal is None:
        return [0] * N_ACTIONS
    mask = [0] * N_ACTIONS
    # Se coucher alors qu'on peut checker gratuitement n'a aucun sens : masqué.
    mask[FOLD] = 1 if legal.can_call else 0
    mask[CHECK_CALL] = 1
    if legal.can_raise:
        for aid, frac in _POT_FRACTIONS.items():
            to = _raise_to_for_fraction(obs, frac)
            if legal.min_raise_to <= to < legal.max_raise_to:
                mask[aid] = 1
        mask[ALL_IN] = 1
    return mask


def from_action(action: Action, obs: Observation) -> int:
    """Inverse approché de `to_action` : action concrète -> id abstrait le plus proche.
    Sert à étiqueter les mains enregistrées (logs, historiques de tournois)."""
    t = action.type.value
    if t == "fold":
        return FOLD
    if t in ("check", "call"):
        return CHECK_CALL
    legal = obs.legal
    if legal is not None and action.amount >= legal.max_raise_to:
        return ALL_IN
    pot_after_call = max(1, obs.pot_total + obs.to_call)
    fraction = (action.amount - obs.current_bet) / pot_after_call
    return min(_POT_FRACTIONS, key=lambda aid: abs(_POT_FRACTIONS[aid] - fraction))


def to_action(action_id: int, obs: Observation) -> Action:
    legal = obs.legal
    assert legal is not None, "to_action appelé hors du tour du joueur"
    if action_id == FOLD:
        return Action.fold() if legal.can_call else Action.check()
    if action_id == CHECK_CALL or not legal.can_raise:
        return Action.call() if legal.can_call else Action.check()
    if action_id == ALL_IN:
        to = legal.max_raise_to
    else:
        to = _raise_to_for_fraction(obs, _POT_FRACTIONS[action_id])
    to = max(legal.min_raise_to, min(to, legal.max_raise_to))
    return Action(legal.raise_type, to)  # type: ignore[arg-type]
