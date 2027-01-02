# Consignes agents — WebRTC Call

> **Autorisations du fichier de profil : elles marchent. Lire `docs/AUTORISATIONS-FICHIER.md` avant de toucher à `public/profile-sync.js`.** Ce document remplace ce qui est dit plus bas sur le sujet (dont la copie `/api/local-profile`, qui n'existe plus). Version actuelle : V36.39.

> **Dépôt public** : `C:\Users\Nobu\webrtc-call` est le dossier canonique, sur la branche `master`, relié à https://github.com/IVobu/webrtc-call. Les mises à jour du dossier et de l'exe passent par ce dépôt (voir « Dépôt GitHub, mises à jour et exe »).
>
> Le lanceur Windows `Lancer WebRTC.vbs` (à la racine, lanceur unique) démarre le serveur et le tunnel Cloudflare sans agent. `WebRTC_Call_Lanceur.exe` (racine) lance ce `.vbs` sans console. Vue d'ensemble à jour : `docs/ETAT-ET-SUITE.md`.

## Versions et trace des modifications (obligatoire)

- Le projet s'appelle **Webrtc V<version>** (actuellement **V36.39**). Le dossier de travail est `C:\Users\Nobu\webrtc-call`.
- **Tout agent ou toute personne qui modifie, ajoute ou supprime quoi que ce soit** (code, doc, test, réglage, lanceur) **le note dans `CHANGELOG.md`**, avec le chemin de chaque fichier concerné.
- **Tout changement, même minime, change la version** (au minimum +0.1). **Ne jamais hésiter ni demander à l'utilisateur** si un changement est « assez important » pour une nouvelle version : s'il y a un changement, il y a une version.
- Modification mineure : +0.1 (V34.0 → V34.1 … V34.9, puis V34.10). Modification majeure : unité supérieure (V34.7 → V35.0).
- Chaque entrée du changelog a trois rubriques : **Modifié**, **Ajouté**, **Supprimé** (écrire « aucun » si vide), avec quoi et pourquoi, plus ce qui n'a pas pu être testé.
- Procédure de livraison : 1) incrémenter `"version"` dans `package.json`, `package-lock.json` et `desktop/package.json` (V36.39 = `36.39.0`) ; 2) faire la modification ; 3) compléter `CHANGELOG.md` (et `docs/ETAT-ET-SUITE.md` si utile) ; 4) lancer `npm test` ; 5) lancer `npm run manifest` ; 6) committer et pousser sur `master` ; 7) pour l'exe, lancer `npm run build:exe` (ou `Construire exe.bat`) puis publier la release (tag `v<version>`).
- Contrôle automatique : `tests/versioning.test.js` compare le projet à `docs/fichiers.json` (état de la dernière version livrée). Il échoue si un fichier a été changé sans nouvelle version, ou si un fichier ajouté / supprimé / modifié n'est pas cité dans l'entrée de la version courante.
- Ne jamais livrer sans entrée de changelog.

## Dépôt GitHub, mises à jour et exe

- Dépôt public : https://github.com/IVobu/webrtc-call (branche `master`, remote `origin`). `update.json` à la racine contient `{ "repo": "https://github.com/IVobu/webrtc-call" }` : ne jamais le laisser vide dans une livraison.
- Mise à jour du dossier (lanceur Windows / site) : `launcher/Launcher.ps1` appelle `update.js`, qui compare le dernier commit de `master` (zipball GitHub) et remplace les fichiers uniquement si `package.json` distant est strictement plus récent (V36.33). Toute modification poussée sur `master` avec une version supérieure est donc proposée au prochain lancement.
- **Mise à jour automatique (obligatoire dans tout futur exe)** :
  - Dépôt par défaut : `IVobu/webrtc-call` (`DEFAULT_REPO` dans `desktop/updater.js`, et `update.json` pour le lanceur `.vbs`). Ne pas le retirer.
  - Mise à jour **uniquement** si la version publiée est strictement plus récente que la version lancée.
  - Pour publier : release GitHub avec un tag `vX.Y.0` et un fichier nommé exactement `Webrtc_Call.exe`.
- **Exe Windows : tout exe créé doit être relié par défaut au dépôt pour les mises à jour.** Deux constructions possibles, toutes deux reliées à `IVobu/webrtc-call` :
  - `npm run build:exe` (`scripts/build-exe.js`) : copie le serveur (dont `obs-names.js`), installe les dépendances de production, embarque `cloudflared.exe`, écrit `desktop/server/update.json` avec le dépôt (dépôt par défaut `IVobu/webrtc-call`, même si `update.json` local est vide) et produit `release/Webrtc_Call.exe`.
  - `Construire exe.bat` : reconstruit `dist/Webrtc_Call.exe` sous Windows (double-clic) ; l'exe reste relié au dépôt par `DEFAULT_REPO` dans `desktop/updater.js`.
