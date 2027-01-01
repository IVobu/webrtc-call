# Roadmap v2 — WebRTC Call (demandes du 24 octobre 2026)

> Document de travail historique. **Vue d'ensemble à jour : `docs/ETAT-ET-SUITE.md`.** Aucun code applicatif n'est modifié ici.
> **État courant (5 novembre 2026)** : le dossier `C:\Users\Nobu\Downloads\WBRTCUPDATE\BETWebrtc call` n'est pas un dépôt Git ; les 26 suites de `npm test` passent ; les limiteurs réseau/CPU ont été retirés (seul le mode éco reste). Les mentions « non commité » ci-dessous sont historiques.
> Il complète `docs/roadmap-ui.md` et `docs/backlog-ui.md` : les lots G, H, I, J, K restent valables, les nouveaux lots portent les lettres **R, D, S, V, A, X** et renvoient aux anciens identifiants quand ils se recoupent.
> Diagnostic établi en lisant `server.js` et `public/client.js` (HEAD `8a55b7b`). Les points marqués « à vérifier » n'ont pas été testés en conditions réelles.

## État d'avancement

| ID | État | Détail |
|---|---|---|
| R1 | **Implémenté** | `clientId` stable, ré-inscription automatique après coupure, reprise de la place avec le même `peerId` pendant un sursis (`RECONNECT_GRACE_MS`, 25 s par défaut), ping serveur à 20 s / timeout 30 s |
| R2 | **Implémenté, non commité** | Délai de grâce 6 s, `restartIce`, reconstruction de la connexion sans perdre la ligne participant, ré-inscription complète après 3 échecs |
| D1 | **Implémenté, non commité** | Micro ou haut-parleur actif débranché : notification persistante avec le nom du périphérique, repli sur le périphérique par défaut sans écraser le choix mémorisé, notification système optionnelle si l'onglet est en arrière-plan |
| D2 | **Implémenté, non commité** | Rebranchement : bascule automatique (`replaceTrack`, sans couper l'appel) sur le périphérique perdu récemment (10 min) ou sur la préférence mémorisée, comparée par `deviceId` puis par libellé ; réglage pour désactiver |
| V1 | **Implémenté, non commité** | Case « Contour bleu quand quelqu'un parle » dans Réglages, purement locale, mémorisée (`webrtc-call-speaking-outline-v1`) |
| S1 | **Implémenté, non commité** | Deux poignées en barres diagonales (bas-droit et haut-gauche, `data-corner`) ; le coin opposé reste fixe pendant le redimensionnement |
| V2 | **Implémenté, non commité** | Mesure toutes les 40 ms (au lieu de 120), latence d'extinction réglable 100 ms à 1 s (360 ms par défaut), état de parole envoyé par DataChannel négocié (id 1) avec repli sur la signalisation |
| S2 | **Implémenté, non commité** | Aimantation du volume sur 0, 5 … 100, 150, 200 (± 2) au glissé ; `Maj` la désactive ; clavier et champ numérique libres ; curseur du partage passé au pas de 1 |
| A6 | **Implémenté, non commité** | Sélecteur de preset visible sur l'écran d'accueil sans ouvrir le panneau ; le dernier preset utilisé est présélectionné. Bouton « Options du preset » à côté du sélecteur : ouvre directement le panneau « Avatar réactif » (`openHomeAvatarOptions`), la fenêtre des presets (A5) restant accessible depuis ce panneau |
| G1, G3, G4, G11, H1, H2, H3, H4, I1, I2, I3 | **Implémenté, non commité** | Voir `docs/audit-2026-10-24.md` (session du 24 octobre 2026) |
| K1 / PF-1 / PF-2 | **Mode éco seul** | La section « Performance de mon partage » a été retirée (session 7) ; le code des presets reste inactif en « Personnalisé ». Les limiteurs réseau/CPU ont été supprimés (session 13). Il reste le mode éco autonome 140p / 1 i/s / 200 kb/s et la limite de 2 partages. Pas de plafond CPU/RAM (impossible côté navigateur) |
| LIM | **Retiré** (session 13) | Les limiteurs réseau et CPU n'existent plus : `public/limiter.js`, `tests/limiter.test.js` et le panneau Réglages ont été supprimés. Voir section 9 de `docs/ETAT-ET-SUITE.md` |
| A1, A2, A3, A4, A5 | **Présents dans le code, non commités** | `avatar-anim.js` (style, amplitude, vitesse, ressort, éclaircissement), `avatar-bg.js` (détourage), fenêtre `avatar-presets.html`. Constat du 24 oct. (session 3) : la fenêtre n'était **pas reliée** à l'appel (bouton sans action, aucun écouteur) ; c'est corrigé, voir A5 ci-dessous |
| A5 (liaison) | **Implémenté, non commité** | Bouton « Fenêtre des presets » (accueil et appel) → `window.open`; l'appel écoute le `BroadcastChannel` `webrtc-call-avatar-presets` et recharge les presets depuis IndexedDB |
| A7 | **Implémenté, non commité** | `public/avatar-shortcuts.js` : raccourci par preset (champ « Raccourci clavier » dans la fenêtre des presets, capture de la touche, détection des conflits), actif onglet au premier plan. Exige Alt ou Ctrl+Maj (ex. `Ctrl+Alt+1`), lit `event.code` (AZERTY/QWERTY), ignore la saisie dans un champ. Raccourci global = application de bureau (X1, option Electron) |
| A8 | **Implémenté, non commité** | Avatars animés sans limite de taille : GIF et WebP animés restent animés. Léger : envoyé tel quel. Lourd : recompression locale (`public/avatar-anim-compress.js`) jusqu'à ~1 Mo (résolution ≤ 1000 px, couleurs, images fusionnées). Le détourage est ignoré sur une animation (il l'aplatirait) |
| X1 (option C) | **Écrit, non testé sous Windows** | `portable/Tray.ps1` + `Tray.bat` : icône près de l'horloge (Lancer/Arrêter le serveur, ouvrir, copier le lien, quitter). Pas d'`.exe` (impossible à compiler ici) ; Node requis |
| X2 | **Implémenté, non commité** | `npm run build:portable` → `dist/webrtc-call-portable` (serveur, `public/`, `Lancer.bat`, `LISEZMOI.txt`, `turn.example.json` lu en `turn.json` → `TURN_SERVERS`). Cloudflare Tunnel documenté |
| PF-2 (fin) | **Historique** | Limite de partages par preset de performance : Économe 1, Équilibré 2, Qualité 2, Personnalisé 2 (`currentShareLimit`). La section Performance a été retirée en session 7 ; le code reste inactif en « Personnalisé » et la limite effective est 2. Un partage déjà actif n'est pas coupé si on change de preset |
| K2 | **Implémenté, non commité** | Bande d'avatars en fenêtre : `overlay.html#room=CODE&view=window` (fond opaque, contour de parole). Bouton au coin de la bande et dans la section Salle. Pas de caméra dans cette fenêtre (l'overlay ne reçoit pas la vidéo). La fenêtre A5 (presets) est distincte |
| J1 | **Implémenté, non commité** | Murmures : événement serveur `whisper` séparé du chat (jamais dans l'historique), destinataire = pair de la même salle, sélecteur « À » dans le chat, bouton « Murmurer à … » par participant, messages teintés. Un seul fil teinté (pas de fils par pair). `tests/whisper-routing.test.js` (sans dépendance). Pas d'image en murmure |
| SEC-1 | **Implémenté, non commité** | `signal` ne relaie plus que vers un pair de la **même salle** (avant : n'importe quel `to`, donc aussi un nom de salle ou de canal `overlay:`). Charges nulles ou non objets refusées sur `signal`, `join-room`, `overlay-watch`, `chat-message`, `whisper` (un `null` faisait planter le serveur). `tests/signal-routing.test.js`, ajouté à `npm test` |
| A7 (raccourcis, session 6) | **Élargi, non commité** | Touche seule ou combinaison, toute touche principale (flèches, ponctuation, pavé numérique, F1-F24…) ; Espace/Entrée/Retour arrière/Suppr exigent un modificateur. Voir `docs/ETAT-ET-SUITE.md` section 6 |
| L5 (fin, session 6) | **Implémenté, non commité** | Images d'avatar dédiées `mutedImage` / `deafenedImage` par preset (facultatives) : store, fenêtre des presets (import, aperçu d'état, « Retirer »), export/import, profil envoyé aux pairs, overlay OBS (`overlay-audio`). Choix par `AvatarAnim.pickImage` (sourd > muet > parle > repos). `tests/avatar-state-images.test.js` |
| Session 7 (reprise) | **Implémenté, non commité** | Retrait de « Performance de mon partage », qualité de réception globale (résolution + FPS), zoom : clic milieu = déplacer l'image / clic gauche = déplacer la fenêtre, plein écran : icône et options de survol selon le mouvement de la souris. Voir `docs/ETAT-ET-SUITE.md` section 7 |
| L à Q (session 4) | **Faits** (N4 session 5, L5 session 6). **L6 et Q3 abandonnés** (décision du 25 octobre 2026) | Voir `docs/roadmap-ui.md` section 20 |
| Reste | À faire | Validations réelles : `npm run verify`, `npm run test:audio` (si navigateur), vraie coupure réseau, vrai débranchement de casque, glisser S1, `Tray.bat`, rendu des images muet/sourd (L5). **Reportés** : X1 (`.exe`), « on verra plus tard ». **Abandonné pour l'instant** : serveur TURN (dans très longtemps, ou on s'en fiche) |

