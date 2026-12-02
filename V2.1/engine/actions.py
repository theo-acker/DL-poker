"""Contrat des actions : ce qu'un joueur (humain ou bot) peut envoyer au moteur.

Convention importante (NLHE) :
    Action(BET, amount=X) / Action(RAISE, amount=X)
    -> X est le montant TOTAL misé par le joueur sur la rue après l'action
       ("raise TO X", pas "raise BY X"). C'est la convention des logs de poker
       et elle évite toute ambiguïté.
    Pour CALL / CHECK / FOLD, `amount` est ignoré (le moteur le calcule).

Un tapis (all-in) n'est pas un type à part : c'est un CALL, BET ou RAISE dont
le montant égale tout le tapis restant. Le moteur le marque `all_in=True`
dans l'historique.
"""
from __future__ import annotations

from dataclasses import dataclass, asdict
from enum import Enum
from typing import Optional


class ActionType(str, Enum):
    FOLD = "fold"
    CHECK = "check"
    CALL = "call"
    BET = "bet"      # première mise d'une rue
    RAISE = "raise"  # relance d'une mise existante


@dataclass(frozen=True)
class Action:
    type: ActionType
    amount: int = 0  # montant "TO" pour BET/RAISE

    @staticmethod
    def fold() -> "Action":
        return Action(ActionType.FOLD)

    @staticmethod
    def check() -> "Action":
        return Action(ActionType.CHECK)

    @staticmethod
    def call() -> "Action":
        return Action(ActionType.CALL)

    @staticmethod
    def bet(to: int) -> "Action":
        return Action(ActionType.BET, int(to))

    @staticmethod
    def raise_to(to: int) -> "Action":
        return Action(ActionType.RAISE, int(to))

    def to_dict(self) -> dict:
        return {"type": self.type.value, "amount": self.amount}

    @staticmethod
    def from_dict(d: dict) -> "Action":
        return Action(ActionType(d["type"]), int(d.get("amount") or 0))


@dataclass(frozen=True)
class LegalActions:
    """Description complète de ce que le joueur courant a le droit de faire.

    Elle est calculée par le moteur et transmise telle quelle à l'UI (pour
    griser les boutons / borner le slider) et aux bots (pour masquer les
    actions illégales). Une seule source de vérité.
    """
    can_fold: bool
    can_check: bool
    can_call: bool
    call_amount: int            # jetons à AJOUTER pour suivre (peut être < mise si tapis)
    can_raise: bool             # BET ou RAISE autorisé
    raise_type: Optional[ActionType]  # BET si personne n'a misé sur la rue, sinon RAISE
    min_raise_to: int           # montant TO minimum (ou tapis si tapis < minimum)
    max_raise_to: int           # montant TO maximum = tapis complet
    current_bet: int            # mise la plus haute sur la rue
    player_street_bet: int      # déjà misé par ce joueur sur la rue

    def to_dict(self) -> dict:
        d = asdict(self)
        d["raise_type"] = self.raise_type.value if self.raise_type else None
        return d


class IllegalActionError(ValueError):
    """Levée quand une action ne peut pas être appliquée (message lisible pour l'UI)."""


def normalize_action(action: Action, legal: LegalActions) -> Action:
    """Corrige les écarts *bénins* d'une action, rejette les impossibles.

    Normalisations (pour éviter de punir un bot ou une UI imprécise) :
      - CALL avec 0 à suivre            -> CHECK
      - CHECK alors qu'il y a à suivre  -> erreur (jamais transformé en fold/call)
      - BET quand il faut RAISE (ou l'inverse) -> le bon type
      - montant > tapis                 -> tapis (all-in)
      - montant < minimum               -> minimum (ou tapis si tapis < minimum)
    Le moteur revalide toujours strictement ensuite.
    """
    t = action.type
    if t == ActionType.FOLD:
        return action
    if t == ActionType.CALL and not legal.can_call and legal.can_check:
        return Action.check()
    if t == ActionType.CHECK and not legal.can_check:
        raise IllegalActionError(
            f"Impossible de checker : il y a {legal.call_amount} à suivre")
    if t in (ActionType.BET, ActionType.RAISE):
        if not legal.can_raise:
            # Relance impossible (ex: tapis adverses, relance non rouverte) :
            # on ne transforme pas silencieusement en call, c'est une erreur.
            raise IllegalActionError("Relance impossible dans cette situation")
        amount = max(legal.min_raise_to, min(action.amount, legal.max_raise_to))
        return Action(legal.raise_type, amount)  # type: ignore[arg-type]
    return action
