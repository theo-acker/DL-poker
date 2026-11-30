"""Simulation bots contre bots (sans interface) : évaluation + génération de logs.

Exemples :
    python scripts/simulate.py --bots random,random,random --hands 2000
    python scripts/simulate.py --bots ml,random,random --model models/mlp.joblib --hands 10000 --log

Affiche pour chaque siège le résultat en bb/100 (big blinds gagnées par 100 mains),
l'indicateur standard pour comparer deux bots. Les sièges tournent : chaque bot
joue toutes les positions grâce au bouton tournant.
"""
from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from Bot import create_agent  # noqa: E402
from Bot.runner import play_hand  # noqa: E402
from engine import PokerTable, TableConfig  # noqa: E402
from engine.hand_log import HandLogger  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--bots", default="random,random,random", help="types séparés par des virgules")
    ap.add_argument("--hands", type=int, default=2000)
    ap.add_argument("--stack", type=int, default=2000)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--model", default=None, help="chemin du modèle pour les bots 'ml'")
    ap.add_argument("--log", action="store_true", help="enregistrer les mains (JSONL)")
    ap.add_argument("--log-dir", default="data/hands", help="dossier des logs (défaut data/hands)")
    args = ap.parse_args()

    kinds = [k.strip() for k in args.bots.split(",") if k.strip()]
    agents = {}
    for i, kind in enumerate(kinds):
        kwargs = {"seed": args.seed * 100 + i}
        if kind == "ml" and args.model:
            kwargs["model_path"] = args.model
        agents[i] = create_agent(kind, f"{kind}-{i}", **kwargs)

    table = PokerTable([(a.name, a.kind) for a in agents.values()],
                       TableConfig(starting_stack=args.stack, seed=args.seed))
    logger = HandLogger(directory=args.log_dir, enabled=args.log, prefix="sim")
    bb = table.config.big_blind
    results = {i: [] for i in agents}

    for _ in range(args.hands):
        log = play_hand(table, agents)
        logger.write(log)
        net = table.result.net if table.result else {}
        for i in agents:
            results[i].append(net.get(i, 0) / bb)

    print(f"\n{args.hands} mains · {len(agents)} joueurs · blindes {table.config.small_blind}/{bb}\n")
    print(f"{'siège':<6}{'bot':<16}{'bb/100':>10}{'± IC95':>10}")
    for i, agent in agents.items():
        xs = results[i]
        mean = sum(xs) / len(xs)
        var = sum((x - mean) ** 2 for x in xs) / max(1, len(xs) - 1)
        ci = 1.96 * math.sqrt(var / len(xs)) * 100
        print(f"{i:<6}{agent.name:<16}{mean * 100:>10.1f}{ci:>10.1f}")
    if args.log:
        print(f"\nMains enregistrées dans {logger.path}")


if __name__ == "__main__":
    main()
