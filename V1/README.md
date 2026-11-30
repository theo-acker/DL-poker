# DL-poker ♠

Table de **Texas Hold'em No-Limit** jouable dans le navigateur : un joueur humain
affronte 2 à 5 bots. Le projet est conçu pour que les bots aléatoires de la V1
soient remplacés, sans rien réécrire, par des bots entraînés (heuristiques,
Machine Learning, Deep Learning, RL, CFR).

![Capture de la table](images/screenshot.png)

## Démarrage rapide

Prérequis : Python 3.10 ou plus récent.

```bash
git clone https://github.com/theo-acker/DL-poker.git
cd DL-poker
python -m venv .venv
# Windows : .venv\Scripts\activate     macOS/Linux : source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Le navigateur s'ouvre sur http://127.0.0.1:8000. Lancez `run.py` depuis un
terminal (ou l'Anaconda Prompt) plutôt que depuis la console de Spyder, dont la
boucle asynchrone entre en conflit avec le serveur web.

Raccourcis : **F** se coucher · **C** check/suivre · **R** relancer · **Espace** main suivante.

## Ce que contient la V1

| | |
|---|---|
| **Moteur de règles** (`engine/`) | blindes et bouton tournant, heads-up, 4 rues, mise/relance minimale, tapis et relances incomplètes, remboursement des mises non suivies, side pots, showdown, partage et jetons impairs, recave automatique (cash game) |
| **Agents** (`Bot/`) | interface `Agent` standard, `RandomBot`, `MLBot` prêt à charger un modèle, abstraction d'actions, encodage des observations |
| **Interface web** (`APP/`) | API FastAPI + page HTML/CSS/JS sans framework ni build : table ovale en perspective 3/4, historique, contrôles bornés par le moteur, badges Random / ML |
| **Outils** (`scripts/`) | simulation bots contre bots (bb/100 ± IC95), logs JSONL, construction de dataset, exemple d'entraînement scikit-learn |
| **Tests** (`tests/`) | 34 tests : évaluateur, pots, règles, agents, API, conservation des jetons sur des milliers de mains |

## Pourquoi No-Limit plutôt que Limit ?

Le Limit est plus simple à coder (montants fixes), mais l'objectif du projet est
le **cash game No-Limit**. Commencer en Limit aurait obligé à réécrire la
logique des mises plus tard. On garde donc le No-Limit complet dans le moteur
(n'importe quel montant légal), et on simplifie **côté bots** avec une
abstraction de 6 actions (fold, check/call, ½ pot, pot, 2 pots, tapis).

## Structure du dépôt

```
DL-poker/
├── engine/            (a) RÈGLES — Python pur, aucune dépendance, ne décide jamais
│   ├── cards.py           cartes "As", "Td"…, paquet (mélange reproductible / truqué pour les tests)
│   ├── evaluator.py       évaluation des mains (meilleure main de 5 parmi 7)
│   ├── actions.py         Action, LegalActions, normalize_action, IllegalActionError
│   ├── pots.py            pot principal et side pots
│   ├── state.py           états internes complets (cartes de tout le monde)
│   ├── observation.py     vue MASQUÉE d'un siège : seule chose qui sort du moteur
│   ├── table.py           PokerTable : déroulement d'une main, validation stricte
│   └── hand_log.py        écriture des mains en JSONL
├── Bot/               (b) AGENTS — reçoivent une Observation, renvoient une Action
│   ├── base.py            classe abstraite Agent
│   ├── random_bot.py      RandomBot (baseline)
│   ├── ml_bot.py          MLBot (modèle scikit-learn/joblib, fallback aléatoire)
│   ├── abstraction.py     actions discrètes <-> actions No-Limit concrètes
│   ├── features.py        Observation -> vecteur numérique
│   ├── registry.py        "random", "ml"… -> classe de bot
│   └── runner.py          faire jouer un bot (avec filet de sécurité)
├── APP/               (c) INTERFACE WEB
│   ├── server.py          API FastAPI
│   ├── session.py         relie humain, bots et moteur (aucune règle ici)
│   └── static/            index.html, css/style.css, js/{api,layout,render,controls,main}.js
├── scripts/           simulate.py · build_dataset.py · train_mlp_example.py
├── tests/             pytest
├── docs/              ARCHITECTURE.md · ML_ROADMAP.md
├── data/              hands/ (logs JSONL, ignorés par git) · datasets/
├── models/            modèles entraînés (ignorés par git)
├── images/  son/      ressources
└── run.py             point d'entrée
```

La règle d'or : **les dépendances vont dans un seul sens** —
`APP → Bot → engine`. Le moteur n'importe rien d'autre ; les bots n'importent
que le moteur ; l'interface ne contient aucune règle ni aucune décision.
Détails dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Commandes utiles

```bash
pip install -r requirements-dev.txt
pytest                                                   # tous les tests

python scripts/simulate.py --bots random,random,random --hands 5000
python scripts/simulate.py --bots ml,random,random --hands 5000 --log   # + logs dans data/hands/

pip install -r requirements-ml.txt
python scripts/build_dataset.py "data/hands/*.jsonl" -o data/datasets/dataset.csv
python scripts/train_mlp_example.py data/datasets/dataset.csv
# -> models/mlp.joblib : les bots « ML » de l'interface l'utilisent automatiquement
```

## Ajouter un bot

```python
# Bot/mon_bot.py
from engine import Action
from Bot.base import Agent

class TightBot(Agent):
    kind = "tight"
    def act(self, obs):
        legal = obs.legal
        strong = obs.hole_cards[0][0] in "AKQ" and obs.hole_cards[1][0] in "AKQ"
        if strong and legal.can_raise:
            return Action(legal.raise_type, legal.min_raise_to * 2)  # normalisé si hors bornes
        return Action.check() if legal.can_check else Action.fold()
```

Puis une ligne dans `Bot/registry.py` : `"tight": TightBot`. C'est tout.

## Travailler à deux

Une branche par sujet (`feature/moteur-xxx`, `feature/ui-xxx`, `feature/bot-xxx`),
`pytest` avant chaque push, puis une Pull Request vers `main`. Le workflow
GitHub Actions (`.github/workflows/tests.yml`) relance les tests automatiquement.

## Limites connues de la V1

- une seule partie en mémoire côté serveur (usage local, un joueur) ;
- pas de minuteur de décision, pas de « straddle » ni d'ante ;
- l'évaluateur de mains privilégie la lisibilité à la vitesse (~1 300 mains/s
  en simulation) : à remplacer par un évaluateur à tables pour l'entraînement massif.

## Licence

MIT — voir [LICENSE](LICENSE).
