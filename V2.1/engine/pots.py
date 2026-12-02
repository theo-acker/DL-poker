"""Construction du pot principal et des side pots.

Principe : on « découpe » les contributions totales de chaque joueur par
niveaux. Exemple : A tapis 50, B tapis 120, C mise 300 (C couvre tout) :
    niveau 50  -> 50 x 3 = 150, éligibles A, B, C  (pot principal)
    niveau 120 -> 70 x 2 = 140, éligibles B, C     (side pot 1)
    niveau 300 -> 180 x 1 = 180, éligible C        (rendu à C, jamais disputé)
Les joueurs couchés contribuent au pot mais n'y sont pas éligibles.
(Le moteur rend les mises non suivies en fin de rue, donc le dernier cas
n'apparaît normalement pas, mais la fonction reste correcte de toute façon.)
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Set


@dataclass
class Pot:
    amount: int
    eligible: List[int] = field(default_factory=list)  # sièges éligibles

    def to_dict(self) -> dict:
        return {"amount": self.amount, "eligible": list(self.eligible)}


def build_pots(contributions: Dict[int, int], folded: Set[int]) -> List[Pot]:
    levels = sorted({c for c in contributions.values() if c > 0})
    pots: List[Pot] = []
    previous = 0
    for level in levels:
        contributors = [s for s, c in contributions.items() if c >= level]
        amount = (level - previous) * len(contributors)
        eligible = sorted(s for s in contributors if s not in folded)
        previous = level
        if not eligible:
            # Tous les contributeurs de ce niveau sont couchés : cas rarissime.
            # L'argent rejoint le pot précédent (ou suivant s'il n'y en a pas).
            if pots:
                pots[-1].amount += amount
            else:
                pots.append(Pot(amount, []))
            continue
        if pots and pots[-1].eligible == eligible:
            pots[-1].amount += amount  # fusion des niveaux identiques
        elif pots and not pots[-1].eligible:
            pots[-1].amount += amount
            pots[-1].eligible = eligible
        else:
            pots.append(Pot(amount, eligible))
    return pots
