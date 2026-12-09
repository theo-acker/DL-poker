# V3 — l'interface

La V3 reprend **exactement** le moteur, les bots et l'API de la V2.1. Seule
l'interface change : la table dessinée en CSS est remplacée par une scène SVG
en perspective 3/4, avec deux robots animés et les mains du joueur.

## Ce qui a changé par rapport à la V2.1

| | V2.1 | V3 |
|---|---|---|
| Table | plan CSS incliné + calque plat | scène SVG, petit moteur 3D projeté |
| Joueurs | 2 à 5 bots | **table fixe : vous et deux robots** |
| Réglages | nombre de bots, type, vitesse (3 crans), skin de cartes | **vitesse (2 crans) et skin de cartes**, dans le menu |
| Cartes du joueur | toujours visibles sur la table | posées face cachée ; bouton « Voir mes cartes » |
| Jetons | non représentés | piles réelles manipulées par les mains |

Le moteur (`engine/`), les bots (`Bot/`), l'API (`APP/server.py`) et la session
(`APP/session.py`) sont ceux de la V2.1, à deux détails près : la table est
fixée à trois joueurs et les deux bots s'appellent Rouille et Chrome.

## Mise en page : tout tient dans la fenêtre

`body` est en `height:100vh; overflow:hidden`. L'en-tête et la barre d'action ont
une hauteur libre (`flex:none`) ; **la table est le seul élément élastique** :
le `<svg>` est en `flex:1; min-height:0` avec `preserveAspectRatio="xMidYMid meet"`,
donc il se réduit tout seul sur un écran bas au lieu de pousser la barre d'action
hors de l'écran. Vérifié sur 1280×720, 1366×768 et 1920×1080 : aucun scroll, et
le bouton d'action est toujours dans la fenêtre.

L'historique est un **petit cadre posé en bas à gauche**, par-dessus la marge
laissée libre par la table. Il se replie d'un clic sur son titre, et l'état est
mémorisé.

## Les thèmes de cartes

Les quatre skins de la V2.1 (Moderne, Classique, Bordeaux, Minimal) sont portés
en SVG dans `rig.js` (`CARD_THEMES`). Chaque carte créée s'inscrit dans un
registre ; `setCardTheme(nom)` change le thème et redessine **toutes** les cartes
d'un coup — board, cartes en main, posées, jetées au muck. Le choix est dans le
menu « Paramètres » et mémorisé dans le navigateur.

Pour ajouter un thème : copier un bloc de `CARD_THEMES`, lui donner un nom, et
ajouter l'option dans le `<select id="setup-cards">` de `index.html`.

## Les fichiers du front

```
APP/static/
  index.html      structure : en-tête, historique, scène SVG, barre d'action
  css/style.css   habillage de tout ce qui entoure la table
  js/
    api.js        appels HTTP (inchangé depuis la V2.1)
    rig.js        moteur 3D -> SVG : caméra, faces de boîte, capsules,
                  sphères, cartes, piles de jetons, mains
    robot.js      dessin du robot industriel + géométrie + table des poses
    actors.js     le joueur humain : deux mains posées sur la table
    table.js      la scène : table, jetons, board, étiquettes, file d'animations
    director.js   état du moteur -> animations (le seul endroit qui « traduit »)
    controls.js   barre d'action (reprise de la V2.1, plus le coup d'œil)
    panel.js      historique, résultat, statistiques
    main.js       boucle : état -> mise en scène -> attente -> coup suivant
```

## Comment le jeu et l'animation restent en phase

`main.js` ne lance jamais le coup suivant tant que la table bouge :

```js
const state = await request();
renderPanel(state, els);
controls.update(state, true);   // infos tout de suite, boutons verrouillés
director.apply(state);          // met les animations en file
await table.drain();            // attend que la file et les jetons soient au repos
controls.update(state);         // la main est rendue au joueur
```

`director.apply` compare l'état reçu au précédent et n'anime que ce qui a
changé : il parcourt les nouvelles entrées de `state.history` et met en file la
séquence correspondante (mise, check, couché, tapis), insère un changement de
rue quand `rec.street` change, et termine par un pas qui recale les jetons sur
les montants réels.

## Les jetons

Un jeton vaut **un vingtième du tapis de départ**, calculé à la première main :
chaque joueur commence donc avec 20 jetons visibles, répartis en quatre piles de
couleurs identiques pour tout le monde. Les jetons n'ont pas de valeur faciale :
miser 25 % de son tapis déplace un quart de ses jetons. Toute mise non nulle
montre au moins un jeton, et les montants exacts sont écrits sur la table.
Après chaque action, `syncChips` réaligne les piles sur les tapis réels envoyés
par le moteur : l'animation ne peut pas dériver.

## Les animations branchées

| Événement du moteur | Ce qu'on voit |
|---|---|
| nouvelle main | les robots prennent leurs cartes, les regardent, les posent |
| blinde | les jetons glissent du tas vers la zone de mise, sans geste |
| `check` | le robot cogne deux fois la table du doigt, avec une onde |
| `bet` / `raise` / `call` | la main va chercher les jetons et les pose sur la mise |
| `all_in` | regroupement des piles, poussée, puis glissement vers le pot |
| `fold` | les cartes sont jetées devant soi et y restent jusqu'à la fin de la main |
| changement de rue | les mises rejoignent le pot, le board s'ouvre carte par carte |
| tour d'un bot | il met son menton dans sa main |
| fin de main | abattage, puis le pot glisse vers le gagnant |

Tout ce qui est posé sur le feutre (jetons, cartes à plat, mises, pot, board)
vit dans un seul calque **retrié par profondeur à chaque image** : un objet plus
proche de la caméra passe devant un objet plus loin.

Le détail complet des poses, des durées et du repère 3D est dans le document
`DL-poker_animations_V2.2.md`, hors dépôt, qui a servi de cahier des charges.

## Lancer

```bash
cd V3
pip install -r requirements.txt
python run.py          # puis http://127.0.0.1:8000
python -m pytest -q    # 34 tests
```

## Ce qui reste à faire

- Réactions de fin de main (le robot triste s'affaisse, le confiant se redresse).
- Adaptation à plus de trois joueurs : seuls trois secteurs sont dessinés.
- Sons (les dossiers `son/` sont vides).
- Le visage du robot triste est peu lisible quand sa tête est très inclinée.
