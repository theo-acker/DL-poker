# Architecture

## Trois couches, une seule direction

```
 navigateur (HTML/CSS/JS)                         scripts/simulate.py
        │  HTTP JSON                                       │
        ▼                                                  ▼
 APP/server.py ──► APP/session.py ──► Bot/runner.py ──► Bot/<agents>
                          │                  │
                          ▼                  ▼
                    engine/PokerTable  ◄─────┘   (Observation -> Action)
```

| Couche | Responsabilité | Interdit |
|---|---|---|
| `engine/` | règles, état, légalité, pots, showdown, masquage | choisir une action, connaître les bots ou le web |
| `Bot/` | transformer une `Observation` en `Action` | lire l'état complet, modifier la table |
| `APP/` | router les actions, afficher l'état | toute règle de poker, toute décision |

Le moteur est **passif** : il attend qu'on lui envoie l'action du joueur qui a
la parole (`to_act`). La même table sert donc au web (une action à la fois,
au rythme du navigateur) et aux simulations (boucle serrée sans affichage).

## Contrat de données

### Action (entrée du moteur)

```python
Action(type: ActionType, amount: int = 0)
# ActionType : fold | check | call | bet | raise
# amount = montant TOTAL misé sur la rue après l'action ("raise TO"), seulement pour bet/raise
```

Le tapis n'est pas un type : c'est un `call`/`bet`/`raise` dont le montant égale
le tapis ; l'historique le marque `all_in: true`.

### LegalActions (calculé par le moteur, une seule source de vérité)

```python
can_fold, can_check, can_call: bool
call_amount: int          # à ajouter pour suivre (< mise adverse si tapis court)
can_raise: bool           # faux si : pas assez de jetons, adversaires tous à tapis,
                          #           ou relance incomplète qui ne rouvre pas les enchères
raise_type: "bet" | "raise" | None
min_raise_to, max_raise_to: int
current_bet, player_street_bet: int
```

L'interface s'en sert pour griser les boutons et borner le slider ; les bots
pour masquer leurs sorties. Personne ne recalcule les règles.

### Protection contre les actions illégales (3 niveaux)

1. **UI** : seuls les boutons autorisés sont actifs, le montant est borné.
2. **`normalize_action`** : corrige les écarts bénins (montant > tapis → tapis,
   montant < minimum → minimum, `call` sans rien à suivre → `check`,
   `bet`/`raise` inversés) et **rejette** les impossibles (`check` face à une mise,
   relance non autorisée).
3. **`PokerTable.apply_action`** : validation stricte, lève `IllegalActionError`
   (HTTP 400 avec un message lisible côté web). Pour un bot, `Bot/runner.py`
   remplace une action illégale par check/fold et journalise l'erreur.

### Observation (sortie du moteur vers bots et UI)

```python
hand_id, seat, street                 # "preflop" | "flop" | "turn" | "river" | "showdown"
hole_cards                            # MES cartes uniquement
board, pot_total, pots[]              # pots = principal + side pots déjà ramassés
current_bet, to_call, small_blind, big_blind, button, to_act
players[]: seat, name, kind, stack, street_bet, total_bet,
           folded, all_in, in_hand, is_button,
           cards                      # None, sauf mes cartes ou cartes montrées au showdown
legal: LegalActions | None            # seulement si c'est à moi de parler
history[]: street, seat, kind, amount, to, all_in
```

Le paquet et les cartes adverses n'existent pas dans cet objet : un bot ne peut
pas tricher, et un modèle voit en production exactement ce qu'il a vu à
l'entraînement.

La vue web (`GET /api/state`) = `Observation` du siège humain +
`waiting_for` (`human` | `bot` | `next_hand`), `result`, `stats`.

## Points de règles délicats (couverts par les tests)

- **Heads-up** : le bouton est petite blinde, parle en premier preflop et en dernier ensuite.
- **Option de la grosse blinde** quand tout le monde a limpé.
- **Relance minimale** = taille de la dernière relance complète (au moins une grosse blinde).
- **Tapis incomplet** : un tapis inférieur à une relance complète ne rouvre pas
  les enchères pour les joueurs ayant déjà parlé (`acted_full_level`).
- **Mise non suivie** rendue en fin de rue (avant le calcul des pots).
- **Side pots** par niveaux de contribution ; jetons impairs donnés à partir de la gauche du bouton.
- **Board déroulé** automatiquement quand moins de deux joueurs peuvent encore miser.

## Mise en scène 3/4 de l'interface

Le piège classique est d'incliner toute la table en CSS 3D : les cartes, les
montants et les noms deviennent flous ou déformés. Ici, **seul le plateau est
incliné** et tout le reste est posé dessus dans un calque plat :

1. `.table-3d` porte `perspective: 1400px` ; le rail ovale (`border-radius: 50%`)
   subit `rotateX(38deg)` → le fond de la table s'éloigne et se rétrécit.
   Deux `box-shadow` décalés vers le bas dessinent l'épaisseur du rebord avant
   et l'ombre au sol.
2. `.overlay` est un calque **non transformé** de mêmes dimensions. Les sièges,
   mises, cartes et pot y sont placés en pourcentages (`js/layout.js`) le long
   de l'ellipse projetée : le texte reste net.
3. Indice de profondeur discret : les sièges du fond sont réduits
   (`scale` de 0,86 au fond à 1 au premier plan).
4. Disposition : l'humain toujours en bas au centre (cartes plus grandes),
   les bots sur l'arc gauche → haut → droite (sens de parole), le board et le
   pot au centre du tapis, les contrôles en bas à droite, l'historique en bas à gauche.

Choix visuels : fond anthracite neutre, tapis vert mat désaturé, une seule
couleur d'accent (or doux) réservée au joueur qui doit parler et à l'action
principale ; jeu de cartes **4 couleurs** (♦ bleu, ♣ vert) pour la lisibilité ;
chiffres en `tabular-nums` ; animations limitées à l'apparition des cartes.
