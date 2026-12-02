"""MLBot : squelette prêt à recevoir un modèle entraîné.

Pipeline d'une décision :
    Observation --encode_observation--> vecteur x
    x --model.predict_proba--> probabilités sur les 6 actions abstraites
    masque des actions illégales --> renormalisation --> choix d'un id
    id --abstraction.to_action--> Action concrète (montant entier)

Le modèle attendu est tout objet exposant `predict_proba(X) -> (n, 6)` :
un MLPClassifier scikit-learn sauvegardé avec joblib convient directement.
Pour PyTorch, il suffit d'écrire un petit adaptateur (voir docs/ML_ROADMAP.md).

Tant qu'aucun modèle n'est disponible, le bot se rabat sur un RandomBot afin
que la table reste jouable (et le badge affiche « ML (fallback) »).
"""
from __future__ import annotations

import logging
import os
import random
from pathlib import Path
from typing import Optional

from engine import Action, Observation

from . import abstraction as A
from .base import Agent
from .features import encode_observation
from .random_bot import RandomBot

log = logging.getLogger(__name__)

#: Modèle chargé par défaut (surchargeable par la variable d'environnement DLPOKER_MODEL).
#: Dès qu'un fichier existe à cet endroit, les bots « ML » de l'interface l'utilisent.
DEFAULT_MODEL_PATH = os.environ.get("DLPOKER_MODEL", "models/mlp.joblib")


class MLBot(Agent):
    kind = "ml"

    def __init__(self, name: Optional[str] = None, model_path: Optional[str] = DEFAULT_MODEL_PATH,
                 greedy: bool = False, seed: Optional[int] = None):
        super().__init__(name)
        self.greedy = greedy          # True : argmax ; False : échantillonne selon les probas
        self.rng = random.Random(seed)
        self.model = self._load(model_path) if model_path else None
        self._fallback = RandomBot(seed=seed)
        if self.model is None:
            self.kind = "ml-fallback"

    @staticmethod
    def _load(path: str):
        p = Path(path)
        if not p.exists():
            log.info("Modèle %s introuvable : MLBot joue en mode fallback aléatoire", path)
            return None
        import joblib  # import local : dépendance seulement si un modèle est utilisé
        return joblib.load(p)

    def act(self, obs: Observation) -> Action:
        if self.model is None:
            return self._fallback.act(obs)
        x = encode_observation(obs)
        raw = self.model.predict_proba([x])[0]
        # Un classifieur scikit-learn n'a des colonnes que pour les classes vues à
        # l'entraînement : on remet chaque proba à la place de son id d'action.
        classes = getattr(self.model, "classes_", range(len(raw)))
        probs = [0.0] * A.N_ACTIONS
        for c, p in zip(classes, raw):
            probs[int(c)] = float(p)
        mask = A.legal_mask(obs)
        masked = [p * m for p, m in zip(probs, mask)]
        total = sum(masked)
        if total <= 0:  # le modèle ne met aucune masse sur une action légale
            masked, total = [float(m) for m in mask], float(sum(mask))
        if self.greedy:
            action_id = max(range(A.N_ACTIONS), key=lambda i: masked[i])
        else:
            action_id = self.rng.choices(range(A.N_ACTIONS), weights=[m / total for m in masked])[0]
        return A.to_action(action_id, obs)