Vérifications (6 novembre 2026) : `npm install` puis `npm test` passent, y compris `tests/room-reconnect.test.js` contre le vrai serveur (sursis, reprise du même `peerId`, expiration) et les scénarios D1/D2/V1/S1 de `tests/media-features.test.js`. `node --check server.js` et `node --check public/client.js` OK. `npm run verify` passe sur le dossier canonique et `npm run test:audio` passe avec Edge 156 (RTP audio bidirectionnel, Opus, micro, chat). **Pas encore vérifié** : une vraie coupure réseau entre deux machines, un vrai débranchement de casque, et le geste de glisser des poignées S1 dans un navigateur (le test contrôle la structure, le CSS et la formule, pas le glisser réel).

Échelle de difficulté : **S** < 0,5 j · **M** 0,5 à 1,5 j · **L** 1,5 à 3 j · **XL** > 3 j.

---

## 1. Diagnostic : le bug majeur de connexion (priorité absolue)

Symptômes : après une coupure, deux personnes se retrouvent « dans la même salle avec le même code » sans être ensemble, ou sont déconnectées l'une de l'autre alors que la salle est la même.

Le code montre **trois causes qui se cumulent** :

| # | Cause | Où | Effet |
|---|---|---|---|
| 1 | Aucune ré-inscription après reconnexion du socket. `socket.on("connect")` ne fait qu'un `console.log`. Quand Socket.io se reconnecte, il obtient un **nouveau `socket.id`** ; le serveur a déjà retiré l'ancien pair (`disconnect` → `handleLeave`) et prévenu les autres (`peer-left`). | `client.js` l. 4219 · `server.js` `handleLeave` | Le client reste affiché « en appel » mais **n'est plus dans la salle côté serveur** (client « zombie »). Si l'autre rejoint le même code, il est seul dans une salle fraîche : même code, pas ensemble. |
| 2 | `pc.onconnectionstatechange` supprime le pair dès l'état `disconnected`, qui est **transitoire** en WebRTC (il revient souvent seul en quelques secondes). Aucun redémarrage ICE (`restartIce`) ni nouvelle offre. | `client.js` l. 2671 | Les deux côtés détruisent leur connexion alors que le serveur les considère toujours dans la salle : **déconnectés l'un de l'autre, même room**. |
| 3 | Seul le pair déjà présent rappelle (`peer-joined` → `callPeer`). Si les deux sont déjà dans la salle, personne ne relance. | `client.js` l. 4223 | Une connexion perdue ne se recrée jamais toute seule. |

