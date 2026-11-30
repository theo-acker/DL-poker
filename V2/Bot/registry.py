"""Registre des types d'agents : un nom court -> une fabrique.

Ajouter un nouveau bot = une ligne ici. L'interface web et les scripts de
simulation créent leurs bots uniquement via `create_agent`.
"""
from __future__ import annotations

from typing import Callable, Dict

from .base import Agent
from .ml_bot import MLBot
from .random_bot import RandomBot

AGENT_FACTORIES: Dict[str, Callable[..., Agent]] = {
    "random": RandomBot,
    "ml": MLBot,
}


def create_agent(kind: str, name: str, **kwargs) -> Agent:
    try:
        factory = AGENT_FACTORIES[kind]
    except KeyError:
        raise ValueError(f"Type de bot inconnu : {kind!r} (disponibles : {list(AGENT_FACTORIES)})")
    return factory(name=name, **kwargs)
