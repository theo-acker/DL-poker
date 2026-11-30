"""Transforme des mains enregistrées (data/hands/*.jsonl) en dataset d'entraînement.

Chaque main est REJOUÉE dans le moteur : on obtient ainsi, pour chaque décision,
exactement l'Observation qu'avait le joueur à ce moment-là (mêmes masquages,
même encodage que MLBot en production). Une ligne du CSV =
    f0..fN  : encode_observation(obs)
    label   : id d'action abstraite (0..5, voir Bot/abstraction.py)
    seat, kind, hand_net_bb : pour filtrer / pondérer (ex. ne garder que les gagnants)

Pour utiliser vos propres données (historiques de tournois...), il suffit d'écrire
un convertisseur vers le même format JSONL (voir docs/ML_ROADMAP.md).

    python scripts/build_dataset.py data/hands/*.jsonl -o data/datasets/dataset.csv
"""
from __future__ import annotations

import argparse
import csv
import glob
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from Bot.abstraction import from_action  # noqa: E402
from Bot.features import FEATURE_SIZE, encode_observation  # noqa: E402
from engine import FULL_DECK, Action, Deck, PokerTable, TableConfig  # noqa: E402

SKIP = {"small_blind", "big_blind", "uncalled", "win"}  # lignes générées par le moteur lui-même


def _to_action(rec: dict) -> Action:
    k = rec["kind"]
    if k == "fold":
        return Action.fold()
    if k == "check":
        return Action.check()
    if k == "call":
        return Action.call()
    if k == "bet":
        return Action.bet(rec["to"])
    return Action.raise_to(rec["to"])


def replay(hand: dict):
    players = sorted(hand["players"], key=lambda p: p["seat"])
    if [p["seat"] for p in players] != list(range(len(players))):
        return  # sièges non contigus (joueur assis-dehors) : non géré dans cette V1
    cfg = hand["config"]
    table = PokerTable([(p["name"], p["kind"]) for p in players],
                       TableConfig(small_blind=cfg["sb"], big_blind=cfg["bb"], auto_rebuy=False))
    for p, st in zip(players, table.seats):
        st.stack = p["stack_start"]

    # Reconstitution du paquet dans l'ordre de distribution du moteur
    holes = [c for p in players for c in p["hole_cards"]]
    board = hand["board"]
    spare = iter(c for c in FULL_DECK if c not in holes and c not in board)  # cartes brûlées
    order = holes + [next(spare)] + board[:3] + [next(spare)] + board[3:4] + [next(spare)] + board[4:5]
    table.start_hand(Deck.stacked(order), button=hand["button"])

    net = hand["result"]["net"] if hand.get("result") else {}
    for rec in hand["actions"]:
        if rec["kind"] in SKIP:
            continue
        seat = rec["seat"]
        assert table.to_act == seat, f"désynchronisation main {hand.get('hand_id')}"
        obs = table.observation(seat)
        action = _to_action(rec)
        yield encode_observation(obs), from_action(action, obs), seat, players[seat]["kind"], \
            net.get(str(seat), 0) / cfg["bb"]
        table.apply_action(seat, action)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("inputs", nargs="+", help="fichiers .jsonl (motifs glob acceptés)")
    ap.add_argument("-o", "--output", default="data/datasets/dataset.csv")
    args = ap.parse_args()

    files = sorted({f for pattern in args.inputs for f in glob.glob(pattern)})
    out = Path(args.output)
    out.parent.mkdir(parents=True, exist_ok=True)
    n_rows = n_hands = 0
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow([f"f{i}" for i in range(FEATURE_SIZE)] + ["label", "seat", "kind", "hand_net_bb"])
        for path in files:
            for line in open(path, encoding="utf-8"):
                hand = json.loads(line)
                n_hands += 1
                for feats, label, seat, kind, net in replay(hand) or []:
                    w.writerow([f"{x:.5g}" for x in feats] + [label, seat, kind, f"{net:.2f}"])
                    n_rows += 1
    print(f"{n_hands} mains rejouées -> {n_rows} décisions écrites dans {out}")


if __name__ == "__main__":
    main()