### R1 — Reconnexion automatique à la salle (L, **P0**)

- Au `connect` suivant une première connexion : réémettre `join-room` avec le dernier code et le pseudo, puis reconstruire la liste des pairs.
- Identifiant de client **stable** (UUID en `sessionStorage`) envoyé au `join-room` : si le serveur voit le même `clientId`, il **remplace** l'ancien socket au lieu de créer un doublon, et le pair garde sa place.
- Côté serveur, délai de grâce de quelques secondes avant d'émettre `peer-left` définitif.
- Indicateur discret « Reconnexion… » dans le rail pendant la coupure ; message clair si la salle n'existe plus.
- Après reconnexion, **réappliquer l'état local** : partage en cours (`screen-share-start`), état micro/caméra, profil d'avatar.

### R2 — Connexions pair à pair résilientes (L, **P0**)

- Ne plus supprimer le pair sur `disconnected` : attendre ~5 à 8 s ; tenter `pc.restartIce()` puis une nouvelle offre.
- Ne supprimer qu'à `failed` après tentative de reprise, ou à `peer-left` confirmé par le serveur.
- Règle anti-collision : le pair au plus petit `clientId` initie la renégociation, pour éviter deux offres croisées.
- Si le pair existe côté serveur mais pas côté WebRTC : relance automatique d'une offre. Bouton « Reconnecter » manuel en dernier recours dans la ligne du participant.
- Contrainte réseau : `TURN_SERVERS` est vide par défaut. Entre deux réseaux différents, une partie des coupures vient de l'absence de relais TURN. À documenter et à proposer dans l'exécutable (voir X2).

