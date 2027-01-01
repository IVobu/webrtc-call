# État du projet et suite — WebRTC Call

Mis à jour le 6 décembre 2026 (V35.14 : profil écrit par le serveur local de chaque PC). **Ce document est la référence : si un autre document dit autre chose, c'est celui-ci qui est à jour.**
Périmètre : site pour PC, avec un repli clair sur téléphone.

## 1. Où nous sommes

Le dossier de travail **`C:\Users\Nobu\Downloads\WBRTCUPDATE\Webrtc V34.14 - ODS`** n'est pas un dépôt Git : il n'y a ni commit ni branche. L'ancienne copie `...\Webrtc V34.14` reste la version précédente. Le code est cohérent : `node --check` valide, identifiants HTML/JS concordants, et **les 43 suites de `npm test` passent** (dernière exécution : 4 décembre 2026). Les limiteurs réseau/CPU ont été retirés en session 13 ; le mode éco est autonome.

## 1 bis. V35.0 — ce qui est fait

| Demande | État | Fichiers |
|---|---|---|
| Exporter le journal du chat (`.txt` / `.json`) | Fait, testé par `chat-journal.test.js` | `public/chat-journal.js`, `public/client.js`, `public/index.html`, `public/style.css` |
| Profil | **Fichier local uniquement** depuis la V35.4 : aucune copie serveur, aucun pseudo ; depuis la V35.5, autorisation d'écriture dans un clic séparé ; depuis la V35.6, secours **« Choisir en écriture »** quand le navigateur ne redemande plus, import en lecture seule et sans rechargement pendant un appel | `public/profile-sync.js`, `public/index.html`, `server.js`, `tests/profile-server.test.js`, `tests/session18.test.js` |
| Firefox ne partage pas l'écran | Essais successifs sans audio/cursor, message explicite | `public/client.js` |
| Partager l'écran depuis un téléphone | Impossible dans les navigateurs Android ; message clair + caméra. iPhone/iPad : Safari à jour | `public/mobile.js`, `public/mobile.css` |
| Quitter le site sur téléphone | Balise `sendBeacon` vers `/api/leave` avec jeton par participant | `server.js`, `public/client.js` |
| Raccourcis hors focus | Globaux via le lanceur Windows (`RegisterHotKey` + serveur local) | `launcher/Launcher.ps1`, `server.js`, `public/client.js` |
| Glisser un avatar vers OBS | Source navigateur directe (`text/uri-list`, `layer-name`, largeur, hauteur) ; ancien glisser « Amé » supprimé | `public/client.js`, `public/style.css`, `public/obs-import.html` |
| Mode scène + fond vert | Fond vert de scène pour OBS + retrait du fond vert par partage (seuil/lissage) | `public/chroma-key.js`, `public/client.js`, `public/index.html`, `public/style.css` |

**Non testé en vrai** : les raccourcis globaux Windows (combinaison déjà prise), le glisser vers OBS, Firefox réel, un vrai téléphone, une vraie caméra avec fond vert. Voir `CHANGELOG.md` V35.0.

## 1 ter. V35.1 - import du profil en lecture seule

Le dossier `Documents` peut être protégé par le **Contrôle des dossiers** de Windows (ou par OneDrive) : le navigateur ouvre bien le fichier, mais refuse l'écriture. Avant, `linkExisting` revenait sans rien faire et le clic semblait sans effet. Désormais, `public/profile-sync.js` importe quand même les réglages et les avatars en **lecture seule**, puis affiche un avertissement dans le bandeau : déplacer le fichier dans un dossier non protégé (par exemple `Téléchargements`) et le relier pour retrouver la sauvegarde automatique. Testé avec le fichier réel de 16 Mo : pseudo Nobu, 19 avatars et avatar actif restaurés. Voir `CHANGELOG.md` V35.1.

## 1 quater. V35.2 - import pendant un appel

Un import explicite du fichier de réglages appelait `reloadOnce(true)` même pendant un appel : la page se rechargeait et la communication était coupée. Désormais, `public/profile-sync.js` détecte l'appel (`inCall()`) : les réglages et les avatars sont appliqués et annoncés, mais la page **ne se recharge pas**. Un message indique que le reste sera visible après l'appel. Testé dans un navigateur isolé avec l'écran d'appel visible : le marqueur de page reste présent, le pseudo importé est appliqué et le message « tu n'as pas été déconnecté » s'affiche. Voir `CHANGELOG.md` V35.2.

## 1 quinquies. V35.4 - retour au profil fichier uniquement

La V35.3 avait rétabli une copie serveur par pseudo comme secours. À la demande de l'utilisateur, cette piste est **abandonnée** : le fichier local suffisait, il fallait surtout réparer son import. `server.js` ne contient plus les routes `GET/POST /api/profile` ; `public/profile-sync.js` ne contient plus `restoreFromServer`, `pushToServer`, `checkServer`, `scheduleServerSave`, `serverTick`, `serverOffer` ni la clé `wrtc-profile-server-v1` (purgée au démarrage). `public/index.html` n'a plus le bouton « Profil serveur ». Aucun réglage n'est envoyé au serveur et aucun pseudo ne sert de clé.

Les correctifs utiles sont conservés : sélecteur ouvert sur **Téléchargements** avec un nouvel identifiant, import en lecture seule avec message explicite, refus d'écriture à la création signalé, bandeau visible en mode manuel Firefox/téléphone, et import pendant un appel **sans rechargement**. Les anciennes copies de `data/profiles/` ne sont plus lues ni exposées ; elles peuvent être supprimées sans toucher aux fichiers locaux des personnes. Testé : `npm test` (43 suites), `profile-server.test.js` vérifie l'absence des routes et fonctions serveur, et un nouvel onglet local ne propose plus que le fichier. Voir `CHANGELOG.md` V35.4.

## 1 sexies. V35.5 - autorisation d'écriture et fichier dans Documents

Le vrai blocage n'était pas le Contrôle des dossiers de Windows : le journal Defender montre qu'Opera GX a été autorisé le 2 décembre 2026 à 20:48, puis le fichier Documents a été écrit à 20:50. Le problème est côté navigateur : `showOpenFilePicker({ mode: "readwrite" })` **n'accorde pas** l'écriture (l'option `mode` n'existe que pour `showDirectoryPicker`). `hasWriteAccess` appelait donc `requestPermission` juste après le sélecteur, alors que le geste utilisateur était déjà consommé ; le navigateur refusait, et l'application importait en lecture seule. C'était particulièrement visible sur un nouveau lien public, qui est une **nouvelle origine** et n'a donc aucun handle mémorisé.

La V35.5 garde le handle sélectionné, affiche le bouton **« Autoriser l'écriture »** et demande `requestPermission` dans un clic séparé. Une fois accordée, la sauvegarde automatique reprend dans le même fichier. Le sélecteur « Ouvrir » propose **Documents** ; « Créer mon fichier » reste sur **Téléchargements** comme repli. Si Windows bloque vraiment l'écriture, un message explicite propose d'autoriser le navigateur dans l'Accès contrôlé aux dossiers ou de créer le fichier dans Téléchargements. L'import en lecture seule reste disponible via « Lire sans sauvegarder ».

Limite à retenir : un lien Cloudflare **temporaire** change à chaque lancement ; le fichier et l'autorisation sont liés à l'adresse du site, donc il faut le relier à chaque nouveau lien. Un tunnel public fixe (`tunnel.json`) évite cette répétition. Testé : `npm test` (43 suites), `npm run verify` en local et sur le lien public, et un passage dans un navigateur Chromium isolé (origine neuve, handle OPFS, permissions simulées) : le sélecteur ne demande plus l'écriture, le bouton « Autoriser l'écriture » la demande dans un clic, l'état passe à actif et le fichier est réécrit. Le clic réel dans Opera GX avec le fichier Documents et le sélecteur natif Windows reste **à valider par l'utilisateur** sur le lien public. Voir `CHANGELOG.md` V35.5.

## 1 septies. V35.6 - secours quand l'autorisation ne s'affiche plus

Symptôme observé : le bandeau dit « autorisation refusée » mais Opera GX n'affiche aucune demande. Cause probable : après un refus (ou un clic sur « Bloquer »), le navigateur a mémorisé le refus pour ce fichier ; `requestPermission` renvoie alors `denied` sans réafficher la fenêtre. La demande ne peut plus aboutir sur ce handle.

La V35.6 ajoute un secours dans `public/profile-sync.js` :
- `relinkForWrite()` ouvre `showSaveFilePicker({ startIn: "documents", suggestedName: "webrtc-call-reglages.json" })`. Le sélecteur d'enregistrement accorde l'écriture dans le même geste. La personne sélectionne le **même fichier** et confirme **« Remplacer »** ; le fichier est relu avant la première écriture, donc il n'est pas vidé.
- `writeDenied` suit le refus mémorisé : le message explique la situation et le bouton **« Choisir en écriture »** remplace **« Autoriser l'écriture »**, qui ne peut plus demander.
- Un bouton permanent **« Autoriser l'écriture » / « Choisir en écriture »** apparaît dans **Réglages > Sauvegarde**, même après « Plus tard ».

Le bouton `profile-authorize` et le bandeau utilisent tous les deux ce secours. Testé : `npm test` (43 suites), `npm run manifest` (V35.6, 137 fichiers), `npm run verify` en local et sur le lien public, et une simulation dans un Chromium isolé sur `http://localhost:3000` : un faux handle refuse l'écriture, le bandeau affiche **« Choisir en écriture »**, le faux sélecteur d'enregistrement accorde l'écriture, l'état passe à `active` et 492 octets sont écrits. Si le sélecteur d'enregistrement est lui aussi bloqué, il faut autoriser **« Modification de fichiers »** dans les réglages du site (`opera://settings/content/filesystem`) ou utiliser Chrome/Edge. Le clic réel dans Opera GX avec le sélecteur natif Windows reste **à valider par l'utilisateur**. Un lien Cloudflare temporaire reste une nouvelle origine : le fichier doit être relié à chaque nouveau lien. Voir `CHANGELOG.md` V35.6.

