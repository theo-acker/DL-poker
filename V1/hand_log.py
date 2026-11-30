"""Écriture des mains jouées au format JSON Lines (une main = une ligne).

Ces fichiers (data/hands/*.jsonl) sont la matière première des futurs
datasets d'entraînement et de l'évaluation des bots.
"""
from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Optional


class HandLogger:
    def __init__(self, directory: str = "data/hands", prefix: str = "hands",
                 enabled: bool = True, session_id: Optional[str] = None):
        self.enabled = enabled
        self.session_id = session_id or datetime.now().strftime("%Y%m%d-%H%M%S")
        self.path = Path(directory) / f"{prefix}-{self.session_id}.jsonl"
        if enabled:
            self.path.parent.mkdir(parents=True, exist_ok=True)

    def write(self, hand_log: dict) -> None:
        if not self.enabled:
            return
        hand_log = {"session": self.session_id, **hand_log}
        with self.path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(hand_log, ensure_ascii=False) + "\n")