### Critères d'acceptation R1 + R2

- Couper le Wi-Fi 10 s chez l'un des deux : retour dans la salle et reprise de l'audio sans action manuelle.
- Couper les deux simultanément : ils se retrouvent avec le même code, **sans recréer de salle**.
- Redémarrer le serveur : les clients se réinscrivent seuls à la reprise.
- Un partage d'écran en cours reprend après la reconnexion.
- Nouveaux tests dans `tests/media-features.test.js` (simulation de `disconnect`/`connect`) et un scénario dans `scripts/audio-e2e.js`. `npm run test:audio` obligatoire pour ce lot.

---

## 2. Périphériques audio

### D1 — Notification quand le casque ou le micro actif est débranché (M, P1)

- Détecter la perte du périphérique actif : événement `ended` sur la piste micro et `devicechange` si l'`activeAudioDeviceId` a disparu de `enumerateDevices()`. La même détection vaut pour le haut-parleur (`activeSinkDeviceId`).
- Afficher une notification persistante jusqu'à fermeture (toast avec ✕), du type « Micro déconnecté : Casque X ». Prévoir aussi la notification système du navigateur si l'onglet n'est pas au premier plan (demande de permission explicite).
- Replier proprement sur le périphérique par défaut pour ne pas rester muet, en signalant le changement.

### D2 — Reconnexion : le nouveau périphérique devient actif (M, P1)

- À l'arrivée d'un périphérique (`devicechange`), si un périphérique actif a été perdu récemment (par exemple dans les 10 minutes) **ou** si l'appareil correspond à la préférence mémorisée, le sélectionner automatiquement et appeler `replaceTrack()` sans couper l'appel.
- Mettre à jour `webrtc-call-devices-v1` pour que le choix persiste.
- Notification : « Micro basculé sur : Casque X ».
- Réglage dans « Périphériques » : *Basculer automatiquement sur un périphérique qui vient d'être branché* (actif par défaut).
- Point d'attention : les `deviceId` peuvent changer d'une session à l'autre ; comparer aussi par libellé.

---

## 3. Scène de partage

### S1 — Rétablir les deux petites barres de redimensionnement dans les coins (S, P1)

