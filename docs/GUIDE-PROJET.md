# GUIDE DU PROJET — WebRTC Call (à lire en premier)

> **Règle :** ce guide doit être **mis à jour après chaque modification** (section 9 « Journal »).
> Objectif : le prochain agent n'a pas à relire tous les fichiers. Détails historiques : `docs/ETAT-ET-SUITE.md`.
> Dernière mise à jour : **30 novembre 2026** (V35.0 : journal du chat, OBS, fond vert, raccourcis globaux, téléphone).

## 1. En deux phrases
Application d'appel **P2P WebRTC** (audio, vidéo, partages d'écran multiples, chat, murmures) avec **avatars réactifs** (images qui changent selon la parole / micro coupé / sourd), source **OBS**, caméra optionnelle et **mode éco**. Les limiteurs réseau/CPU ont été supprimés. Serveur Node (Express + Socket.io) **uniquement pour la signalisation**, le média passe en P2P. Site PC uniquement (mobile ignoré volontairement).

## 2. Démarrage rapide
- `npm install` puis `npm start` → http://localhost:3000 ; `npm test` ; `npm run verify` (serveur lancé).
- Pas de commit/push sans accord de l'utilisateur ; ne jamais écraser `client.js`, `style.css`, `index.html` par une ancienne version (`AGENTS.md`).
- Dossier de travail V35.0 : **`C:\Users\Nobu\Downloads\WBRTCUPDATE\Webrtc V34.14 - ODS`**. Il n'est pas un dépôt Git (pas de branche, pas de commit). L'ancien dossier `...\Webrtc V34.14` reste la V34.14.
- Environnement de l'agent : les dépendances sont installées (`npm install`). `npm test` lance les 43 suites, y compris `room-reconnect` (express/socket.io et `ws`). Si `node_modules` manque, relancer `npm install`.

## 3. Carte des fichiers
| Fichier | Rôle |
|---|---|
| `server.js` | Express + Socket.io : salles, `signal`, `broadcast`, chat, murmures, renommage de pair, état de l'overlay OBS, `/api/version`, en-têtes anti-cache |
| `public/index.html` | Toute l'interface de l'appel (accueil, salle, réglages, panneaux) |
| `public/client.js` (~9000 l.) | **Cœur** : WebRTC, partages, tuiles, voix, caméra, mode éco, avatars côté appel, réglages, presets d'avatar |
| `public/style.css` | Styles de l'appel (contient aussi une copie des animations d'avatar) |
| `public/avatar-anim.js` / `.css` | Réglages d'animation d'avatar (`normalize`, `apply`, `pickImage`), partagés appel + OBS + fenêtre presets |
| `public/avatar-store.js` | Stockage des presets (IndexedDB + OPFS), génération du proxy 1000×1000 |
| `public/avatar-anim-compress.js` | Compression des WebP/GIF animés |
| `public/avatar-bg.js` | Détourage de fond uni |
| `public/avatar-shortcuts.js` | Raccourcis clavier par preset |
| `public/avatar-temp.js` | Raccourci d'avatar temporaire (durée, mode toujours / parole / silence), clé `webrtc-call-avatar-temp-shortcuts-v1` |
| `public/avatar-presets.html/.js/.css` | **Fenêtre « Paramètre Reactive image »** (voir section 5) |
| `public/overlay.html/.js/.css` | Source navigateur OBS |
| `public/profile-sync.js` | Synchronisation des réglages vers un fichier de profil |
| `legacy/` | Anciens affichages conservés (hors `public/`, non servis), chacun avec un `LISEZ-MOI` |
| `tests/` | Tests sans dépendance (`npm test`) |
| `launcher/Launcher.ps1`, `Lancer WebRTC.vbs` | Lanceur Windows unique : choix (TURN, arrière-plan, accès), options avancées, serveur, tunnel |