## 1 octies. V35.7 - écriture du profil fiable et vérifiée

Symptôme : le profil importé ne s'écrivait plus (utilisateur et invités) ; la demande d'écriture d'Opera GX n'apparaissait plus ou « semblait activée » sans modifier le fichier. Causes corrigées dans `public/profile-sync.js` : demande d'écriture lancée en même temps que `storage.persist()` (la première pouvait revenir `denied` à tort), sélecteur d'ouverture en lecture seule suivi d'une seconde demande, aucune vérification de l'écriture, erreur réelle non affichée. Désormais : « Retrouver mon fichier » utilise le sélecteur d'enregistrement (écriture accordée dans le même geste), les deux boutons d'autorisation restent disponibles, chaque sauvegarde est relue (taille) et le panneau affiche heure + taille, ou « Modifications NON sauvegardées ». « Télécharger une copie » sert de secours. **À valider par l'utilisateur** dans Opera GX avec le fichier Documents réel. Voir `CHANGELOG.md` V35.7.

## 1 nonies. V35.8 - erreur Cloudflare 1015, lien OBS et salle

Le long-polling de Socket.io multipliait les requêtes HTTP à travers le lien `trycloudflare.com` : Cloudflare répondait 1015 (limite de débit) et la source OBS restait sur « Connexion à la salle ». `public/client.js` et `public/overlay.js` utilisent maintenant WebSocket seul pour un serveur distant, avec relances espacées et message d'erreur lisible dans OBS. **À valider en vrai** avec un lien Cloudflare neuf : attendre que le blocage 1015 en cours expire (quelques minutes sans requêtes). Voir `CHANGELOG.md` V35.8.

## 1 decies. V35.9 - chargement du profil séparé de la sauvegarde

Un fichier ouvert n'était chargé qu'après l'autorisation d'écriture, et tous les boutons parlaient de sauvegarde. Désormais `public/profile-sync.js` charge le profil en lecture dès l'ouverture (fenêtre Ouvrir normale) ; un seul bouton **« Activer la sauvegarde »** active ensuite l'écriture automatique. **À valider en vrai** dans Opera GX. Voir `CHANGELOG.md` V35.9.

## 1 undecies. V35.14 - copie de sécurité du profil par le serveur local

Les autorisations d'écriture du navigateur ne suffisaient pas. `server.js` écrit maintenant `data/local-profile/webrtc-call-reglages.json` pour le navigateur de la même machine (route `/api/local-profile`, refusée via le tunnel) et `public/profile-sync.js` l'envoie à chaque changement et le recharge au démarrage. **À valider en vrai** avec le lanceur Windows et un invité derrière un lien Cloudflare. Voir `CHANGELOG.md` V35.14.

| Domaine | État |
|---|---|
| Connexion (R1, R2) : reconnexion à la salle, reprise des connexions P2P | Écrit, testé en simulation. **À valider en vrai** (coupure réseau) |
| Périphériques (D1, D2) | Écrit, testé en simulation. **À valider en vrai** (casque débranché) |
| Scène de partage (S1, S2, H1, H2, H4, I2, O1, O5) | Fait. Épinglage retiré (O6) |
| Voix et avatars (V1, V2, A1 à A8, K2, L1, L4) | Fait |
| Chat, murmures, renommage, sons de présence (J1, G1, G3, G4) | Fait |
| Performance (PF-1, PF-2, K1) | Mode éco autonome (140p, 1 i/s, 200 kb/s à l'envoi et à la réception). Les limiteurs réseau/CPU ont été **supprimés en session 13** |
| **Mode éco (K1)** | Fait, testé en simulation (`eco-profile`, `media-features`). **À valider en vrai** à deux |
| Micro : filtres (M2), porte de bruit (M3), Deafen (L5) | Fait. **L5 complet depuis la session 6** : images d'avatar dédiées « micro coupé » et « sourd » (facultatives) par preset, à valider à l'œil |
| Réglages regroupés (M1), libellés clarifiés (N1, N2, N5, Q4), défilement discret (Q1), volume participant lisible (Q6) | Fait |
| Sécurité du relais (SEC-1) | Fait |
| Volume par partage (N4) | Le curseur « Envoi » par partage a été retiré en session 13 : le niveau envoyé est stabilisé automatiquement (session 28). Chaque spectateur règle son volume de réception 0–200 %, mémorisé par partage. **À valider à l'oreille** à deux |
| Hébergement par un tiers (X2) | Remplacé par le lanceur unique (paquet portable supprimé en session 34) |
| Icône près de l'horloge (X1 option C) | Écrit, **non testé sous Windows** |

## 2. À vérifier chez vous avant de conclure

Ces vérifications ne peuvent pas tourner dans l'environnement de travail (pas de réseau, pas de navigateur).

1. `npm install && npm test` : les 43 suites passent au 30 novembre 2026.
2. `npm run verify` avec le serveur lancé.
3. `npm run test:audio` (obligatoire pour R1/R2) si Chrome/Edge est disponible.
4. Essais à la main après `Ctrl+Shift+R` :
   - couper le Wi-Fi 10 s chez l'un des deux : l'audio reprend seul ;
   - débrancher puis rebrancher le casque ;
   - glisser les poignées de coin d'un partage (S1) ;
   - molette, double-clic, bouton « Plein écran », Échap ;
   - Deafen : plus aucun son, puis retour avec les mêmes volumes et muets individuels ;
   - porte de bruit : régler le seuil avec le VU-mètre, vérifier que la voix ne se coupe pas ;
   - avatar PNG détouré (L2) : aucun fond gris à la parole, ni au repos ;
   - `Tray.bat` sous Windows.
5. Version de travail : `C:\Users\Nobu\Downloads\WBRTCUPDATE\Webrtc V34.14 - ODS` (dossier non Git : aucun commit possible). Ne jamais restaurer une ancienne version de `client.js`, `style.css` ou `index.html`. Lanceur Windows : `Lancer WebRTC.vbs`.

## 3. Où nous allons

| Ordre | Chantier | Détail | Difficulté |
|---|---|---|---|
| 1 | Validation chez vous (section 2) | Condition pour dire « 100 % fonctionnel » | — |
| 2 | ~~L5 (fin)~~ | ~~Images d'avatar dédiées muet/sourd~~ : fait en session 6 (voir section 6) | — |
| 3 | ~~N4~~ | ~~Volume sortant par partage~~ : fait en session 5 | — |
| 4 | ~~L6, Q3~~ | **Abandonnés** (décision du 25 octobre 2026, session 6) : on les oublie, on n'y revient pas | — |
| 5 | X1 | `.exe` (option A Node empaqueté ou B Electron) : **reporté, on verra plus tard** (décision du 25 octobre 2026) | L |
| 5b | ~~LIM~~ | Limiteurs réseau/CPU : **supprimés en session 13**. Le mode éco autonome les remplace ; plus rien à valider de ce côté | — |
| 6 | TURN | Serveur TURN pour les appels entre deux box : **abandonné pour l'instant** ; à faire dans très longtemps, ou pas du tout (on s'en fiche) | M |
| 7 | Optionnels | Qualité d'émission par partage (PA-2b), finitions mobiles | — |

## 4. Questions pour vous

1. ~~**L6**~~ : abandonné (décision du 25 octobre 2026).
2. ~~**Q3**~~ : abandonné (décision du 25 octobre 2026).
3. **L2** : le fond gris a-t-il disparu avec un PNG détouré ? Sinon, une capture d'écran ou le type de fichier m'aidera.
4. **M3** : le seuil de la porte de bruit par défaut (12) vous convient-il ?
5. **X1** : reporté, à trancher plus tard (option A ou B, Node installé ou non).

## 5. Session 6 — L5 (images muet / sourd)

