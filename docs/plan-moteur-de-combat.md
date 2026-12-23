# Plan : moteur de combat (étape 1)

**But :** un combat complet, de la préparation aux récompenses, jouable sans réseau ni affichage.

**Principes**
- `game-core` contient les règles et ne dépend d'aucune bibliothèque.
- `content` contient les valeurs (JSON), vérifiées au chargement.
- L'état d'un combat est un objet JSON : il peut être envoyé, sauvegardé et rejoué.
- Le hasard vient d'une graine stockée dans l'état. Même graine et mêmes actions : même combat.
- Le moteur ne mesure pas le temps. Le serveur appellera `startCombat` et `endTurn` à l'échéance.
- Une action refusée ne modifie jamais l'état.

**Tâches**
1. Grille : déplacements, distance, ligne de vue symétrique.
2. Contenu : règles, éléments, sorts, créatures, monstres, arènes.
3. Combat : préparation, tours, sorts, effets, départ, fin.
4. IA des monstres, soumise aux mêmes règles que les joueurs.
5. Personnage : PV conservés, baies, centre de soin, expérience.
6. Simulation d'équilibrage et démonstration en texte.

**Cas à surveiller, chacun couvert par un test**
- Mort par brûlure au début de son tour.
- Joueur qui part pendant son propre tour.
- Zone qui met K.-O. le lanceur et le dernier monstre.
- Neuvième joueur, ou arrivée après le début.
- Monstre bloqué par ses alliés.