## 4. Clés de stockage et messages à connaître
- `localStorage` : `webrtc-call-avatar-active-preset-v1` (id du preset actif), `webrtc-call-avatar-preferences-v1` (animer / griser).
- Presets : IndexedDB via `AvatarStore` ; champs d'un preset : `id, name, idle, talking, mutedImage, deafenedImage, anim, shortcut, originals, createdAt`.
- **BroadcastChannel `webrtc-call-avatar-presets`** entre l'appel et la fenêtre des presets :
  - `presets-changed` (de la fenêtre ou de l'appel, `source: "call"`) → l'autre côté recharge depuis IndexedDB ;
  - `select-preset` `{id}` (bouton « Définir actif ») → l'appel applique ce preset (`selectAvatarPreset`).
- Dossiers d'avatars : clé `webrtc-call-avatar-folders-v1` (`{folders:[{id,name,presetIds,shortcut}], activeFolderId}`), module `public/avatar-folders.js`.
- Priorité d'image : **sourd > micro coupé > parle > repos** (`AvatarAnim.pickImage`).

## 5. Fenêtre « Paramètre Reactive image » (session 9)
Deux vues dans `avatar-presets.html`, pilotées par `avatar-presets.js` :
1. **Bibliothèque** (`#ap-library-view`) : une ligne par preset = **nom à gauche, image au repos, bouton « Définir actif »** ; compteur `n / 100` ; boutons Nouveau / Importer. Clic sur le nom ou l'image → vue 2.
2. **Édition** (`#ap-editor-view`) : bouton retour, champ « Modèle », Supprimer, **4 colonnes** (Parle / Repos / Micro coupé / Sourd) avec dimensions et import, puis raccourci, détourage, animation (styles dont **Frissonnement, Secousse, Aucun**), éclaircissement, aperçu en direct.
- **Limite : 100 presets** (`MAX_PRESETS` dans `avatar-presets.js`, `MAX_AVATAR_PRESETS` dans `client.js`). Garder au moins 1 preset.
- Ancien affichage : `legacy/ancien-affichage-presets/` (note de restauration incluse).
- Dans l'appel : le menu déroulant d'avatar reste comme **accès rapide** avec une **petite icône** de l'image au repos (`.avatar-preset-icon`, créée par `renderAvatarPresetOptions`). Le bouton « Paramètre Reactive image » ouvre la fenêtre.

## 6. Styles d'animation
`bounce, pulse, sway, wiggle (Frissonnement), shake (Secousse), random, none (Aucun)`. Liste dans `avatar-anim.js` (`STYLES`) ; CSS dupliqué dans **trois** fichiers : `avatar-anim.css`, `style.css`, `overlay.css` — **en modifier un oblige à modifier les trois**. Test : `tests/avatar-presets-window.test.js`.

## 7. État honnête de la session 9
Fait : fenêtre presets refaite, limite 100, « Définir actif » effectif côté appel, icône d'accès rapide, nouveaux styles, bouton renommé, contour bleu par-dessus l'avatar, explications des limiteurs et de la sauvegarde retirées, boutons de sauvegarde réduits, tests adaptés.
**Absent de ce zip malgré le compte rendu de l'agent précédent** (le zip fourni ne contenait ni `legacy/`, ni « Nom de la salle », ni « Reactive image ») : voir section 8.

## 8. Reste à faire (demandes de l'utilisateur)
- Retirer les réglages d'avatar réactif de l'accueil/appel (`index.html`, sections `#home-avatar-options`, `#avatar-anim-section`) en gardant le menu rapide ; `client.js` utilise `getElementById` directement sur ces champs → prévoir une fonction `optionalControl` avant de les supprimer.
- Réglages de la voix (sensibilité, latence d'extinction, VU-mètre) : à placer aussi dans la fenêtre (ou les laisser dans les réglages).
- « Paramètre Reactive image » en **première entrée des Réglages**.
- Renommer la salle (champ + diffusion serveur) ; cases « Partages » / « Avatars » dans les paramètres de salle ; bouton « Masquer les avatars dans l'appel ».
- 1 FPS en réception (réglage global et menu de chaque tuile) ; qualité du retour (aperçu de son propre partage) indépendante de l'envoi.
- Validation réelle chez l'utilisateur (navigateur, deux pairs) : rien de cela n'a tourné dans un vrai navigateur.

## 9. Journal (ajouter une ligne par modification)
- **S9** — Styles wiggle/shake/none (JS + 3 CSS + selects). Fenêtre presets refaite (bibliothèque / édition), ancien affichage archivé dans `legacy/ancien-affichage-presets/`. Limite 100 presets. `select-preset` géré dans `client.js`. Icône d'accès rapide. Bouton « Paramètre Reactive image ». Test `avatar-presets-window.test.js` ajouté à `npm test`; assertion de `media-features.test.js` adaptée.
- **S9 (suite)** — Contour de parole en pseudo-élément `.video-tile.speaking::after` (fin de `style.css`), **à confirmer à l'œil** (interprétation de « contour à l'arrière »). Textes d'aide des limiteurs et de la sauvegarde supprimés de `index.html`; boutons de sauvegarde en `btn-small`.
- **S18** — Dossiers sans texte d'aide, bibliothèque rétractable, réorganisation à la molette, participants 22 px, cadenas unique, icônes unies, notification de début (`profile-sync.js`). Voir `docs/ETAT-ET-SUITE.md` (Session 18).
- **S19** — Emojis rétablis (salle : `ROOM_NAME_EMOJIS`, profils : `DEFAULT_AVATAR_EMOJIS`). Raccourcis : le dossier a un raccourci toujours actif (bascule activer / désactiver) ; dossier actif = seuls ses avatars répondent, aucun dossier actif = seuls les avatars hors dossier répondent (`AvatarFolders.resolve`, `setFolderShortcut`, portée `"*"`). Bouton « Raccourcis du dossier » + bouton Activer dans l’en-tête de dossier (`avatar-presets.js`, `folderControls`). Tests `avatar-folders` (réécrit) et `session19`.
- **S19 (suite)** — Nouveau partage au premier plan à son arrivée (`registerShareTile`, `isNewShare`), pas par-dessus un partage en plein écran.
- **S19 (suite)** — Rectangles par groupe d’avatars dans Réglages (`.avatar-preset-group`, `.preset-dropdown-group`), autres groupes grisés pendant la réorganisation (`reorder-locked`).

- **S21** — Avatar temporaire : second raccourci par avatar (fenêtre des presets, bloc « Raccourci temporaire ») qui active l'avatar X secondes puis revient à l'avatar d'avant ; modes « toujours », « seulement quand je parle », « seulement quand je suis silencieux » (profil mixte envoyé une seule fois, `AvatarTemp.compose`). Toujours actif, même avec un dossier actif ; un second appui revient tout de suite ; un vrai changement d'avatar l'annule (`applyLocalAvatarPreset`, option `keepTemp`). Flèche « Remonter » dans la ligne d'un participant qui partage (`bringPeerShareToFront`) : réaffiche, passe au premier plan, relance la lecture ; relance aussi la lecture d'un partage à l'événement `unmute`. Test `session21` ajouté à `npm test`.
- **S31 (5-6 novembre 2026)** — Dossier canonique corrigé (`BETWebrtc call`, non Git). Tests `media-features`, `room-reconnect`, `eco-profile` et `session13` réalignés sur le code actuel : plus de limiteurs, caméra dans Réglages, partages collés aux bords (2 % entre tuiles), sursis de reconnexion avec reprise du même `peerId`. `scripts/audio-e2e.js` adapté au code de salle masqué et au pseudo affiché dans le chat. `npm test` : 26 suites au vert ; `npm run verify` et `npm run test:audio` (Edge 156) passent. Documentation (README, AGENTS, ETAT-ET-SUITE, ce guide, New_MAJ_TODO, roadmap-v2, backlog-ui, roadmap-ui) mise à jour.
- **S33 (10 novembre 2026)** — Une entrée TURN invalide faisait lever `new RTCPeerConnection` (aucune connexion, donc plus de voix, alors que avatars et sons du site marchaient). `sanitizeIceServers` (`cloudflare-turn.js`, utilisé par `/ice-config` pour `turn.json`/`TURN_SERVERS`) écarte et journalise les entrées invalides ; `newRtcPeerConnection` (`client.js`) retombe sur STUN seul si le navigateur refuse. Test : `tests/session33.test.js`.
- **S33 (suite)** — Lanceur « (avec TURN) » : relais forcé (`iceTransportPolicy: "relay"` envoyé par `/ice-config` si `USE_TURN=1` et un vrai TURN existe ; `shouldForceRelay`). Tests : `tests/session33.test.js`.
- **S35 (30 novembre 2026)** — V35.0 : journal du chat exportable (`public/chat-journal.js`), profil serveur supprimé (`server.js`, `public/profile-sync.js`), partage Firefox avec essais successifs, bouton téléphone explicite + caméra, départ `sendBeacon` (`/api/leave`), glisser des avatars vers OBS (`text/uri-list` + `layer-name`/taille), mode scène et fond vert (`public/chroma-key.js`), raccourcis globaux Windows (`launcher/Launcher.ps1` + routes `/api/global-shortcuts`). Tests : `chat-journal`, `chroma-key`, `leave-beacon`, `obs-drag`, `global-shortcuts` ; `npm test` = 43 suites. Non testé en vrai : hotkeys, OBS, Firefox, téléphone, caméra fond vert.
- **V35.47 (29 décembre 2026)** : anonymes = « Anonyme » + 1 à 99 chiffres (`ANONYMOUS_NAME`, à garder identique dans `client.js` et `server.js`) ; tableau : tailles 2/5/10/18/32 en chiffres + champ libre 1 à 100, sans raccourci clavier.
