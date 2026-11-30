"""Cartes et paquet.

Une carte est une simple chaîne de 2 caractères : rang + couleur.
    rangs   : 2 3 4 5 6 7 8 9 T J Q K A
    couleurs: s (pique) h (cœur) d (carreau) c (trèfle)
Exemples : "As" = As de pique, "Td" = 10 de carreau.

Ce format est volontairement trivial : sérialisable en JSON tel quel,
lisible dans les logs, et facile à encoder pour un modèle ML.
"""
from __future__ import annotations

import random
from typing import List, Optional

RANKS = "23456789TJQKA"
SUITS = "shdc"

# Valeur numérique d'un rang (2..14)
RANK_VALUE = {r: i + 2 for i, r in enumerate(RANKS)}

FULL_DECK: List[str] = [r + s for r in RANKS for s in SUITS]


def rank_of(card: str) -> int:
    return RANK_VALUE[card[0]]


def suit_of(card: str) -> str:
    return card[1]


def card_index(card: str) -> int:
    """Index 0..51 (utile pour l'encodage one-hot côté ML)."""
    return RANKS.index(card[0]) * 4 + SUITS.index(card[1])


class Deck:
    """Paquet mélangé avec un générateur aléatoire injectable (reproductibilité)."""

    def __init__(self, rng: Optional[random.Random] = None):
        self._rng = rng or random.Random()
        self._cards = FULL_DECK.copy()
        self._rng.shuffle(self._cards)

    @classmethod
    def stacked(cls, top: List[str], rng: Optional[random.Random] = None) -> "Deck":
        """Paquet « truqué » : `top` d'abord (dans l'ordre), puis le reste mélangé.
        Sert aux tests et à rejouer une main précise."""
        if len(set(top)) != len(top) or any(c not in FULL_DECK for c in top):
            raise ValueError("Cartes invalides ou en double")
        deck = cls(rng)
        rest = [c for c in deck._cards if c not in top]
        deck._cards = list(top) + rest
        return deck

    def deal(self, n: int = 1) -> List[str]:
        if n > len(self._cards):
            raise ValueError("Plus assez de cartes dans le paquet")
        dealt, self._cards = self._cards[:n], self._cards[n:]
        return dealt

    def __len__(self) -> int:
        return len(self._cards)
