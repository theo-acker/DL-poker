"""Interface standard de TOUS les agents (bots aléatoires, heuristiques, ML...).

Contrat :
    entrée  : Observation (masquée par le moteur, contient `legal`)
    sortie  : Action (le moteur la normalise puis la valide strictement)

Un agent ne reçoit JAMAIS l'état complet du jeu. Remplacer un RandomBot par
un bot entraîné = écrire une nouvelle sous-classe de `Agent` et l'enregistrer
dans `registry.py`. Rien d'autre à modifier (ni moteur, ni interface).
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Optional

from engine import Action, Observation


class Agent(ABC):
    #: étiquette affichée dans l'UI (badge) et écrite dans les logs
    kind: str = "agent"

    def __init__(self, name: Optional[str] = None):
        self.name = name or self.__class__.__name__

    @abstractmethod
    def act(self, obs: Observation) -> Action:
        """Choisit une action. `obs.legal` est garanti non nul quand cette méthode est appelée."""

    # Points d'extension optionnels (mémoire d'adversaires, apprentissage en ligne...)
    def on_hand_start(self, obs: Observation) -> None:  # pragma: no cover - hook
        pass

    def on_hand_end(self, obs: Observation, result: dict) -> None:  # pragma: no cover - hook
        pass
