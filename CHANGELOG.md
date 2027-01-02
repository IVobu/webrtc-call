# CHANGELOG — Webrtc

## V37.0 — 2 janvier 2027
- Modifié : `desktop/package.json` (`"unpackDirName": true` : chaque lancement de l'exe portable s'extrait dans son propre dossier temporaire `$PLUGINSDIR` au lieu du dossier fixe par build `%TEMP%\WebrtcCall` ; avec electron-builder 26.0.12, une chaîne force ce dossier fixe et `false` ou l'absence de valeur donnent un identifiant de build lui aussi fixe), `desktop/main.js` (la deuxième instance ne lance plus `launch()` : plus de copie du serveur ni de panneau quand une instance tourne déjà), `package.json`, `package-lock.json` (version 37.0.0), `AGENTS.md`, `README.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun. Supprimé : aucun.
- Corrige : lancer l'exe une deuxième fois pendant qu'une instance tournait vidait le dossier temporaire de l'instance en cours (`RMDir /r` du lanceur portable) ; l'ancienne instance perdait `icudtl.dat` et `resources\server`, et son serveur redémarrait en boucle avec « Invalid file descriptor to ICU data received » (code 2147483651). Voir `app.log` du 2 janvier 2027.
- Testé : exe Windows reconstruit et lancé (`%TEMP%\nsXXXX.tmp\app` propre à chaque lancement), deuxième instance lancée pendant que la première tourne (dossier de la première intact : `icudtl.dat`, `resources\server`, `locales` ; la deuxième se ferme et nettoie son propre dossier), serveur lancé depuis ce dossier avec `ELECTRON_RUN_AS_NODE` (`/api/version` répond 37.0.0). Non testé : clic sur « Démarrer » dans le panneau, mise à jour automatique depuis une ancienne release.

## V36.39 — 2 janvier 2027
- Modifié : `server.js`, `public/watch.js`, `public/style.css` (liste de lecture commune), `tests/v36-30.test.js`, `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun. Supprimé : aucun.
- Dépôt public : fusion avec l'outillage du dépôt (`scripts/build-exe.js`, `.github/workflows/release-exe.yml`, `.gitattributes`, `.gitignore`, `scripts/manifest.js` avec `release` ignoré, `electronDist` dans `desktop/package.json`, `README.md` et `AGENTS.md`) ; l'exe reste relié par défaut à `IVobu/webrtc-call`.
- Non testé : enchaînement YouTube réel, titres des vidéos en ligne, exe sous Windows.

## V36.38 — 2 janvier 2027
- Modifié : `server.js`, `public/index.html`, `public/style.css` (YouTube partagé avec playlists), `tests/v36-30.test.js`, `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/watch.js`. Supprimé : aucun.
- Non testé : lecture et synchronisation YouTube réelles, exe sous Windows.

## V36.37 — 2 janvier 2027
- Modifié : `server.js`, `public/jdr.js`, `public/jdr.css` (inventaire en liste, dons d'objets, initiative, barres de vie), `tests/v36-30.test.js`, `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun. Supprimé : aucun.
- Non testé : interface à plusieurs, exe sous Windows.

## V36.36 — 2 janvier 2027
- Modifié : `server.js`, `public/jdr.js`, `public/jdr.css` (menu de dés, deux lecteurs YouTube, fiches de personnage), `tests/v36-30.test.js`, `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun. Supprimé : aucun.
- Non testé : lecture YouTube réelle, interface à plusieurs, exe sous Windows.

## V36.35 — 2 janvier 2027
- Modifié : `server.js`, `public/jdr.js`, `public/jdr.css` (dés, ping, banque de sons), `tests/v36-30.test.js`, `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun. Supprimé : aucun.
- Non testé : écoute réelle des sons à plusieurs, exe sous Windows.

## V36.34 — 1 janvier 2027
- Modifié : `desktop/updater.js`, `desktop/main.js` (relance automatique après mise à jour), `server.js`, `public/jdr.js`, `public/jdr.css`, `public/index.html` (murs, portes, vision par personnage) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/jdr-vision.js`, `tests/v36-34.test.js`.
- Modifié aussi : `tests/v36-30.test.js`.
- Supprimé : aucun.
- Non testé : relance sous Windows, vision à deux vrais ordinateurs.

## V36.33 — 1 janvier 2027
- Modifié : `desktop/updater.js` (dépôt `IVobu/webrtc-call` par défaut dans l'exe), `update.js` (mise à jour seulement si la version est strictement plus récente), `update.json` (même dépôt pour le lanceur), `tests/v35-48.test.js` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `tests/v36-33.test.js`.
- Supprimé : aucun.
- Non testé : exe sous Windows, remplacement réel de l'exe par une release plus récente.

## V36.32 — 1 janvier 2027
- Modifié : `server.js`, `public/jdr.js`, `public/jdr.css` (réserve privée du MJ : scènes et images, export et import ; personnages cachés ; rideau), `tests/v36-30.test.js` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun.
- Non testé : deux vrais ordinateurs, exe sous Windows, export et import de la réserve, grandes cartes. Testé dans Chromium avec un MJ et un joueur.

## V36.31 — 1 janvier 2027
- Modifié : `server.js`, `public/jdr.js`, `public/jdr.css` (portée de mouvement en cases, « Nouveau tour », boutons de partage masqués sous le JDR), `tests/v36-30.test.js`, `docs/New_MAJ_TODO.txt` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : deux vrais ordinateurs, téléphone, exe sous Windows. Testé dans Chromium avec un MJ et un joueur.

## V36.30 — 1 janvier 2027
- Modifié : `server.js` (droits du mode JDR), `public/index.html`, `docs/New_MAJ_TODO.txt` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/jdr.js`, `public/jdr.css` (mode JDR séparé du mode scène : personnages, joueur lié, verrou, droits de déplacement et d'orientation, carte, zoom), `tests/v36-30.test.js`.
- Supprimé : aucun.
- Non testé : deux vrais ordinateurs, téléphone, carte image, exe sous Windows. Testé dans Chromium avec un MJ et un joueur.

## V36.29 — 1 janvier 2027
- Modifié : `public/noise-learn.js` (un bruit appris qui démarre pendant qu'on parle est reconnu), `tests/v36-28.test.js` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : vrai micro, vrais bruits, exe sous Windows (construit sous Linux).

## V36.28 — 1 janvier 2027
- Modifié : `public/noise-learn.js` (les bruits appris sont retirés fréquence par fréquence au lieu de couper tout le micro), `public/noise-learn-ui.js` (texte d'aide) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `tests/v36-28.test.js`.
- Supprimé : aucun fichier.
- Non testé : vrai micro, vrais bruits, navigateur, deux participants. Testé avec des signaux synthétiques. Limite : un bruit qui démarre pendant que l'on parle peut ne pas être reconnu.

## V36.27 — 1 janvier 2027
- Modifié : `public/mic-filters.js`, `public/index.html`, `public/style.css`, `docs/New_MAJ_TODO.txt` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/noise-learn.js`, `public/noise-learn-ui.js` (« Mes bruits à ignorer » dans Réglages > Filtres du microphone), `tests/v36-27.test.js`, `WebRTC_Call_Lanceur.exe` (lance `Lancer WebRTC.vbs`), `scripts/lanceur-exe/l.s`, `scripts/lanceur-exe/build.py` (sources de cet EXE).
- Supprimé : aucun fichier.
- Non testé : l'EXE sous Windows (essayé sous Linux avec de fausses API Windows), vrai micro, vrais bruits, deux participants, exe Electron (`Construire exe.bat`). Filtre testé dans Chromium avec un faux micro.

## V36.26 — 1 janvier 2027
- Modifié : `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `Construire exe.bat` (construit `dist/Webrtc_Call.exe` en un double-clic sous Windows).
- Supprimé : aucun fichier.
- Non testé : exécution sous Windows.

## V36.25 — 1 janvier 2027
- Modifié : `public/client.js` (envoie la clé OBS au script après l'arrivée dans la salle, puis toutes les 15 s), `public/index.html` (bouton « Script OBS »), `docs/New_MAJ_TODO.txt` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/obs/webrtc-liens.lua` (script OBS : met à jour l'adresse des sources navigateur sans lanceur ni réimport).
- Supprimé : aucun fichier.
- Non testé : OBS, Windows (partie réseau du script), demande d'autorisation du navigateur, exe. Testé sous Linux avec un faux OBS et de vrais sockets ; envoi de la clé testé dans Chromium avec un faux récepteur, contrôle d'accès au réseau local désactivé.

## V36.24 — 1 janvier 2027
- Modifié : `public/scene.js` (cadre 1600×900 mis à l'échelle, molette autour de la zone, clic milieu, image de fond entière), `public/style.css`, `public/client.js` (glisser et redimensionner à l'échelle), `public/whiteboard.js` (bouton du mode fenêtre à droite), `docs/New_MAJ_TODO.txt` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `docs/TODO-ARCHIVES.txt`.
- Supprimé : aucun fichier.
- Non testé : navigateur réel, OBS, exe sous Windows.

## V36.23 — 1 janvier 2027
- Modifié : `public/client.js` (mono imposé au micro quand le correspondant réclame la stéréo, cas de Firefox), `public/mic-filters.js` (sortie des filtres en mono) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `tests/v36-23.test.js`.
- Supprimé : aucun fichier.
- Non testé : écoute réelle sous Firefox, exe sous Windows.

## V36.22 — 1 janvier 2027
- Modifié : `public/whiteboard.js` (la poubelle n'efface que mes dessins), `public/scene.js` (scène affichée en entier à l'activation ; mise en page de chacun rétablie à l'arrêt), `docs/New_MAJ_TODO.txt` (plugin OBS) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : navigateur réel à deux participants, OBS, exe sous Windows. Les dessins faits avant cette version n'ont pas d'auteur : la poubelle les laisse (gomme ou sélection).

## V36.21 — 1 janvier 2027
- Modifié : `server.js` (clé OBS liée au pseudo, déplacement d'Amé rétabli), `public/client.js` (adopte la clé, micro en mono, glisser d'Amé) ; `tests/session30.test.js`, `tests/obs-drag.test.js` (attentes adaptées) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `obs-names.js`, `tests/v36-21.test.js`.
- Supprimé : aucun fichier.
- Non testé : OBS, glisser réel dans un navigateur, micro de l'interface audio, exe sous Windows.

## V36.20 — 1 janvier 2027
- Modifié : `docs/New_MAJ_TODO.txt` (précisions sur le mode JDR) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : sans objet (documentation).

## V36.19 — 1 janvier 2027
- Modifié : `docs/New_MAJ_TODO.txt` (ajout du mode JDR à faire) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : sans objet (documentation).

## V36.18 — 1 janvier 2027
- Modifié : `public/scene.js` (cadre 16:9 zoomable, bouton Recentrer), `public/sandbox.js` (images posées hors cadre, verrou personnel), `server.js` (seul l'auteur déverrouille), `public/style.css`, `public/index.html` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : `public/scene-output.js` (fenêtre OBS).
- Supprimé : aucun fichier.
- Non testé : OBS, exe sous Windows, deux participants. Disparition d'une image au clic non reproduite.

## V36.17 — 1 janvier 2027
- Modifié : `public/whiteboard.js` (mode « tableau entier » par défaut : le tableau suit la taille de la fenêtre et reste visible en entier ; bascule vers le fond fixe par le même bouton) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows, suivi du tableau entre deux participants.

## V36.16 — 31 décembre 2026
- Modifié : `public/whiteboard.js`, `public/style.css` (mode clic à travers) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows.

## V36.15 — 31 décembre 2026
- Modifié : `public/whiteboard.js` (bouton pour choisir entre fond fixe et contenu qui suit la fenêtre) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows.

## V36.14 — 31 décembre 2026
- Modifié : `public/whiteboard.js`, `server.js` (redimensionnement libre, Maj pour garder les proportions ; la sélection prend tout objet touché par le carré) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows.

## V36.13 — 31 décembre 2026
- Modifié : `public/whiteboard.js` (activer le tableau n'affiche que son icône ; la vue de base suit la taille de la zone, on la retrouve en dézoomant ou avec le bouton maison), `public/style.css` (icône au-dessus du tableau) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows.

## V36.12 — 31 décembre 2026
- Modifié : `public/whiteboard.js`, `public/style.css` (déplacement par la barre d'outils, double-clic plein écran, suivi en continu de la vue d'un participant) ; `server.js` (plein écran transmis) ; `public/scene.js` (bouton « Scène partagée » masqué quand l'option est décochée) ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : exe sous Windows.

## V36.11 — 31 décembre 2026
- Modifié : `public/whiteboard.js`, `public/style.css` (fond fixe, mode fenêtre / mode taille, bouton de remise par défaut, déplacement du fond au clic milieu seulement, outil « zone libre », redimensionner / copier / coller, pastille « ma couleur ») ; `public/client.js`, `server.js` (anonymes de 0 à 99) ; `desktop/main.js` (relance du serveur, arrêts notés dans app.log) ; `tests/v35-44.test.js`, `tests/v35-47.test.js` ; `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier (le bouton « Main » du tableau est retiré).
- Non testé : en vrai navigateur, sous Windows, exe non reconstruit.

## V36.10 — 30 décembre 2026

**Modifié** :
- Scène partagée fluide (position envoyée environ 30 fois par seconde pendant le geste, glissement à la réception) : `public/scene.js`, `public/sandbox.js`, `public/style.css`, `server.js`.
- Avatars vides fantômes (créés à chaque nouveau lien puis fusionnés dans le fichier de profil) : `public/client.js`, `public/avatar-presets.js`, `public/profile-sync.js`.
- Netteté des avatars (image d'origine gardée si possible, sinon sans perte ; limites 2000 px et 3,5 M caractères ; source OBS créée à la résolution de l'avatar) : `public/avatar-store.js`, `public/obs-drop.js`, `public/client.js`, `public/avatar-presets.js`, `public/overlay.js`, `public/overlay.css`, `server.js`.
- « Afficher les pseudos » décoché masque aussi mes noms, ceux des partages et ceux de mes sources OBS : `public/client.js`, `public/style.css`, `public/overlay.js`, `public/overlay.css`, `server.js`.
- Tests adaptés aux nouvelles limites et aux pseudos : `tests/media-features.test.js`, `tests/v34-10.test.js`.
- Version : `package.json`, `package-lock.json`, `desktop/package.json`, `AGENTS.md`, `CHANGELOG.md`, `docs/fichiers.json`.

**Ajouté** : aucun fichier.
**Supprimé** : aucun fichier.
Non testé : l'exe sous Windows, OBS réel, tunnel Cloudflare.

## V36.9 — 30 décembre 2026

**Modifié** : `desktop/main.js`, `desktop/panel.html` (attente du lien, « Passer en local ») ; `public/whiteboard.js`, `public/style.css`, `server.js`, `public/client.js` (tableau plein cadre, fond déplaçable, zoom, vue d'un participant) ; `public/scene.js`, `public/index.html` (scène partagée dans Affichage) ; `transfer.js`, `public/client.js` (500 Mo en local, 100 Mo via tunnel, lien SwissTransfer) ; `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/fichiers.json`, `tests/v35-44.test.js` (l’ancien test exigeait un fond fixe).
**Ajouté** : aucun fichier.
**Supprimé** : aucun.
Non testé : interface réelle (Electron, navigateur, tunnel).

## V36.8 (30 décembre 2026)
- Modifié : `desktop/main.js` (le lien n'est annoncé, affiché et ouvert qu'une fois vérifié joignable), `desktop/panel.html` (barre de progression pendant le démarrage, champ du lien verrouillé tant qu'il n'est pas prêt), `desktop/package.json`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : sous Windows.

## V36.7 (30 décembre 2026)
- Modifié : `desktop/updater.js` (mise à jour par renommage du fichier portable, sans processus externe), `desktop/package.json` (exe portable unique, sans compression pour une extraction quasi instantanée), `desktop/main.js`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : `desktop/installer.nsi` (étape d'installation retirée : l'exe est de nouveau portable).
- Non testé : sous Windows, et auprès d'un antivirus réel.

## V36.6 (30 décembre 2026)
- Modifié : `desktop/main.js` (détection du jeu seulement pendant un suivi, au lieu d'un script PowerShell permanent), `desktop/updater.js` (mise à jour par un Setup.exe lancé en silencieux, plus de PowerShell caché qui renomme l'exe), `desktop/package.json` (description et droits d'auteur dans l'exe), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/installer.nsi` (installateur classique, fichiers visibles, raccourcis, entrée de désinstallation).
- Supprimé : `desktop/launcher.nsi` (exe unique qui se décompressait seul : motif repéré comme un « dropper » par les antivirus).
- Non testé : sous Windows, et auprès d'un antivirus réel.

## V36.5 (30 décembre 2026)
- Modifié : `desktop/main.js`, `desktop/panel.html` (options avancées), `desktop/package.json`, `desktop/launcher.nsi`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : sous Windows.

## V36.4 (30 décembre 2026)
- Modifié : `desktop/main.js` (lanceur, fermeture pendant un appel), `desktop/package.json`, `desktop/launcher.nsi`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/panel.html` (choix application ou navigateur).
- Supprimé : aucun fichier.
- Non testé : sous Windows.

## V36.3 (29 décembre 2026)
- Modifié : `desktop/main.js`, `desktop/updater.js`, `desktop/package.json`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/launcher.nsi` (un seul exe, décompressé une fois par version).
- Supprimé : `desktop/installer.nsi`.
- Non testé : lancement et mise à jour sous Windows.

## V36.2 (29 décembre 2026)
- Modifié : `desktop/main.js` (lien Cloudflare erroné corrigé, écran d'attente), `desktop/updater.js`, `desktop/package.json` (installateur au lieu de l'exe portable), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/installer.nsi`.
- Supprimé : aucun fichier.
- Non testé : installation et lancement sous Windows.

## V36.1 (29 décembre 2026)
- Modifié : `desktop/main.js`, `desktop/package.json`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/updater.js` (mise à jour de l'exe depuis les releases GitHub).
- Supprimé : aucun fichier.
- Non testé : remplacement de l'exe sous Windows, vrai dépôt GitHub.

## V36.0 (29 décembre 2026)
- Modifié : `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `desktop/package.json`, `desktop/main.js`, `desktop/follow.js`, `desktop/picker.html`, `desktop/windows.ps1` (application Windows : serveur, tunnel et appel dans un seul exe, stream du launcher vers le jeu).
- Supprimé : aucun fichier.
- Non testé : exe sous Windows, vrais jeux, son.

## V35.50 (29 décembre 2026)
- Modifié : `public/whiteboard.js` (tableau entier dans sa tuile, sans zoom ni défilement ; sélection par objet), `public/style.css`, `public/index.html` (bannière de jeu retirée), `tests/v35-40.test.js`, `tests/v35-44.test.js`, `tests/v35-45.test.js`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : `public/game-watch.js` (proposition de partage et arrêt automatique).
- Non testé : dans un vrai navigateur, à plusieurs PC.

## V35.49 (29 décembre 2026)
- Modifié : `launcher/Launcher.ps1` (la fenêtre de mise à jour reprend la présentation de l'écran de démarrage du serveur), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : affichage sous Windows.

## V35.48 (29 décembre 2026)
- Modifié : `update.js` (dernier commit du dépôt au lieu des releases, lien GitHub complet accepté, progression, restauration si la copie échoue), `launcher/Launcher.ps1` (fenêtre de mise à jour avec barre au lancement, relance, `npm install` si les dépendances changent), `update.example.json`, `scripts/manifest.js` (`update.json` est un réglage), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-48.test.js`, `update.json` (réglage local, lien vide par défaut).
- Supprimé : aucun fichier.
- Non testé : fenêtre et lanceur sous Windows, vrai dépôt GitHub.

## V35.47 (29 décembre 2026)
- Modifié : `public/client.js` (numéro d'anonyme de 1 à 99 chiffres, plus jamais coupé à 20 caractères), `server.js` (idem pour le renommage et la couleur), `public/chat-journal.js` (nom long conservé à l'export), `public/whiteboard.js` (tailles affichées en chiffres, taille libre de 1 à 100, raccourcis de taille 1 à 5 retirés), `public/style.css`, `tests/v35-44.test.js`, `docs/GUIDE-PROJET.md`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-47.test.js`.
- Supprimé : aucun fichier.
- Non testé : à plusieurs PC, Opera GX, Firefox, Windows, tactile.

## V35.46 (29 décembre 2026)
- Modifié : `public/whiteboard.js` (tailles de pinceau prédéfinies, gomme, zone de sélection avec déplacement et suppression, annuler / rétablir, raccourcis), `public/client.js` (avatars des anonymes enrichis), `public/style.css`, `server.js` (historique du tableau par trait : `set`, `del`), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-46.test.js`.
- Supprimé : aucun fichier.
- Non testé : à plusieurs PC, Opera GX, Firefox, Windows, tactile.

## V35.45 (29 décembre 2026)
- Modifié : `public/whiteboard.js` (interrupteur « Resize » à la place du bouton « ajusté », clic molette dans les deux modes, plus de défilement automatique au clic molette), `public/style.css` (interrupteur), `server.js` (traits et images toujours transmis après 5 000 segments ou 20 images ; couleur d'anonyme toujours vive), `tests/v35-44.test.js`, `tests/v35-45.test.js`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-45.test.js`.
- Supprimé : aucun fichier (la vue « tableau entier dans la tuile » est retirée).
- Non testé : à plusieurs PC, Opera GX, Firefox, Windows, tactile.

## V35.44 (29 décembre 2026)
- Modifié : `public/whiteboard.js` (fond fixe, fenêtre, mode ajusté, clic molette, pinceau à ma couleur), `public/sandbox.js` (pinceau à ma couleur), `public/client.js` et `server.js` (anonymes tirés au hasard), `docs/backlog-v35.md`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-44.test.js`.
- Supprimé : aucun fichier.
- Non testé : à plusieurs PC, tactile.

## V35.43 (29 décembre 2026)
- Modifié : `docs/backlog-v35.md` (deux idées notées : taille du tableau, zone hors champ de la scène), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.

## V35.42 (29 décembre 2026)
- Modifié : `public/mic-filters.js` (volume d'envoi 0–200 %, porte en fondu), `public/client.js`, `public/sandbox.js` (barre compacte), `public/style.css`, `docs/backlog-v35.md` (suivi à jour), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-42.test.js`.
- Supprimé : aucun fichier.
- Non testé : rendu sonore à l'oreille entre deux PC.

## V35.41 (29 décembre 2026)
- Modifié : `public/client.js` (partage : son de la seule application pour une fenêtre, son de l'appel retiré du son système), `tests/media-features.test.js`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun fichier.
- Supprimé : aucun fichier.
- Non testé : disparition de l'écho entre deux PC, Opera GX.

## V35.40 (28 décembre 2026)
- Modifié : `public/sandbox.js` (pinceau seul), `server.js` (`/api/game-state`, envoyé au seul PC du lanceur), `launcher/Launcher.ps1` (détection automatique des jeux), `public/index.html`, `public/style.css`, `public/ouverture.html`, `scripts/manifest.js`, `.gitignore`, `docs/backlog-v35.md`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `public/game-watch.js` (proposition de partage, arrêt à la fermeture du jeu), `tests/v35-40.test.js`.
- Supprimé : aucun fichier (outils ligne, rectangle et ovale retirés).
- Non testé : lanceur sous Windows, détection de vrais jeux, notification Windows.

## V35.39 (28 décembre 2026)
- Modifié : `public/sandbox.js` (texte modifiable, sauvegarde et chargement de scène, bibliothèque d'images), `public/scene.js` et `server.js` (seuil et lissage du fond vert communs), `public/style.css`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : vrai navigateur, deux PC.

## V35.38 (28 décembre 2026)
- Modifié : `public/scene.js` (fond vert partagé pour la salle), `public/sandbox.js` (source web par lien https, chargée au clic chez les autres), `server.js` (fond vert, source web), `public/style.css`, `docs/backlog-v35.md` (état du mode scène), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : vrai navigateur, deux PC, sites intégrés réels.

## V35.37 (28 décembre 2026)
- Modifié : `public/sandbox.js` (GIF et WebP animés lourds recompressés, outil texte, verrouiller / déverrouiller par chaque participant), `server.js` (texte, verrou), `public/style.css`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : vrai navigateur, deux PC.

## V35.36 (28 décembre 2026)
- Modifié : `public/sandbox.js` (ligne, rectangle, ovale, épaisseur, annuler, Suppr, Ctrl+D, GIF animés, un trait commencé sur une image la suit), `server.js` (gif et épaisseur), `public/style.css` (barre sur plusieurs lignes), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : vrai réseau, deux PC, Opera GX, Firefox, déplacement d’un partage d’écran réel avec ses dessins.

## V35.35 (28 décembre 2026)
- Ajouté : `public/sandbox.js` (bac à sable de la scène : crayon, gomme, sélection de zone, images, liens entre objets et partages).
- Modifié : `public/scene.js`, `public/index.html`, `public/style.css`, `server.js` (évènement `sbx`), `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Supprimé : aucun.
- Non testé : vrai réseau, deux PC, Opera GX, Firefox, écrans de formats différents.

## V35.34 (28 décembre 2026)
- Modifié : `public/whiteboard.js` (tableau épinglé au-dessus de tout par défaut, bouton punaise), `public/scene.js` et `server.js` (fond de scène couleur ou image, verrou de l'hôte), `public/style.css` (barre de scène visible dans la fenêtre détachée), `docs/backlog-v35.md`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `tests/v35-34.test.js`.
- Supprimé : aucun.
- Non testé : vrai réseau, deux PC, Opera GX, Firefox.

## V35.33 (28 décembre 2026)
- Modifié : `public/share-tools.js` (tous les partages dans une nouvelle fenêtre du navigateur, avec avatars et chat comme le PiP), `public/index.html` (boutons « Partages en fenêtre »), `public/style.css`, `public/client.js` et `public/scene.js` (déplacer / redimensionner fonctionne aussi dans la fenêtre détachée et le PiP), `tests/v35-31.test.js`, `AGENTS.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : `public/share-float.js` (boutons ❐ et ⧉ par partage, refusés par l'utilisateur).
- Non testé : Opera GX, Firefox, vrai appel entre deux PC.

## V35.32 (28 décembre 2026)
- Ajouté : `public/scene.js` (scène partagée : deux fois la zone, disposition commune à la salle, activée par le créateur).
- Modifié : `server.js` (évènement `scene`), `public/index.html`, `public/style.css`, `AGENTS.md`, `docs/backlog-v35.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Supprimé : aucun.
- Non testé : vrai réseau, écrans de formats différents, téléphone, Firefox, Opera GX.

## V35.31 (28 décembre 2026)
- Modifié : `public/share-float.js` (tout partage fenêtrable, y compris le mien et le tableau ; bouton ⧉ pour une fenêtre hors du navigateur), `public/client.js` (tuile fenêtrée non déplacée par la mise en page ; correction d'une erreur au départ d'un participant quand le tableau n'avait jamais été ouvert), `public/style.css` (bouton ❐ qui était recouvert par la poignée de redimensionnement), `public/whiteboard.js` (fond à 15 % par défaut, tableau de retour après un appel quitté, Ctrl+V dans la fenêtre sortie), `AGENTS.md`, `README.md`, `wabrtx.txt`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : `docs/AUTORISATIONS-FICHIER.md`, `tests/v35-31.test.js`.
- Supprimé : aucun.
- Non testé : Opera GX, Firefox, téléphone, fenêtre « toujours au premier plan » sur un vrai bureau (essai fait dans un Chromium sans écran).

## V35.30 (28 décembre 2026)
- Modifié : `launcher/Launcher.ps1` (choix du lien public fixe déplacé de l'écran principal vers Options avancées), `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : le lanceur sous Windows.

## V35.29 (28 décembre 2026)
- Modifié : `public/client.js`, `public/style.css` (bouton miroir sur les fenêtres caméra, bouton de changement de caméra sur la mienne), `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : changement avant / arrière sur un vrai téléphone.

## V35.28 (28 décembre 2026)
- Modifié : `public/client.js` (caméra affichée comme un partage, la tuile de profil garde l'avatar), `tests/media-features.test.js`, `tests/session13.test.js`, `public/index.html`, `public/home-states.js`, `public/style.css` (bouton « Installer l'application »), `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : appel réel entre deux appareils, installation réelle depuis un navigateur.

## V35.27 (28 décembre 2026)
- Modifié : `public/index.html`, `public/whiteboard.js`, `public/style.css` (icône du tableau en haut à droite des partages et retirée du profil ; barre d'outils compacte, masquable), `public/client.js`, `public/style.css` (mode scène désactivé : réglages et boutons « Fond vert » masqués), `launcher/Launcher.ps1` (choix du mode scène mémorisé, redémarrage proposé si le serveur en place a un autre réglage), `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Ajouté : aucun.
- Supprimé : aucun.
- Non testé : le lanceur sous Windows.

## V35.26 (28 décembre 2026)
- Modifié : `public/profile-sync.js` (suppression de la fenêtre « Autoriser l’édition »), `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.25 (28 décembre 2026)
- Modifié : `launcher/Launcher.ps1` (mode scène et lien permanent en haut des options avancées), `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.24 (28 décembre 2026)
- Modifié : `public/whiteboard.js`, `public/index.html`, `public/style.css` (tableau en fenêtre dans les partages, réglage Affichage, icône), `public/share-float.js`, `public/mobile.css` (avatars sur téléphone), `public/client.js` (alerte TURN), `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.23 (28 décembre 2026)
- Modifié : `public/client.js` (fausse alerte TURN 701, caméra activée par défaut sur téléphone), `public/chat-tools.js` (réglages accessibles sur téléphone), `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.22 (28 décembre 2026)
- Modifié : `public/profile-sync.js` (plus de popup pour l'écriture, demande du navigateur au prochain geste), `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.21 (28 décembre 2026)
- Modifié : `public/whiteboard.js` (déplacer et redimensionner les images, opacité du fond, calage sur un stream), `server.js`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/REPRISE-V35_16.md`.

## V35.20 (28 décembre 2026)
- Ajouté : `public/whiteboard.js`, `update.js`, `update.example.json`, `public/vendor/rnnoise/LICENSE`, `public/vendor/rnnoise/index.js`, `public/vendor/rnnoise/workletProcessor.js`, `public/vendor/rnnoise/rnnoise.wasm`, `public/vendor/rnnoise/rnnoise_simd.wasm`.
- Modifié : `public/mic-filters.js`, `public/profile-sync.js`, `public/client.js` (micro actif choisi), `public/index.html`, `server.js`, `launcher/Launcher.ps1`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/REPRISE-V35_16.md`, `wabrtx.txt`.

## V35.19 (28 décembre 2026)
- Ajouté : `public/mic-filters.js` (compresseur, expandeur).
- Modifié : `public/client.js`, `server.js`, `launcher/Launcher.ps1` (mode scène désactivable), `public/chat-tools.js` (recherche GIF en haut), `public/index.html`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/REPRISE-V35_16.md`, `wabrtx.txt`.

## V35.18 (28 décembre 2026)
- Ajouté : `public/share-float.js` (partages en fenêtres flottantes).
- Modifié : `public/client.js` (couleur du profil appliquée en salle), `public/index.html`, `public/style.css`, `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/REPRISE-V35_16.md`, `wabrtx.txt`.

## V35.17 (28 décembre 2026)
- Ajouté : `wabrtx.txt`.
- Modifié : `tests/leave-beacon.test.js`, `tests/session30.test.js`, `tests/v34-9.test.js`, `tests/v34-10.test.js` (depuis la V35.16).
- Modifié : `public/client.js` (profil chargé en salle : pseudo et périphériques appliqués), `public/profile-sync.js`, `public/home-states.js`, `public/index.html`, `public/style.css`, `docs/REPRISE-V35_16.md`, `package.json`, `package-lock.json`, `CHANGELOG.md`.

## V35.16 (28 décembre 2026)
- Ajouté : `wabrtx.txt` (liste restante).
- Modifié (retouches) : `public/client.js`, `public/profile-sync.js`, `public/home-states.js`, `public/index.html`, `public/style.css`, `docs/REPRISE-V35_16.md`.
- `public/client.js` : confirmation avant fermeture de l'onglet en salle ; porte de bruit moins brutale ; raccrochage du rail replié.
- `public/index.html`, `public/style.css` : bouton raccrocher du rail replié ; retrait de « Importer mon avatar pour OBS » et de la zone de dépose.
- `tests/leave-beacon.test.js`, `tests/session30.test.js`, `tests/v34-9.test.js`, `tests/v34-10.test.js`, `docs/REPRISE-V35_16.md`, `package.json`, `package-lock.json` : test adapté, version.

**Règle (obligatoire)** : tout agent ou toute personne qui modifie, ajoute ou supprime quoi que ce soit le note ici avant livraison, avec la version et le chemin de chaque fichier concerné.

- **Tout changement, même minime, change la version** (au minimum +0.1). On ne se demande jamais si c'est « assez important ».
- Modification **mineure** : +0.1 (V34.0 → V34.1 → … → V34.9, puis V34.10, V34.11… ; on ne passe pas à V35 par simple incrément).
- Modification **majeure** : unité supérieure (V34.7 → V35.0).
- À chaque livraison : `"version"` dans `package.json` et `package-lock.json` (`34.1.0` pour V34.1, `35.0.0` pour V35.0), `npm test`, `npm run manifest`, puis dossier et zip nommés `Webrtc V<version>`.
- La version s'affiche sur la page d'accueil, dans la console du serveur et dans `/api/version` (champ `label`).
- Format d'une entrée : `## V<version> — date`, puis les rubriques **Modifié**, **Ajouté**, **Supprimé** (« aucun » si vide), avec le chemin de chaque fichier, quoi et pourquoi, et ce qui n'a pas pu être testé.
- `tests/versioning.test.js` vérifie cette règle à partir de `docs/fichiers.json`, `tests/v35-44.test.js` (l’ancien test exigeait un fond fixe).

L'historique avant V34.0 (sessions 1 à 33) est dans `docs/ETAT-ET-SUITE.md`.

---

## V35.15 — 27 décembre 2026

- `public/profile-sync.js` : au chargement d'un profil, fenêtre « Autoriser l'édition » proposée tout de suite après la lecture.
- `public/home-states.js` (nouveau), `public/index.html` : les 4 images de l'avatar actif se chargent depuis l'accueil.
- `public/client.js`, `tests/` : réorganisation des partages sans espace ; lien OBS des invités sans lanceur vers le site de l'hôte.
- `launcher/Launcher.ps1`, `public/ouverture.html`, `public/client.js`, `public/index.html` : mode scène choisi au lancement (`?scene=1`).
- Pas encore vérifié dans un vrai navigateur, OBS ni Windows.

## V35.14 - 8 décembre 2026 (mineure : trace de diagnostic)

**Ajouté** : `public/profile-sync.js`, trace `[PROFIL]` en console des autorisations et ouvertures en écriture.

**Modifié** : `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` (V35.14).

**Supprimé** : aucun. **Non testé** dans Opera GX.

## V35.13 - 8 décembre 2026 (mineure : messages d'autorisation)

**Modifié** : `public/profile-sync.js` (une autorisation non encore accordée n'est plus annoncée comme refusée ; en cas de blocage, conseiller un nouveau fichier) ; `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` (V35.13).

**Ajouté** : aucun. **Supprimé** : aucun. **Non testé** dans Opera GX.

## V35.12 - 8 décembre 2026 (mineure : retour à la demande d'écriture au choix du fichier)

**Modifié**
- `public/profile-sync.js` : l'autorisation d'écriture est demandée dès le choix du fichier. En cas de refus, le profil est tout de même chargé.
- `server.js`, `public/profile-sync.js` : la copie par le serveur local (V35.10 / V35.11) est retirée, personne n'a besoin du lanceur pour sauvegarder.
- `package.json`, `package-lock.json`, `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : V35.12.

**Ajouté** : aucun.

**Supprimé** : `tests/v35-10.test.js`, routes `/api/local-profile`.

**Non testé en vrai** : Opera GX et la fenêtre de choix de fichier Windows.

## V35.10 - 6 décembre 2026 (mineure : le profil est écrit par le serveur local, sans autorisation du navigateur)

**Contexte** : l'écriture du fichier de profil ne marchait toujours pas. Les autorisations d'écriture du navigateur (Opera GX, Documents, liens Cloudflare qui changent d'adresse) restent imprévisibles et je ne peux pas voir l'erreur réelle chez toi. Plutôt que de retoucher une quatrième fois ce flux, la sauvegarde ne dépend plus du navigateur.

**Modifié**
- `server.js` : nouvelle route `GET/POST /api/local-profile` qui lit / écrit `data/local-profile/webrtc-call-reglages.json` (écriture atomique, ancienne version gardée en `.bak`). Réservée au PC local : refusée pour un appel venu du tunnel Cloudflare (en-tête `Host` autre que localhost, `cf-connecting-ip`, `x-forwarded-for` ou adresse non locale). **Ce n'est pas une copie sur le serveur de l'hôte ni par pseudo** : le fichier reste sur le disque de la personne qui lance le lanceur.
- `public/profile-sync.js` : à chaque changement, le profil est aussi envoyé à `http://localhost:3000/api/local-profile` (`saveBridge`), même sans fichier relié ni autorisation d'écriture, y compris depuis un site ouvert par un lien Cloudflare et en mode manuel (Firefox). Au démarrage, si le fichier relié n'est pas lisible, ou s'il n'y en a pas, le profil est rechargé depuis cette copie quand elle est plus récente que le navigateur (`loadFromBridge`). Le panneau indique « Copie de sécurité sur ce PC : heure », ou l'erreur si le lanceur n'est pas démarré. « Modifications NON sauvegardées » ne s'affiche plus quand la copie locale est à jour.
- `package.json` / `package-lock.json` : version 35.10.0 ; `tests/v35-10.test.js` ajouté à `npm test`. `docs/ETAT-ET-SUITE.md`, `README.md`, `AGENTS.md` : V35.10. `CHANGELOG.md` : cette entrée.

**Ajouté**
- `server.js` : routes `/api/local-profile` ; `public/profile-sync.js` : `saveBridge`, `loadFromBridge` ; `tests/v35-10.test.js`.

**Supprimé**
- aucun (le fichier relié par le navigateur reste disponible en plus).

**Testé** : `node --check`, `npm test`, `npm run manifest`. Simulation : le serveur écrit le fichier après un changement de réglage (sans aucune autorisation), un navigateur vierge retrouve le profil au démarrage, et deux appels simulés venant du tunnel (`Host` trycloudflare, `X-Forwarded-For`) reçoivent 403. **Non testé en vrai** : un invité derrière un lien Cloudflare réel (le navigateur peut afficher une demande « réseau local » la première fois, à accepter) et le lanceur Windows. Chaque personne doit avoir son lanceur démarré sur son PC (c'est déjà le cas pour le lien OBS fixe).

## V35.9 - 6 décembre 2026 (mineure : le profil se charge sans passer par la sauvegarde)

**Contexte** : « le chargement du profil ne marche pas et toutes les options proposent de sauvegarder ». Depuis la V35.5, un fichier ouvert n'était **chargé qu'après** l'autorisation d'écriture : tant qu'elle manquait, rien ne se chargeait et tous les boutons parlaient de sauvegarde. La V35.7 avait aggravé la confusion en faisant de « Retrouver mon fichier » une fenêtre « Enregistrer sous ».

**Modifié**
- `public/profile-sync.js` : « Retrouver mon fichier » ouvre de nouveau la fenêtre **Ouvrir** normale et le profil est **chargé tout de suite** (`syncFromFile({ readOnly: true })`), sans autorisation d'écriture. Même chose au démarrage quand le fichier est déjà relié. La sauvegarde automatique devient un second temps, optionnel : un seul bouton **« Activer la sauvegarde »** (et « Choisir en écriture » seulement si le navigateur a mémorisé un refus). Message clair : « Ton profil est chargé… La sauvegarde automatique n'est pas encore activée ». Le bouton « Lire sans sauvegarder » est supprimé (la lecture est automatique) ; le libellé du bouton des Réglages devient « Activer la sauvegarde ».
- `tests/profile-server.test.js` : adapté (Ouvrir normal, chargement en lecture seule, « Activer la sauvegarde »).
- `package.json`, `package-lock.json` : version 35.9.0. `docs/ETAT-ET-SUITE.md`, `README.md`, `AGENTS.md` : version V35.9. `CHANGELOG.md` : cette entrée.

**Ajouté**
- `public/profile-sync.js` : option `readOnly` de `syncFromFile`, `notSavingMessage`.

**Supprimé**
- `public/profile-sync.js` : bouton « Lire sans sauvegarder » du bandeau ; bouton « Télécharger une copie » du bandeau (le téléchargement reste en mode manuel).

**Testé** : `node --check`, `npm test`, `npm run manifest`. Simulation Chromium : un fichier existant ouvert avec une permission d'écriture « prompt » charge le profil (réglage restauré) sans ouvrir de fenêtre « Enregistrer sous ». **Non testé en vrai** : Opera GX avec le fichier Documents de 16 Mo.

## V35.8 - 6 décembre 2026 (mineure : lien OBS et salle bloqués par l'erreur Cloudflare 1015)

**Contexte** : la page de la salle affichait l'erreur **1015** (Cloudflare : trop de requêtes depuis la même adresse) et la source OBS importée restait sur « Connexion à la salle » sans rien faire. Cause : `io()` de Socket.io démarre en **long-polling** (une requête HTTP régulière, plus un nouvel essai à chaque échec). Derrière un lien `trycloudflare.com`, ces requêtes (client + overlay OBS + relances) dépassent la limite de débit, puis chaque relance aggrave le blocage.

**Modifié**
- `public/overlay.js` : pour un serveur distant (lien Cloudflare de l'hôte ou page non locale), connexion en **WebSocket seul** avec relances espacées (3 s à 30 s) ; la source OBS affiche désormais la cause (« Serveur injoignable … nouvel essai automatique ») au lieu de rester muette. En local, comportement inchangé.
- `public/client.js` : même règle pour le site ouvert par le lien Cloudflare : WebSocket seul, relances espacées. En local (`localhost`), inchangé.
- `tests/session34.test.js` : l'appel `io()` de l'overlay accepte maintenant les options WebSocket.
- `package.json` : version 35.8.0, ajout de `tests/v35-8.test.js` à `npm test`. `package-lock.json` : version 35.8.0.
- `docs/ETAT-ET-SUITE.md`, `README.md`, `AGENTS.md` : version V35.8 et cause de l'erreur 1015.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- `tests/v35-8.test.js` : vérifie WebSocket seul, relances espacées et message d'erreur de l'overlay.

**Supprimé**
- aucun.

**Testé** : `node --check`, `npm test`, `npm run manifest`. **Non testé en vrai** : le lien Cloudflare réel et OBS. L'erreur 1015 se lève d'elle-même après quelques minutes sans requêtes : fermer les onglets et sources OBS, attendre 5 à 10 minutes, relancer le lanceur (nouveau lien), puis rouvrir. Si 1015 revient avec WebSocket seul, la cause serait un autre outil qui appelle le lien (vérifier `npm run verify -- <lien>` répété) ou le réseau partagé ; la solution durable est un tunnel fixe (`tunnel.json`).

## V35.7 - 6 décembre 2026 (mineure : l'écriture du profil importé est fiable et vérifiée)

**Contexte** : le profil importé ne s'écrivait plus, ni pour l'utilisateur ni pour les autres personnes. Depuis la V35.5, la demande d'écriture d'Opera GX était d'abord absente, puis « semblait activée » sans que le fichier soit modifié. Causes identifiées dans `public/profile-sync.js` : (1) `askAllPermissions` lançait la demande d'écriture du fichier **en même temps** que `storage.persist()` ; deux demandes simultanées peuvent faire masquer la première, qui revenait `denied` et était prise pour un refus mémorisé (`writeDenied`), ce qui retirait le bouton « Autoriser l'écriture » ; (2) « Retrouver mon fichier » passait par le sélecteur d'ouverture, qui ne donne que la lecture, et exigeait une seconde demande d'écriture ; (3) rien ne vérifiait que le fichier avait réellement été écrit, et la vraie erreur du navigateur n'était pas affichée ; (4) tant que l'écriture n'était pas accordée, les changements n'étaient sauvegardés nulle part, sans le dire.

**Modifié**
- `public/profile-sync.js` : « Retrouver mon fichier » ouvre le **sélecteur d'enregistrement** dans Documents (confirmer « Remplacer » : le fichier est relu, pas vidé) ; l'écriture est accordée dans le même geste, sans seconde demande. Le sélecteur d'ouverture ne sert plus que de repli technique. `storage.persist()` est demandé **après** et séparément (`askPersistOnce`). Les boutons « Choisir en écriture » et « Autoriser l'écriture » restent toujours tous les deux disponibles. Chaque sauvegarde est relue (taille du fichier) ; la vraie erreur du navigateur est affichée. Le panel indique l'heure, la taille écrite et relue, et « Modifications NON sauvegardées dans le fichier » tant que l'écriture n'est pas accordée. « Télécharger une copie » ne délie plus le profil en mode fichier.
- `tests/profile-server.test.js` : contrôles de `askPersistOnce`, de l'absence de demande simultanée, de la relecture de taille, de « Télécharger une copie », de « Retrouver » par le sélecteur d'enregistrement et de l'indicateur de modifications non sauvegardées.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : version V35.7 et nouvelle procédure du profil.
- `package.json`, `package-lock.json` : version 35.7.0.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- `public/profile-sync.js` : `askPersistOnce`, relecture de taille après écriture, indicateur `state.unsaved`, bouton « Télécharger une copie » dans le bandeau d'autorisation et d'erreur.

**Supprimé**
- `public/profile-sync.js` : l'appel groupé `Promise.all([filePromise, persistPromise])` et la disparition du bouton « Autoriser l'écriture » après un `denied`.

**Testé** : `node --check public/profile-sync.js`, `npm test`, `npm run manifest`. Simulation dans Chromium isolé (`http://localhost:3917`, handle OPFS) : un clic sur « Retrouver mon fichier » appelle le sélecteur d'enregistrement et **jamais** le sélecteur d'ouverture, l'état passe à actif, puis un changement de réglage est bien écrit et relu dans le fichier (532 octets, clé présente).

**Non testé en vrai** : le clic réel dans Opera GX et Chrome avec le sélecteur natif Windows et le fichier Documents de 16 Mo ; le comportement exact du « Remplacer » natif sur un très gros fichier ; Firefox (mode manuel inchangé). Si Opera GX garde un refus mémorisé pour le site, il reste à autoriser « Modification de fichiers » dans `opera://settings/content/filesystem`. Le nouveau message d'erreur affiche désormais la cause exacte du navigateur : la transmettre si le problème persiste.

## V35.6 - 5 décembre 2026 (mineure : secours d'écriture quand l'autorisation ne s'affiche plus)

**Contexte** : après un refus, Opera GX mémorise le refus d'écriture pour le fichier choisi. `requestPermission` renvoie alors `denied` **sans réafficher la demande** : le bandeau dit « autorisation refusée » alors que le navigateur ne demande plus rien. C'est le symptôme signalé par l'utilisateur. La V35.5 ne pouvait pas le réparer depuis le même handle ; il faut repasser par un sélecteur qui accorde l'écriture dans le geste.

**Modifié**
- `public/profile-sync.js` : ajout de `writeDenied` et de `relinkForWrite()` ; quand le refus est mémorisé, le bouton **« Choisir en écriture »** ouvre `showSaveFilePicker` sur **Documents** avec le nom du fichier existant. Le fichier est relu par `adoptHandle` avant la première écriture, donc il n'est pas vidé. Les messages distinguent un simple `prompt` d'un refus définitif ; le clic automatique de `armGesture` ne relance plus une demande qui ne s'afficherait pas. Le bandeau de lecture seule propose aussi ce secours.
- `public/index.html` : bouton permanent `profile-authorize` dans **Réglages > Sauvegarde**, libellé **« Autoriser l’écriture »** ou **« Choisir en écriture »** selon l'état.
- `tests/profile-server.test.js` : contrôles du sélecteur d'écriture dans Documents, du nom suggéré, de `writeDenied`, du bouton « Choisir en écriture » et du bouton permanent.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : version V35.6, symptôme du refus mémorisé, procédure « Choisir en écriture » et limite des liens temporaires.
- `package.json`, `package-lock.json` : version 35.6.0.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- `public/profile-sync.js` : `relinkForWrite`, `writeDenied`, `writeDeniedMessage`, `appendWriteChoice` et le bouton **« Choisir en écriture »**.
- `public/index.html` : bouton `profile-authorize`.

**Supprimé**
- `public/profile-sync.js` : le bouton **« Choisir un autre fichier »** du bandeau `needs-permission` est remplacé par **« Choisir en écriture »** (le sélecteur d'ouverture reste accessible par « Retrouver » dans les réglages). La relance automatique de `requestPermission` après un refus mémorisé est supprimée.

**Testé** : `node --check public/profile-sync.js`, `npm test` (43 suites, dont `profile-server.test.js` et `versioning.test.js`), puis `npm run manifest` (V35.6, 137 fichiers) et un second `npm test` avec 0 fichier changé depuis la livraison. `npm run verify` passe en local et sur `https://artwork-review-packing-loans.trycloudflare.com`. Dans un Chromium isolé sur `http://localhost:3000`, avec un faux handle dont `queryPermission` renvoie `denied` : le bandeau affiche « Choisir en écriture », le faux sélecteur d'enregistrement renvoie un handle `granted`, l'état passe à `active` et 492 octets de profil sont écrits. L'origine de test a été nettoyée et l'onglet fermé.

**Non testé en vrai** : le clic réel dans Opera GX sur le sélecteur natif Windows avec le fichier Documents de 16 Mo, et le cas où le sélecteur d'enregistrement serait lui aussi bloqué par le réglage « Modification de fichiers » du site. `npm run verify` sera relancé en local et sur le lien public après redémarrage du serveur V35.6.

## V35.5 - 4 décembre 2026 (mineure : autorisation d'écriture du profil dans un clic séparé)

**Contexte** : l'utilisateur ne comprenait pas pourquoi la sauvegarde dans `Documents` ne marchait plus alors qu'elle avait déjà fonctionné. Le journal Windows Defender montre qu'Opera GX a été autorisé dans le Contrôle des dossiers le 2 décembre 2026 à 20:48, puis que le fichier `C:\Users\Nobu\Documents\webrtc-call-reglages.json` a été écrit à 20:50 : le blocage n'était donc pas (ou plus) Windows. Le vrai défaut est dans le flux du navigateur : `showOpenFilePicker({ mode: "readwrite" })` n'accorde pas l'écriture (cette option n'existe que pour `showDirectoryPicker`). `hasWriteAccess` appelait `requestPermission` juste après le sélecteur, sans geste utilisateur disponible ; le navigateur refusait, et l'application retombait en lecture seule. Le problème était particulièrement visible sur un nouveau lien Cloudflare, qui est une nouvelle origine et n'a aucun handle mémorisé.

**Modifié**
- `public/profile-sync.js` : « Retrouver mon fichier » ouvre **Documents** et conserve le handle même si l'écriture n'est pas encore autorisée. Après le sélecteur, `queryPermission` est vérifié sans redemander l'écriture ; l'état passe en `needs-permission` et le bandeau propose **« Autoriser l'écriture »**, qui appelle `requestPermission` dans un vrai clic. Une fois accordée, `syncFromFile` reprend la sauvegarde automatique. « Créer mon fichier » reste sur **Téléchargements** comme repli. L'import en lecture seule devient explicite via **« Lire sans sauvegarder »** au lieu d'être automatique ; un échec d'écriture réel affiche un message sur le Contrôle des dossiers de Windows et le repli Téléchargements. Le bandeau d'erreur reste visible et l'ancien avertissement de lecture seule est effacé dès que l'écriture est accordée.
- `tests/profile-server.test.js` : vérifie le sélecteur Documents, le repli Téléchargements, l'absence de l'option `mode` invalide sur `showOpenFilePicker`, la présence de `needs-permission`, du bouton « Autoriser l'écriture », de « Lire sans sauvegarder » et de `queryPermission`.
- `tests/session18.test.js` : la condition d'affichage du bandeau tient compte de l'état d'erreur.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : version V35.5, cause réelle du blocage, second clic d'autorisation, fichier dans Documents et limite des liens temporaires.
- `package.json`, `package-lock.json` : version 35.5.0.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- `public/profile-sync.js` : `queryWritePermission`, `adoptHandle`, `clearReadOnlyNotice` et `importReadOnly` ; boutons « Autoriser l'écriture » et « Lire sans sauvegarder » ; message d'erreur d'écriture lié à Windows/Contrôle des dossiers.
- `tests/profile-server.test.js` : contrôles de non-régression sur le nouveau flux d'autorisation.

**Supprimé**
- `public/profile-sync.js` : `hasWriteAccess` (il demandait l'écriture après le sélecteur, sans geste) et l'import en lecture seule automatique après un choix de fichier. L'option `mode: "readwrite"` a été retirée de `showOpenFilePicker`, qui ne la gère pas.

**Testé** : `npm test` (43 suites) ; un passage dans un navigateur Chromium isolé (WebView2, origine neuve `http://127.0.0.1:3000`) avec un vrai handle OPFS et des permissions simulées : le sélecteur ne demande plus l'écriture, le bouton « Autoriser l'écriture » la demande dans un clic, l'état passe à `active`, puis `saveNow` a bien réécrit le fichier (533 octets, pseudo `TestAutorisation`). L'origine de test a été nettoyée et l'onglet fermé.

**Non testé en vrai** : le clic réel dans Opera GX sur le lien public avec le fichier Documents de 16 Mo et le sélecteur natif Windows, l'autorisation Windows réelle (le journal Defender confirme l'ajout d'Opera GX mais la lecture de la liste d'applications autorisées exige un administrateur), et un lien public fixe. `npm run verify` passe en local et sur le lien public après redémarrage du serveur V35.5.

## V35.4 - 4 décembre 2026 (mineure : retour au profil fichier uniquement)

**Contexte** : la V35.3 avait rétabli une copie serveur par pseudo. L'utilisateur préfère abandonner cette piste : le fichier local lui convenait, il fallait réparer son import. La V35.4 retire donc tout le profil serveur et garde les correctifs du fichier.

**Modifié**
- `server.js` : suppression complète des routes `GET/POST /api/profile`, du dossier `data/profiles/`, des limites de taille, du hachage du pseudo et du contrôle `X-WRTC` associé. Le serveur ne stocke plus aucun profil.
- `public/profile-sync.js` : suppression de `restoreFromServer`, `pushToServer`, `checkServer`, `scheduleServerSave`, `serverTick`, `serverOffer`, `SERVER_HEADERS` et de la clé `wrtc-profile-server-v1` (purgée au démarrage). Le bandeau ne propose plus que le fichier local ; le sélecteur reste sur **Téléchargements**, l'import en lecture seule et le refus d'écriture explicite sont conservés, et un import pendant un appel ne recharge toujours pas la page.
- `public/index.html` : suppression du bouton `profile-server-restore` (« Profil serveur ») de **Réglages > Sauvegarde et réinitialisation**.
- `tests/profile-server.test.js` : le test vérifie désormais l'absence des routes et fonctions serveur, la purge de l'ancienne clé, et la présence des correctifs fichier (Téléchargements, lecture seule, import sans rechargement).
- `tests/session18.test.js` : la condition d'affichage du bandeau ne contient plus l'offre serveur.
- `tests/v34-8.test.js` : suppression de l'attente sur l'indicateur de récupération serveur ; les indicateurs de liaison/création du fichier restent testés.
- `tests/emotes-camera.test.js` : commentaire aligné sur la sauvegarde locale (aucun serveur).
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : version V35.4 et description du profil strictement local ; l'ancienne section serveur est marquée abandonnée.
- `package.json`, `package-lock.json` : version 35.4.0.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- Aucun fichier suivi.

**Supprimé**
- Aucun fichier suivi (les routes, le bouton et les fonctions serveur sont retirés du code).

**Non testé**
- Le sélecteur natif de fichier et le vrai dossier Windows protégé n'ont pas été rejoués dans cette passe ; les tests unitaires, `node --check` et le navigateur isolé couvrent le reste.
- Les anciennes copies de `data/profiles/` restent sur disque pour archive mais ne sont plus lues ni exposées par l'application.

---

## V35.3 - 3 décembre 2026 (mineure : copie serveur de secours, fichier local prioritaire)

**Contexte** : la V35.0 avait supprimé la copie serveur du profil. Les autres participants devaient donc posséder et relier leur propre fichier ; en plus, un nouveau lien Cloudflare change l'adresse du site, donc le stockage local et l'autorisation du fichier. La V35.3 rétablit la copie serveur par pseudo comme **secours** et garde le fichier local prioritaire quand il est relié. Les profils existants ont été fusionnés et le profil Nobu a été mis à jour depuis le fichier local du 2 décembre (22 presets), pour ne pas restaurer une copie plus ancienne.

**Modifié**
- `server.js` : rétablissement de `GET/POST /api/profile` dans `data/profiles/`, avec le nom de fichier haché en SHA-256, l'écriture atomique, les limites 20 Mo / 200 profils / 500 Mo / 60 requêtes par minute, l'en-tête `X-WRTC` et le refus des requêtes d'un autre site. Le fichier local reste prioritaire côté client.
- `public/profile-sync.js` : retour de `restoreFromServer`, `pushToServer`, `checkServer`, `scheduleServerSave`, `serverTick`, `serverOffer` et de la clé `wrtc-profile-server-v1` ; bouton/bandeau « Récupérer mon profil » (y compris sans pseudo connu : le bouton demande le pseudo et remplit le champ, même si le serveur répond 404) ; sauvegarde serveur après une modification locale, une liaison de fichier, une création ou un import. Une copie serveur existante est toujours **proposée**, jamais écrasée automatiquement par une date locale issue d'un démarrage ou de la saisie du pseudo : l'envoi automatique n'a lieu que si un fichier est déjà relié ou si aucune copie serveur n'existe. La restauration serveur ne recharge pas la page pendant un appel (`inCall()`) et remet la date du profil serveur, jamais « maintenant » : un fichier local plus récent relié ensuite gagne, au lieu d'être écrasé par la copie serveur restaurée. Le sélecteur propose `Téléchargements` au lieu de `Documents` (nouvel identifiant de sélecteur), et un refus d'écriture à la création affiche un message au lieu de revenir en silence. Le bandeau couvre aussi le mode manuel Firefox/téléphone et distingue l'import en lecture seule.
- `public/index.html` : bouton `profile-server-restore` (« Profil serveur ») dans **Réglages > Sauvegarde et réinitialisation**.
- `tests/profile-server.test.js` : attentes inversées et complétées (routes serveur, limites, en-tête `X-WRTC`, restauration serveur, garde-fou d'appel, sélecteur Téléchargements, lecture seule).
- `tests/session18.test.js` : l'attente sur la condition d'affichage du bandeau accepte le mode manuel et la copie serveur.\n- `tests/v34-8.test.js` : l'ancien test qui exigeait la suppression de la récupération serveur vérifie maintenant son indicateur de chargement.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md` : version V35.3, description du profil hybride et de la copie serveur de secours.
- `package.json`, `package-lock.json` : version 35.3.0.
- `CHANGELOG.md` : cette entrée.

**Ajouté**
- Aucun fichier suivi.

**Supprimé**
- Aucun fichier suivi.

**Non testé**
- Testé sur un nouvel onglet local et sur un nouveau lien Cloudflare : le bandeau propose « Récupérer mon profil », la restauration ramène le pseudo, les 22 presets et l'avatar actif, et la copie serveur n'est pas écrasée. Le parcours à **deux participants simultanés** sur le lien public reste à confirmer en conditions réelles.
- Le comportement réel de Firefox/téléphone (import manuel + récupération serveur) reste à confirmer sur ces appareils.

---

## V35.2 - 2 décembre 2026 (mineure : import du profil sans couper un appel)

**Contexte** : réimporter le fichier de réglages pendant un appel rechargeait la page (`reloadOnce(true)`) et déconnectait la personne de la communication.

**Modifié**
- `public/profile-sync.js` : `importProfile` détecte `inCall()` et, pendant un appel, applique les réglages et les avatars sans recharger la page ; un message précise que le reste sera visible après l'appel. Hors appel, le rechargement reste inchangé. Testé dans un navigateur isolé avec l'écran d'appel visible : aucun rechargement, pseudo importé appliqué, message « tu n'as pas été déconnecté ».
- `tests/profile-server.test.js` : vérifie la présence du garde-fou et du message.
- `README.md`, `docs/ETAT-ET-SUITE.md` : version V35.2 et explication de l'import pendant un appel.
- `package.json`, `package-lock.json` : version 35.2.0.

**Ajouté**
- Aucun fichier.

**Supprimé**
- Aucun fichier.

**Non testé**
- L'import réel pendant un appel Opera GX avec un autre participant reste à confirmer ; le comportement a été testé dans un navigateur isolé avec l'écran d'appel simulé.

---

## V35.1 - 2 décembre 2026 (mineure : import du profil en lecture seule)

**Contexte** : le fichier `C:\Users\Nobu\Documents\webrtc-call-reglages.json` est valide, mais le dossier `Documents` est protégé par le **Contrôle des dossiers** de Windows. Le sélecteur de fichier rendait le fichier en lecture seule ; `linkExisting` revenait alors sans rien faire, sans message ni erreur dans la console. Le clic « Retrouver mon fichier » semblait donc inopérant.

**Modifié**
- `public/profile-sync.js` : si l'écriture est refusée (`queryPermission`/`requestPermission`), le fichier est quand même importé en **lecture seule** ; un avertissement est mémorisé en `sessionStorage` puis affiché dans le bandeau après le rechargement, avec la marche à suivre (déplacer le fichier dans un dossier non protégé puis le relier). Le bandeau affiche aussi les messages d'import (fichier illisible, rien à changer) et « Plus tard » efface l'avertissement. Aucun changement de comportement quand l'écriture est accordée.
- `tests/profile-server.test.js` : vérifie la présence du repli de lecture seule et de son message.
- `tests/session18.test.js` : l'attente sur la condition d'affichage du bandeau accepte l'avertissement de lecture seule.
- `README.md`, `docs/ETAT-ET-SUITE.md` : version V35.1 et explication du cas Documents protégé / import en lecture seule.
- `package.json`, `package-lock.json` : version 35.1.0.

**Ajouté**
- Aucun fichier.

**Supprimé**
- Aucun fichier.

**Non testé**
- Le clic réel dans Opera GX avec le dossier `Documents` protégé reste à confirmer après redémarrage ; le repli a été testé avec un handle en lecture seule et le fichier réel de 16 Mo (pseudo Nobu, 19 avatars, avatar actif).

---

## V35.0 - 30 novembre 2026 (majeure : journal du chat, OBS, fond vert, raccourcis globaux, départ téléphone)

**Contexte** : cette version rassemble les demandes restées ouvertes après la V34.14. Elle supprime aussi la copie du profil sur le serveur, qui provoquait une déconnexion au moment de « Récupérer mon profil ».

**Modifié**
- `server.js` : suppression complète des routes `GET/POST /api/profile` et de leurs protections (le profil redevient un fichier local) ; suppression de la route `avatar-move` et du cas spécial du pseudo « Amé » (l'ordre reste l'ordre d'arrivée) ; jeton `leaveToken` renvoyé par `join-room` ; route `POST /api/leave` pour le départ fiable d'un téléphone ; publication des raccourcis (`GET /api/global-shortcuts`, `POST /api/global-shortcut`, événement Socket.io `global-shortcuts` / `global-shortcut`).
- `public/profile-sync.js` : suppression de `restoreFromServer`, `pushToServer`, `checkServer`, `scheduleServerSave`, `serverTick`, `serverOffer`, `SERVER_HEADERS` et de la clé `wrtc-profile-server-v1` (purgée au démarrage). Le profil reste un fichier local choisi par la personne.
- `public/client.js` : journal du chat exportable (messages, murmures, pièces jointes, modifications, annonces système) ; glisser d'une tuile d'avatar vers OBS avec `text/uri-list` et paramètres `layer-name` / `layer-width` / `layer-height` ; suppression du glisser de réorganisation réservé au pseudo « Amé » ; départ par `sendBeacon` (`pagehide` / `beforeunload`) ; capture d'écran Firefox (vidéo seule, essais successifs) et messages explicites pour les navigateurs sans `getDisplayMedia` ; mode scène et retrait du fond vert par partage ; raccourcis globaux publiés et reçus.
- `public/index.html` : bouton de téléchargement du journal, boutons TXT/JSON dans les réglages, panneau « Mode scène et fond vert », chargement de `chat-journal.js` et `chroma-key.js`.
- `public/style.css` : styles du journal, du bouton « Fond vert », du canvas de découpe, du mode scène et du glisser OBS.
- `public/obs-import.html` : indication du glisser direct d'une tuile d'avatar de l'appel vers OBS (source navigateur).
- `public/overlay.js` : commentaire de l'ordre des avatars aligné sur l'ordre d'arrivée (plus de cas spécial « Amé »).
- `public/mobile.js`, `public/mobile.css` : le bouton de partage reste visible sur téléphone et explique la limite d'Android, avec proposition d'activer la caméra (sans couper une caméra déjà active).
- `launcher/Launcher.ps1` : fenêtre native `WrtcHotkeyWindow` (`RegisterHotKey` / `WM_HOTKEY`), conversion des combinaisons, lecture des combinaisons publiées et envoi au serveur quand une touche est pressée, même si OBS est au premier plan.
- `tests/media-features.test.js`, `tests/session21.test.js`, `tests/session30.test.js`, `tests/profile-server.test.js`, `tests/v34-8.test.js`, `tests/v34-10.test.js` : attentes adaptées (13 panneaux de réglages, `runShortcutCombo`, absence d'`isAvatarMover`, suppression du profil serveur, version librement supérieure à 34).
- `tests/chat-journal.test.js`, `tests/chroma-key.test.js`, `tests/leave-beacon.test.js`, `tests/session30.test.js`, `tests/v34-9.test.js`, `tests/v34-10.test.js`, `docs/REPRISE-V35_16.md`, `tests/obs-drag.test.js`, `tests/global-shortcuts.test.js` : nouvelles suites ajoutées à `npm test`.
- `tests/session30-server.test.js` : le test d'ordre des avatars ne sollicite plus la route `avatar-move` supprimée et vérifie l'ordre d'arrivée renvoyé par `join-room`.
- `.gitignore` : retrait de `data/profiles/` (plus aucune copie serveur du profil).
- `package.json`, `package-lock.json` : version 35.0.0 et nouvelles suites dans `npm test`.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md`, `docs/GUIDE-PROJET.md`, `docs/backlog-v35.md`, `CHANGELOG.md` : version, état et consignes mis à jour.

**Ajouté**
- `public/chat-journal.js` : journal du chat local, export `.txt` ou `.json`, sans aucun envoi au serveur.
- `public/chroma-key.js` : calcul du canal alpha (seuil, lissage) et renderer canvas pour retirer un fond vert d'un partage.
- `tests/chat-journal.test.js`, `tests/chroma-key.test.js`, `tests/leave-beacon.test.js`, `tests/session30.test.js`, `tests/v34-9.test.js`, `tests/v34-10.test.js`, `docs/REPRISE-V35_16.md`, `tests/obs-drag.test.js`, `tests/global-shortcuts.test.js`.

**Supprimé**
- La copie du profil sur le serveur (`/api/profile`, `data/profiles/`) : elle n'est plus proposée et ne peut plus déconnecter la personne au moment de la récupération.
- Le glisser de réorganisation des avatars réservé au pseudo « Amé » et le MIME interne `application/x-wrtc-avatar` côté client.

**Non testé**
- Les raccourcis globaux réels sous Windows (le lanceur doit être relancé ; `RegisterHotKey` peut refuser une combinaison déjà prise par Windows).
- Le glisser réel d'une tuile vers OBS (OBS doit être lancé sans privilèges administrateur).
- Le partage d'écran Firefox réel, le départ d'un vrai téléphone et le rendu du fond vert avec une vraie caméra.

---

## V34.14 — 16 novembre 2026 (mineure : sons de salle dans un champ dédié du profil)

**Contexte** : la V34.12 gardait les sons dans `localStorage` (quota de ~5 M caractères, saturé par les avatars) ; la V34.13 les a retirés. Ici ils reviennent dans le profil, mais **hors `localStorage`**.

**Modifié**
- `public/profile-sync.js` : nouveau champ `roomSounds` du fichier de profil (et de la copie serveur), à côté de `settings` et `presets`. Lecture locale (`readLocalSounds`, jointe à `readLocalPresets`), écriture (omise si la lecture a échoué), lecture du fichier (`null` si le champ manque : un ancien fichier ne retire jamais rien), restauration isolée `applySounds` (remplit les sons manquants ; en miroir le fichier fait foi ; une erreur ne bloque ni réglages ni avatars), fusion à l'écriture (le local gagne, le fichier complète, sauf « Son d'origine » choisi ici : `removedSounds` de la méta, vidée après sauvegarde), `soundsChanged` (date du profil + sauvegarde rapide). Les sons sont relus à chaque sauvegarde, même si la lecture des avatars a échoué. La clé `localStorage` de la V34.12 reste exclue et purgée.
- `public/client.js` : le choix du créateur est gardé dans IndexedDB puis signalé au profil ; à chaque entrée dans une salle dont il est créateur, il réapplique ses sons enregistrés seulement s'ils sont encore d'origine (jamais par-dessus un son déjà posé) ; messages de statut.
- `public/index.html` : chargement de `room-sounds-store.js` (avant le profil et le client) ; phrase d'aide.
- `tests/v34-13.test.js` : assertion « aucun son dans localStorage » reformulée (le client peut de nouveau réappliquer des sons, depuis IndexedDB).
- `tests/browser/room-sounds.py` : vérifie IndexedDB réel, absence de grosse valeur dans `localStorage`, champ du profil, réapplication à l'entrée, « Son d'origine » retenu comme suppression, restauration depuis un fichier de profil.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `CHANGELOG.md` : nom Webrtc V34.14 et état.
- `package.json`, `package-lock.json` : version 34.14.0 ; `v34-14.test.js` ajouté à `npm test`.

**Ajouté**
- `public/room-sounds-store.js` : stockage IndexedDB des trois sons (lecture qui échoue franchement, jamais d'effacement silencieux).
- `tests/v34-14.test.js` : écriture / lecture / restauration / fusion du champ dédié (dont lecture ratée, ancien fichier, suppression volontaire, échec des sons sans effet sur les avatars) et ordre de chargement.

**Supprimé** : aucun fichier.

**Non testé** : la sauvegarde dans le vrai fichier du disque (API de fichiers du navigateur) et la copie serveur avec un vrai serveur ; un profil réel volumineux.

---

## V34.13 — 16 novembre 2026 (correctif urgent : sauvegarde et restauration du profil)

**Cause** : la V34.12 gardait les sons de salle (jusqu'à 1,2 million de caractères) dans le stockage du navigateur, limité à environ 5 millions et déjà bien rempli par les avatars. De plus, la restauration du profil s'arrêtait net à la première écriture refusée : le pseudo, les raccourcis et les avatars n'étaient alors pas restaurés (reproduit : pseudo absent, avatars jamais restaurés).

**Modifié**
- `public/profile-sync.js` : la clé des sons n'est plus jamais copiée dans le profil ni restaurée (même présente dans un vieux fichier) et est supprimée du navigateur au démarrage ; `apply` restaure les petits réglages d'abord, compte les écritures refusées (`settingsFailed`) et continue (réglages restants et avatars compris) au lieu de s'arrêter.
- `public/client.js` : les sons de salle ne sont plus gardés dans le navigateur (retour au comportement V34.11 : le créateur les choisit, ils vivent dans la salle).
- `public/index.html` : phrase d'aide du bloc « Sons de la salle » sans la mention du profil.
- `tests/v34-11.test.js`, `tests/browser/room-sounds.py` : assertions de la V34.12 sur le profil retirées.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `CHANGELOG.md` : nom Webrtc V34.13 et état.
- `package.json`, `package-lock.json` : version 34.13.0 ; `v34-13.test.js` ajouté à `npm test`.

**Ajouté**
- `tests/v34-13.test.js` : clé des sons exclue, restauration complète malgré un stockage presque plein (pseudo, raccourcis, avatars), échec signalé, plus aucun stockage des sons dans `client.js`. Vérifié : le test échoue sur le code V34.12.

**Supprimé** : aucun fichier.

**Non testé** : le profil réel de la personne (la saturation du stockage est la piste la plus probable, pas une certitude). Les sons de salle ne sont plus gardés dans le profil : il faudra un champ dédié du fichier de profil.

---

## V34.12 — 16 novembre 2026 (mineure : sons de salle gardés dans le profil)

**Modifié**
- `public/client.js` : le choix du créateur (ou « Son d'origine ») est enregistré dans `localStorage` sous `webrtc-call-room-sounds-v1`, clé préfixée donc sauvegardée automatiquement dans le profil ; à chaque entrée dans une salle dont on est créateur, les sons encore d'origine reçoivent le choix enregistré (jamais de remplacement d'un son déjà posé). Messages de statut mis à jour (« gardé dans ton profil », profil plein).
- `public/index.html` : phrase d'aide du bloc « Sons de la salle ».
- `tests/v34-11.test.js` : assertions sur la clé du profil et la réapplication réservée au créateur.
- `tests/browser/room-sounds.py` : vérifie l'enregistrement dans le profil puis la réapplication après rechargement.
- `package.json`, `package-lock.json` : version 34.12.0.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `CHANGELOG.md` : nom Webrtc V34.12 et état.

**Ajouté** : aucun fichier. **Supprimé** : aucun fichier.

**Non testé** : la restauration depuis le vrai fichier de profil sur le disque (seul `localStorage` essayé dans Chromium, la synchro du fichier étant déjà couverte par les tests du profil).

---

## V34.11 — 16 novembre 2026 (mineure : sons de salle imposés par le créateur)

**Modifié**
- `server.js` : chaque salle garde ses 3 sons (arrivée, départ, notification) en mémoire ; événement `room-sound-set` réservé au créateur (contrôle fait AVANT toute modification, comme le renommage), diffusion `room-sounds` à toute la salle, sons joints à la réponse de `join-room` (arrivée et reprise). Aucune route HTTP, rien écrit sur disque (écart volontaire avec la spec du backlog, voir `docs/ETAT-ET-SUITE.md`).
- `public/client.js` : lecture du son de la salle à la place du son d'origine (arrivée, départ) ; interface « Sons de la salle » (choisir, tester, remettre le son d'origine) ; boutons de choix désactivés pour qui n'est pas créateur ; message système quand le créateur change un son.
- `public/chat-tools.js` : le son de notification de message utilise le son de la salle s'il existe (volume du chat respecté).
- `public/index.html` : bloc « Sons de la salle » dans Paramètres de salle ; chargement de `room-sounds.js` avant `client.js`.
- `public/style.css` : style du bloc « Sons de la salle ».
- `tests/v34-10.test.js` : l'assertion de version accepte désormais toute version 34.x.0.
- `tests/media-features.test.js` : charge `room-sounds.js` dans le faux navigateur (client.js en dépend désormais).
- `package.json`, `package-lock.json` : version 34.11.0 ; `v34-11.test.js` ajouté à `npm test`.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `docs/backlog-v35.md`, `CHANGELOG.md` : nom Webrtc V34.11, état et backlog (point 3 livré).

**Ajouté**
- `public/room-sounds.js` : validation commune serveur / client (data URL audio MP3, OGG, WAV, WebM, AAC, FLAC ; 290 Ko au plus par son).
- `tests/v34-11.test.js` : validation (limites, types refusés), refus sans effet, ordre du contrôle du créateur dans le serveur, branchements client.
- `tests/browser/room-sounds.py` : essai Chromium avec faux socket (envoi d'un fichier, réception, lecture à la place du son d'origine, refus d'un fichier non audio, boutons désactivés si on n'est plus créateur).

**Supprimé** : aucun fichier.

**Non testé** : le serveur Express / Socket.io réel (pas de `node_modules` ici : seul le faux socket et la lecture du code ont servi), le comportement des sons à la reprise d'un créateur après coupure, la lecture sur Edge / Windows.

---

## V34.10 — 15 novembre 2026 (mineure : Affichage rangé, avatar glissé vers OBS, groupe OBS sur une ligne, chat à droite)

**Modifié**
- `public/index.html` : « Affichage » réécrit (Pseudos et contours / Ce qui est affiché / Boutons sur les partages / Animations et performances). Nouveaux panneaux « Image dans l'image (PiP) » et « Raccourcis et OBS » (menu des raccourcis, import OBS, zone « Avatar → OBS », sélecteur « Avatars OBS du groupe »). Emplacements `slot-*` dans Chat, Qualité de mon partage et Affichage. Chargement de `obs-drop.js`. Tous les identifiants conservés, aucun doublon.
- `public/share-tools.js` : les cases ajoutées par le script (chat flottant, bouton chat, chat du rail, bouton PiP, réglages PiP, volume de mon partage, bande d'avatars, boutons au-dessus/en dessous) vont dans leur panneau au lieu de s'empiler dans Affichage (`place(...)`, repli sur Affichage si l'emplacement manque).
- `public/client.js` : cartes d'avatar déplaçables (images repos / parle dans le glissé) ; zone de dépose « Avatar → OBS » ; réglage de disposition du groupe (`webrtc-call-obs-layout-v1`) repris dans `makeOverlayLink` (`layout=wrap` seulement si choisi).
- `public/avatar-presets.js`, `public/avatar-presets.html` : la fenêtre des presets joint aussi les images au glissé (après `effectAllowed`, sinon la dépose serait refusée) ; charge `obs-drop.js`.
- `public/obs-import.html` : accepte un avatar glissé depuis l'appli (remplit repos et parle) ; plus de réduction forcée à 640 px : résolution d'origine conservée, réduction par paliers seulement au-dessus de la limite du serveur.
- `public/overlay.js`, `public/overlay.html`, `public/overlay.css` : groupe sur une seule ligne par défaut (tuiles qui rétrécissent, 180 px au plus), `layout=wrap` pour l'ancien retour à la ligne ; lien individuel (`peer=`) : l'avatar remplit le cadre de la source ; dépose d'un avatar ou d'une image sur la page overlay via `obs-drop.js`.
- `public/style.css` : style des emplacements de réglages et de la zone « Avatar → OBS » ; **chat à droite** : conteneur `::details-content` borné, panneau de chat limité à la hauteur disponible, journal défilant (cause : Chrome/Edge récents ajoutent ce conteneur entre `<details>` et le panneau ; le panneau grandissait avec les messages, la saisie sortait de l'écran et le journal ne défilait plus).
- `server.js` : `Access-Control-Allow-Private-Network` sur les routes OBS (envoi depuis un site distant vers le serveur local).
- `tests/v34-9.test.js` : assertions Affichage adaptées (outils déplacés).
- `tests/media-features.test.js` : 12 sous-panneaux de réglages au lieu de 10 (ajout de « PiP » et « Raccourcis et OBS ») dans les assertions de structure.
- `package.json`, `package-lock.json` : version 34.10.0 ; `v34-10.test.js` ajouté à `npm test`. Correction au passage : `node_modules/unpipe` portait la version `34.9.0` (reliquat d'un remplacement de version) alors que son archive est `unpipe-1.0.0.tgz` : remis à `1.0.0`.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `docs/backlog-v35.md`, `CHANGELOG.md` : nom Webrtc V34.10, section OBS du README, état et backlog.

**Ajouté**
- `public/obs-drop.js` : glisser-déposer d'avatar vers OBS (lecture / validation du glissé, taille d'origine ou réduction par paliers, envoi à `/api/obs-avatar/<clé>`).
- `tests/v34-10.test.js` : structure des réglages, `obs-drop.js` (avec faux transfert / faux canvas), disposition OBS, CSS du chat, version.
- `tests/browser/chat-right-scroll.py`, `tests/browser/obs-layout.py`, `tests/browser/obs-drop-zone.py`, `tests/browser/settings-groups.py` : essais Chromium (reproduction du chat à droite avant / après, 6 avatars sur une ligne dans une source 800x600, dépose d'avatar et liens, contenu réel de chaque panneau).

**Supprimé** : aucun fichier (les anciens boutons PiP, raccourcis et import OBS ont changé de panneau).

**Vérifié** : `npm test` ; dans Chromium 153 avec faux socket : chat à droite (avant : panneau de 6304 px dans 822 px, saisie hors écran ; après : saisie visible, journal défilant, collé en bas), groupe de 6 avatars sur une ligne dans 800x600 (avant : retour à la ligne), `layout=wrap`, avatar seul remplissant 500x400, dépose d'un avatar sur la zone, panneaux de réglages.

**Non testé** : un vrai OBS (une source navigateur créée par glisser une URL vers OBS prend 800x600 par défaut ; la page s'y adapte, mais je n'ai pas pu l'essayer), Edge sous Windows, l'envoi depuis un invité vers `localhost` (Chrome peut demander l'accès au réseau local), le glisser d'une carte entre deux fenêtres du navigateur (simulé par événements, pas à la souris). **Interprétation à confirmer** : « glisser-déposer des avatars dans OBS » a été compris comme « glisser un avatar de la bibliothèque vers l'import OBS » (et non « glisser vers la fenêtre d'OBS elle-même »).

---

## V34.9 — 15 novembre 2026 (mineure : réglages rangés, pseudo dans Participants, chat, PiP)

**Modifié**
- `public/index.html` : « Affichage » rangé en 3 groupes ; réglages du chat (position, tailles) déplacés dans la section « Chat : apparence, son et notifications » ; cases « Avatars des participants » et « Partages d'écran » déplacées de « Salle » vers Affichage ; « Mon pseudo dans cet appel » déplacé de « Salle » vers « Participants » ; boutons PiP (Affichage et actions de salle). Tous les identifiants sont conservés, aucun doublon.
- `public/chat-tools.js` : chat remis à gauche après la colonne de droite = juste après « Participants » (avant : tout en bas du rail).
- `public/share-tools.js` : les boutons PiP rapides déclenchent le bouton picture-in-picture existant.
- `public/style.css` : style du pseudo dans Participants ; bouton « couper le son des partages » du bas masqué sur écran large (le bouton du rail, dans les actions de salle et visible rail replié, le pilote).
- `tests/media-features.test.js` : structure adaptée (pseudo dans Participants).
- `docs/backlog-v35.md` : détection de jeu reformulée en règle générique launcher → application ; livraisons notées.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `CHANGELOG.md`, `package.json`, `package-lock.json` : version 34.9.0, nom Webrtc V34.9, `tests/v34-9.test.js` ajouté à `npm test`.

**Ajouté**
- `tests/v34-9.test.js` : vérifie la nouvelle organisation (groupes, déplacements, absence d'id en double), le retour du chat et le PiP rapide.

**Supprimé** : aucun fichier (le pseudo et deux cases ont changé de section, la coupure du son des partages du bas est masquée, pas retirée).

**Non testé** : tout visuellement et en vrai navigateur ; le rendu du rail replié avec le bouton de coupure du son des partages ; l'ordre exact des sections après le retour du chat. **Non fait** : détection de jeu, sons imposés par l'hôte, mode scène, glisser-déposer des avatars.

---

## V34.8 — 14 novembre 2026 (mineure : chargement du profil, chat, raccourcis visibles, plan V35)

**Modifié**
- `public/profile-sync.js` : message « chargement en cours » visible (bandeau en haut de la page) pendant « Retrouver mon fichier », « Créer mon fichier » et « Récupérer mon profil » ; le message précise que le pseudo sera mis à jour. Cause : ces opérations prenaient du temps sans rien afficher et on croyait que rien ne se passait.
- `public/client.js` et `public/chat-tools.js` : le champ de saisie du chat prend le focus sans faire défiler le panneau (`preventScroll`). Essai de correction du chat à droite dont la saisie sortait de la vue ; **cause non reproduite**.
- `public/index.html` et `public/shortcuts-menu.js` : bouton « Raccourcis » dans les actions de la salle (le menu était enfoui dans les réglages).
- `tests/`, `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md`, `CHANGELOG.md`, `package.json`, `package-lock.json` : version 34.8.0, nom Webrtc V34.8, `tests/v34-8.test.js` ajouté à `npm test`.

**Ajouté**
- `tests/v34-8.test.js` : vérifie le chargement du profil, le focus du chat et le bouton raccourcis.
- `docs/backlog-v35.md` : plan détaillé des demandes non faites (détection de jeu, réorganisation des réglages, sons imposés par l'hôte, mode scène en 5 étapes) et questions à trancher.

**Supprimé** : aucun.

**Vérifié sans changement** : les raccourcis clavier ne volent pas la frappe dans un champ texte (`isTypingTarget` renvoie déjà vrai pour les champs texte, y compris avec AltGr).

**Non fait** : détection de jeu, réorganisation des réglages, sons imposés par l'hôte, mode scène, glisser-déposer des avatars (option à préciser), cause du chat bloqué. **Non testé** : tout en vrai navigateur.

---

## V34.7 — 14 novembre 2026 (mineure : caméra activée seulement quand nécessaire)

**Pourquoi** : retour de V34.6 : ne pas activer la fonction caméra par défaut ; la caméra doit s'activer quand c'est nécessaire.

**Modifié**
- `public/client.js` : fonction caméra de nouveau coupée par défaut (retour à l'état d'avant V34.6) ; nouvelle `cameraAutoEnableAllowed()` ; `setRemoteCameraState` active la fonction (sans la mémoriser) dès qu'un participant allume sa caméra, avec un message dans la barre d'état ; un choix explicite « coupée » mémorisé est respecté.
- `tests/emotes-camera.test.js` : assertions caméra adaptées (coupée par défaut, activation automatique).
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md` : nom Webrtc V34.7 et note.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.7.0.

**Ajouté** : aucun.

**Supprimé** : aucun.

**Non testé** : le comportement en appel réel avec deux personnes. Limite : activer la fonction affiche aussi mon propre bouton caméra ; elle ne s'active pas si la case a été décochée volontairement.

---

## V34.6 — 14 novembre 2026 (mineure : caméras, avatars supprimés, emotes)

**Modifié**
- `public/client.js` : fonction caméra activée par défaut (`loadCameraFeaturePreference`, sauf choix contraire mémorisé) car cachée sur toute nouvelle adresse, les caméras des autres n'apparaissaient pas ; ID d'emote jusqu'à 64 caractères (Twitch `emotesv2_` = 41, refusé avant) ; nouvelle `upscaleEmoteUrl` (Discord `size=128&quality=lossless`, 7TV 4x, Twitch 3.0, BTTV 3x, FFZ 4) appliquée à l'affichage et à l'ajout ; préférence `emoteSize` (24 à 96 px, 40 par défaut).
- `public/emote-avatar.js` : même limite d'ID (64) pour l'import d'emote en avatar.
- `public/chat-tools.js`, `public/index.html`, `public/style.css` : réglage « Taille des emotes dans une phrase » (curseur) et variable `--chat-emote-size` ; les emotes seules gardent « Taille des GIF et emotes ».
- `public/profile-sync.js` : la copie serveur reflète le navigateur au lieu de fusionner avec l'ancienne copie (la fusion ressuscitait les avatars supprimés, les « suppressions à retenir » étant déjà effacées par l'enregistrement du fichier).
- `tests/profile-server.test.js` : assertion adaptée (plus de fusion).
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md` : nom Webrtc V34.6 et notes.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.6.0, `tests/emotes-camera.test.js` ajouté à `npm test`.

**Ajouté**
- `tests/emotes-camera.test.js` : teste `upscaleEmoteUrl` (code réel), l'ID Twitch long, le réglage de taille, la caméra par défaut et l'absence de fusion serveur.

**Supprimé** : aucun.

**Non testé** : tout en vrai navigateur et avec les vrais serveurs Discord / Twitch / 7TV (pas de réseau ici). La cause de la caméra est une piste logique (option désactivée par défaut), non reproduite. Si les emotes ne s'importent toujours pas, il faut le message d'erreur exact (console F12).

---

## V34.5 — 13 novembre 2026 (mineure : sécurisation de la copie du profil)

**Pourquoi** : la route `/api/profile` (V34.3) acceptait n'importe quel envoi : écrasement des profils par une page d'un autre site, remplissage du disque, requêtes en rafale.

**Modifié**
- `server.js` : `/api/profile` (GET et POST) exige l'en-tête `X-WRTC: 1` et refuse toute requête dont l'`Origin` n'est pas le site lui-même ; profil limité à 20 Mo, 200 profils et 500 Mo au total (413 / 507) ; 60 requêtes par minute et par adresse (429, adresse Cloudflare lue dans `cf-connecting-ip`).
- `public/profile-sync.js` : chaque appel vers `/api/profile` envoie l'en-tête `X-WRTC`.
- `tests/profile-server.test.js` : assertions sur les protections.
- `README.md`, `AGENTS.md`, `docs/ETAT-ET-SUITE.md`, `docs/GUIDE-PROJET.md` : sécurité décrite, reste ouvert noté, nom Webrtc V34.5.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.5.0.

**Ajouté** : aucun.

**Supprimé** : aucun.

**Reste ouvert** : le pseudo est la seule clé (pas de code secret) ; `POST /api/overlay-server` reste appelable depuis un autre site (nécessaire pour l'invité). **Non testé** : les protections en conditions réelles (seules les vérifications du code et la suite de tests ont été faites) ; le profil le plus lourd pourrait dépasser 20 Mo (la sauvegarde serveur échouerait alors, le fichier local reste intact).

---

## V34.4 — 13 novembre 2026 (mineure : note de décision, aucun changement de code)

**Pourquoi** : consigner la limite connue du profil serveur (un autre hôte n'a pas ta copie) et les pistes retenues pour plus tard ; décision : on reste ainsi pour le moment.

**Modifié**
- `docs/ETAT-ET-SUITE.md` : section « À faire plus tard — profil chez un autre hôte » (situation actuelle, 3 pistes).
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md` : nom et version Webrtc V34.4.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.4.0.

**Ajouté** : aucun.

**Supprimé** : aucun.

**Non testé** : sans objet (documentation).

---

## V34.3 — 13 novembre 2026 (mineure : profil récupérable en un clic, lanceur remis comme avant)

**Pourquoi** : retour demandé à l'ancien comportement du lanceur (V34.2 ouvrait le navigateur sur l'adresse locale). Le vrai besoin : que personne n'ait plus à chercher son fichier de profil. Le navigateur ne permet pas de rouvrir un fichier du disque par son chemin (même connu) : une fenêtre de sélection est inévitable. Solution : une copie du profil sur le serveur.

**Modifié**
- `launcher/Launcher.ps1` : retour exact à V34.1 (case « adresse locale » et préférence `localBrowser` retirées, fenêtre remise à sa taille).
- `server.js` : routes `GET /api/profile?name=` et `POST /api/profile?name=` (profil validé, écriture atomique, fichier nommé par empreinte SHA-256 du pseudo, dans `data/profiles/`).
- `public/profile-sync.js` : copie du profil sur le serveur après chaque changement (fusion sans rien retirer) ; bandeau « Profil trouvé sur le serveur pour « pseudo » » avec le bouton **Récupérer mon profil** (un clic, applique le profil puis recharge) ; si le serveur ne connaît pas le pseudo, la copie est créée. Aucun envoi tant que l'adresse n'a pas récupéré / créé le profil du pseudo (le profil enregistré ne peut pas être écrasé par des réglages par défaut).
- `tests/session34.test.js` : assertions de V34.2 retirées.
- `.gitignore` : `data/profiles/`.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md` : profil serveur décrit, mention de l'adresse locale retirée, nom Webrtc V34.3.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.3.0, `tests/profile-server.test.js` ajouté à `npm test`.

**Ajouté**
- `tests/profile-server.test.js` : routes serveur, bouton, règle de sécurité, retour du lanceur.

**Supprimé** : aucun fichier (la case « adresse locale » de V34.2 est retirée du lanceur).

**Non testé** : le bandeau et le bouton dans un vrai navigateur, le lanceur PowerShell. **Limites** : la copie est sur le serveur de l'hôte (un autre hôte a sa propre copie) ; le pseudo sert de clé sans mot de passe, donc quelqu'un qui connaît ton pseudo peut récupérer ou remplacer ton profil sur ce serveur (acceptable entre amis, à durcir si besoin).

---

## V34.2 — 13 novembre 2026 (mineure : fichier de profil retrouvé automatiquement)

**Pourquoi** : `public/profile-sync.js` mémorise la référence du fichier de profil (réglages, presets) dans le stockage du navigateur, propre à l'adresse du site. Le lien Cloudflare temporaire change à chaque lancement et le lanceur y ouvrait le navigateur : le bandeau « Retrouver mon fichier » revenait donc à chaque fois, et réglages et avatars locaux repartaient de zéro.

**Modifié**
- `launcher/Launcher.ps1` : nouvelle case « Mon navigateur utilise l'adresse locale (stable) », cochée par défaut et mémorisée (`localBrowser` dans `launcher-prefs.json`). Le navigateur s'ouvre sur `http://localhost:PORT` (adresse qui ne change jamais) et le lien public est copié pour les amis. Case décochée : ancien comportement (page d'attente puis lien public). Fenêtre agrandie de 56 px pour la case.
- `tests/session34.test.js` : vérifie la nouvelle case et l'ouverture sur l'adresse locale.
- `README.md`, `AGENTS.md`, `docs/GUIDE-PROJET.md`, `docs/ETAT-ET-SUITE.md` : option décrite, nom Webrtc V34.2.
- `CHANGELOG.md`, `package.json`, `package-lock.json` : cette entrée, version 34.2.0.

**Ajouté** : aucun.

**Supprimé** : aucun.

**Non testé** : le lanceur PowerShell (jamais exécuté ici) et le comportement réel de Chrome / Edge avec le fichier de profil. **Limite** : un invité qui rejoint par un lien temporaire change d'adresse à chaque lancement de l'hôte et doit toujours cliquer « Retrouver mon fichier » ; avec un lien fixe (`tunnel.json`) son adresse reste stable.

---

## V34.1 — 11 novembre 2026 (mineure : trace renforcée des modifications)

**Modifié**
- `AGENTS.md` : règle explicite : tout agent note chaque fichier modifié / ajouté / supprimé ; tout changement, même minime, change la version, sans jamais hésiter ni demander ; procédure de livraison en 6 étapes.
- `README.md` : version V34.1 et chemin du projet.
- `docs/GUIDE-PROJET.md` : chemin du projet (Webrtc V34.1).
- `docs/ETAT-ET-SUITE.md` : chemin du projet et ligne V34.1.
- `CHANGELOG.md` : règle renforcée, format avec rubriques Modifié / Ajouté / Supprimé, cette entrée.
- `package.json` et `package-lock.json` : version 34.1.0 ; script `npm run manifest` ; `tests/versioning.test.js` ajouté à `npm test`.

**Ajouté**
- `scripts/manifest.js` : calcule la liste des fichiers du projet avec leur empreinte SHA-256 (hors dépendances, données, secrets et journaux).
- `tests/versioning.test.js` : échoue si un fichier est changé sans nouvelle version, ou si un fichier ajouté / supprimé / modifié n'est pas cité dans l'entrée de la version courante.
- `docs/fichiers.json` : état de la dernière version livrée (généré par `npm run manifest`, jamais édité à la main).

**Supprimé** : aucun.

**Non testé** : la règle ne contrôle que les fichiers du projet ; elle ne peut pas empêcher un agent qui n'applique pas `AGENTS.md` de livrer sans lancer `npm test`.

---

## V34.0 — 11 novembre 2026 (majeure : lanceur unique, lien OBS fixe, nouveau nom)

Fin de la session 33 (TURN) :
- Le serveur écarte les entrées TURN invalides de `turn.json` / `TURN_SERVERS` et dit lesquelles dans sa console.
- Le navigateur retombe sur la connexion directe si la configuration ICE est refusée.
- Lanceur « avec TURN » : relais forcé (`iceTransportPolicy: relay`) seulement si au moins un vrai TURN est valide.
- `turn.json` : ajout des variantes `?transport=udp` et `?transport=tcp` d'ExpressTURN.
- Messages TURN dans la barre d'état (identifiants refusés 401, serveur injoignable 701).
- Repli automatique sur la connexion directe si le relais n'aboutit pas (aucun candidat relay, ou pas de connexion après 12 s).
- Nouvelle page `public/turn-test.html` : teste chaque adresse TURN (UDP puis TCP) et donne un verdict.

Session 34 :
- **Lanceur unique** `Lancer WebRTC.vbs` + `launcher/Launcher.ps1` (double-clic direct, plus rapide qu'un `.bat`). Cases : accès (temporaire / fixe / local), TURN, arrière-plan, navigateur ; options en ligne de commande `--auto --turn --background --no-tunnel --temporary --no-browser`.
- **Options avancées** dans le lanceur : port, `turn.json`, `cloudflare-turn.json`, `tunnel.json`, `giphy.json`, `overlay-server.json`.
- **Indications de chargement** : « Chargement des réglages en cours... », « Enregistrement des réglages en cours... », « Chargement du TURN en cours... », puis le résultat (fichiers trouvés/absents, « TURN chargé : N adresse(s) »).
- Détection d'un ancien serveur (autre dossier ou TURN différent) avec proposition de le redémarrer.
- **Interface du lanceur refaite** : bandeau, groupes Accès / Options, boutons plats, options avancées en sections.
- **Purge** : suppression des 5 anciens lanceurs de la racine, de `Launcher-arriere-plan.ps1`, `Choisir-le-mode.ps1`, `Launcher.cs`, `build-launcher.bat`, `app.manifest`, `launcher/ancien/`, `portable/`, `scripts/build-portable.js` et du script npm `build:portable`.
- **Lien OBS fixe** : toujours `http://localhost:3000/overlay.html#follow=<clé>` ; pont `public/overlay-bridge.js` + routes `/api/overlay-server` (GET/POST) et CORS sur `/api/obs-avatar` pour qu'un invité suive le site de l'hôte.
- `giphy.json` créé avec la clé Giphy du projet.
- **Versionnage** : version `34.0.0` dans `package.json`, affichée « V34.0 » (page d'accueil, console, `/api/version`) ; ce fichier `CHANGELOG.md` ; règle dans `AGENTS.md` ; projet renommé « Webrtc V34.0 ».
- Tests : ajout de `tests/session34.test.js` ; `session13` et `media-features` adaptés ; `room-reconnect` exige le module `ws` (absent du bac à sable).
- **Non testé** : le lanceur PowerShell (jamais exécuté, pas de Windows ici), le pont OBS entre deux machines, le vrai TURN ExpressTURN (pas de réseau).
