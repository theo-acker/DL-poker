"""API HTTP (FastAPI) + service des fichiers statiques de l'interface.

Endpoints :
    GET  /api/state       état visible par l'humain
    POST /api/new-game    {"bots": ["random", "random", "ml"], "stack": 2000, "sb": 10, "bb": 20}
    POST /api/next-hand   distribue la main suivante
    POST /api/action      {"type": "raise", "amount": 120}
    POST /api/bot-step    fait jouer UNE action au bot qui a la parole

Le navigateur appelle /api/bot-step à son rythme (≈ 0,7 s) pour que l'on
voie les bots jouer l'un après l'autre, sans websocket.
V1 mono-joueur : une seule session en mémoire, pensée pour un usage local.
"""
from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from Bot import AGENT_FACTORIES
from engine import IllegalActionError

from .session import GameSession

STATIC_DIR = Path(__file__).parent / "static"

app = FastAPI(title="DL-poker", version="0.1.0")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

_session: Optional[GameSession] = None


class NewGame(BaseModel):
    bots: List[str] = Field(default_factory=lambda: ["random", "random", "random"])
    stack: int = Field(2000, ge=100, le=1_000_000)
    sb: int = Field(10, ge=1)
    bb: int = Field(20, ge=2)
    seed: Optional[int] = None


class ActionIn(BaseModel):
    type: str
    amount: int = 0


def _get() -> GameSession:
    global _session
    if _session is None:
        _session = GameSession(["random", "random", "random"])
        _session.next_hand()
    return _session


def _run(fn) -> dict:
    s = _get()
    with s.lock:
        try:
            fn(s)
        except (IllegalActionError, ValueError, RuntimeError) as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        return s.view()


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/config")
def config() -> dict:
    return {"bot_kinds": list(AGENT_FACTORIES), "min_bots": 2, "max_bots": 5}


@app.get("/api/state")
def state() -> dict:
    return _run(lambda s: None)


@app.post("/api/new-game")
def new_game(cfg: NewGame) -> dict:
    global _session
    if cfg.bb <= cfg.sb:
        raise HTTPException(400, "La grosse blinde doit être supérieure à la petite")
    try:
        _session = GameSession(cfg.bots, cfg.stack, cfg.sb, cfg.bb, seed=cfg.seed)
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    return _run(lambda s: s.next_hand())


@app.post("/api/next-hand")
def next_hand() -> dict:
    return _run(lambda s: s.next_hand())


@app.post("/api/action")
def action(a: ActionIn) -> dict:
    return _run(lambda s: s.human_action(a.model_dump()))


@app.post("/api/bot-step")
def bot_step() -> dict:
    return _run(lambda s: s.bot_step())