- `desktop/updater.js` (exe) interroge `https://api.github.com/repos/<repo>/releases/latest` au lancement (ou `DEFAULT_REPO` si `update.json` absent), remplace l'exe par l'asset `Webrtc_Call.exe` de la dernière release si son tag est strictement plus récent, puis relance automatiquement l'exe (V36.34). Ne pas supprimer ce comportement.
- Publier une mise à jour exe : pousser sur `master`, puis pousser un tag `v<version>` (ex. `v36.40.0`) : `.github/workflows/release-exe.yml` construit `Webrtc_Call.exe` et crée la release GitHub avec l'asset. En local : `npm run build:exe` puis `gh release create v<version> release/Webrtc_Call.exe --title "Webrtc v<version>" --generate-notes`.

## Dossier canonique

- Application : `C:\Users\Nobu\webrtc-call` (dossier canonique).
- Dépôt public : https://github.com/IVobu/webrtc-call — branche de référence `master`, ne pas en changer sans demande explicite.
- Ne jamais committer les fichiers ignorés : `data/`, `turn.json`, `giphy.json`, `launcher-prefs.json`, `pc-key.json`, journaux, `node_modules/`, `desktop/server/`, `release/` (secrets et données locales).
- Ne jamais faire `git reset --hard`, `git checkout -- .`, `git restore .` ni `git clean -fd` sans accord explicite : les modifications non enregistrées sont le travail courant à préserver.
- Ne jamais écraser `public/client.js`, `public/style.css` ou `public/index.html` par une ancienne version.

## Début de session

1. `cd "C:\Users\Nobu\webrtc-call"`
2. Vérifier le dossier et la version servis : `http://localhost:3000/api/version`.
3. Lire `README.md` et ce fichier.
4. Si un serveur tourne : `npm run verify`. Sinon : `npm start`, puis `npm run verify`.
5. Si un `.git` est présent, regarder `git branch --show-current`, `git status --short` et `git log -1 --oneline`.

## Lanceur Windows (un clic)

