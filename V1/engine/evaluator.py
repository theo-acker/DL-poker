"""Évaluation des mains de poker (meilleure main de 5 cartes parmi 5 à 7).

Chaque main est convertie en un tuple comparable :
    (catégorie, départage_1, départage_2, ...)
Un tuple plus grand = une main plus forte. Deux tuples égaux = partage.

Implémentation volontairement simple et lisible (21 combinaisons pour 7 cartes).
Suffisant pour le jeu et pour des simulations de quelques centaines de milliers
de mains. Pour l'entraînement massif (CFR, RL), on pourra la remplacer par un
évaluateur à tables précalculées sans toucher au reste du moteur.
"""
from __future__ import annotations

from collections import Counter
from itertools import combinations
from typing import Iterable, Sequence, Tuple

from .cards import rank_of, suit_of

HandRank = Tuple[int, ...]

HIGH_CARD, PAIR, TWO_PAIR, TRIPS, STRAIGHT, FLUSH, FULL_HOUSE, QUADS, STRAIGHT_FLUSH = range(9)

CATEGORY_NAMES_FR = {
    HIGH_CARD: "Carte haute",
    PAIR: "Paire",
    TWO_PAIR: "Double paire",
    TRIPS: "Brelan",
    STRAIGHT: "Quinte",
    FLUSH: "Couleur",
    FULL_HOUSE: "Full",
    QUADS: "Carré",
    STRAIGHT_FLUSH: "Quinte flush",
}


def evaluate5(cards: Sequence[str]) -> HandRank:
    """Évalue exactement 5 cartes."""
    ranks = sorted((rank_of(c) for c in cards), reverse=True)
    is_flush = len({suit_of(c) for c in cards}) == 1

    unique = sorted(set(ranks), reverse=True)
    straight_high = 0
    if len(unique) == 5:
        if unique[0] - unique[4] == 4:
            straight_high = unique[0]
        elif unique == [14, 5, 4, 3, 2]:  # la "roue" A-2-3-4-5
            straight_high = 5

    # Groupes triés par (nombre d'occurrences, rang) décroissants :
    # ex. full 8-8-8-K-K -> [(8,3), (13,2)]
    groups = sorted(Counter(ranks).items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
    shape = [count for _, count in groups]
    ordered = [rank for rank, _ in groups]

    if straight_high and is_flush:
        return (STRAIGHT_FLUSH, straight_high)
    if shape == [4, 1]:
        return (QUADS, *ordered)
    if shape == [3, 2]:
        return (FULL_HOUSE, *ordered)
    if is_flush:
        return (FLUSH, *ranks)
    if straight_high:
        return (STRAIGHT, straight_high)
    if shape == [3, 1, 1]:
        return (TRIPS, *ordered)
    if shape == [2, 2, 1]:
        return (TWO_PAIR, *ordered)
    if shape == [2, 1, 1, 1]:
        return (PAIR, *ordered)
    return (HIGH_CARD, *ranks)


def evaluate(cards: Iterable[str]) -> HandRank:
    """Meilleure main de 5 cartes parmi 5, 6 ou 7 cartes."""
    cards = list(cards)
    if len(cards) < 5:
        raise ValueError("Il faut au moins 5 cartes pour évaluer une main")
    return max(evaluate5(combo) for combo in combinations(cards, 5))


def hand_name(rank: HandRank) -> str:
    return CATEGORY_NAMES_FR[rank[0]]
