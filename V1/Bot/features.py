"""Encodage d'une Observation en vecteur numérique pour un modèle ML.

Version de départ volontairement simple et documentée ; c'est ICI que se fera
l'essentiel du travail de feature engineering. Le même encodeur doit servir à
l'entraînement (à partir des logs data/hands/*.jsonl) et à l'inférence (MLBot),
sinon le modèle verra en production des entrées différentes de l'entraînement.

Pas de dépendance numpy : on renvoie une liste de float, convertible avec
`np.asarray(...)` ou `torch.tensor(...)` côté modèle.
"""
from __future__ import annotations

from typing import List

from engine import Observation, card_index

STREETS = ["preflop", "flop", "turn", "river"]
MAX_PLAYERS = 6
FEATURE_SIZE = 52 + 52 + 4 + 6 + MAX_PLAYERS * 4


def _one_hot_cards(cards) -> List[float]:
    v = [0.0] * 52
    for c in cards:
        v[card_index(c)] = 1.0
    return v


def encode_observation(obs: Observation) -> List[float]:
    bb = float(obs.big_blind)
    me = obs.me
    feats: List[float] = []
    feats += _one_hot_cards(obs.hole_cards)                       # 52 : mes cartes
    feats += _one_hot_cards(obs.board)                            # 52 : board
    feats += [1.0 if obs.street == s else 0.0 for s in STREETS]   # 4  : rue
    n_players = sum(1 for p in obs.players if p.in_hand)
    position = (obs.seat - obs.button) % len(obs.players)
    feats += [                                                    # 6  : contexte (en big blinds)
        obs.pot_total / bb,
        obs.to_call / bb,
        me.stack / bb,
        (obs.to_call / (obs.pot_total + obs.to_call)) if obs.to_call else 0.0,  # cote du pot
        position / max(1, len(obs.players) - 1),
        n_players / MAX_PLAYERS,
    ]
    # Adversaires, dans l'ordre des sièges à partir de ma gauche (4 valeurs chacun)
    for i in range(1, MAX_PLAYERS + 1):
        if i < len(obs.players):
            p = obs.players[(obs.seat + i) % len(obs.players)]
            feats += [p.stack / bb, p.street_bet / bb, float(p.folded or not p.in_hand), float(p.all_in)]
        else:
            feats += [0.0, 0.0, 1.0, 0.0]
    return feats[:FEATURE_SIZE]