- Nouveaux champs de preset **facultatifs** : `mutedImage` et `deafenedImage` (le nom `muted`/`deafened` reste réservé aux booléens d'état). Stockés dans IndexedDB (`avatar-store.js`), exportés et importés avec le preset (`.preset.json`), relayés aux autres participants dans le profil d'avatar et à la source OBS.
- Choix de l'image par `AvatarAnim.pickImage(profil, état)` (`avatar-anim.js`, partagé par l'appel, la fenêtre des presets et l'overlay). Priorité : **sourd > muet > parle > repos**. Sans image dédiée, comportement identique à avant (un sourd qui parle reste animé) ; sourd sans image « sourd » mais avec image « muet » : l'image « muet » est utilisée.
- Fenêtre des presets : deux champs d'import avec aperçu et bouton « Retirer », et un sélecteur « Aperçu de l'état » (Normal / Micro coupé / Sourd).
- Overlay OBS : le serveur mémorise `muted`/`deafened` par pair et émet un message léger `overlay-audio` (sans renvoyer les images) à chaque changement.
- Test : `tests/avatar-state-images.test.js` (priorités, replis, concordance des identifiants, relais serveur/overlay), ajouté à `npm test`.
- **À valider chez vous** : importer une image « micro coupé » et une « sourd », couper le micro puis activer Deafen à deux, vérifier la tuile, la bande d'avatars et la source OBS.

## 6. Session 6 (suite) — raccourcis, `aa.webp`, état du « New MAJ TODO »

**Raccourcis (A7, demande du 25 octobre 2026)** : un raccourci peut être une touche seule ou une combinaison (Ctrl, Alt, Maj, Méta), « tant que c'est bon ». `avatar-shortcuts.js` accepte désormais toute touche principale : chiffres, lettres, F1 à F24, pavé numérique (dont + − × ÷ . Entrée), flèches, ponctuation, Début/Fin/Page préc./suiv., Inser/Suppr. Refusés : modificateurs seuls, Tab, Échap (annule la capture) et les combinaisons réservées au navigateur (F5, Ctrl+C, Ctrl+Maj+T…). Espace, Entrée, Retour arrière et Suppr exigent un modificateur (seuls, ils activent déjà les boutons). Test étendu dans `tests/avatar-shortcuts.test.js`.

**`aa.webp` (« n'affiche rien »)** : fichier WebP animé de 1000×1000, 4 images, 3,2 Mo, images 2 à 4 de 918×1000 sans fusion. Avec un codec WebP de substitution (Pillow), la chaîne de recompression du projet le ramène à ~800 Ko, 769×769, 4 images, et le résultat se rouvre correctement : la logique (décodage, composition, réassemblage) est bonne pour ce fichier. **Non vérifié : le décodeur du vrai navigateur.** Si l'import n'affiche toujours rien chez vous, le repli automatique garde la première image et le message d'état le dit ; dans ce cas, noter le message affiché sous le champ d'import.

**Risque noté** : avec L5, un profil d'avatar peut contenir 4 images de 1,4 Mo chacune (~5,6 Mo), proche de la limite Socket.io de 6 Mo (`maxHttpBufferSize`). Un profil trop lourd serait ignoré sans message. À traiter si des avatars lourds sont utilisés partout : plafonner les images muet/sourd ou baisser la limite par image.

**État du « New MAJ TODO »** (`docs/New_MAJ_TODO.txt`, comparaison faite par lecture du code, **pas dans un navigateur**) :

| Demande | État |
|---|---|
| Raccourcis sans Alt, touche seule ou combinaison | Fait (session 6) |
| Avatar pour muet et sourd | Fait (session 6, L5) |
| Option 1 FPS | Présente dans le code |
| Ressort vers le haut, bounce seulement repos → parle, réglages d'avatar en appel | Présents dans le code ; à valider à l'œil |
| Icône plein écran, rangement des partages, murmure à côté du participant, œil par stream, renommage local, messages « X a rejoint/quitté », fichiers dans le chat, masquage de la bande d'avatars, œil du code | Présents dans le code ; à valider à l'œil |
| Qualité de réception pour tous les participants à la fois | Fait (session 7) |
| Zoom : fenêtre au clic gauche, image au clic milieu | Fait (session 7) |
| Plein écran : options de survol seulement si la souris bouge | Fait (session 7) |
| Retirer « Performance de mon partage » | Fait (session 7) |
| Fenêtre de recherche de GIF (Klipy), favoris, aperçu des liens GIF | À faire (purement bonus) |
| Qualité d'envoi qui ne baisse pas chez les autres, GIF/WebP immobiles dans le chat, petit rectangle gris en fenêtre d'avatar, cadre bleu coupé, avatar absent à l'arrivée, déconnexions subites, mode éco incompris | **Causes non vérifiées** : demandent un vrai navigateur ou un essai à deux |

## 7. Session 7 — reprise et points « À faire » du New MAJ TODO

Comparaison faite par lecture du code et tests sans navigateur : **à valider à l'œil chez vous** (`Ctrl+Shift+R`).

| Demande | Fait en session 7 |
|---|---|
| Retirer « Performance de mon partage » | Section « Performance » supprimée de `index.html`. Les presets ne sont plus pilotables : un ancien preset mémorisé est effacé au démarrage (plus de plafond de débit caché). Le code des presets reste, inactif en « Personnalisé ». |
| Qualité de réception pour tous les participants à la fois | Sous « Qualité de mon partage (envoi) », bloc « Qualité du partage des participants (réception) » : résolution et fluidité appliquées d'un coup à tous les partages reçus **et** aux futurs partages ; mémorisé. Chaque tuile reste réglable à part. |
| Zoom : clic milieu pour se déplacer dans l'image, clic gauche pour toujours déplacer la fenêtre | Fait (`bindShareTilePointerControls`) ; le clic milieu ne déclenche plus le défilement automatique du navigateur. |
| Plein écran : options de survol seulement si la souris bouge | Le CSS existait (`.mouse-active`) mais rien ne posait la classe : ajouté (mouvement de souris, masquage après 2 s, remise à zéro en entrant/sortant du plein écran). |
| Icône plein écran | Le bouton affichait encore le mot « Plein écran » : remplacé par une icône (quatre coins). |

Tests : `tests/media-features.test.js` mis à jour (cinq panneaux de réglages, bloc « Session 7 »). `room-reconnect` n'a toujours pas pu tourner ici (dépendances absentes, pas de réseau).

**Journal du serveur (`server.log`)** : plusieurs « a quitté / a rejoint » en rafale côté Hynomy et Nobu pendant les essais à deux. C'est cohérent avec le point « déconnexions subites » du TODO, **cause toujours non établie** : à reproduire avec `npm run test:audio` et une coupure Wi-Fi chez vous.

**Reste à faire** (toujours non vérifiable sans navigateur) : déconnexions subites, GIF/WebP immobiles dans le chat, petit rectangle gris en fenêtre d'avatar, cadre bleu coupé, avatar absent à l'arrivée, mode éco incompris, recherche de GIF (Klipy, bonus).

## 9. Session 7b — limiteurs réseau et CPU (supprimés en session 13)

**État actuel : cette section est historique.** `public/limiter.js`, le fichier `tests/limiter.test.js`, le panneau *Réglages > Limiteurs* et les fonctions `limiter*` de `public/client.js` ont été **supprimés en session 13**. Il ne reste que le **mode éco autonome** (case *Réglages > Affichage*) :

- envoi : 140p, 1 image/s, 200 kb/s par flux, appliqué aux partages et à la caméra ;
- réception : demande 140p / 1 image/s pour tous les partages reçus, existants et futurs ;
- coupure du mode éco : les choix de qualité/images par tuile sont rétablis (`ecoReceiveChoice`), les plafonds d'envoi sont retirés ;
- constantes : `ECO_TIER = "140"`, `ECO_FPS = 1`, `ECO_TICK_MS = 2000` dans `public/client.js` ;
- tests actuels : `tests/eco-profile.test.js` (structure et absence des limiteurs) et bloc « Session 7b / 13 » de `tests/media-features.test.js` (envoi partage + caméra, réception, retour à l'état d'origine).

**Ancien fonctionnement (pour mémoire)** : les limiteurs mesuraient `getStats` puis baissaient les réglages d'envoi, de réception et le mode éco. Un navigateur ne peut pas plafonner réellement le CPU ni le débit ; cette complexité n'a pas été conservée.

## 10. Session 8 — cause réelle de « aa.webp n'affiche rien » (vérifiée dans Chromium)

Un vrai Chromium headless (Playwright) était disponible : le bug a été **reproduit puis corrigé** avec le vrai fichier `aa.webp`.

- **Cause** : dans `browserDeps().decodeStaticWebp` (`public/avatar-anim-compress.js`), `bitmap.close()` était appelé avant de lire `bitmap.width/height`. Un `ImageBitmap` fermé rapporte 0×0 : chaque image était composée avec une largeur nulle, l'animation recomposée était **100 % transparente** (10 Ko), et `canDisplay` la jugeait valide (`naturalWidth > 0`). Les tests Node ne le voyaient pas (décodeur factice).
- **Correction** : dimensions lues avant `close()`. Résultat mesuré dans Chromium : 800×800, 4 images, ~1,13 Mo en data URL, ~367 000 pixels visibles.
- **Garde-fou** : `canDisplay` (`avatar-store.js`) refuse maintenant aussi une image entièrement transparente (repli sur la première image au lieu d'un avatar vide).
- **Test de non-régression** : bloc 7 de `tests/avatar-anim-compress.test.js` (bitmap factice qui passe à 0×0 à la fermeture).
- **Conséquence possible ailleurs** : tout import WebP animé trop lourd (> ~1 Mo) passait par ce chemin ; il est corrigé du même coup.
- **Méthode utile** : un script Playwright qui charge `public/avatar-presets.html` et appelle `AvatarStore.generateProxy(file)` permet de tester les imports dans un vrai navigateur sans lancer le serveur.

### Session 8 (suite) — GIF / WebP animés dans le chat

- **Cause** : un GIF animé de plus de 2 Mo était refusé ; un WebP animé de plus de 2 Mo était redessiné sur un canvas, donc **figé** (première image seulement). Moins de 2 Mo, l'animation passait déjà telle quelle.
- **Correction** : `compressAnimatedForChat` (`public/client.js`) réutilise le compresseur d'animations des avatars (budget 1,9 Mo, data URL ≤ 2,8 Mo). Vérifié dans Chromium : `aa.webp` (3,2 Mo) → WebP animé de 4 images ; un GIF de 5,9 Mo → GIF animé de 12 images, 1,7 Mo. Limite d'entrée inchangée : 5 Mo.
- Test : `tests/chat-animated.test.js` (ajouté à `npm test`).
- **À valider chez vous** : envoyer `aa.webp` dans le chat à deux et vérifier que l'autre personne voit bouger l'image.

Reste (non vérifiable sans essai à deux) : déconnexions subites, petit rectangle gris en fenêtre d'avatar, cadre bleu coupé, avatar absent à l'arrivée, mode éco incompris, recherche de GIF Klipy (bonus).

### Session 8 (suite 2) — mode éco complet et sauvegarde du profil

**Mode éco (Réglages > Affichage > case « Mode éco »)** : une seule case qui impose le plancher partout.
- Animations et effets coupés (classe `eco-mode` sur toute la page).
- Envoi : 140p, 1 image/s, 200 kb/s par flux (partages et caméra). Réception : qualité demandée 140p et 1 image/s pour **tous** les partages reçus (existants et futurs).
- **En le coupant** : les plafonds d'envoi sont retirés et les choix de qualité/images par tuile sont rétablis (`ecoReceiveChoice`). Aucun limiteur séparé n'est impliqué.
- Constantes ajustables : `ECO_TIER`, `ECO_FPS`, `ECO_TICK_MS` (`client.js`).
- Vérifié en simulation (`tests/eco-profile.test.js`, `tests/media-features.test.js`). **Non vérifié à deux** : la baisse effective du flux reçu sur une vraie tuile.

**Sauvegarde du profil (réglages > « Sauvegarde et réinitialisation »)**
- Réglages (`webrtc-call-*`) et presets sont déjà mémorisés dans le navigateur, **sans lien avec le pseudo**. Ils sont toutefois propres à l'**adresse du site** : un nouveau lien Cloudflare à chaque lancement = stockage vide. Raison pour laquelle l'export existe.
- « Exporter mon profil » : fichier JSON (réglages + presets, hors images originales stockées à part). L'identité technique (`client-id`) n'est jamais exportée ni importée.
- « Importer un profil » : valide le fichier (types, data URLs d'avatar), demande confirmation, restaure puis recharge.
- « Remettre les réglages par défaut » : efface les réglages, **conserve** pseudo, presets d'avatar, preset actif et identité ; recharge la page. Demande confirmation.
- Demande aussi `navigator.storage.persist()` pour que le navigateur n'efface pas les données en cas de manque de place.
- Test : `tests/eco-profile.test.js`. **Piste si besoin** : un stockage par « code de profil » côté serveur pour retrouver ses presets sur un nouveau lien sans fichier (non fait).

### Session 9 — profil automatique dans un fichier local (remplace l'export / import manuel)

Demande : plus d'export/import ; les réglages et presets de **chaque personne** se sauvegardent seuls et se rechargent à la reconnexion, même sur le serveur d'un autre.
- `public/profile-sync.js` (chargé après `avatar-store.js`, avant `client.js`) : écoute `localStorage` (clés `webrtc-call-*`, hors `client-id`) et `AvatarStore.savePreset/deletePreset`, puis écrit après 2 s d'inactivité un fichier JSON **sur le disque de l'utilisateur** via l'API File System Access (`showOpenFilePicker` / `showSaveFilePicker`, dossier Documents proposé). Écriture atomique. Rien côté serveur.
- Pourquoi un fichier : `localStorage` et IndexedDB sont propres à l'adresse du site ; un fichier choisi sur le disque ne l'est pas.
- **Limite du navigateur (non contournable)** : accéder à un fichier demande un geste de l'utilisateur. Une fois par adresse de site (donc à chaque nouveau lien Cloudflare) : bandeau « Retrouver mon fichier » / « Créer mon fichier ». Ensuite la référence du fichier est mémorisée (IndexedDB) ; après un redémarrage du navigateur, un clic n'importe où réactive la synchro (automatique si Chrome a gardé l'autorisation « à chaque visite »). Chrome / Edge seulement.
- Règle de synchro au démarrage : date de dernière modification locale (`wrtc-profile-sync-meta-v1`, jamais synchronisée) comparée à `updatedAt` du fichier. Fichier plus récent ou première liaison → appliqué (fusion à la première liaison, miroir ensuite) puis rechargement unique (garde-fou anti-boucle, pas pendant un appel). Local plus récent → écrit dans le fichier. Un fichier qui n'est pas un profil de l'application n'est jamais écrasé.
- Presets : images et animations incluses, images originales (OPFS) exclues. Suppression en miroir seulement si le fichier a `presetsComplete: true`.
- « Remettre les réglages par défaut » conservé (met aussi le fichier à jour). Anciens exports v1 (session 8) lisibles.
- Tests : `tests/profile-sync.test.js` (cœur, sans navigateur) ; `tests/eco-profile.test.js` adapté. **Non vérifié** : le comportement réel des sélecteurs de fichier dans Chrome/Edge (non testable sans interface) : à essayer à la main avec deux adresses différentes.

### Session 9 (suite) — chargement de la page plus rapide
- Cause : tout était servi en `no-store` et non compressé (~550 Ko à chaque ouverture, via le débit montant de l'hébergeur dans le tunnel Cloudflare).
- `server.js` : html / js / css compressés en brotli ou gzip (cache mémoire, préchauffé au démarrage), `ETag` + `Cache-Control: no-cache` : le navigateur revalide à chaque ouverture, réponse 304 (0 octet) si rien n'a changé, nouvelle version sinon. Pas de risque d'ancienne version. `client.js` 275 Ko → ~61 Ko (brotli).
- Client socket.io minifié servi sur `/vendor/socket.io.min.js` (~15 Ko compressé au lieu de 153 Ko) ; l'ancien chemin `/socket.io/socket.io.js` fonctionne toujours.
- Mesuré en local (curl) : 200 compressé, 304 à la revalidation, fichiers hors `public/` inaccessibles. Gain réel via le tunnel non mesuré.
- Le lanceur lui-même est rapide (lien public affiché ~8 s après le clic, voir `launcher.log`) ; l'attente restante vient du DNS du lien trycloudflare chez le visiteur.

## 8. Carte des documents

| Document | Rôle |
|---|---|
| `docs/ETAT-ET-SUITE.md` | Cette page : état, suite, questions |
| `docs/New_MAJ_TODO.txt` | Liste de demandes brute du 25 octobre 2026 (état en section 6 ; limiteurs retirés, voir section 9) |
| `docs/roadmap-ui.md` | Historique des lots UI ; section 20 = lots L à Q |
| `docs/roadmap-v2.md` | Connexion, périphériques, avatars, exécutable |
| `docs/backlog-ui.md` | Lots A à K (tous faits) |
| `docs/audit-2026-10-24.md` | Audit du code et contrôles de la session 4 |
| `docs/avatar-storage.md` | Stockage local des presets d'avatars |
| `AGENTS.md`, `README.md` | Règles de travail, installation, fonctionnement |

## Session 12

- Reactive image : « Presets dans Réglages » accepte menu déroulant, grille ou les deux ; la grille ne reste plus affichée malgré le réglage.
- Micro (et haut-parleur / caméra) mémorisés : restauration par identifiant puis par nom, repli sur le micro par défaut.
- Rail : barre Salle / Participants, « Options d'appel » sous Participants, Sauvegarde centrée.
- Qualité de mon retour : sous-paramètre de « Qualité de mon partage » + sélecteurs au survol de mon partage.
- Partages : Masquer / Plein écran / Arrêter au survol seulement, icône de déplacement supprimée, mon partage placé uniquement à sa création.
- Couleur de profil (aléatoire au départ, modifiable, enregistrée, envoyée aux autres) : bordures de partage (option séparée du contour de parole), poignées désaturées, contour OBS (`outline=1`).
- Avatar local : boutons micro / casque juste au-dessus du pseudo.
- ~~Non vérifié : `npm test` complet~~ → corrigé le 5 novembre 2026 : les 26 suites passent.

## Session 13

- Accueil : 5 derniers avatars utilises seulement. Mini-icone du menu Reactive image retiree.
- Parametres de salle replies a l'arrivee. Bloc couleur dans ma ligne Participants (moi seulement).
- Camera activable dans Reglages (icone a cote de micro/casque, masquage des cameras des autres).
- Contour OBS desactive par defaut (cle v2) ; contour de parole a la couleur de chacun.
- Mon retour : sans le mot Retour, un seul jeu resolution/fluidite, plus de volume Envoi, plus de P1 (le nom a la place).
- Partages collés aux bords (marge 0), avec 2 % d'espace seulement entre deux tuiles ; bouton de réorganisation range aussi mon partage.
- Lanceur : fenêtre de progression + OPERATIONNEL + tunnel.json (lien fixe). À RECOMPILER : `launcher\build-launcher.bat`.
- ~~Non vérifié en navigateur ; `media-features.test.js` reste obsolète (`limiter.js` supprimé).~~ → tests corrigés le 5 novembre 2026.

## Session 18

- Dossiers d'avatars : plus de texte d'explication, icône de dossier en contour, suppression d'un dossier = raccourcis d'avatars en conflit supprimés et enregistrés ; bug corrigé : en glissant un avatar sur un autre, les raccourcis retirés sont enregistrés.
- Bibliothèque : « Une seule rangée » supprimée (ancien réglage = grille) ; réglages d'affichage rétractables, repliés par défaut, état mémorisé.
- Notification de début restaurée dans `profile-sync.js` (relier / réactiver le fichier de réglages), bouton « Plus tard ».
- Réglages : réorganisation des avatars au clic molette maintenu (grille et menu), ordre mémorisé et suivi par la sauvegarde du profil.
- Participants : œil, caméra, murmure et muet font 22 px (comme la poignée de redimensionnement) ; « Expulser » déplacé dans les réglages du participant (créateur seulement).
- Cadenas : un seul, dans le détail de la salle, cliquable par le créateur seulement.
- Icônes unies à la place des emojis colorés dans l'interface.
- Tests : `session18.test.js` ajouté à `npm test`.

## Session 19

- Emojis autorisés : emoji de la salle (animal du nom, 🔒 avant d'entrer) et emoji d'avatar par défaut des profils (animal dérivé du pseudo) rétablis ; le reste de l'interface garde les icônes unies.
- Raccourcis de dossier (nouvelle règle, `public/avatar-folders.js`) :
  - un dossier a de nouveau un raccourci, TOUJOURS actif : il active le dossier, le même raccourci le désactive ;
  - dossier actif : seuls ses avatars répondent, les avatars hors dossier sont désactivés ;
  - aucun dossier actif : les avatars hors dossier répondent, ceux des dossiers sont désactivés ;
  - donc un avatar de dossier ne peut pas être en conflit avec un avatar hors dossier ni avec un autre dossier ; conflits possibles : même dossier, deux avatars hors dossier, et tout raccourci de dossier contre n'importe quel autre raccourci.
- Fenêtre des avatars : bouton « Raccourcis du dossier » dans l'en-tête de chaque dossier (capture comme pour un avatar, ✕ pour retirer) et bouton « Activer / Dossier actif » conservé. Le code d'origine du bouton avait été supprimé en session 18 : il a été reconstruit.
- Partages : un nouveau partage (distant ou le mien) passe au premier plan à son arrivée, sauf si un partage est en plein écran (`registerShareTile`). Les caméras de scène ne sont pas concernées.
- Réglages, réorganisation des avatars : un rectangle englobe chaque groupe (chaque dossier, et les avatars hors dossier) dans la grille et le menu déroulant, seulement s'il y a plusieurs groupes. On ne déplace qu'à l'intérieur d'un rectangle ; pendant le glissé à la molette, les autres rectangles sont grisés (curseur « interdit »). Entre groupes, on range toujours un avatar dans un dossier depuis la fenêtre des avatars.
- Tests : `avatar-folders.test.js` réécrit, `session19.test.js` ajouté ; `session17`, `session18`, `session19` ajoutés à `npm test`.
- ~~Non vérifié en navigateur ; `npm test` s'arrêtait dès `media-features.test.js` (limiteurs supprimés).~~ → corrigé le 5 novembre 2026 : les 26 suites passent, y compris `session13`, `eco-profile`, `media-features` et `room-reconnect`.

## Session 22

- **Sauvegarde du profil (`profile-sync.js`)** : les modifications faites dans la fenêtre « Reactive image » (renommage, raccourci, image, nouvel avatar, raccourci temporaire) n'atteignaient jamais le fichier, et une écriture ultérieure republiait les anciens avatars gardés en cache. Corrigé : écoute de l'événement `storage` et du canal `presets-changed` (autres fenêtres), avatars relus dans la base à CHAQUE sauvegarde (la dernière lecture complète est gardée si une lecture échoue), écriture immédiate quand l'onglet est masqué.
- **Couleur de profil** : enregistrée dès le choix (`input`), plus seulement à la validation (`change`) ; la diffusion aux autres reste à la validation.
- Vérifié dans Chromium (banc d'essai avec faux socket et faux sélecteur de fichier) : édition dans la popup -> fichier à jour ; couleur conservée après rechargement sans `change` ; restauration sur une autre adresse (avatars, couleur, dossiers, raccourcis temporaires).
- Raccourcis temporaires : non reproduit comme cassé (fonctionne en mode « Toujours » ; en modes « parole » / « silence » rien ne change tant que l'état ne correspond pas). En attente de précisions de l'utilisateur.
- `eco-profile.test.js` échoue déjà dans la version d'origine (non lié).

## Session 25 (27 octobre 2026)

- **Animations refondues** (`avatar-anim.css`, bloc copié dans `style.css` et `overlay.css`) : le ressort de transition anime `scale`/`translate` (propriétés indépendantes) et la boucle anime `transform` : ils se composent au lieu de se disputer. Les boucles partent de la position neutre (courbe sinus), le ressort est amorti (dépassement puis retour), l'arrêt est adouci par `settle()` dans `avatar-anim.js`.
- **Nouveaux styles** : secousse droite-gauche (`shakeh`) et haut-bas (`shakev`), en boucle (parole et repos) et en ressort de transition.
- **Animations coupées localement** : cases « Couper chez moi… » (Réglages > Affichage), mémorisées, sans effet sur ce que voient les autres.
- **Menu des raccourcis** (`shortcuts-menu.js`, bouton dans Réglages > Affichage) : actions de l'appel (micro, son, caméra, pseudos, contour, animations locales), presets, avatars temporaires ; dossiers listés (modifiables dans la fenêtre des presets). Détection des doublons.
- **Positions des partages, volumes et muets** retrouvés après une déco/reco rapide (la mienne ou celle d'un autre), pour la session de l'onglet seulement (`sessionStorage`, clé `webrtc-call-session-mem-v1`).
- **Déconnexions intempestives** : cause probable = `pingTimeout` à 10 s qui coupait l'invité derrière le tunnel Cloudflare (l'hôte en local ne le voit pas). Passé à 20 s / 30 s. Diagnostic : `http://localhost:3000/api/diag` (dernières coupures avec cause) et `connectionDiag()` dans la console du navigateur de l'invité.
- Tests : `tests/session25.test.js`. ~~`media-features`, `eco-profile` et `session13` échouent déjà (limiteurs retirés) ; `room-reconnect` demande `npm install`.~~ → corrigé le 5 novembre 2026 : `npm install` et `npm test` passent.

## Session 27

- **PiP : réglages des avatars** (Réglages > Affichage > Picture-in-picture, `share-tools.js`) : avatars affichés (parlent / tous / aucun), mon avatar inclus ou non, **forme** (rond, carré arrondi, carré, aucune = image seule sans découpe), contour de couleur, pseudos, **animations** (même pose CSS que dans l'appel, relue à ~25 images/s), atténuation au repos, **position** (8 emplacements), disposition (auto / ligne / colonne), taille (4 niveaux).
- **Chat** : le chat du rail reste activé par défaut ; seul le chat flottant (fenêtre sur la zone des partages) est désactivé par défaut (Alt+C pour l'ouvrir).
- **Dernier avatar chargé avec la sauvegarde** : `pickLastAvatarId` (actif mémorisé > dernier utilisé > premier) ; après chargement d'une sauvegarde sans rechargement de page, l'avatar enregistré est adopté ; l'avatar actif est écrit dans le fichier en 150 ms (et non 2 s).
- **Accueil** : les 5 premiers avatars de la liste des Réglages (même ordre, réorganisable là-bas), plus les 5 derniers utilisés.
- Tests : `tests/session27.test.js` (dessin PiP exécuté avec un faux contexte). Non vérifié en navigateur réel.
- **Lanceur (`launcher/Launcher.cs`)** : le navigateur ne s'ouvre plus tôt (erreur `DNS_PROBE_FINISHED_NXDOMAIN` sur le lien trycloudflare). Il s'ouvre UNE fois, à la fin, quand le lien public répond vraiment (nom connu de Cloudflare via DNS sur HTTPS, puis 2 requêtes HTTP réussies de suite sur `/api/version`). Sinon (délai de 180 s dépassé, tunnel absent) il ouvre le site en local. Barre de progression réelle : Node 12 %, dépendances 30 %, serveur 60 %, tunnel 60-79 %, DNS 80-88 %, accès 88-99 %, 100 % à l'ouverture. Le DNS de Windows n'est plus interrogé trop tôt (il mettait en cache « inexistant »). **A RECOMPILER sous Windows : `launcher\build-launcher.bat`** (non compilé ici, pas de csc.exe).
- **Page de chargement `public/ouverture.html`** : le lanceur ouvre d'abord `http://localhost:3000/ouverture.html?to=<lien public>` (petite barre de chargement) ; la page sonde le lien avec le DNS du NAVIGATEUR (2 réponses de suite) puis bascule dessus ; après 2 min, boutons « Ouvrir quand même » / « Utiliser en local ». Le lanceur n'ouvre plus rien d'autre en mode tunnel. Nécessite de recompiler `launcher\build-launcher.bat`.
- **Lanceur sans compilation : `Lancer WebRTC (barre).bat`** (script `launcher/Launcher.ps1`, PowerShell + fenêtre avec barre de chargement en %). Il attend que le lien public réponde VRAIMENT (DNS en ligne, puis 3 requêtes HTTP réussies de suite, puis 5 s de marge, sans limite de temps) avant d'ouvrir le navigateur ; plus d'ouverture en local en repli (sauf sans tunnel). `Launcher.cs` aligné (3 réponses, marge, ouverture seulement à la fin). `ouverture.html` : plus de lien « local ». Non testé sous Windows.
- **Lanceur = `Lancer WebRTC (sans TURN).bat`** (racine). L'ancien `Lancer WebRTC.exe` (jamais recompilé, il ouvrait le lien tout de suite et sans barre) est déplacé dans `launcher/ancien/` pour ne plus être lancé par erreur. Le `.bat` garde une console visible et affiche les erreurs PowerShell (`launcher-error.log`). Journal détaillé : `launcher.log`.

## Session 28 (30 octobre 2026)

- **Volume** (corrigé) : cas réel = je monte le son de la vidéo/musique que JE partage, et chacun devait rebaisser le sien. Le niveau ENVOYÉ est maintenant stabilisé (`createShareLevelStabilizer` : gain automatique rapide à la hausse, lent à la baisse, figé pendant les silences, limiteur de crêtes), donc le volume réglé par chaque spectateur reste bon. Case « Stabiliser le volume de mon partage » (Réglages > Affichage, activée par défaut, effet au prochain partage). Essai Chromium : son x4 -> niveau envoyé x1,00. Contrepartie : la dynamique du son partagé est un peu aplatie. En plus : le volume réglé par un spectateur est conservé quand la piste est rattachée de nouveau (`userVolumes`). **À valider à l'oreille à deux.**
- **Boutons Picture-in-picture, chat flottant et Réorganiser** : au-dessus de TOUS les partages (z-index 100000 ; l'ancien 70 passait sous les partages dès qu'ils montaient au premier plan). Réglage Réglages > Affichage : « Boutons ... au-dessus des partages (décoché : en dessous) » (`toolsBelow`).
- **Couleurs** (corrigé, voir `docs/regles-couleurs.md`) : plus aucun changement automatique en cours d'appel. Couleur définie = enregistrée (navigateur + `data/colors.json` par pseudo) ; sinon aléatoire à chaque salle, loin des couleurs définies des autres, choisie une seule fois.
- **« Créer un appel » ne reste plus muet** : si le serveur ne répond pas en 12 s (lien Cloudflare coupé, socket en reconnexion), message clair, micro libéré, boutons réactivés, inscription tardive annulée ; double clic ignoré. **Sortie d'appel** : toujours menée à bout (retour à l'accueil même si un nettoyage échoue). Cause exacte du blocage non reproduite avec un faux serveur (création, départ, recréation fonctionnent, y compris avec un participant et un partage) : le plus probable est un serveur/tunnel qui ne répond plus après le départ.
- **Session 29 — sauvegarde et couleurs** : (1) *Import de sauvegarde* : un fichier importé gagne désormais sur le fichier relié (avant, `linked: false` faisait recharger le vieux fichier par-dessus au démarrage suivant : choix micro, réglages Reactive et avatar actif revenaient en arrière) ; l'import force toujours le rechargement de la page ; les écritures automatiques faites par l'appli avant le premier geste ne comptent plus comme des modifications (elles rendaient le local « plus récent » que le fichier). (2) *Avatars* : plus de preset écarté en silence (limite portée à 8 Mo, types MIME à paramètres acceptés, une image invalide est vidée sans perdre le preset ; le nombre d'avatars écartés est affiché) ; l'ancien format d'avatar (`webrtc-call-avatar-v1`) est repris même si un preset vide « Avatar 1 » existe déjà ; un preset vide ne passe plus devant un vrai avatar. (3) Caméra : son nom est mémorisé comme pour micro/haut-parleur. (4) *Couleurs* : fin de la couleur aléatoire à chaque salle ; couleur par défaut fixe, unique, attribuée par le serveur (voir `docs/regles-couleurs.md`). Tests : `tests/session29.test.js`. **Non testé en vrai navigateur.**
- **Lanceurs (session 28)** : `Lancer WebRTC (sans TURN).bat` appelle `Lancer WebRTC (sans TURN).vbs` (wscript, PowerShell masqué) : plus de console ; comportement inchangé (fermer la fenêtre arrête tout). Second lanceur séparé `Lancer WebRTC (arriere-plan, sans TURN).bat` / `launcher/Launcher-arriere-plan.ps1` : case « Fermer cette fenêtre une fois le site lancé » cochée par défaut, mémorisée dans `launcher-prefs.json` ; fenêtre masquée + icône dans la zone de notification, serveur/tunnel actifs (menu : afficher, ouvrir, copier le lien, arrêter et quitter) ; la fenêtre réapparaît quand le lien est recréé. **Non testé sous Windows.**
- **Erreurs Cloudflare** : `1033` = le tunnel n'est plus connecté (cloudflared arrêté, veille du PC, coupure réseau) : le lien est mort. `1016` = le nom du lien n'est pas encore résolu chez le visiteur (lien tout neuf, cache DNS) : ponctuel, réessayer après 1 à 2 min. Le lanceur (`launcher/Launcher.ps1`) surveille maintenant le lien public toutes les 20 s ; processus arrêté ou 3 échecs d'affilée : le tunnel est recréé, le NOUVEAU lien est copié et ouvert (à renvoyer à l'ami). `Launcher.cs` (ancien .exe) non aligné. **Non testé sous Windows.**
- Tests : `tests/session28.test.js` (ajouté à `npm test`) + banc d'essai Chromium (faux socket) : 16 vérifications au vert. ~~Échecs déjà présents : `eco-profile`, `media-features`, `room-reconnect`, `session13`.~~ → corrigés le 5 novembre 2026.


## Session 30 (fin) — chat, PiP, OBS, ordre des avatars

**Non testé en navigateur ni avec un vrai serveur** (pas de `node_modules` ni de réseau ici) : `node --check` OK, tests statiques `tests/session30.test.js` OK. À valider chez vous après `Ctrl+Shift+R` et redémarrage du serveur (`server.js` a changé).

- **Chat** : recherche GIPHY à chaque lettre ; tailles GIF / pseudos / avatars réglables (Réglages > Affichage > Chat) ; clic sur une image ou un GIF = aperçu agrandi (Échap ferme ; bouton pour l'ajouter à sa bibliothèque) ; flèche haut = modifier son dernier message (évènement serveur `chat-edit`, seul l'auteur) ; fenêtre Alt+C redimensionnable par les 4 coins ; position du chat : rail gauche / rail droit repliable et large réglable / aucun (`chat-hidden`) ; polices installées (Chrome/Edge, `queryLocalFonts`).
- **PiP** : défauts (tous, sans moi, aucune forme + halo de contour, animé) ; bouton PiP affiché par défaut ; « Fenêtre repliable » ouvre vraiment le chat dans le PiP ; les touches pressées dans la fenêtre PiP sont rejouées sur la page (raccourcis actifs quand le PiP a le focus).
- **Raccourcis hors focus** : impossible dans un navigateur (aucune page ne reçoit les touches quand elle n'a pas le focus). Seule piste réelle : un petit utilitaire local (touches globales Windows) qui appelle le serveur ; **non fait**.
- **Liens OBS stables** : chaque personne a une clé OBS persistante (`webrtc-call-obs-id-v1`, sauvegardée avec le profil). Les liens sont `/overlay.html#follow=<clé>` (+ `&peer=<id>` individuel, `&view=window`) et suivent la personne d'appel en appel. Limite : le début du lien est l'adresse du site ; pour l'hôte, `http://localhost:3000` ne change jamais, mais l'adresse trycloudflare d'un invité change à chaque lancement de l'hôte. Pour un lien 100 % fixe côté invité il faut une copie locale du site chez lui (piste `localhost:3000` + pont vers le serveur de l'hôte) : **non fait**.
- **Ordre des avatars** commun à tous (ordre d'arrivée, serveur : `avatar-order`). Le glisser réservé à « Amé » (`avatar-move`) est supprimé en V35.0 : glisser une tuile d'avatar sert maintenant à créer une source navigateur OBS. Appliqué aussi à la source OBS (`overlay-order`).
- **Import d'avatar OBS** : `/obs-import.html` (repos / parle, glisser-déposer, réduction auto) ou dépôt d'une image sur la page overlay ouverte dans un navigateur ; stocké dans `data/obs-avatars/<clé>.json` ; remplace l'avatar dans la source OBS de cette personne.
- **Avatars supprimés qui revenaient** : corrigé (suppression mémorisée par la fenêtre Reactive, `profile-sync.js` + `avatar-presets.js`).
- **Qualité de mon partage** : mode « Auto » par défaut (résolution et images/s). Ressort par défaut : 10 %, saut vers le haut, au début de parole.
- ~~Échecs déjà présents : `eco-profile`, `media-features`, `room-reconnect`, `session13`.~~ → corrigés le 5 novembre 2026.
- **Emotes Discord collées** (`<:ok:123…>` ou `<a:nom:123…>` animée) : reconnues dans les messages et dans le champ « Ajouter » de la bibliothèque. La bibliothèque et les récents (`webrtc-call-emotes-v1`) sont dans la sauvegarde du profil, rien n'est stocké sur le serveur.
- **Vérification fin de session 30** : `tests/session30-server.test.js` exécute le vrai `server.js` (faux modules) : modification de message (auteur seul, historique mis à jour), ordre commun d'arrivée (le déplacement réservé à Amé a été retiré en V35.0), source OBS `follow` (attente, raccrochage à l'entrée dans un appel, retour en attente au départ, `overlayId` identique d'un appel à l'autre). Corrigés au passage : ordre OBS à la connexion, coins arrondis de la fenêtre de chat, taille des emotes en ligne trop grande à « Grande ».
- **Essais navigateur réels (Chrome 131 + faux socket)**, scripts dans `tests/browser/` : chargement sans erreur JS ; connexion avec `obsId` ; emote Discord collée affichée ; flèche haut / Échap / « (modifié) » ; défauts (partage Auto/Auto, ressort 10 % haut début de parole, bouton PiP) ; rail droite (320 px, replié 40 px, « Aucun ») ; variables de taille ; Giphy à chaque lettre (attente réduite à 60 ms) ; aperçu agrandi + Échap ; 4 coins d'Alt+C ; ~~Amé : glisser-déposer émet `avatar-move`~~ (retiré en V35.0, remplacé par le glisser vers OBS) ; liens OBS stables ; page overlay `follow` (attente, sync, ordre, retour en attente) ; page `/obs-import.html` ; polices installées (API simulée) ; suppression d'avatar mémorisée. **Pas testés** : Document PiP, vrai WebRTC à plusieurs, vrai serveur HTTP/Socket.io.

## Session 31 — correction des tests et de la documentation (5-6 novembre 2026)

- **Dossier de travail V35.2** : `C:\Users\Nobu\Downloads\WBRTCUPDATE\Webrtc V34.14 - ODS`. L'ancien dossier `...\Webrtc V34.14` reste la version précédente. Ce dossier n'est pas un dépôt Git : pas de branche, pas de commit. Les autres copies ne doivent pas être lancées.
- **Tests réparés** : `tests/media-features.test.js`, `tests/room-reconnect.test.js`, `tests/eco-profile.test.js` et `tests/session13.test.js` ont été alignés sur le code actuel (plus de limiteurs, caméra dans Réglages, partages collés aux bords avec 2 % entre tuiles, sursis de reconnexion avec reprise du même `peerId`).
- **`room-reconnect`** teste maintenant le sursis (`RECONNECT_GRACE_MS` court) : reprise `resumed: true` avec le même `peerId`, aucun `peer-left`/`peer-joined` pendant le sursis, puis départ annoncé après expiration ; les cas même-socket et client sans `clientId` restent couverts.
- **`media-features`** couvre le mode éco actuel (envoi partages + caméra, réception, restauration des choix) à la place de l'ancien bloc limiteurs. Les mocks DOM ont été complétés (recherche de tuiles sélectionnées, `documentElement`, stabilisateur audio) sans modifier l'application.
- **`test:audio`** : le script lisait le code de salle masqué (`••••••`) et attendait l'auteur « Toi » dans le chat. Il lit maintenant la variable `roomCode` et le pseudo réel (comportement de la session 30). Vérifié avec Edge 156 : RTP audio bidirectionnel, Opus, micro, chat, badge et historique tardif.
- **Documentation** : `README.md`, `AGENTS.md`, ce fichier, `docs/GUIDE-PROJET.md`, `docs/New_MAJ_TODO.txt`, `docs/roadmap-v2.md`, `docs/backlog-ui.md` et `docs/roadmap-ui.md` ne présentent plus les limiteurs comme une fonctionnalité actuelle.
- **Vérification** : `npm install` puis `npm test` → **43 suites au vert** (V35.2). `node --check server.js` et `node --check public/client.js` OK. L'ancien serveur de `webrtc-call-fusion - Copie` a été arrêté ; `npm run verify` doit être relancé sur le dossier de travail V35.0. `npm run test:audio` passe avec Edge 156.


## Session 32 — téléphone, mute séparé, emotes (6 novembre 2026)

- **Casque / partages séparés** : le casque (`deafened`) coupe les voix ; `sharesMuted` (bouton « son des partages », rail + barre principale + raccourci) coupe uniquement l'audio des partages ; les deux se combinent (`silencedFor`, `shareAudioEls`). Non envoyé aux autres (le badge « sourd » reste celui du casque) ; non mémorisé après rechargement.
- **Emote par défaut pour soi** : la tuile locale affichait « Avatar » ; elle montre maintenant la même emote que les autres (`refreshLocalDefaultAvatar`, graine = pseudo).
- **Emote comme avatar** : `public/emote-avatar.js` (sélecteur : bibliothèque, récentes, lien/ID) télécharge l'emote en `File` puis réutilise l'import normal. Boutons dans la fenêtre Reactive (4 états) et dans les réglages avatar de l'appel. Dépend du CORS de l'hébergeur ; essai réel avec une réponse simulée seulement.
- **Téléphone** : `mobile.css` / `mobile.js`, barre du bas (micro, casque, partages, caméra, menu, quitter), rail en volet plein écran, paysage, encoches, manifeste PWA + icônes. Partage d'écran masqué si non supporté.
- **Micro en arrière-plan** : Wake Lock, boucle audio silencieuse, Media Session (micro / raccrocher), contextes audio relancés, micro redemandé au retour, porte de bruit ouverte quand la page est masquée. **Site fermé = appel coupé** (limite du navigateur) ; iOS / Chrome Android peuvent encore suspendre le micro. Non testé sur un vrai téléphone.
- **Tests** : `tests/session32.test.js` (dans `npm test`) et `tests/browser/session32.py` (24 vérifications Chromium au vert). 25 suites sur 26 vérifiées ici ; `room-reconnect` demande le module `ws` (pas de réseau).
- **Chat gauche/droite** : bouton ⇥ / ⇤ dans l'en-tête du chat (en plus de Réglages > Affichage > Chat). Sur téléphone, la colonne de droite s'ouvre en volet plein écran via le bouton menu.
- **Case « Afficher le chat à droite »** (Réglages > Affichage > Chat), synchronisée avec le sélecteur de position et avec les boutons ⇥ / ⇤.
- **Lanceur avec choix du mode** : `Lancer WebRTC (choisir le mode).bat/.vbs` + `launcher/Choisir-le-mode.ps1` (Temporaire sans host / Local host / Host fixe, case TURN, case navigateur, dernier choix mémorisé). `Launcher.ps1` gagne l'option `-Temporary` (ignore `tunnel.json`). **Non testé sous Windows** (écrit depuis Linux, sans PowerShell disponible) : à essayer chez vous.


## Session 33 — TURN invalide : plus de silence (10 novembre 2026)

- **Symptôme** : après création de serveurs TURN, plus de voix entre les deux personnes ; avatars réactifs et sons du site (arrivée/départ) fonctionnent encore.
- **Cause identifiée (testée dans Chromium)** : une entrée TURN invalide (TURN sans `username`/`credential`, `urls` vide ou absent, entrée mal formée) fait lever une exception à `new RTCPeerConnection(RTC_CONFIG)`. `callPeer` ne la rattrapait pas : aucune connexion ne se créait, donc aucun audio, alors que la signalisation (Socket.io) continuait. `turn.json` / `TURN_SERVERS` n'étaient pas validés.
- **Correctifs** : `sanitizeIceServers` (`cloudflare-turn.js`) filtre `turn.json` / `TURN_SERVERS` dans `/ice-config` et écrit dans la console du serveur chaque entrée écartée et pourquoi ; `newRtcPeerConnection` (`public/client.js`) retombe sur STUN seul si le navigateur refuse la configuration et l'indique dans la barre d'état.
- **Pas une réinitialisation** : créer des serveurs TURN ne réinitialise rien ; aucun code du projet ne le fait. Le jeton Cloudflare, lui, n'est jamais envoyé aux navigateurs.
- **Tests** : `tests/session33.test.js` (dans `npm test`). **Non testé avec de vrais identifiants TURN** (`turn.json` / `cloudflare-turn.json` ne sont pas dans l'archive).
- **`turn.json` créé** (racine du dossier) avec le TURN gratuit ExpressTURN (`free.expressturn.com:3478`, identifiants fournis par l'utilisateur, recopiés depuis une capture d'écran : `O` / `0` et `x` / `×` à revérifier si le relais échoue). **Il n'est lu que par les lanceurs « (avec TURN) »** ou la case TURN de « choisir le mode » ; `Lancer WebRTC (sans TURN)` l'ignore. Vérifié : le filtre le garde et Chromium accepte la config ; **pas testé contre le vrai serveur** (pas de réseau ici).
- **Lanceur « (avec TURN) » = relais forcé** : avec `USE_TURN=1` et au moins un serveur TURN valide (`turn.json`, `TURN_SERVERS` ou Cloudflare), `/ice-config` ajoute `iceTransportPolicy: "relay"` (`shouldForceRelay`, `cloudflare-turn.js`) et le client l'applique : plus de connexion directe, tout passe par le TURN. Les lanceurs « sans TURN » restent en direct d'abord. Si le TURN est cassé (mauvais identifiants), l'appel ne se connecte pas du tout : relancer avec « sans TURN ». Si le navigateur refuse la configuration, le repli STUN seul (`newRtcPeerConnection`) retire aussi le relais forcé.
- **Échec TURN visible** : `describeTurnError` + `pc.onicecandidateerror` (`client.js`) affichent dans la barre d'état « identifiants refusés (401) » ou « serveur injoignable » (ce dernier seulement quand le relais est forcé). `turn.json` liste maintenant les variantes `?transport=udp` et `?transport=tcp` (comme la doc ExpressTURN ; le palier gratuit n'offre que le port 3478, pas de `turns:`).

## Session 34 -- lanceur unique et lien OBS fixe (11 novembre 2026)

- **Un seul lanceur** : `Lancer WebRTC.vbs` + `launcher/Launcher.ps1`. Supprimés : les 5 lanceurs `.bat/.vbs` de la racine, `Launcher-arriere-plan.ps1`, `Choisir-le-mode.ps1`, `Launcher.cs`, `build-launcher.bat`, `app.manifest`, `launcher/ancien/`, `portable/`, `scripts/build-portable.js` (et `npm run build:portable`).
- **Cases** : accès (temporaire / fixe / local), TURN, arrière-plan, navigateur. Les 4 combinaisons TURN × arrière-plan en découlent. **Options avancées** : port, `turn.json`, `cloudflare-turn.json`, `tunnel.json`, `giphy.json`, `overlay-server.json`.
- **Indications de chargement** : « Chargement des réglages en cours... », « Enregistrement des réglages en cours... », « Chargement du TURN en cours... », puis le résultat (fichiers trouvés/absents, « TURN chargé : N adresse(s) »). Un ancien serveur (autre dossier ou TURN différent) est détecté et le lanceur propose de le redémarrer.
- **Lien OBS fixe** : le lien copié est toujours `http://localhost:3000/overlay.html#follow=<clé>` (le lien « fenêtre » garde l'adresse du site). Chez un invité, `public/overlay-bridge.js` demande `/api/overlay-server` au serveur local et branche l'overlay sur le site de l'hôte (Socket.io accepte déjà toutes les origines ; CORS ajouté sur `/api/obs-avatar` et `/api/overlay-server`). L'adresse de l'hôte vient d'Options avancées ou du bouton *Copier lien OBS* (envoi best-effort ; Chrome peut demander l'autorisation d'accéder au réseau local).
- **Non testé ici** : le lanceur PowerShell (pas de Windows ni de PowerShell dans le bac à sable : accolades et syntaxe relues, jamais exécuté), le vrai pont OBS entre deux machines. Tests : `tests/session34.test.js`, `session13` et `media-features` adaptés. `room-reconnect` exige le module `ws` (absent ici).
- **Interface du lanceur refaite** : en-tête coloré, cases regroupées (Accès / Options) avec explications, boutons plats (bouton principal bleu), options avancées en sections, fenêtre repositionnée si elle dépasse de l'écran. `giphy.json` créé avec la clé Giphy du projet (ignoré par git).
- **Versionnage** : projet renommé « Webrtc V34.0 » ; règle (mineur +0.1, majeur = unité supérieure) dans `AGENTS.md` ; toutes les modifications sont tracées dans `CHANGELOG.md` à partir de V34.0.
- **V34.1** : trace renforcée. Tout changement (même minime) = nouvelle version + entrée `CHANGELOG.md` citant chaque fichier modifié / ajouté / supprimé ; contrôle automatique par `tests/versioning.test.js` et `docs/fichiers.json` (`npm run manifest`).
- **V34.3** : retour à l'ancien comportement du lanceur (essai V34.2 de l'adresse locale annulé). Le navigateur ne peut pas rouvrir le fichier de profil sans que la personne le choisisse (aucun accès par chemin, même connu). Solution : copie du profil sur le serveur, par pseudo (`GET/POST /api/profile`, `data/profiles/`) et bandeau « Récupérer mon profil » : un clic, sur n'importe quelle adresse. Aucun envoi avant cette première récupération (le profil enregistré ne peut pas être écrasé par des réglages par défaut). **Non testé en vrai navigateur.** Limites : copie sur le serveur de l'hôte ; pseudo = clé sans mot de passe.

### Historique — profil chez un autre hôte (abandonné en V35.4, conservé pour mémoire)

- **Ancienne situation (V34.4, abandonnée)** : chaque hôte a ses propres copies de profils (`data/profiles/` de son serveur). Si quelqu'un d'autre héberge, son serveur ne connaît pas le pseudo : pas de bandeau « Récupérer mon profil » ; il faut passer une fois par « Retrouver mon fichier » (fenêtre de sélection). Le profil est alors copié sur ce serveur et le bouton marche aux visites suivantes. La copie de l'hôte d'origine n'est pas modifiée.
- **Piste 1 (aucun code)** : copier le dossier `data/profiles/` d'un hôte à l'autre.
- **Piste 2 (mineure)** : bouton « Envoyer mon profil à ce serveur » qui pousse le fichier local vers l'hôte actuel (`POST /api/profile`).
- **Piste 3 (si besoin)** : code secret par pseudo pour empêcher qu'on récupère ou remplace le profil de quelqu'un d'autre (le pseudo est aujourd'hui la seule clé).
- **V34.5** : sécurisation de `POST/GET /api/profile` (en-tête `X-WRTC`, refus des requêtes d'un autre site, limites 20 Mo / 200 profils / 500 Mo / 60 requêtes par minute). **Reste ouvert** : le pseudo est la seule clé (piste 3, code secret) ; `POST /api/overlay-server` accepte encore une requête simple d'un autre site (effet limité : rediriger l'overlay OBS local) car l'invité l'appelle légitimement depuis le site de l'hôte.
- **V34.6** : (1) caméras des autres : la « fonction caméra » était à cocher sur chaque nouvelle adresse (V34.6 l'activait par défaut ; remplacé en V34.7 par l'activation automatique, voir ci-dessous) — cause probable, non reproduite ; (2) avatars supprimés qui revenaient : la copie serveur du profil fusionnait avec l'ancienne copie et ressuscitait les suppressions, elle reflète maintenant le navigateur ; (3) emotes : ID Twitch `emotesv2_…` (41 caractères) refusés par la limite de 40, passée à 64 ; (4) emotes Discord et autres pixelisées : version grande demandée (Discord 128 px lossless, 7TV 4x, Twitch 3.0, BTTV 3x, FFZ 4) ; taille des emotes dans une phrase réglable (24–96 px, 40 par défaut, Réglages du chat). **Non testé en vrai navigateur ni avec les vrais serveurs (pas de réseau).** Si les emotes ne s'importent toujours pas, noter le message d'erreur exact affiché.
- **V34.7** : la fonction caméra reste **coupée par défaut** et **s'active toute seule quand un participant allume sa caméra** (sans rien mémoriser : coupée de nouveau au prochain lancement). Si la personne l'a décochée elle-même (choix mémorisé « coupée »), ce choix est respecté et rien ne s'active. Un message s'affiche dans la barre d'état.
- **V34.8** : indicateur « chargement en cours » (liaison du fichier de profil, création, récupération serveur) ; le champ de saisie du chat ne fait plus défiler le panneau à la prise de focus ; bouton « Raccourcis » visible dans la salle. **Reste à faire** (détail et questions dans `docs/backlog-v35.md`) : détection de jeu façon Discord, réorganisation des réglages, sons imposés par l'hôte, mode scène (incrustation chromatique, sources par lien), glisser-déposer des avatars, bug du chat à droite (cause non reproduite).
- **V34.9** : réglages rangés. « Affichage » en 3 groupes (Pseudos et partages / Animations et performances / Outils) ; réglages du chat regroupés dans la section « Chat » ; cases « Avatars des participants » et « Partages d'écran » sorties de « Salle » vers Affichage ; pseudo (« Mon pseudo dans cet appel ») déplacé de « Salle » vers « Participants » ; bouton « Image dans l'image (PiP) » dans Affichage et dans les actions de salle ; chat remis à gauche = retour juste après « Participants » (avant : tout en bas du rail) ; coupure du son des partages : le bouton du bas est masqué sur écran large, celui du rail (actions de salle, visible rail replié) le pilote. Aucun identifiant HTML changé. **Non testé visuellement.** Détection de jeu : règle générique launcher → application notée dans `docs/backlog-v35.md`.
- **V34.10** : (1) « Affichage » ne garde que l'affichage (pseudos et contours / ce qui est affiché / boutons sur les partages / animations) ; chat flottant, bouton et rail du chat -> panneau Chat ; PiP -> nouveau panneau « Image dans l'image (PiP) » ; volume de mon partage -> « Qualité de mon partage » ; raccourcis et import OBS -> nouveau panneau « Raccourcis et OBS » (emplacements `slot-*` de `index.html`, remplis par `share-tools.js`). (2) Glisser-déposer d'avatar vers OBS : carte d'avatar glissée (bibliothèque ou fenêtre des presets) vers la zone « Avatar → OBS », `/obs-import.html` ou la page overlay ; images envoyées à leur taille d'origine, réduction par paliers seulement au-delà de 1,4 M caractères (`public/obs-drop.js`). Interprétation retenue de la demande : à confirmer. (3) Groupe OBS sur une ligne par défaut (`overlay-row`), `layout=wrap` pour l'ancien comportement, réglage « Avatars OBS du groupe » ; participant seul (`peer=`) : l'avatar remplit le cadre. (4) Chat à droite : `::details-content` borné, saisie visible et journal qui défile (reproduit puis vérifié dans Chromium 153 : `tests/browser/chat-right-scroll.py`). (5) `package-lock.json` : `unpipe` avait la version `34.9.0` au lieu de `1.0.0`. **Non testé** : vrai OBS (glisser depuis un navigateur vers OBS, taille par défaut 800x600 d'une source navigateur), Edge sous Windows, envoi depuis un invité vers `localhost` (accès réseau local demandé par Chrome).
- **V34.11** : sons de salle imposés par le créateur (arrivée, départ, notification de message). Écart avec la spec du backlog : par **Socket.io** (`room-sound-set`, réservé au créateur comme le renommage, diffusion `room-sounds`, sons joints à la réponse de `join-room`), en **mémoire pour la durée de la salle**, pas par `POST /api/sounds` ni `data/sounds/` (pas d'authentification HTTP à inventer ; rien n'est écrit sur disque). Validation commune dans `public/room-sounds.js` (data URL audio, 290 Ko au plus par son). Interface : Salle > Paramètres de salle > Sons de la salle. **Non testé** : le serveur Express/Socket.io réel (pas de `node_modules` ici : seul le faux socket l'a été), les anciens navigateurs sans `Audio`.
- **V34.12** : les sons de salle choisis par le créateur sont gardés dans son profil (clé `webrtc-call-room-sounds-v1`, donc dans le fichier de profil comme le reste) et réappliqués à chaque entrée dans une salle dont il est créateur, seulement pour les sons encore d'origine (jamais par-dessus un son déjà posé). « Son d'origine » met aussi le profil à jour. À savoir : le réglage « Avatars OBS du groupe » (V34.10) était déjà dans le profil (clé `webrtc-call-obs-layout-v1`). **Non testé** : la restauration depuis le vrai fichier de profil sur le disque (seul le `localStorage` a été essayé dans Chromium).
- **V34.13 (correctif urgent)** : la V34.12 gardait les sons de salle (jusqu'à 1,2 M caractères) dans le stockage du navigateur (`webrtc-call-room-sounds-v1`), limité à environ 5 M caractères et déjà bien rempli par les avatars ; et la restauration du profil (`apply`) s'arrêtait net à la première écriture refusée : pseudo, raccourcis et avatars restaient non restaurés. Corrigé : (1) les sons de salle ne sont plus gardés dans le navigateur ni dans le profil (retour au comportement V34.11, la clé est exclue du profil, ignorée à la lecture d'un vieux fichier et supprimée au démarrage) ; (2) `apply` restaure les petits réglages d'abord, compte les écritures refusées (`settingsFailed`) et continue, avatars compris. **Leçon** : aucune donnée volumineuse dans `localStorage` / le profil ; les sons gardés dans le profil demanderont un champ dédié du fichier de profil (hors `localStorage`), pas une clé de réglage. **Non testé** : le profil réel de la personne ; l'hypothèse (stockage saturé) est la piste la plus probable, pas une certitude.
- **V34.14** : les sons de salle du créateur sont de nouveau gardés dans le profil, cette fois dans un **champ dédié** du fichier (`roomSounds`, à côté de `settings` et `presets`) et stockés localement dans **IndexedDB** (`public/room-sounds-store.js`, base `webrtc-call-room-sounds-v1`), jamais dans `localStorage` (cause de la V34.12 : voir V34.13). Cycle : choix du créateur -> IndexedDB -> `ProfileSync.sync.soundsChanged()` (date du profil + sauvegarde) -> fichier / copie serveur ; au démarrage ou à la récupération : `apply` remplit seulement les sons manquants ici (miroir : le fichier fait foi, mais un fichier SANS le champ ne retire jamais rien) ; à l'écriture : le local gagne, le fichier complète, sauf « Son d'origine » choisi ici (`removedSounds` dans la méta, vidée après sauvegarde). Lecture locale ratée : champ omis et repris tel quel du fichier, jamais écrit vide. L'étape des sons est isolée : un échec ne bloque ni les réglages ni les avatars. À l'entrée dans une salle, le créateur réapplique ses sons enregistrés seulement s'ils sont encore d'origine. **Non testé** : la sauvegarde dans le vrai fichier du disque et la copie serveur (cœur et IndexedDB réels testés dans Chromium, pas l'API de fichier), un profil réel volumineux.