- Aujourd'hui il n'existe qu'**une** poignée (bas-droit, 22 px, motif de deux traits diagonaux à 45 % d'opacité), ce qui recoupe la tâche **G10** (deux coins). À vérifier avec toi à quoi correspond « le carré qui ne va pas » : je suppose la poignée actuelle ou le cadre de sélection.
- Plan : deux poignées en forme de **deux barres diagonales** (bas-droit et haut-gauche, `data-corner="br|tl"`), plus visibles au repos, avec zone de clic élargie. Le calcul dx/dy s'inverse selon le coin.
- Vérifier le cas du partage unique plein cadre (sans bordure ni rayon) : la poignée doit rester visible.

### S2 — Magnétisme du volume sur les valeurs rondes (S, P2)

- Sur les curseurs de volume (participant, partage, sons) : aimantation sur 0, 5, 10, 15 … 100, 150, 200 avec une tolérance d'environ ±2 points.
- Maintenir `Maj` désactive l'aimant pour un réglage fin. Le champ numérique reste libre.
- S'applique au volume jusqu'à 200 % déjà en place (G5).

---

## 4. Voix et contour bleu

### V1 — Activer/désactiver localement le contour bleu (S, P1)

- Interrupteur dans Réglages, persisté en `localStorage`. Purement local : il masque le contour pour ce spectateur sans changer ce que voient les autres.
- Couvre aussi les tuiles distantes et la bande d'avatars ; l'overlay OBS garde son propre réglage.

### V2 — Contour bleu beaucoup plus réactif (M, P1)

Causes identifiées du délai :

1. **Mesure toutes les 120 ms** (`setInterval`), donc jusqu'à 120 ms perdues avant même de détecter.
2. **Trajet réseau** : l'état `avatar-state` d'un pair passe par le serveur de signalisation (`signal`), pas par un canal direct.
3. La libération attend 3 mesures (~360 ms), ce qui paraît « lent » à l'extinction.

Plan :

- Mesure à ~30–40 ms (ou `requestAnimationFrame`) avec un `AnalyserNode` plus court ; attaque immédiate dès le premier dépassement (déjà le cas) et libération réglable.
- Envoyer `avatar-state` via un **DataChannel** pair à pair quand il est ouvert, avec repli sur la signalisation.
- Réglages exposés : latence d'extinction (de 100 ms à 1 s) et sensibilité (déjà présente, B1).
- Mesurer avant/après et noter les valeurs dans la doc. Coût CPU à surveiller (compatible avec le futur mode éco K1).

---

## 5. Avatars

État actuel : l'animation est un simple booléen `bounce` (CSS `avatar-bounce` en boucle de 420 ms, −5 px, échelle 1,035) ; l'éclaircissement quand l'avatar parle est un booléen `dimIdle` avec des valeurs CSS fixes (`opacity: 0.68; filter: grayscale(0.8)`).

### A1 — Réglages d'animation de parole (M, P2)

Style d'animation au choix : **aucune**, **rebond**, **pulsation**, **balancement**, **aléatoire** (mouvements non répétitifs). Paramètres : amplitude, **vitesse**, **fréquence** et variation aléatoire. Aperçu en direct dans la fenêtre de preset. Les valeurs sont stockées **dans le preset** et envoyées aux pairs avec le profil (`avatar-profile`). Respect de `prefers-reduced-motion`.

### A2 — Transition fluide parole ↔ silence (M, P2)

