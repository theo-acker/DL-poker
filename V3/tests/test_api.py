from fastapi.testclient import TestClient

from APP import server
from APP.session import GameSession


def test_full_hand_through_api(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)  # les logs de mains sont écrits dans un dossier temporaire
    client = TestClient(server.app)
    r = client.post("/api/new-game", json={"bots": ["random", "ml"], "seed": 7})
    assert r.status_code == 200
    state = r.json()
    assert len(state["players"]) == 3   # V3 : vous et deux robots
    assert all(p["cards"] is None for p in state["players"][1:])   # cartes des bots masquées

    for _ in range(300):
        if state["waiting_for"] == "next_hand":
            break
        if state["waiting_for"] == "bot":
            state = client.post("/api/bot-step").json()
        else:
            legal = state["legal"]
            if not legal["can_check"]:
                # check illégal : refusé proprement avec un message
                assert client.post("/api/action", json={"type": "check"}).status_code == 400
            kind = "check" if legal["can_check"] else "call"
            state = client.post("/api/action", json={"type": kind}).json()
    assert state["hand_over"] and state["result"] is not None
    assert state["stats"]["hands"] == 1
    assert list((tmp_path / "data" / "hands").glob("web-*.jsonl"))


def test_session_rejects_bad_bot_count():
    try:
        GameSession(["random"])
    except ValueError:
        return
    raise AssertionError("une table à 2 joueurs (1 bot) doit être refusée")
