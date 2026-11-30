"""Structures d'état du jeu (côté moteur, informations COMPLÈTES).

Ces objets ne doivent jamais être transmis tels quels à un bot ou à l'UI :
ils contiennent les cartes cachées de tout le monde. Ce qui sort du moteur
passe toujours par `Observation` (voir observation.py), qui masque les
informations privées.
"""
from __future__ import annotations

from dataclasses import dataclass, field, asdict
from enum import Enum
from typing import Dict, List, Optional


class Street(str, Enum):
    PREFLOP = "preflop"
    FLOP = "flop"
    TURN = "turn"
    RIVER = "river"
    SHOWDOWN = "showdown"


@dataclass
class PlayerState:
    seat: int
    name: str
    stack: int
    kind: str = "random"          # étiquette d'affichage : "human", "random", "ml"...
    hole_cards: List[str] = field(default_factory=list)
    street_bet: int = 0           # misé sur la rue en cours
    total_bet: int = 0            # misé sur toute la main (pour les side pots)
    folded: bool = False
    all_in: bool = False
    in_hand: bool = False         # a reçu des cartes pour la main en cours
    has_acted: bool = False       # a agi volontairement sur la rue (les blindes ne comptent pas)
    acted_full_level: int = 0     # niveau de « relance complète » face auquel il a agi en dernier
    stack_at_start: int = 0       # pour calculer le gain net de la main
    buy_ins: int = 1              # nombre de cave(s) (cash game avec recave auto)

    @property
    def can_act(self) -> bool:
        return self.in_hand and not self.folded and not self.all_in

    @property
    def alive(self) -> bool:
        """Toujours en lice pour le pot (pas couché)."""
        return self.in_hand and not self.folded


@dataclass
class ActionRecord:
    """Une ligne d'historique, publique (aucune carte cachée)."""
    street: str
    seat: int
    kind: str        # small_blind | big_blind | fold | check | call | bet | raise | uncalled | win | rebuy
    amount: int = 0  # jetons déplacés par cette ligne
    to: int = 0      # mise totale du joueur sur la rue après l'action
    all_in: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class HandResult:
    showdown: bool
    winners: List[dict]                       # {seat, amount, pot_index, hand_name}
    revealed: Dict[int, List[str]]            # cartes montrées (showdown uniquement)
    net: Dict[int, int]                       # gain/perte net de chaque siège
    board: List[str]

    def to_dict(self) -> dict:
        return {
            "showdown": self.showdown,
            "winners": self.winners,
            "revealed": {str(k): v for k, v in self.revealed.items()},
            "net": {str(k): v for k, v in self.net.items()},
            "board": self.board,
        }
