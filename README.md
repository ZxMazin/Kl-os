# Kléos — Deutsch B1 → C1

Web app (PWA) pour progresser en allemand du B1 au C1 : grammaire pure, vocabulaire en répétition espacée,
carnet d'erreurs, test hebdomadaire et suivi. Explications en français, exercices en allemand.
Fonctionne sur ordinateur et téléphone, s'installe comme une app et marche hors ligne.

## Lancer

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests + validation de tout le contenu JSON
npm run build      # version de production dans dist/ (à héberger sur n'importe quel serveur statique)
```

Pour l'installer sur le téléphone : ouvrir la version hébergée dans le navigateur → « Ajouter à l'écran d'accueil ».

## Ce que contient le MVP

- **Grammaire** (24 fiches, ~300 exercices) : modules Verbes, Cas/noms/adjectifs, Ordre des mots,
  Connecteurs & phrases complexes. Chaque fiche = règle (tableaux, exemples) + exercices par palier B1/B2/C1
  (le palier suivant s'ouvre à 80 %). Types : texte à trous, QCM, transformation, mots à remettre dans l'ordre,
  erreur à corriger, classement. Correction immédiate avec rappel de la règle.
- **Drills chronométrés** : présent, formes principales, terminaisons d'adjectifs, cas après préposition (générés à l'infini).
- **Vocabulaire** : ~210 cartes (analyse littéraire, vocabulaire soutenu des lectures, connecteurs, argumentation,
  verbes avec formes et rection, général), répétition espacée type Anki, exercices générés (article, pluriel, sens,
  traduction, contexte, formes) et séries ciblées (collocations, Wortbildung, synonymes, définitions).
  Ajout de **mots personnels** rangés en listes.
- **Carnet d'erreurs** : chaque erreur revient à 1, 3 puis 7 jours, jusqu'à 3 réussites de suite.
- **Test hebdomadaire** (20 questions) : le premier porte sur les points faibles des deux dernières évaluations,
  les suivants visent les fiches au score le plus bas. Niveau estimé B1/B2/C1.
- **Tableau de bord** : objectif quotidien en minutes, série de jours, scores par fiche et par thème, courbes.
- **Sauvegarde** : tout est stocké localement (IndexedDB) ; export/import JSON dans Réglages.

## Ajouter du contenu

Tout est en JSON dans `src/content/` :

| Fichier | Contenu |
|---|---|
| `grammar/<id>.json` | une fiche : `rule` (blocs `h`, `p`, `table`, `ex`, `tip`, `list`) + `exercises` |
| `vocab/<deck>.json` | cartes d'un paquet (`de`, `art`, `pl`, `pos`, `fr`, `ex`, `forms`, `rek`, `syn`, `ant`, `lvl`) |
| `vocab/decks.json`, `vocab/sets.json` | paquets et séries d'exercices de vocabulaire |
| `verbs.json` | verbes des drills (6 formes du présent, Präteritum, Partizip II, auxiliaire) |

Un nouveau fichier dans `grammar/` apparaît automatiquement. Lancer `npm test` après une modification :
le test vérifie que chaque exercice est bien formé et que sa réponse modèle est acceptée.

Formats d'exercices (voir `src/lib/types.ts`) :

```json
{"id":"x-01","type":"gap","level":"B1","q":"Er ___ (finden) das gut.","a":[["findet"]],"why":"…"}
{"id":"x-02","type":"mcq","level":"B1","q":"…","options":["A","B"],"a":1}
{"id":"x-03","type":"transform","level":"B2","task":"Mets au passif.","q":"…","a":["réponse modèle","variante"]}
{"id":"x-04","type":"order","level":"B1","words":["Am","Ende","hat","Odoaker","gesiegt"],"a":["autre ordre accepté"]}
{"id":"x-05","type":"error","level":"B1","q":"phrase fautive","a":["phrase corrigée"]}
{"id":"x-06","type":"classify","level":"B2","cats":["kausal","konsekutiv"],"items":[["denn","kausal"]]}
```

La correction ignore espaces et ponctuation finale, accepte `ss` pour `ß`, mais signale les erreurs de majuscule.
Pour les transformations libres, l'élève peut valider lui-même une formulation équivalente.

## Suite prévue

- **Atelier d'écriture** (phrases puis paragraphes, correction par un modèle de langage séparant grammaire,
  vocabulaire et contenu). La clé d'API ne doit jamais être dans le code du navigateur : il faudra une petite
  fonction serveur (proxy) qui lit la clé dans une variable d'environnement.
- Synchronisation entre appareils (aujourd'hui : export/import manuel).
