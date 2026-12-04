# Kléos — Allemand, anglais, français

Application web (PWA) pour progresser au gymnase en **trois langues** : **allemand** (B1 → C1, parcours A1 → C2),
**anglais** et **français**. La page d'accueil permet de choisir la langue ; chaque interface a sa couleur
(bleu, framboise, vert), son parcours, son vocabulaire, son carnet d'erreurs et son test de la semaine, mais
toutes partagent le même moteur. Fonctionne sur ordinateur et téléphone, s'installe comme une application et
marche hors ligne.

- **Allemand** : explications en français, exercices en allemand ; grammaire ~50 %, vocabulaire 30 %, écriture 20 % ;
  points faibles prioritaires (connecteurs, HS-HS/HS-NS, Nomengruppe ↔ Nebensatz, Konsekutivsatz…) ; oral et jeux.
- **Anglais** : grammaire B1 → C1, vocabulaire d'analyse et des œuvres, *The Giver*, *1984*, *Born a Crime*,
  *Sherlock Holmes* ; une grande partie **écriture créative** (scènes manquantes, fins alternatives, point de vue,
  enquêtes, propagande et Newspeak, mémoires, essais, jeux de rôle).
- **Français** : figures de style, méthodes de la **dissertation** et du **commentaire composé** pas à pas, analyse
  littéraire (registres, focalisation, versification, théâtre classique, mouvements), langue (accords, subjonctif,
  concordance, propositions, ponctuation, connecteurs) ; *Phèdre*, *Ourika*, *Les Fleurs du mal*, *L'Étranger*,
  *Réparer les vivants*, *Deux secondes d'air qui brûle* ; thèmes transversaux pour la dissertation.

---

## Mettre le site en ligne sur Hostinger

La **racine de ce dépôt est directement le site compilé** (`index.html`, `assets/`, `sw.js`…) plus l'API PHP (`api/`).
Il n'y a **aucune étape de compilation à faire sur Hostinger**.

### Option A — Déploiement Git (recommandé)
1. hPanel → **Sites web → Gérer → Avancé → Git**.
2. Dépôt : ce dépôt GitHub. **Branche : celle qui contient la dernière version** (actuellement `claude/hopeful-johnson-7137jr`,
   ou `main` après fusion). Répertoire d'installation : laisser vide (= `public_html`).
3. Cliquer **Déployer**. Active le **déploiement automatique** (webhook) pour que chaque push mette le site à jour.

### Option B — Envoi manuel
Envoyer dans `public_html` : `index.html`, `sw.js`, `manifest.webmanifest`, `icon*`, `assets/`, `api/` et `.htaccess`
(par le Gestionnaire de fichiers ou FTP).

### Puis, une seule fois
1. **SSL** : hPanel → Sécurité → SSL → activer le certificat gratuit. (HTTPS est obligatoire pour le micro,
   les notifications et l'installation de l'app. Le `.htaccess` redirige automatiquement vers HTTPS.)
2. **PHP 8.1 ou plus** : hPanel → Avancé → Configuration PHP.
3. **Base de données** — deux possibilités :
   - **Rien à faire** : sans configuration, l'API crée une base SQLite dans `api/data/` (protégée par `.htaccess`).
     Pratique pour démarrer.
   - **MySQL (conseillé pour durer)** : hPanel → Bases de données → MySQL → créer une base et un utilisateur, puis
     copier `api/config.sample.php` en `api/config.php` (Gestionnaire de fichiers) et y mettre les identifiants.
     `config.php` n'est jamais dans Git et n'est jamais servi au navigateur. Les tables se créent toutes seules.
4. Ouvrir le site et **créer le premier compte : il devient automatiquement administrateur** (menu « Admin »).

### Domaine kléos.org
Le domaine contient un accent : sa forme technique est **`xn--klos-cpa.org`** (même site). Les navigateurs
affichent `kléos.org` ; l'API convertit automatiquement les adresses e-mail et `site_url` écrits avec l'accent.
Conseil : si possible, réserve aussi `kleos.org` (sans accent) et redirige-le, car beaucoup le taperont sans « é ».

