"""Agents (bots) : interface standard + implémentations."""
from .base import Agent
from .ml_bot import MLBot
from .random_bot import RandomBot
from .registry import AGENT_FACTORIES, create_agent

__all__ = ["Agent", "RandomBot", "MLBot", "create_agent", "AGENT_FACTORIES"]