Paramètre « rebond de transition » : lors du passage silence → parole puis parole → silence, un petit effet ressort (courbe `cubic-bezier` avec dépassement, ou animation d'amortissement) dont la durée et l'intensité sont réglables, avec une durée de fondu entre l'image « repos » et l'image « parle ». Réglable dans le preset.

### A3 — Réactivité de l'éclaircissement (S/M, P2)

Remplacer le booléen `dimIdle` par : intensité (opacité et désaturation au repos), **durée de transition** vers l'état allumé et vers l'état éteint, et délai avant extinction. Stockés dans le preset.

### A4 — Avatar sans fond à l'import (M/L, P2)

- Causes possibles du fond gris, **à vérifier** : l'image source contient réellement un fond opaque (cas fréquent des JPEG/PNG exportés), ou le fond vient du style CSS de la tuile. Le proxy WebP gère déjà la transparence (`toDataURL("image/webp")`), donc la conversion n'est probablement pas fautive.
- Étape 1 (M) : vérifier le CSS de `.video-tile` / `.avatar-view` et rendre le fond transparent là où c'est voulu.
- Étape 2 (L) : option « Supprimer le fond » à l'import, en local et sans réseau : détourage par couleur dominante sur les bords (flood fill avec tolérance réglable) pour les fonds unis, avec aperçu sur damier et bouton annuler. Un détourage par IA (modèle embarqué, plusieurs Mo) reste possible mais plus lourd ; à décider.

### A5 — Preset d'avatar dans une fenêtre dédiée, façon Fugi (L, P2)

- Fenêtre séparée (`window.open`, page dédiée comme `overlay.html`) regroupant tout : liste des presets, images repos/parle, aperçu en direct avec simulation de parole, animation (A1), transition (A2), éclaircissement (A3), détourage (A4), nom, duplication, suppression, quota de stockage.
- Communication avec l'appel par `BroadcastChannel` ; les données restent dans IndexedDB/OPFS (même origine, donc partagées).
- Inspiration Fugi : j'ai besoin de **captures ou d'une description** de ce que tu aimes dans sa fenêtre pour caler l'ergonomie.

### A6 — Preset choisi avant de rejoindre, dernier preset par défaut (M, P1)

- Sur l'écran d'accueil, le sélecteur de preset est visible **avant** de cocher « Avatar réactif » ; l'option « Avatar réactif » ouvre directement les options du preset (ou la fenêtre A5).
- Le **dernier preset utilisé** est présélectionné au prochain lancement (`webrtc-call-avatar-active-v1` existe déjà) ; un preset se charge en un clic, sans ressaisir les images.

### A7 — Raccourcis clavier pour changer de preset (M, P2)

- Raccourci définissable par preset (ex. `Ctrl+Alt+1`), avec détection des conflits.
- **Limite honnête** : dans un navigateur, un raccourci ne fonctionne que si l'onglet est actif. Pour un raccourci **global** (jeu en plein écran), il faudrait l'application de bureau (voir X1, option Electron).
- Notification brève à chaque changement de preset.

---

## 6. Exécutable Windows et hébergement par un tiers

### X1 — Exécutable avec icône dans la zone de notification (L, P2)

Objectif : lancer l'appli quand tu veux, icône dans les icônes cachées, clic droit → **Lancer le serveur / Arrêter le serveur** (+ ouvrir dans le navigateur, copier le lien, quitter).

| Option | Avantages | Inconvénients |
|---|---|---|
| **A. Node + bibliothèque de tray, empaqueté en `.exe`** | Léger, proche du code actuel | Empaquetage `pkg`/Node SEA à valider, antivirus parfois méfiants |
| **B. Electron** | Icône tray native, fenêtre intégrée, **raccourcis globaux** (A7), avatar en fenêtre séparée | Plus lourd (~100 Mo), plus de maintenance |
| **C. Petit lanceur PowerShell/.NET** (`NotifyIcon`) qui pilote `node server.js` | Très léger, aucune dépendance | Windows uniquement, installation de Node requise |

Recommandation : **A** pour répondre au besoin tel qu'exprimé ; **B** seulement si tu veux aussi les raccourcis globaux. Je ne peux pas compiler d'exécutable Windows depuis cet environnement : je fournis le code et le script de build (`npm run build:exe`), à exécuter sur ton PC.

### X2 — Permettre à quelqu'un d'autre d'héberger de son côté (M, P2)

Plusieurs niveaux, du plus simple au plus complet :

1. **Paquet portable** : un `.zip` (ou l'exécutable X1) avec le serveur, `public/`, un fichier `LISEZMOI` et un lanceur double-clic. L'autre personne lance le serveur sur sa machine.
2. **Lien public** : Cloudflare Tunnel (déjà utilisé, cf. `npm run verify -- https://….trycloudflare.com`) pour exposer le serveur sans ouvrir de port.
3. **TURN** : fournir `TURN_SERVERS` (JSON) pour que les appels passent entre réseaux ; sinon une partie des connexions échouent en dehors du réseau local.
4. **Données à transmettre** : le code (sans `node_modules`, ni `.git` si tu ne veux pas l'historique), et éventuellement un export de ses presets d'avatars (voir A5 : export/import d'un preset en fichier).

Rien de sensible n'est stocké côté serveur (chat et salles en mémoire), donc il n'y a pas de base de données à migrer.

---

## 7. Récapitulatif et ordre recommandé

| Ordre | ID | Tâche | Prio | Diff. | Lien avec l'existant |
|---:|---|---|---|---|---|
| 1 | **R1** | Reconnexion automatique à la salle (clientId stable) | **P0** | L | nouveau |
| 2 | **R2** | Connexions P2P résilientes (restartIce, délai de grâce, rappel) | **P0** | L | nouveau |
| 3 | D1 | Notification de périphérique déconnecté | P1 | M | devicechange existant |
| 4 | D2 | Bascule auto sur le périphérique rebranché | P1 | M | G2 |
| 5 | V2 | Contour bleu réactif (mesure rapide, DataChannel) | P1 | M | G8, B1 |
| 6 | V1 | Contour bleu activable localement | P1 | S | nouveau |
| 7 | S1 | Deux barres de resize dans les coins | P1 | S | G10 |
| 8 | A6 | Preset choisi avant le join, dernier preset par défaut | P1 | M | **fait (non commité)** |
| 9 | S2 | Magnétisme du volume | P2 | S | G5 |
| 10 | A1 | Réglages d'animation de parole | P2 | M | A5 (ancien) |
| 11 | A2 | Transition parole/silence fluide | P2 | M | nouveau |
| 12 | A3 | Réactivité de l'éclaircissement | P2 | S/M | `dimIdle` |
| 13 | A4 | Avatar sans fond | P2 | M/L | **fait (non commité)** |
| 14 | A5 | Fenêtre de preset dédiée (type Fugi) | P2 | L | **fait et reliée à l'appel (non commité)** |
| 15 | A7 | Raccourcis de changement de preset | P2 | M | **fait (non commité)** |
| 16 | X1 | Exécutable + icône de zone de notification | P2 | L | — |
| 17 | X2 | Hébergement par un tiers (paquet portable, TURN) | P2 | M | — |
| — | G1, G3, G4, G11, H1–H4, I1–I3, K2, J1, K1 | Reste du backlog précédent | P2–P3 | — | `docs/backlog-ui.md` |

**Séquence proposée en sessions** (checkpoint et accord avant chaque commit, comme dans `AGENTS.md`) :

1. **Session 1 — R1 + R2** : le bug majeur d'abord. Tests réseau simulés + `npm run test:audio`.
2. **Session 2 — D1 + D2 + S1 + V1** : correctifs d'usage courts.
3. **Session 3 — V2 + S2 + A6** : réactivité et accueil.
4. **Session 4 — A1 + A2 + A3**, puis **A4**, puis **A5** (la fenêtre de preset regroupe les trois précédentes).
5. **Session 5 — A7, X1, X2**.

## 8. Points à trancher avant de commencer

1. **S1** : le « carré qui ne va pas », c'est la poignée du coin, le cadre de sélection ou autre ? Une capture aiderait.
2. **A5** : qu'est-ce qui te plaît le plus dans la fenêtre de presets de Fugi (disposition, aperçu en direct, réglages groupés…) ? Des captures aideraient.
3. **A4** : fond uni à effacer par couleur (simple, local) ou détourage par IA (plus précis, plus lourd) ?
4. **A7** : raccourcis seulement quand l'onglet est actif, ou globaux (donc application de bureau Electron) ?
5. **X1** : option A (léger) ou B (Electron) ? Node reste-t-il installé sur ta machine ?
6. **R1/R2** : accepter un petit changement de protocole (identifiant `clientId` à l'inscription) et un éventuel serveur TURN ?
7. **D1** : notification dans l'appli seulement, ou aussi notification système quand l'onglet est en arrière-plan ?