### E-mails : vérification des comptes et mot de passe oublié
1. hPanel → **E-mails** → crée une boîte, par exemple `noreply@kléos.org` (alias technique : `noreply@xn--klos-cpa.org`).
2. Dans `api/config.php`, remplis la section `mail` (voir `config.sample.php`) :
   `driver => 'smtp'`, `smtp_host => 'smtp.hostinger.com'`, `smtp_port => 465`, `smtp_secure => 'ssl'`,
   `smtp_user` / `from` = l'adresse de la boîte, `smtp_pass` = son mot de passe.
3. Vérifie : `https://ton-site/api/index.php?r=health` doit afficher `"emailVerification":true`.

Dès que l'envoi est configuré : l'e-mail devient obligatoire à l'inscription, un code à 6 chiffres (et un lien)
est envoyé pour activer le compte, et « Mot de passe oublié ? » apparaît sur l'écran de connexion.
Les comptes créés avant restent actifs. L'admin peut valider une adresse à la main.
Si les e-mails n'arrivent pas : **Admin → Test des e-mails** affiche la conversation avec le serveur mail
(sans mot de passe) et l'erreur exacte. Les administrateurs ne sont jamais bloqués par la vérification.
Tant que `driver` vaut `'none'`, rien ne change (pas de vérification).

Dans `api/config.php`, tu peux aussi fermer les inscriptions (`open_registration => false`) ou exiger un
**code d'invitation** pour ta classe (`invite_code => 'gymnase-4B'`).

---

## Fonctionnalités

