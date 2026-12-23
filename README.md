# MMORPG tactique : combat jouable (étapes 1 et 2)

Il faut Node.js 22.18 ou plus récent. Dans ce dossier :

```
npm install
npm run dev            # lance le jeu dans le navigateur
npm run build          # crée apps/client/dist/index.html, une page autonome
npm test               # vérifie les règles
npm run demo           # raconte un combat en texte
npm run demo -- 12     # un autre combat (graine 12)
npm run equilibrage    # simule 500 combats par situation
```

## Modifier le jeu sans toucher au code

Tout est dans `packages/content/data` :

- `rules.json` : PA, PM, durée des tours, brûlure, expérience, baies
- `spells.json` : sorts
- `creatures.json` et `monsters.json` : statistiques
- `elements.json` : forces et faiblesses
- `encounters.json` : groupes de monstres et difficulté
- `arenas.json` : `.` sol, `#` rocher, `o` trou, `P` départ joueur, `M` départ monstre

Une erreur dans ces fichiers est signalée au démarrage.

## Organisation

- `packages/game-core` : règles, sans réseau ni affichage
- `apps/client` : affichage (Phaser) et interface
- `packages/content` : valeurs du jeu et leur vérification
- `tools` : démonstration et simulation d'équilibrage
- `docs` : plan de cette étape

Les dessins provisoires sont dans `apps/client/src/sprites.ts`.

Le monde partagé, le multijoueur et la sauvegarde sur serveur arrivent aux étapes suivantes.
