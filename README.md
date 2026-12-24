# MMOFUS

**Jouer : <https://mmofus.onrender.com>** (rien à installer)

MMORPG tactique en 2D : on incarne une créature dans un monde corrompu que les humains ont fui.

## Mettre le jeu en ligne

[![Mettre en ligne sur Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/lewislalande/MMOFUS)

Le fichier `render.yaml` contient tous les réglages, avec l'offre gratuite. Une fois en ligne, il suffit d'ouvrir l'adresse dans un navigateur : personne n'a rien à installer. Chaque envoi sur `main` met le jeu à jour.

## Lancer le jeu sur son ordinateur

Il faut [Node.js](https://nodejs.org) 22.18 ou plus récent.

- **Windows :** double-clique sur `jouer.bat`.
- **Mac ou Linux :** lance `./jouer.sh`.
- **À la main :** `npm install`, puis `npm start`.

Ouvre ensuite <http://localhost:2567>. Les personnes sur le même réseau utilisent l'adresse affichée dans la fenêtre du serveur. Le jeu s'arrête quand cette fenêtre est fermée.

Déplacement : ZQSD, flèches, ou clic maintenu. Sur téléphone, garde le doigt appuyé.

## Où en est le jeu

| Étape | État |
| --- | --- |
| Moteur de combat | Fait |
| Combat solo dans le navigateur | Fait, page « S'entraîner » |
| Monde partagé : village, terres corrompues, monstres visibles | Fait |
| Lancer et rejoindre un combat depuis le monde, jusqu'à 8 joueurs | Fait |
| Groupes de joueurs, avec entrée automatique en combat | Fait |
| Comptes avec mot de passe, sauvegarde dans Supabase | Fait |
| Le sage Ormeau, première quête qui sert de tutoriel, points et sorts à apprendre | Fait |
| Pièces, marchande de potions, sac | Fait |
| Forêt corrompue : centre de soin, capsules de voyage, quatre espèces, gardien | Fait |
| Lac sans reflet : trois espèces, un voleur à retrouver en suivant ses traces | Fait |
| Bracelet de pouvoir à six gemmes | Fait |
| Monts fendus : trois espèces, Taupinacle, minerais et table de sertissage (gemmes +2) | Fait |
| Terres de cendre : trois espèces, la grotte du Magmastodonte, la statue et huit talents | Fait |
| Quatre créatures jouables, avec 5 sorts propres à chacune | Fait |
| Intérieurs de tous les bâtiments : soin au bassin, points à l'autel, potions au comptoir | Fait, décors provisoires |
| Enchaînements : un sort met la cible en feu, la trempe, la ralentit ou la bloque, un autre en profite | Fait |
| Donjon « La Couveuse » : quatre salles et un gardien, seul ou en groupe, plus de monstres dès le 5e joueur | Fait |
| Essai à part : combat rapide, 6 PA par tour, chacun son tour ou tous en même temps (`/essai.html`, règles dans `packages/game-core/src/essai.ts`) | Prototype, 1 à 4 joueurs en ligne avec un code |
| Évolutions, combats entre joueurs volontaires, dessins définitifs | À faire |

## Sauvegarde

Les personnages sont enregistrés dans Supabase si le serveur a ces deux variables d'environnement :

- `SUPABASE_URL` : adresse du projet
- `SUPABASE_SECRET_KEY` : clé secrète (`sb_secret_…`). Elle donne tous les droits : ne la mets jamais dans le code, sur GitHub ou dans une discussion

La table se crée avec `supabase/mmofus_accounts.sql`. Sans ces variables, les personnages sont perdus à l'arrêt du serveur, et le jeu prévient les joueurs. Les mots de passe sont hachés avec scrypt.

## Modifier le jeu sans toucher au code

Tout est dans `packages/content/data` :

- `world.json` : carte, bâtiments et groupes de monstres. `.` herbe, `:` chemin, `,` terre corrompue, `;` route, `T` arbre, `x` arbre mort, `r` ruine, `o` gravats, `~` acide. Forêt : `f` sol, `P` sapin, `s` souche, `#` rocher, `c` grotte. Lac : `l` sol, `a` sable, `w` eau, `W` saule, `e` roseaux, `V` brume. Montagne : `m` pierre, `n` neige, `M` falaise, `F` sapin, `S` sapin enneigé. Volcan : `h` cendre, `L` lave, `B` basalte, `K` arbre brûlé. `tracks` : traces de pas, de point en point
- `interiors.json` : même chose pour l'intérieur des bâtiments, reliés par `interior` dans `world.json`. Sols : `_` plancher, `=` dalle, `y` tapis, `z` plaque. Obstacles : `H` et `Z` murs, `q` étagère, `t` table, `v` lit, `j` plante, `d` débris, `Y` pilier, `u` œufs, `X` cuve. `gates` : passages ouverts quand un groupe est vaincu. `private` : une copie du lieu par joueur ou par groupe. `scale` : plus de monstres à partir du 5e joueur
- `rules.json` : PA, PM, durée des tours, brûlure, expérience, baies
- `spells.json` : `perTurn` limite le nombre de lancers par tour (1 pour presque toutes les attaques), `windup` annonce l'attaque un tour avant, `combo` décrit l'enchaînement (`on` : l'état demandé, puis `damage` en %, `push` en cases, `lifesteal`), `sight: false` ignore la ligne de vue
- `creatures.json`, `monsters.json`, `elements.json`
- `gems.json` : gemmes et points de caractéristique qu'elles donnent
- `ores.json` : minerais, et `next` dans `gems.json` pour le coût des améliorations
- `talents.json` : deux talents par élément
- `quests.json` : quêtes, dialogues et récompenses
- `encounters.json` : composition et difficulté des groupes
- `arenas.json` : `.` sol, `#` rocher, `o` trou, `P` départ joueur, `M` départ monstre

Une erreur dans ces fichiers est signalée au démarrage. Les dessins sont dans `apps/client/src/sprites.ts` et `world-art.ts`.

## Développer

```
npm run dev:serveur    # serveur, relancé à chaque changement
npm run dev            # page du jeu, dans un second terminal
npm test               # tests des règles, de la carte et du serveur
npm run typecheck
npm run equilibrage    # simule des centaines de combats
npm run build:demo     # combat solo en une seule page HTML
```

- `packages/game-core` : règles du combat et des déplacements, sans réseau ni affichage
- `packages/content` : valeurs du jeu et leur vérification
- `packages/protocol` : messages entre le navigateur et le serveur
- `apps/server` : serveur Colyseus. Il décide de tout ; le navigateur n'envoie que des intentions
- `apps/client` : affichage Phaser et interface
