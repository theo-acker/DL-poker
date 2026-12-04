"""RandomBot : choisit uniformément parmi les actions LÉGALES.

Sert de baseline (un bot entraîné doit le battre largement) et de générateur
de parties pour tester le moteur. Les montants de relance sont tirés parmi
des tailles « réalistes » (fractions de pot) pour produire des parties lisibles.
"""
from __future__ import annotations

import random
from typing import Optional

from engine import Action, Observation

from . import abstraction as A
from .base import Agent


class RandomBot(Agent):
    kind = "random"

    def __init__(self, name: Optional[str] = None, seed: Optional[int] = None):
        super().__init__(name)
        self.rng = random.Random(seed)

    def act(self, obs: Observation) -> Action:
        mask = A.legal_mask(obs)
        choices = [i for i, ok in enumerate(mask) if ok]
        return A.to_action(self.rng.choice(choices), obs)
