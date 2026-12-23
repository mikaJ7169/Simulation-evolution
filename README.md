# Æon — Simulation Évolution

Simulateur web autonome de populations humaines, des chasseurs-cueilleurs aux sociétés numériques. React, TypeScript, Vite et Canvas 2D ; aucun backend ni service externe.

## Ouvrir dans un navigateur sans installation

L’archive [`aeon-standalone.zip`](aeon-standalone.zip) est la méthode recommandée. Elle évite que GitHub affiche le code source comme un simple fichier texte.

1. Téléchargez `aeon-standalone.zip` depuis GitHub, sans utiliser le mode **Raw**.
2. Extrayez le contenu de l’archive.
3. Ouvrez **`AEON.html`** avec un navigateur récent, par double-clic ou avec **Ouvrir avec**.

L’application fonctionne ensuite hors ligne, sans Node.js, installation ou serveur. Les sauvegardes et chargements JSON restent locaux. Le fichier `standalone.html` est aussi fourni pour les utilisateurs avertis, mais l’archive ZIP est préférable.

Après toute modification des sources, régénérez les deux fichiers avec `npm run build:standalone`.

## Développement local

Prérequis : Node.js 22.12 ou supérieur.

```bash
npm install
npm run dev
```

Ouvrir l’adresse locale affichée par Vite, par défaut `http://127.0.0.1:5173`.

```bash
npm run typecheck          # vérification TypeScript stricte
npm test                   # tests Vitest
npm run build              # typage + build de production dans dist/
npm run build:standalone   # build + génération du HTML et du ZIP autonomes
npm run preview            # servir le build sur 127.0.0.1
```

## Architecture

- `src/simulation/` : moteur à pas fixe, générateur de monde, PRNG reproductible, index spatial, ressources, besoins, décisions, conflits, héritage, constructions et technologies.
- `src/render/` : rendu Canvas 2D, caméra, culling et niveau de détail adaptatif.
- `src/components/` : interface React, inspecteurs, édition des populations, graphiques SVG, journal et frise.
- `src/App.tsx` : boucle temporelle découplée du rendu, sauvegardes et coordination des panneaux.
- `scripts/build-standalone.mjs` : incorporation du JS classique et du CSS dans le HTML, validation de l’autonomie et génération du ZIP.
- `scripts/stored-zip.mjs` : création déterministe de l’archive sans dépendance externe.
- `tests/` : déterminisme, sauvegarde/chargement, naissances, morts, ressources, agressivité, mutations à chaud, progression et test de 1 500 agents.

Un tick représente un jour simulé ; une année compte 360 jours. La vitesse change seulement le nombre de ticks par seconde réelle. La graine, l’état complet et le PRNG sont inclus dans les sauvegardes JSON.

## Utilisation

- **Espace** : pause/reprise ; **flèche droite** : un jour.
- **Molette** : zoom ; **glisser** : déplacer la caméra ; **clic** : inspecter un agent, un territoire ou un bâtiment.
- Les traits sont modifiables par population ou par individu pendant la simulation.
- L’onglet **Monde** règle environnement, graine et ressources avant une nouvelle génération.
- **Sauver/Charger** télécharge ou restaure une partie JSON, sans stockage distant.

Les technologies nécessitent du savoir, du temps de recherche, une population minimale, des surplus, des matériaux et parfois des bâtiments actifs. Les crises prolongées peuvent au contraire faire perdre des acquis.

## Vérification effectuée

- 17 tests Vitest réussis.
- Typage strict et builds Vite standard et autonome réussis.
- Compatibilité du JavaScript incorporé avec un script classique validée par `node:vm`.
- Archive validée avec `unzip -t` et comparaison du fichier `AEON.html` extrait.
- Smoke test HTTP du build et de ses ressources statiques réussi.
- `npm audit` : aucune vulnérabilité connue au moment de la vérification.

## Limites connues

- Le modèle est une simplification ludique, pas un outil de reconstruction historique ou de prévision.
- À très forte densité, seuls 32 voisins sociaux sont évalués par décision pour borner le coût CPU ; le rendu simplifie les agents au-delà de 1 200.
- Les vitesses ×100 et ×200 dépendent des performances de l’appareil. Si le CPU ne suit pas, des dettes de temps réel sont abandonnées, sans changer les règles ni le résultat à tick identique.
- `standalone.html` et `aeon-standalone.zip` sont des artefacts générés : ils doivent être régénérés après chaque modification de l’application.
- Le format de sauvegarde JSON est en version 1 et le chargement est limité à 50 Mo dans l’interface.
- Un navigateur récent avec Canvas 2D, `ResizeObserver` et CSS `color-mix()` est requis.
