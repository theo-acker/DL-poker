# Brancher un bot entraîné

Tout bot, du plus simple au plus avancé, respecte le même contrat :

```
Observation (masquée)  ──►  agent.act(obs)  ──►  Action
```

Rien d'autre n'est à modifier : ni le moteur, ni l'interface, ni les scripts.

## 1. Les briques déjà en place

| Fichier | Rôle |
|---|---|
| `Bot/features.py` | `encode_observation(obs)` → vecteur de 138 valeurs : cartes (one-hot 52 + 52), rue, pot / à suivre / tapis en big blinds, cote du pot, position, adversaires (tapis, mise, couché, tapis) |
| `Bot/abstraction.py` | 6 actions discrètes : `fold`, `check/call`, `½ pot`, `pot`, `2 pots`, `tapis` ; `legal_mask(obs)`, `to_action(id, obs)`, `from_action(action, obs)` |
| `Bot/ml_bot.py` | charge un modèle `predict_proba`, masque les actions illégales, renormalise, choisit (échantillonnage ou argmax), convertit en Action |
| `engine/hand_log.py` | chaque main jouée (web ou simulation) → une ligne JSON avec toutes les cartes |
| `scripts/build_dataset.py` | **rejoue** chaque main dans le moteur pour reconstruire l'Observation exacte de chaque décision → CSV `features + label` |
| `scripts/train_mlp_example.py` | MLP scikit-learn → `models/mlp.joblib` |
| `scripts/simulate.py` | évaluation en bb/100 avec intervalle de confiance |

Chaîne complète, déjà testée de bout en bout :

```bash
python scripts/simulate.py --bots random,random,random,random --hands 20000 --log
python scripts/build_dataset.py "data/hands/*.jsonl" -o data/datasets/dataset.csv
python scripts/train_mlp_example.py data/datasets/dataset.csv
python scripts/simulate.py --bots ml,random,random --hands 20000      # évaluation
python run.py                                                         # jouer contre lui
```

## 2. Masquage de l'information cachée

Le masquage est fait **une seule fois, dans le moteur** (`PokerTable.observation`).
Conséquences :

- impossible d'entraîner par erreur un modèle sur les cartes adverses ;
- le dataset est reconstruit en rejouant les mains, donc chaque exemple
  contient exactement l'information disponible au moment de la décision ;
- les logs JSONL, eux, contiennent toutes les cartes : c'est voulu, ils
  servent à calculer des résultats ou des équités a posteriori, jamais
  d'entrée au modèle.

## 3. Trois familles de bots, du plus simple au plus ambitieux

### a) Heuristique (pour avoir un adversaire crédible rapidement)
Force de main preflop (tableau de Sklansky ou équité Monte-Carlo contre
mains aléatoires) + cote du pot. Une sous-classe d'`Agent`, aucune donnée.
C'est aussi la meilleure **baseline** à battre pour un modèle appris.

### b) Apprentissage supervisé — clonage de comportement (cours MLP)
Apprendre `P(action | observation)` à partir de mains de bons joueurs.
- **Données** : vos historiques de tournois, convertis au format JSONL ci-dessous.
- **Modèle** : MLP scikit-learn (`train_mlp_example.py`), puis réseau PyTorch.
- **Piège à connaître** : filtrer « seulement les mains gagnées » (`--winners-only`)
  supprime TOUS les folds (un joueur qui se couche ne gagne jamais la main) :
  le modèle n'apprend alors jamais à se coucher. Préférer garder toutes les
  décisions de joueurs réputés bons, ou pondérer par le résultat.

### c) Apprentissage par renforcement / CFR (le plus fort, le plus coûteux)
- **Self-play** : `scripts/simulate.py` est déjà une boucle d'environnement ;
  la récompense d'une main est `result.net[seat] / big_blind`.
- **Deep CFR / NFSP** sur l'abstraction à 6 actions : l'interface
  `legal_mask` + `to_action` est exactement ce qu'attendent ces algorithmes.
- Prévoir alors un évaluateur de mains plus rapide (tables précalculées).

## 4. Format JSONL d'une main (pour convertir des données externes)

```json
{"hand_id": 12, "config": {"sb": 10, "bb": 20}, "button": 2,
 "players": [{"seat": 0, "name": "...", "kind": "human", "stack_start": 2000, "hole_cards": ["As","Kd"]}, ...],
 "board": ["7c","Jd","2h","Ts","3s"],
 "actions": [{"street": "preflop", "seat": 0, "kind": "raise", "amount": 60, "to": 60, "all_in": false}, ...],
 "result": {"showdown": true, "winners": [...], "net": {"0": 120, "1": -60}, ...}}
```

`kind` ∈ `small_blind, big_blind, fold, check, call, bet, raise, uncalled, win`.
Écrire un convertisseur (historiques PokerStars, dataset de tournois…) vers ce
format suffit pour réutiliser `build_dataset.py` tel quel.

## 5. Brancher un modèle PyTorch

```python
# Bot/torch_bot.py
import torch
from Bot.ml_bot import MLBot

class TorchAdapter:
    """Donne à un nn.Module l'interface predict_proba attendue par MLBot."""
    def __init__(self, path):
        self.net = torch.jit.load(path).eval()
    def predict_proba(self, X):
        with torch.no_grad():
            return torch.softmax(self.net(torch.tensor(X, dtype=torch.float32)), -1).numpy()

class TorchBot(MLBot):
    kind = "ml"
    def __init__(self, name=None, model_path="models/policy.pt", **kw):
        super().__init__(name, model_path=None, **kw)
        self.model = TorchAdapter(model_path)
```

Puis `"torch": TorchBot` dans `Bot/registry.py`.

## 6. Évaluer honnêtement

- Toujours en **bb/100 avec intervalle de confiance** : le poker est très
  bruité, 1 000 mains ne prouvent rien ; viser 50 000+ mains par comparaison.
- Comparer à `RandomBot` **et** à une heuristique.
- Fixer `--seed` pour rejouer exactement les mêmes donnes et réduire la variance
  (même graine, on échange les bots de place).

## 7. Profils d'adversaires (débutant / intermédiaire / pro)

Deux pistes compatibles avec cette architecture :
- un paramètre de **température** dans `MLBot` (plus haute = plus d'erreurs) ;
- des statistiques par adversaire (VPIP, PFR, agressivité) calculées dans
  `Agent.on_hand_end` et ajoutées aux features : le bot adapte son jeu au profil
  détecté en face.