- **Un seul lanceur** : `Lancer WebRTC.vbs` (double-clic direct, wscript, aucun terminal ; pas de .bat : il ajoutait un cmd.exe plus lent) → `launcher/Launcher.ps1` (PowerShell + fenêtre). Ne pas recréer de lanceurs séparés (avec/sans TURN, arrière-plan, choix du mode) : tout passe par les cases de la fenêtre.
- `WebRTC_Call_Lanceur.exe` (racine, 68 Ko) lance `Lancer WebRTC.vbs` sans console ; sources dans `scripts/lanceur-exe/l.s` et `scripts/lanceur-exe/build.py`.
- Cases : accès (temporaire / fixe `tunnel.json` / local), TURN (`USE_TURN=1` pour le serveur), arrière-plan (fenêtre cachée + icône près de l'horloge), navigateur. Options avancées : port et fichiers `turn.json`, `cloudflare-turn.json`, `tunnel.json`, `giphy.json`, `overlay-server.json` (JSON écrits sans BOM : Node refuse le BOM).
- Options en ligne de commande : `--auto`, `--turn`, `--background`, `--no-tunnel`, `--temporary`, `--no-browser`. Préférences : `launcher-prefs.json`. Journal : `launcher.log`.
- Le lanceur détecte un ancien serveur (autre dossier ou TURN différent) et propose de le redémarrer. Il affiche « chargement en cours » pendant la lecture / l'écriture des réglages et le chargement du TURN.
- `launcher/Launcher.ps1` doit rester en UTF-8 avec BOM et fins de ligne Windows (accents sous PowerShell 5.1). Pas de compilation : l'ancien `Launcher.cs` et l'exécutable sont supprimés.
- **Lien OBS fixe** : toujours `http://localhost:3000/overlay.html#follow=<clé>` ; `public/overlay-bridge.js` branche l'overlay local sur le site de l'hôte via `overlay-server.json` / `/api/overlay-server`.

## Lancer et redémarrer

- Toujours lancer depuis `C:\Users\Nobu\webrtc-call`.
- URL : http://localhost:3000
- Version réellement servie : http://localhost:3000/api/version
- Pour vérifier un lien Cloudflare : `npm run verify -- https://ton-lien.trycloudflare.com`.
- Le démarrage doit afficher `Dossier : C:\Users\Nobu\webrtc-call`.
- Si le port 3000 est occupé, ne pas supposer que le serveur en place est à jour. Ouvrir `/api/version` ; si le dossier ou le commit diffère, arrêter l'ancien processus puis relancer. Le serveur refuse de démarrer sur un port occupé avec un message explicite.

## Après une modification

1. Lancer `npm test`.
2. Redémarrer le serveur si `server.js` a changé. Les fichiers `public/` sont servis sans cache, mais le serveur doit être redémarré pour le code serveur.
3. Lancer `npm run verify`.
4. Demander à l'utilisateur un rafraîchissement forcé (`Ctrl+Shift+R`).
5. Vérifier `git diff` avant d'écraser un fichier.
6. Committer et pousser sur `master` (dépôt public `IVobu/webrtc-call`) : les mises à jour du dossier se font depuis `master`.
7. Si l'exe doit être mis à jour : `npm run build:exe`, puis tag `v<version>` (workflow GitHub Actions) ou `gh release create` avec `release/Webrtc_Call.exe`.

## Tests

- `npm test` : 43 suites sans dépendance réseau. Elles couvrent notamment la régression média simulée, la reprise de salle avec sursis (`room-reconnect`, `session26`), les avatars (animation, compression, raccourcis, dossiers, presets, états muet/sourd), le chat et les murmures, le routage `signal`, le mode éco (`eco-profile`), le journal du chat, le fond vert, le départ téléphone, le glisser OBS, les raccourcis globaux, le profil local uniquement. Les anciens tests de limiteurs réseau/CPU ont été remplacés : ces limiteurs n'existent plus.
- `npm run test:audio` : test audio réel headless avec faux micro et deux onglets Chromium/Edge.
- `npm run test:audio -- https://...` : même test via le lien public Cloudflare.
- `npm run verify` : vérifie le dossier, le commit et les fonctionnalités servis.

## Signaux d'alerte

- `npm run verify` affiche `ANCIENNE VERSION` : le serveur ne sert pas ce dossier. Corriger avant de dire que c'est terminé.
- La page d'accueil n'affiche pas `Version 1.0.0 · master@...` : le client ou le serveur est ancien.
- `TURN_SERVERS` vide : le P2P local fonctionne, mais pas forcément entre deux réseaux.

## Fichiers sensibles

- `server.js` : signalisation, `/api/version`, en-têtes anti-cache, overlay OBS, murmures.
- `public/client.js` : WebRTC, partage d'écran, tuiles déplaçables et redimensionnables, mode éco, caméra et réglages.
- `public/style.css` : mise en page 3 colonnes et scène de partage.
- `tests/media-features.test.js` : régression des fonctionnalités média.
- `launcher/Launcher.ps1` : lanceur Windows unique (serveur + tunnel Cloudflare + réglages).

## Réseau (V35.8)

- Derrière le lien Cloudflare, Socket.io doit rester en **WebSocket seul** (`public/client.js`, `public/overlay.js`) : le long-polling déclenchait l'erreur 1015 (limite de débit) et bloquait la salle et la source OBS. Ne pas le rétablir.

## Profil des personnes

- V35.14 : en plus du fichier relié, `server.js` expose `/api/local-profile` (réservé au PC local, refusé via le tunnel) et `public/profile-sync.js` y écrit à chaque changement (`saveBridge`) puis recharge depuis là (`loadFromBridge`). Ce n'est ni une copie sur le serveur de l'hôte ni une clé par pseudo : ne pas y revenir.

- `public/profile-sync.js` : profil **strictement local** (File System Access, lié à l'adresse du site). La V35.4 a retiré la copie serveur par pseudo : plus de route `/api/profile`, plus de bouton « Récupérer mon profil », plus aucun envoi de réglages au serveur. Le fichier local est la seule sauvegarde.
- Le bandeau propose « Retrouver mon fichier » ou « Créer mon fichier ». En mode manuel (Firefox/téléphone), il propose aussi l'import et le téléchargement. Depuis la V35.5, « Retrouver » ouvre **Documents** ; le sélecteur d'ouverture ne donne que la lecture, donc un second clic sur **« Autoriser l'écriture »** est demandé avant la sauvegarde automatique. Depuis la V35.6, si Opera GX a mémorisé un refus et ne redemande plus rien, **« Choisir en écriture »** rouvre le sélecteur d'enregistrement : choisir le même fichier dans Documents et confirmer « Remplacer » ; le fichier est relu avant d'être modifié. Ce bouton reste accessible dans **Réglages > Sauvegarde**. Depuis la V35.9, « Retrouver mon fichier » ouvre la fenêtre Ouvrir normale et charge le profil sans autorisation d'écriture (bouton « Activer la sauvegarde » ensuite) ; `storage.persist()` n'est plus demandé en même temps que l'écriture, chaque sauvegarde est relue et « Télécharger une copie » reste disponible. « Créer mon fichier » propose **Téléchargements** en repli. Un fichier en lecture seule peut être importé avec un avertissement ; un import pendant un appel ne recharge pas la page.

## Fonctions V35.0

- Journal du chat : `public/chat-journal.js`, export `.txt` / `.json`, aucune persistance serveur.
- Fond vert : `public/chroma-key.js`, canvas côté spectateur ; fond de scène et mode scène dans *Réglages*.
- Glisser OBS : les tuiles d'avatar exposent `text/uri-list` avec `layer-name`, `layer-width`, `layer-height` ; OBS crée une source navigateur. Ne pas réintroduire le MIME interne ni le glisser réservé à un pseudo.
- Raccourcis globaux : la page publie ses combinaisons au serveur (`/api/global-shortcuts`) ; `launcher/Launcher.ps1` les enregistre avec `RegisterHotKey` et renvoie la touche pressée (`/api/global-shortcut`), même si OBS a le focus. Les touches seules restent locales à l'onglet.
- Téléphone : `sendBeacon` vers `/api/leave` à la fermeture ; Android/Firefox Android n'ont pas `getDisplayMedia`, le bouton propose la caméra.