| | |
|---|---|
| **Parcours** | 6 sections (A1, A2, B1, B2, C1, C2), 88 leçons en chemin, déverrouillage progressif, contrôle de fin de niveau, bouton « Sauter ici » (test d'accès à 80 %). Les erreurs reviennent en fin de leçon. |
| **Niveau A1 → C2** | Échelle CECR visible partout ; un niveau est validé quand toutes ses leçons sont réussies. |
| **XP, série, quêtes** | XP pour chaque réponse, leçon, jeu et exercice oral ; série de jours (objectif quotidien) ; 3 quêtes du jour. |
| **Grammaire** | 30 fiches (règle + exercices A1 → C2), 6 types d'exercices, correction immédiate qui rappelle la règle, paliers à 80 %, drills chronométrés. |
| **Vocabulaire** | ~270 cartes (dont Bahnwärter Thiel et vocabulaire de base), répétition espacée, exercices générés, mots personnels en listes. |
| **Oral** | 8 leçons de prononciation pour francophones (ü/ö, ich/ach-Laut, r, st/sp, finales…) : écoute du modèle (normal/lent), reconnaissance vocale mot à mot, enregistrement pour se réécouter. 7 discussions guidées (A1 → C2) avec analyse de la réponse et réponse modèle. |
| **Jeux** | Artikel-Blitz, Memory, Konnektor-Sprint, Buchstabensalat, Satzbau-Turbo. |
| **Lectures** | Bahnwärter Thiel : repères, résumés des 3 chapitres, personnages, motifs, naturalisme, phrases d'analyse, quiz, discussion orale. |
| **Présentation** | Page d'accueil publique (fonctionnalités, fonctionnement, FAQ, données) avant la connexion, aussi accessible via « À propos ». |
| **Comptes** | Connexion obligatoire (pas de mode invité). Inscription / connexion, vérification de l'e-mail par code, mot de passe oublié, profil et avatar, synchronisation automatique entre appareils. |
| **Classement** | Ligue de la semaine (remise à zéro le lundi) et classement général. |
| **Admin** | Statistiques, liste des élèves (niveau, XP, série, dernière activité), rôles, désactivation, nouveau mot de passe, suppression, annonces. |
| **Notifications** | Centre de notifications (objectif, cartes, erreurs, test, niveau validé, dépassement au classement, annonces) et rappel quotidien du navigateur. |
| **App de bureau** | Installable depuis Chrome/Edge (bouton Installer), Safari (Ajouter au Dock) et sur téléphone. Fonctionne hors ligne. |
| **Trois langues** | Page de choix des langues (série, XP, leçons et révisions de chacune), bouton de langue en haut de l'écran. Une base locale par langue ; l'export / la synchronisation regroupent les trois. |
| **Écrire** | Sujets de dissertation, commentaire, étapes de méthode, essais et écriture créative ; brouillon enregistré, compteur de mots, grille de critères, réponse modèle ; textes conservés dans « Mes textes ». |
| **Correction par IA** | Optionnelle : note, points forts et remarques séparées en **langue / contenu / méthode**, chacune reliée à la fiche de cours correspondante, et version corrigée. Modèle économique par défaut ; 20 corrections par élève et par jour (réglable). |
| **Discuter avec l'IA** | Conversation dans la langue travaillée (au micro ou au clavier) : l'IA joue un rôle (camarade, examinateur d'oral, personnage d'une œuvre — O'Brien, Holmes, the Giver…), répond, relance ; corrections après chaque réponse en option ; bilan langue / contenu / communication à la fin, erreurs ajoutées au carnet. Scénarios dans `discussions.json` de chaque langue. Toujours avec le modèle économique (Haiku). |
| **Méthodes d'apprentissage** | *Prétest « Devine d'abord »* : 2 questions sans note avant la théorie d'une nouvelle règle (désactivable dans les réglages). *Rappels espacés et entrelacés* : chaque leçon de grammaire mélange des questions de fiches déjà vues, de préférence anciennes ou mal réussies ; s'il n'y a rien à rappeler, des questions « Défi » du palier suivant, hors note. *Révision entrelacée* du carnet d'erreurs (jamais deux fois la même fiche de suite). *Auto-évaluation* : l'élève prédit son score avant le test de la semaine, puis compare. |
| **Œuvres** | Fiche par livre : repères, résumé, personnages, thèmes, contexte, citations clés courtes, extraits (domaine public seulement), quiz, vocabulaire, sujets d'écriture, liens entre œuvres, et « Mes extraits » pour coller ses propres passages. |

Limites connues : l'oral et les jeux n'existent qu'en allemand ; la reconnaissance vocale fonctionne dans Chrome, Edge et Safari (pas Firefox) ; les rappels
arrivent quand l'app est ouverte ou installée (Chrome/Edge peuvent aussi les afficher en arrière-plan) — de vraies
notifications « push » serveur demanderaient un service supplémentaire.

---

## Développer

```bash
npm install
npm run api      # API PHP locale (SQLite) sur http://127.0.0.1:8000
npm run dev      # app sur http://localhost:5173 (l'API est relayée)
npm test         # tests du contenu, de la logique et de l'API PHP
npm run build    # recompile le site à la racine du dépôt — à committer avant de pousser
```

Le code source est dans `app/` (React + TypeScript + Vite), l'API dans `api/` (PHP 8.1+, PDO MySQL/SQLite).

### Correction rapide (gratuite, sans IA)
Toujours disponible, même hors ligne (`app/src/lib/minicorrect.ts`) : des règles écrites pour chaque langue
repèrent les erreurs fréquentes (participe/infinitif, « si + conditionnel », « dont », registre familier ;
*he don't*, *since three years*, *didn't went* ; verbe à la fin après *weil/dass*, parfait avec *sein*,
virgules, majuscules des noms…), puis la structure est vérifiée selon le type de devoir (paragraphes,
problématique, annonce du plan, conclusion, citations, procédés nommés, connecteurs, répétitions, longueur).
La note est indicative et ne suffit pas seule à valider une leçon. En option, l'élève peut ajouter la
vérification d'orthographe de **LanguageTool** (service public gratuit, le texte lui est envoyé).
Pour ajouter une règle : une ligne dans `RULES` (motif, correction, explication, fiche).

### Correction des textes par IA (optionnelle)
La clé de l'API Anthropic n'est **jamais dans le code** ni dans Git. Deux façons de la fournir au serveur :
- variable d'environnement **`ANTHROPIC_API_KEY`** (si l'hébergeur le permet) ;
- sinon dans `api/config.php` (hors Git, jamais servi) : `'ai' => ['api_key' => 'sk-ant-…']`.

Sans clé, le bouton de correction est simplement masqué.

**Si l'IA affiche une erreur** : **Admin → Test de l'IA** envoie une toute petite demande à l'API et affiche la
réponse ou la cause exacte (clé refusée, plus de crédit sur le compte Anthropic, modèle inaccessible, surcharge…),
sans jamais montrer la clé. Les erreurs sont aussi enregistrées dans `api/data/ai-errors.log` (jamais servi au
navigateur), car Hostinger n'enregistre pas les erreurs PHP par défaut. Les élèves voient un message clair ; les
administrateurs voient en plus le détail technique. En cas de surcharge passagère, l'appel est relancé tout seul.

**Langue des textes.** Un texte écrit dans une autre langue que celle de la section (par exemple de l'allemand dans
la section Anglais ou Français) est refusé, dans l'app comme par l'API : écriture, discussion avec l'IA, extraits
et notes de lecture (en allemand, les notes d'analyse peuvent être en français). La détection compte les mots
très fréquents de chaque langue (`api/langwords.json`) ; les textes très courts et les citations ne sont pas bloqués.

**Coût.** Le modèle se choisit dans `config.php` avec `'model'` :

| Réglage | Modèle | Coût par correction (ordre de grandeur) |
|---|---|---|
| `economique` (défaut) | Claude Haiku | bien moins d'un centime |
| `equilibre` | Claude Sonnet | environ 5 centimes |
| `premium` | Claude Opus | environ 10 centimes |

La **discussion avec l'IA** utilise toujours le modèle économique (Haiku : une discussion entière coûte moins
d'un centime), quel que soit `'model'` ; `'chat_model'` permet de changer ce choix et `'chat_daily_limit'` limite le
nombre de messages par élève et par jour (150 par défaut).

`'daily_limit'` fixe le nombre de corrections par élève et par jour (20 par défaut). Fixe aussi un plafond de
dépenses mensuel dans la console Anthropic (*Limits*). Avec Sonnet et Opus, les appels utilisent le repli
automatique côté serveur (`fallbacks: 'default'`) : si le modèle refuse ou est indisponible, la requête passe sur un
modèle de secours au lieu d'échouer (Haiku ne propose pas ce repli).

### Ajouter du contenu
Tout est en JSON dans `app/src/content/` : l'allemand à la racine, l'anglais dans `english/`, le français dans
`francais/` (même structure : `modules.json`, `grammar/`, `vocab/`, `books/`, `writing.json`, `curriculum.json`).

| Fichier | Contenu |
|---|---|
| `curriculum.json` | le parcours : sections → unités → leçons (`grammar`, `vocab`, `set`, `drill`, `game`, `speak`, `discuss`, `book`, `bookquiz`, `checkpoint`) |
| `grammar/<id>.json` | une fiche : `rule` (blocs `h`, `p`, `table`, `ex`, `tip`, `list`) + `exercises` (niveaux A1 → C2) |
| `vocab/<deck>.json`, `vocab/decks.json`, `vocab/sets.json` | cartes, paquets et séries d'exercices |
| `speech.json` | leçons de prononciation et scénarios de discussion |
| `books/<id>.json` | fiches de lecture |
| `verbs.json` | verbes des drills |
| `discussions.json` | scénarios de discussion avec l'IA : `role` (rôle joué par l'IA), `goal`, `opening` (première réplique), `level`, `book`, `fiches` |
| `writing.json` | sujets d'écriture (`kind` : `creative`, `essay`, `dissertation`, `commentaire`, `step`…), critères, conseils, modèle |

`npm test` vérifie que chaque exercice est bien formé, que sa réponse modèle est acceptée et que chaque leçon du
parcours pointe vers un contenu existant.
