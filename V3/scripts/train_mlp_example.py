"""Exemple minimal d'entraînement d'un MLBot (scikit-learn, comme dans les TP).

Approche « clonage de comportement » : le réseau apprend à reproduire les
décisions présentes dans le dataset. Avec des données de RandomBot, il
n'apprendra évidemment rien d'utile : ce script sert à valider la chaîne
complète (logs -> dataset -> modèle -> bot jouable). Avec de vraies mains
(tournois, joueurs forts), c'est une première baseline sérieuse.

    pip install -r requirements-ml.txt
    python scripts/train_mlp_example.py data/datasets/dataset.csv --winners-only
    -> models/mlp.joblib, utilisé automatiquement par les bots « ML »
"""
from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dataset")
    ap.add_argument("-o", "--output", default="models/mlp.joblib")
    ap.add_argument("--winners-only", action="store_true",
                    help="ne garder que les décisions des joueurs ayant gagné la main")
    args = ap.parse_args()

    df = pd.read_csv(args.dataset)
    if args.winners_only:
        df = df[df["hand_net_bb"] > 0]
    feature_cols = [c for c in df.columns if c.startswith("f")]
    X, y = df[feature_cols].to_numpy(np.float32), df["label"].to_numpy()
    X_tr, X_val, y_tr, y_val = train_test_split(X, y, test_size=0.2, random_state=0, stratify=y)

    model = make_pipeline(
        StandardScaler(),
        MLPClassifier(hidden_layer_sizes=(128, 64), max_iter=60, early_stopping=True, random_state=0),
    )
    model.fit(X_tr, y_tr)
    print(f"{len(df)} décisions · précision validation : {model.score(X_val, y_val):.3f}")
    print("répartition des labels :", np.bincount(y, minlength=6).tolist())

    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, args.output)
    print(f"Modèle sauvegardé : {args.output}")


if __name__ == "__main__":
    main()
