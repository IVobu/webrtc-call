# Backlog UI/UX — WebRTC Call

> **État courant (5 novembre 2026)** : document historique. Le dossier n'est pas un dépôt Git, les 26 suites de `npm test` passent et les limiteurs réseau/CPU ont été retirés (session 13). Seul le mode éco autonome subsiste. Les mentions de commit, de branche et les fiches de performance ci-dessous décrivent la méthode et le périmètre d'origine.
>
> Mise à jour du 24 octobre 2026 (session 4) : tous les lots A à K sont faits (K1 partiel par nature). Pour ce qui reste et ce qui vient, lire `docs/ETAT-ET-SUITE.md`.

> Établi le 21 octobre 2026 après le commit `6b8f3ea` (`Refine call UI with collapsible rail and text chat`).
> Complété le 22 octobre 2026 (lots G à K) après les retours d'usage post-Lot F.
> Document de travail : aucun code applicatif n'est modifié ici.
> Chaque lot doit se terminer par un checkpoint (tests, vérification, résumé) et un commit seulement après accord explicite.

## 1. Règles de travail

- Rester sur `master`, ne pas pousser, merger ni changer de branche sans demande explicite.
- Ne pas lancer `npm run test:audio` systématiquement : uniquement quand le lot touche l'audio, WebRTC, la signalisation ou le chat.
- Après une modification : `npm test`, redémarrer le serveur si `server.js` change, `npm run verify`, puis demander un rafraîchissement forcé.
- Priorité desktop. Le mobile reste volontairement secondaire.
- Ne pas dégrader la qualité reçue par les spectateurs ni la qualité des partages.

## 2. Échelle de difficulté

- **S** : moins d'une demi-journée, peu de risque.
- **M** : 0,5 à 1,5 jour, touche l'UI et l'état local.
- **L** : 1,5 à 3 jours, touche le stockage, la signalisation ou le pipeline média.
- **XL** : plus de 3 jours, changement de protocole ou de pipeline.

## 3. Vue d'ensemble

Lots A à F : terminés (voir `docs/roadmap-ui.md` sections 13 à 16). Lots G à K : nouvelles demandes du 22 octobre 2026, classées par priorité puis difficulté.

**Décisions du 20 octobre 2026 (post-roadmap)** :
- **Mode invitation** : quand un utilisateur clique sur un lien avec mot de passe, il ne doit voir que l'option de se connecter, pas "Créer un appel" (éviter confusion).
- **Qualité reçue** : chaque spectateur peut baisser la résolution locale des partages qu'il reçoit (individualisé, prioritaire).
- **Rail** : à gauche (déjà implémenté).
- **Volume participant** : plus discret (fond bleu vs bande blanche actuelle), avec possibilité de définir des valeurs personnalisées (pas seulement presets).

| Ordre | ID | Tâche | Priorité | Difficulté | Lot | État |
|---:|---|---|---|---|---|---|
| — | A1–A7 | Interface compacte | P1 | S | A | ✔ Fait |
| — | B1 | Sensibilité vocale + VU-mètre | P1 | M | B | ✔ Fait |
| — | C1 | FPS par partage + volume vertical | P2 | M | C | ✔ Fait |
| — | C2 | Priorités + configuration optimale | P2 | M | C | ✔ Fait |
| — | D1 | Choix local caméra/partage par participant | P2 | L | D | ✔ Fait |
| — | E1 | Images dans le chat (bouton, glisser, Ctrl+V) | P2 | L | E | ✔ Fait |
| — | F1 | Presets d'avatars + stockage local | P2 | L/XL | F | ✔ Phase locale |
| 1 | G12 | Mode invitation : masquer « Créer un appel » sur lien avec code | P1 | S | G | ✔ Fait |
| 2 | G5 | Volume par participant jusqu'à 200 % + UI discrète + valeur personnalisable | P1 | S/M | G | ✔ Fait |
| 3 | G9 | Qualité reçue jusqu'à 140p et FPS jusqu'à 6 | P2 | S | G | ✔ Fait |
| 3 | G7 | Toast « Caméra inchangée » auto-effacé + textes superflus retirés | P1 | S | G | ✔ Fait |
| 3 | G8 | Contour bleu instantané à la parole | P1 | S | G | ✔ Fait |
| 4 | G2 | Choix de périphériques d'entrée/sortie retenus | P1 | S | G | ✔ Fait |
| 5 | G6 | Code de salle masqué sur l'écran de connexion | P1 | S | G | ✔ Fait |
| 6 | G1 | Sons d'arrivée/départ paramétrables et enregistrés | P2 | S | G | ✔ Fait |
| 7 | G3 | Liens cliquables dans le chat | P2 | S | G | ✔ Fait |
| 8 | G4 | Partages nommés au nom du participant | P2 | S | G | ✔ Fait |
| 9 | G9 | Qualité reçue jusqu'à 140p et FPS jusqu'à 6 | P2 | S | G | ✔ Fait |
| 10 | G10 | Deux coins de redimensionnement par tuile | P2 | S | G | ✔ Fait |
| 11 | G11 | Bande d'avatars masquable | P2 | S | G | ✔ Fait |
| 12 | I2 | Voir ou masquer son propre partage dans la scène | P2 | S/M | I | ✔ Fait |
| 13 | H1 | Double-clic : agrandir puis restaurer un flux | P2 | M | H | ✔ Fait |
| 14 | H2 | Zoom molette sur un flux | P2 | M | H | ✔ Fait |
| 15 | H3 | Épinglage, bouton en coin, layout sans vide | P2 | M | H | ✔ Fait |
| 16 | H4 | Partage masqué totalement invisible | P2 | M | H | ✔ Fait |
| 17 | I1 | Rail et espace chat redimensionnables | P2 | M | I | ✔ Fait (rail glissable, zone du chat étirable en hauteur) |
| 18 | I3 | Avatars par défaut (icônes déterministes) | P2 | M | I | ✔ Fait |
| 19 | K2 | Bande d'avatars ouvrable en fenêtre séparée | P2 | M/L | K | ✔ Fait |
| 20 | J1 | Murmurer : messages texte privés | P3 | L/XL | J | ✔ Fait |
| 21 | K1 | Mode éco (les limiteurs réseau/CPU ont été retirés) | P3 | L | K | ✔ Fait pour le mode éco autonome (140p / 1 i/s / 200 kb/s) ; pas de plafond CPU/RAM possible |

## 4. Fiches détaillées

### A1 — Salle en haut, Participants juste dessous

- **Priorité** : P1 · **Difficulté** : S · **Lot** : A
- **Objectif** : la salle devient la première section du rail ; la liste des participants vient immédiatement après et reste repliable.
- **Prompt** :
  > Dans `public/index.html`, déplace le bloc `<details id="room-section">` au-dessus de `#participants-section`, puis place `#participants-section` juste en dessous. Conserve les attributs `data-rail-section` et la clé `webrtc-call-rail-sections-v1` pour ne pas perdre les préférences. Les deux sections restent repliables ; la liste des participants reste ouverte par défaut. Adapte `tests/media-features.test.js` pour vérifier l'ordre `room-section` < `participants-section` < `chat-section` < `settings-section`, et vérifie que `loadRailSectionPreferences()` restaure correctement l'état.
- **Critères d'acceptation** :
  - Salle en premier, Participants en deuxième.
  - Les deux sections se replient/déplient et l'état survit à un rechargement.
  - Aucun changement de comportement du chat ou des réglages.
- **Fichiers** : `public/index.html`, `tests/media-features.test.js`.

### A2 — Icône lien à côté du nom de la salle

- **Priorité** : P1 · **Difficulté** : S · **Lot** : A
- **Objectif** : remplacer le bouton texte « Copier le lien » par une icône discrète à côté du nom de salle.
- **Prompt** :
  > Dans le résumé de salle (`#room-section`), ajoute un bouton icône `#copy-link-btn` avec une icône SVG de lien, `aria-label="Copier le lien d'invitation"` et un `title` explicite. Le clic doit appeler `copyText(makeRoomLink(), ...)` puis `event.stopPropagation()` pour ne pas ouvrir/fermer les détails de la salle. Supprime le gros bouton texte actuel, ou réutilise son identifiant en le transformant en icône. Garde un retour accessible (changement de `title`/`aria-label` ou zone `aria-live`). Vérifie le copier-coller dans Chrome/Edge et mets à jour les tests de markup.
- **Critères d'acceptation** :
  - L'icône est visible sans ouvrir les détails.
  - Un clic copie le lien complet et ne replie pas la salle.
  - Le bouton est utilisable au clavier et annoncé par un lecteur d'écran.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### A3 — Quitter dans les options de la salle

- **Priorité** : P1 · **Difficulté** : S · **Lot** : A
- **Objectif** : rendre le bouton Quitter discret, dans la section Salle, puisqu'il n'est pas nécessaire au quotidien.
- **Prompt** :
  > Déplace `#leave-btn` de `.call-main` vers `#room-section`, après `#room-details`, en conservant l'identifiant et l'écouteur existant. Remplace le style `.leave-fab` par `.room-leave-btn` : petite ligne discrète avec icône et texte « Quitter l'appel », sans bouton rouge flottant. Garde l'accessibilité clavier et mets à jour `tests/media-features.test.js` ainsi que `scripts/audio-e2e.js` si le sélecteur ou le style change.
- **Critères d'acceptation** :
  - Plus de bouton Quitter flottant dans la scène.
  - Quitter reste accessible en ouvrant la section Salle.
  - Le raccourci de test `#leave-btn` fonctionne toujours.
- **Fichiers** : `public/index.html`, `public/style.css`, `tests/media-features.test.js`, `scripts/audio-e2e.js`.

### A4 — Bande d'avatars centrée et espacement adaptatif

- **Priorité** : P1 · **Difficulté** : S · **Lot** : A
- **Objectif** : les avatars sont centrés quand il y a peu de monde, puis se resserrent quand le nombre augmente.
- **Prompt** :
  > Centre `.avatar-strip` quand les tuiles ne débordent pas (`justify-content: center`) tout en conservant le scroll horizontal quand elles débordent. Ajoute un attribut `data-count` sur `#avatar-strip`, mis à jour à chaque ajout/suppression de participant, puis des règles CSS : 1–2 participants = gap large (~24 px), 3–4 = gap moyen (~14 px), 5+ = gap serré (~6 px). Tu peux aussi réduire légèrement la largeur des tuiles au-delà de 4 participants. La tuile locale reste en première position. Vérifie le rendu avec 1, 2, 3 et 5 onglets.
- **Critères d'acceptation** :
  - Les avatars sont centrés avec 1 à 4 participants.
  - L'espacement diminue quand la liste grandit.
  - Aucun avatar n'est coupé et le scroll horizontal fonctionne au-delà de la largeur.
- **Fichiers** : `public/client.js`, `public/style.css`.

### A5 — Avatar réactif : texte retiré, bounce désactivé par défaut

- **Priorité** : P1 · **Difficulté** : S · **Lot** : A
- **Objectif** : alléger le bloc et désactiver le rebond par défaut.
- **Prompt** :
  > Supprime le paragraphe explicatif sous le bloc Avatar réactif (« Les images enregistrées sont prévisualisées ici… ») et ne garde qu'un libellé court « Avatar réactif », avec éventuellement la liste des formats et la limite de taille sur une seule ligne. Passe `bounce` à `false` par défaut dans `localAvatarProfile`, dans le fallback de `loadAvatarProfile()` et dans le HTML (`#avatar-bounce` non coché). Ajoute une migration one-shot : si la nouvelle clé de stockage n'existe pas, reprendre les images de `webrtc-call-avatar-v1` et forcer `bounce: false` une seule fois ; ensuite respecter le choix de l'utilisateur. Vérifie que `sendAvatarProfile()` transmet bien `bounce: false` aux pairs et mets à jour les tests qui attendent le rebond par défaut.
- **Critères d'acceptation** :
  - Le texte explicatif n'apparaît plus.
  - Un nouveau profil a le rebond décoché.
  - Un ancien profil migré ne rebondit plus, mais peut le réactiver.
  - Les pairs reçoivent le bon état.
- **Fichiers** : `public/index.html`, `public/client.js`, `tests/media-features.test.js`.

### A6 — Contrôles au survol et caméra dans le profil local

> **État actuel (5 novembre 2026)** : la caméra se pilote depuis *Réglages > Caméra*, pas depuis la ligne du participant local. La fiche ci-dessous est conservée pour l'historique.

- **Priorité** : P1 · **Difficulté** : S/M · **Lot** : A
- **Objectif** : la tuile locale reste propre au repos ; les actions apparaissent au survol, et la caméra se pilote depuis la ligne du participant local.
- **Prompt** :
  > Dans `.avatar-strip`, rends `.video-controls` invisible au repos (`opacity: 0`, `pointer-events: none`) et visible au survol ou au focus (`:hover`, `:focus-within`). Ne garde sur la tuile locale que les boutons micro (`#mic-btn`) et partage (`#screen-btn`). Déplace `#cam-btn` dans le détail du participant local, sous forme de ligne « Caméra » avec un bouton ou un interrupteur réutilisant `toggleCam()` et `updateControls()`. Conserve la synchronisation de l'état caméra entre la ligne participant et la tuile. Les contrôles doivent rester accessibles au clavier et utilisables au tactile via le focus. Mets à jour les tests et vérifie qu'aucun bouton ne reste visible en permanence.
- **Critères d'acceptation** :
  - Au repos, aucun bouton sur l'avatar local.
  - Au survol/focus, micro et partage apparaissent.
  - La caméra s'active/désactive depuis la ligne « Toi » des Participants.
  - L'état visuel de la caméra reste cohérent.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### A7 — Accordéons de réglages harmonisés

- **Priorité** : P2 · **Difficulté** : S · **Lot** : A
- **Objectif** : tous les réglages sont repliés et présentés comme les options de salle/participant, pour épurer l'interface de base.
- **Prompt** :
  > Uniformise les sous-panneaux de `#settings-section` (`Périphériques`, `Filtres du microphone`, `Qualité du partage`) : chacun est un `<details>` fermé par défaut, avec le même summary, chevron et espacement que les sections du rail. Ajoute si nécessaire une mémorisation de l'état par sous-panneau dans `localStorage` (`webrtc-call-settings-sections-v1`). Ne touche pas aux fonctionnalités ni aux valeurs par défaut des contrôles. Vérifie l'ouverture/fermeture au clavier et le rendu avec le rail étroit.
- **Critères d'acceptation** :
  - Tous les sous-panneaux sont fermés au premier affichage.
  - Le style est cohérent avec les sections du rail.
  - L'état est mémorisé si la mémorisation est ajoutée.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`.

### B1 — Sensibilité de détection vocale

- **Priorité** : P1 · **Difficulté** : M · **Lot** : B
- **Objectif** : corriger les faux négatifs du bord bleu/rebond et laisser chacun régler la sensibilité.
- **Prompt** :
  > Ajoute un réglage « Sensibilité de détection vocale » (range 0–100, défaut 50) dans le profil local, avec un VU-mètre temps réel pour visualiser le niveau du micro. Dans `startVoiceDetection()`, remplace les seuils fixes `0.025/0.04` par une fonction de la sensibilité (par exemple seuil haut de 0.08 à 0.015, avec une hystérésis de 60 %). Conserve l'attaque sur 2 ticks et la libération sur 2–3 ticks pour éviter le clignotement. Persiste la valeur dans `localStorage` (`webrtc-call-voice-sensitivity-v1`) et applique-la sans redémarrer l'appel. Le bord bleu et le rebond doivent utiliser le même `localSpeaking`. Ajoute des tests unitaires : sensibilité basse = seuil haut, sensibilité haute = seuil bas, pas de flip-flop sur un bruit constant.
- **Critères d'acceptation** :
  - Le curseur modifie réellement le seuil de détection.
  - Le VU-mètre permet de comprendre pourquoi l'avatar ne s'active pas.
  - La valeur est conservée après rechargement.
  - Le bounce (si réactivé) et le bord bleu restent synchronisés.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### C1 — FPS par partage et volume vertical au survol

- **Priorité** : P2 · **Difficulté** : M · **Lot** : C
- **Objectif** : régler la fluidité de chaque partage et rendre le son du partage discret, comme le volume YouTube.
- **Prompt** :
  > Ajoute des contrôles au survol sur chaque tuile de partage. Pour un partage local, ajoute un select FPS (Auto/15/24/30/60) qui applique `track.applyConstraints({ frameRate: { max } })` et mémorise la valeur par partage. Pour un partage distant, ajoute le même select mais envoie un événement `share-fps-request` au partageur, sur le modèle de `share-quality-request` ; applique `maxFramerate` à l'encodage du sender de ce spectateur uniquement, sans affecter les autres. Remplace la barre de volume horizontale de `.share-audio-controls` par un slider vertical en haut à droite, visible au survol/focus, avec bouton mute et valeur. Place qualité/FPS en haut à gauche pour éviter le chevauchement. Conserve ou adapte les sélecteurs testés dans `tests/media-features.test.js`.
- **Critères d'acceptation** :
  - Chaque partage peut avoir un FPS différent.
  - Le réglage d'un spectateur ne change pas le FPS des autres.
  - Le volume du partage est une barre verticale en haut à droite, visible au survol.
  - Les contrôles ne gênent ni le déplacement ni le redimensionnement de la tuile.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `server.js` si un relais est nécessaire, `tests/media-features.test.js`.

### C2 — Priorité des partages et configuration optimale

- **Priorité** : P2 · **Difficulté** : M · **Lot** : C
- **Objectif** : organiser les partages selon leur importance et retrouver une disposition propre en un clic.
- **Prompt** :
  > Ajoute un ordre de priorité aux partages : chaque tuile dispose de boutons discrets « Monter » / « Descendre » (ou d'un petit menu) qui modifient une liste `sharePriority`. Le z-index et l'ordre d'auto-layout suivent cette priorité ; le partage prioritaire obtient la meilleure position et, si pertinent, la plus grande surface. Ajoute un bouton flottant à gauche de `#share-stage` (icône de disposition, `title="Réorganiser les partages"`) qui efface les layouts manuels (`manual: false`), réinitialise `shareLayouts` et appelle `reflowAutoShareTiles()` pour calculer une configuration optimale selon le nombre de partages et le ratio de la scène. Le bouton ne doit pas recouvrir les poignées. Vérifie 1, 2, 3 et 4 partages, après redimensionnement de la fenêtre et après un partage manuel.
- **Critères d'acceptation** :
  - L'ordre de priorité est visible et modifiable.
  - Le bouton réorganise tous les partages actuels sans casser leur lecture.
  - Les partages occupent le maximum d'espace utile selon leur nombre.
  - La disposition manuelle reste possible après réorganisation.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### D1 — Choix local caméra/partage par participant

- **Priorité** : P2 · **Difficulté** : L · **Lot** : D
- **Objectif** : chaque spectateur choisit ce qu'il veut voir dans la grande scène, sans imposer son choix aux autres.
- **Prompt** :
  > Sous chaque participant (`createParticipantRow`), ajoute deux toggles locaux : « Caméra dans la scène » et « Partage dans la scène » (le second seulement si un partage existe). Les préférences sont locales au navigateur et à la session. Pour un partage, masque/affiche sa tuile dans `#share-stage` sans couper l'audio ni la connexion. Pour une caméra, crée une tuile de scène dédiée (vidéo muette, même `srcObject`) avec le même layout déplaçable/redimensionnable, sans retirer l'avatar de la bande du bas. Recalcule le layout automatique après chaque changement. Vérifie que les autres participants ne sont pas affectés et que le son continue.
- **Critères d'acceptation** :
  - Chaque participant peut afficher ou masquer sa caméra et son partage dans la scène.
  - Le choix est strictement local.
  - Les partages masqués ne consomment pas l'espace de la scène.
  - La vidéo et l'audio distants continuent de fonctionner.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### E1 — Images dans le chat

- **Priorité** : P2 · **Difficulté** : L · **Lot** : E
- **Objectif** : envoyer des images dans le chat sans transformer le serveur en stockage média.
- **Prompt** :
  > Ajoute un bouton trombone dans le formulaire de chat et le glisser-déposer d'images. Accepte PNG/JPEG/WebP/GIF, limite d'entrée 5 Mo, compression client (max 1600 px, qualité 0.82) pour un data URL ≤ 1,5 Mo ; les GIF restent tels quels si ≤ 2 Mo. Envoie `{ text, image }` via `chat-message` ; le serveur valide le préfixe data URL, la taille et limite l'historique. Porte `maxHttpBufferSize` à 3 Mo. Affiche le texte via `textContent` et l'image via un `<img>` créé par DOM, avec clic pour agrandir. Limite la mémoire par salle (par exemple 20 Mo d'images, suppression des plus anciennes). Tests : réception, historique d'un arrivant tardif, image invalide refusée, aucun HTML injecté.
- **Critères d'acceptation** :
  - Une image compressée s'envoie et s'affiche dans les deux onglets.
  - Un arrivant tardif voit les images de l'historique.
  - Les fichiers trop gros ou de faux type sont refusés.
  - Le serveur ne stocke rien sur disque et la mémoire reste bornée.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `server.js`, `tests/media-features.test.js`, `scripts/audio-e2e.js` si le chat est testé.

### F1 — Presets d'avatars et stockage local (résolution 1000×1000)

- **Statut** : phase locale **implémentée** (voir `docs/roadmap-ui.md` section 16) ; phase cloud en attente.
- **Priorité** : P2 · **Difficulté** : L (phase locale) / XL (phase cloud) · **Lot** : F
- **Objectif** : permettre plusieurs jeux d'avatars nommés, accepter des fichiers sources sans plafond applicatif de taille, et plafonner la résolution à 1000×1000.
- **Principe** : séparer l'**original** (taille libre, local ou cloud) du **proxy d'appel** (1000×1000 max, WebP/GIF/WebM, < 1 Mo). Les pairs reçoivent le proxy ; l'original n'est téléchargé que sur demande explicite.
- **Prompt (phase 1, locale)** :
  > Remplace le stockage `localStorage` des avatars par un stockage OPFS (Origin Private File System) pour les originaux, avec métadonnées dans IndexedDB. N'impose pas de plafond applicatif de taille : accepte le fichier tant que le quota du navigateur le permet, et ne le lis jamais entièrement en mémoire : copie-le en streaming (`file.stream().pipeTo(writable)`) et valide les magic bytes. Plafonne la résolution à 1000×1000 (redimensionnement si nécessaire). À l'import, génère un proxy compressé (1000×1000 max, WebP qualité 0.82 pour les images statiques ; GIF/APNG/WebM animé conservé si sa taille reste < 1 Mo, sinon première frame ou conversion). Envoie uniquement ce proxy via `avatar-profile` ; le profil actif et les presets restent locaux. Ajoute une gestion de quota (`navigator.storage.estimate()`, `navigator.storage.persist()`) et un message clair si l'espace est insuffisant. Migre `webrtc-call-avatar-v1` sans perdre les images existantes. Tests : import d'un très gros fichier sparse/blob, migration, génération du proxy, refus d'un fichier corrompu, persistance après rechargement.
- **Prompt (phase 2, cloud optionnelle)** :
  > Ajoute un stockage objet S3-compatible (Cloudflare R2 recommandé, ou Supabase Storage avec TUS) pour les originaux. Le serveur Node signe uniquement les URLs d'upload multipart/resumable et stocke les métadonnées ; il ne reçoit jamais le fichier source. Utilise un bucket privé, des URLs signées courtes, un quota de stockage par utilisateur (pas par fichier) et un nettoyage des fichiers orphelins. Les pairs récupèrent le proxy depuis le CDN ; l'original n'est accessible qu'avec une action explicite et une autorisation de salle. Tests : upload interrompu/repris, dépassement de quota, URL expirée, suppression.
- **Critères d'acceptation** :
  - Un fichier source volumineux est accepté et conservé sans blocage mémoire, tant que le quota local le permet.
  - La résolution de l'avatar utilisable ne dépasse jamais 1000×1000.
  - Le proxy envoyé aux pairs reste inférieur à 1 Mo et s'affiche correctement.
  - Plusieurs presets nommés persistent après rechargement.
  - Le preset actif est appliqué localement et envoyé aux pairs.
  - Les anciens avatars sont migrés.
  - En phase cloud, aucun octet du fichier original ne transite par Socket.io.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `server.js` (phase cloud), `tests/media-features.test.js`, nouveau module de stockage.
- **Recherche détaillée** : `docs/avatar-storage.md`.

## 4bis. Fiches détaillées — lots G à K (22 octobre 2026)

### G1 — Sons d'arrivée et de départ paramétrables

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : un son discret quand quelqu'un rejoint ou quitte, réglable et mémorisé.
- **Prompt** :
  > Génère deux sons brefs en Web Audio (deux petits motifs d'oscillateur, aucun fichier externe) : arrivée = note montante, départ = note descendante. Ajoute un bloc « Sons d'arrivée/départ » dans les réglages : interrupteur actif par défaut, curseur de volume 0–100, bouton « Tester ». Déclenche sur les événements Socket.io d'arrivée/départ d'un pair (jamais pour soi-même). Persiste dans `localStorage` (`webrtc-call-sounds-v1`). Crée l'AudioContext paresseusement et reprends-le au premier geste utilisateur pour respecter l'autoplay.
- **Critères d'acceptation** :
  - Deux onglets : l'arrivée et le départ de l'autre jouent le son correspondant.
  - Coupé ou à volume 0, aucun son.
  - Le réglage survit à un rechargement.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### G2 — Choix de périphériques retenus

- **Priorité** : P1 · **Difficulté** : S · **Lot** : G
- **Objectif** : le micro, le haut-parleur et la caméra choisis sont réappliqués à la prochaine session.
- **Prompt** :
  > Persiste les valeurs de `#audio-device-select`, `#speaker-device-select` et `#camera-device-select` dans `localStorage` (`webrtc-call-devices-v1`) à chaque `change`. Dans `populateDeviceLists()`, après `enumerateDevices()`, restaure la valeur sauvegardée si le `deviceId` existe encore ; sinon retombe sur le défaut sans message d'erreur. Au démarrage de l'appel, applique le micro sauvegardé aux contraintes `getUserMedia`. Conserve la logique existante de repli sur débranchement.
- **Critères d'acceptation** :
  - Choisir micro B puis recharger : micro B est resélectionné et utilisé à l'entrée en appel.
  - Un périphérique disparu ne casse pas le démarrage.
- **Fichiers** : `public/client.js`, `tests/media-features.test.js`.

### G3 — Liens cliquables dans le chat

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : les URLs http(s) postées dans le chat deviennent des liens ouvrables ; pas d'injection HTML.
- **Prompt** :
  > Dans la construction des messages (`createChatMessageElement`/`appendChatMessage`), découpe le texte autour des URLs `http(s)://` (regex dédiée) et insère alternativement des nœuds texte et des `<a>` créés par DOM (`createElement`, `textContent`, `target="_blank"`, `rel="noopener noreferrer"`). Aucune autre syntaxe (pas de markdown). Le Ctrl+V d'images existe déjà (`paste` sur `#chat-input`) : ne pas le casser. Test : un message contenant une URL puis `<script>` produit un lien cliquable et aucun nœud script.
- **Critères d'acceptation** :
  - Les URLs sont cliquables dans les deux sens (envoi/réception).
  - Aucun HTML du message n'est interprété.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`, `scripts/audio-e2e.js` si le chat y est vérifié.

### G4 — Partages nommés au nom du participant

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : « Partage 1 » devient « NomDuParticipant 1 » (et « Toi 1 » pour son propre partage).
- **Prompt** :
  > Remplace le libellé `Partage ${shareSlot + 1}` des tuiles de partage (label visible, `aria-label`, titres des contrôles qualité/FPS) par `${nomDuPropriétaire} ${index}` où l'index repart à 1 par propriétaire (deux partages d'Alice = « Alice 1 », « Alice 2 »). Utilise le nom connu du pair (données participant) et « Toi » pour le local. Mets à jour les libellés si le nom du pair est déjà connu après la création de la tuile. Les sélecteurs de tests restent fonctionnels.
- **Critères d'acceptation** :
  - Deux partages du même pair s'appellent « Nom 1 » et « Nom 2 ».
  - Le sien s'affiche « Toi 1 ».
- **Fichiers** : `public/client.js`, `tests/media-features.test.js`.

### G5 — Volume par participant jusqu'à 200 % + UI discrète + valeur personnalisable

- **Priorité** : P1 · **Difficulté** : S/M · **Lot** : G
- **Objectif** : (1) corriger le volume bloqué à 100 % : le curseur par participant va jusqu'à 200 % ; (2) rendre le contrôle plus discret (fond bleu qui se fond dans l'interface) ; (3) permettre une valeur personnalisée saisie manuellement.
- **Prompt** :
  > **Audio** : Le slider de volume du participant (`createParticipantRow`) et sa saisie numérique passent `max` à 200. Entre 0 et 100, `audio.volume` (0–1) suffit comme aujourd'hui. Au-delà de 100, l'audio du pair est routé dans le Web Audio Graph local : `MediaStreamAudioSourceNode` → `GainNode` (gain = volume/100) → `destination`, la piste vidéo restant attachée à l'élément. Crée le graphe paresseusement au premier passage > 100, débranche-le proprement en repassant ≤ 100 et à la déconnexion du pair. Le curseur de volume par partage (vertical, C1) suit la même mécanique s'il est aussi plafonné.
  >
  > **UI discrète** : Remplace la bande blanche actuelle du contrôle de volume par un fond bleu qui se fond mieux dans l'interface (`background: rgba(16, 27, 48, 0.9)` ou similaire). Le slider doit être peu visible au repos et devenir plus visible au survol/focus (`opacity` transition). Évite le contraste blanc sur blanc.
  >
  > **Valeur personnalisable** : Ajoute un champ de saisie numérique à côté du slider, permettant de taper directement un pourcentage (0–200). Le champ se synchronise avec le slider et inversement. Remplace ou complète les boutons « - » et « + » si limités à des pas fixes.
- **Critères d'acceptation** :
  - 200 % produit un son réellement plus fort, sans clipping complet.
  - Revenir à 80 % redonne exactement le comportement d'avant.
  - Aucune fuite de nœuds audio après déconnexion.
  - Le contrôle de volume est discret et se fond dans le fond bleu de l'interface.
  - La valeur peut être saisie manuellement et se synchronise avec le slider.
- **Fichiers** : `public/client.js`, `public/index.html`, `public/style.css`, `tests/media-features.test.js`, `scripts/audio-e2e.js`.

### G6 — Code de salle masqué sur l'écran de connexion

- **Priorité** : P1 · **Difficulté** : S · **Lot** : G
- **Objectif** : ne pas laisser fuiter le code d'une salle tapé sur la page d'accueil (stream, partage d'écran, épaule).
- **Prompt** :
  > Le champ `#room-code-input` de la page d'accueil affiche des points (input `type="password"` avec `autocomplete="off"`, ou masquage CSS `-webkit-text-security`) tout en conservant la validation 6 caractères et la préremplissage par `?room=`. Ajoute une petite icône œil qui révèle le code pendant 3 secondes. En appel, le code reste normalement visible dans `#room-details` (copie explicite). Vérifie que le lien d'invitation préremplit toujours le champ masqué.
- **Critères d'acceptation** :
  - Le code tapé n'est pas lisible en clair sur l'écran de connexion.
  - L'œil révèle temporairement ; la jointure via `?room=` fonctionne toujours.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### G7 — Toast « Caméra inchangée » auto-effacé et textes superflus retirés

- **Priorité** : P1 · **Difficulté** : S · **Lot** : G
- **Objectif** : plus de message « Caméra inchangée : … permission » collé en haut à gauche ; moins de texte d'aide inutile dans l'avatar réactif.
- **Prompt** :
  > 1) `#media-status` (`.call-toast`) : efface automatiquement les messages transitoires (« Changement de … », « Activation de la caméra… », « Microphone/Caméra inchangé(e) : … ») après ~5 s via un timer réinitialisé à chaque écriture ; les messages d'erreur de périphérique restent mais gagnent un bouton ✕ de fermeture ; toute action réussie suivante efface le toast. 2) Retire les lignes d'aide verbeuses du bloc avatar réactif (« PNG, JPEG, GIF ou WebP, sans limite de taille… », « L'original reste sur cet appareil… ») : une seule ligne courte ou un `title` sur le bloc.
- **Critères d'acceptation** :
  - Après un échec de changement de caméra, le message disparaît seul ou se ferme d'un clic.
  - Les textes d'aide avatar sont réduits à une ligne.
- **Fichiers** : `public/client.js`, `public/index.html`, `tests/media-features.test.js`.

### G8 — Contour bleu instantané

- **Priorité** : P1 · **Difficulté** : S · **Lot** : G
- **Objectif** : le contour bleu de parole s'allume dès le premier dépassement de seuil, sans délai.
- **Prompt** :
  > Dans la boucle de détection vocale (`startVoiceDetection`), passe l'attaque à 1 tick : `setLocalSpeaking(true)` dès le premier dépassement. Conserve la libération sur 2–3 ticks (anti-clignotement) et l'hystérésis de B1. Le bord bleu `.speaking` suit `setLocalSpeaking` tel quel (déjà le cas). Vérifie que le rebond d'avatar et l'overlay OBS restent pilotés par le même état.
- **Critères d'acceptation** :
  - Un « plop » vocal court allume le bord immédiatement.
  - Le bord ne clignote pas sur un souffle constant.
- **Fichiers** : `public/client.js`, `tests/media-features.test.js`.

### G9 — Qualité reçue jusqu'à 140p et FPS jusqu'à 6

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : des paliers plus bas pour les petites configs : 140p et 6 FPS.
- **Prompt** :
  > Ajoute « 140p » (et « 240p » si la liste manque de palier) au select de qualité reçue ; ajoute « 6 FPS » et « 10 FPS » au select de fluidité (local et distant). Côté distant, ces valeurs passent par les demandes existantes `share-quality-request`/`share-fps-request` : `scaleResolutionDownBy` calculé sur la résolution d'émission (ex. 1080/140 ≈ 7,7) et `maxFramerate` appliqué au sender du spectateur uniquement. Vérifie que les options basses ne cassent ni le layout du sélecteur ni l'encodage (bonus bitrate minimum).
- **Critères d'acceptation** :
  - Un spectateur peut demander 140p/6 FPS sans affecter les autres.
  - Les valeurs basses s'appliquent réellement (vérifiable via `getSettings()`).
- **Fichiers** : `public/client.js`, `tests/media-features.test.js`.

### G10 — Deux coins de redimensionnement

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : redimensionner une tuile de partage par les deux coins (bas-droit actuel + un second).
- **Prompt** :
  > Généralise le redimensionnement à deux poignées : `.share-resize-handle` existante (bas-droit) plus une poignée haut-gauche, distinguées par `data-corner="br"|"tl"` avec curseurs `nwse-resize`/`nesw-resize` adaptés. Le calcul dx/dy s'inverse selon le coin. Le déplacement, le clavier et le double-clic futur ne doivent pas entrer en conflit avec les poignées.
- **Critères d'acceptation** :
  - Les deux poignées redimensionnent dans leurs deux directions.
  - Le drag et les contrôles au survol restent utilisables.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### G11 — Bande d'avatars masquable

- **Priorité** : P2 · **Difficulté** : S · **Lot** : G
- **Objectif** : pouvoir retirer la bande d'avatars du bas de l'écran.
- **Prompt** :
  > Ajoute dans Réglages un interrupteur « Bande des avatars » (actif par défaut), persisté dans `localStorage` (clé dédiée ou `webrtc-call-layout-v1`). Masquée : `.avatar-strip` passe en `display: none` et la scène occupe toute la hauteur. Les contrôles micro/partage au survol de la tuile locale restent accessibles (les déplacer dans le rail si nécessaire). Se combine avec K2 (bande en fenêtre séparée).
- **Critères d'acceptation** :
  - La bande disparaît et revient sans recharger.
  - Le choix survit à un rechargement ; micro/partage restent pilotables.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### G12 — Mode invitation : masquer « Créer un appel » sur lien avec code

- **Priorité** : P1 · **Difficulté** : S · **Lot** : G
- **Objectif** : quand un utilisateur clique sur un lien d'invitation contenant un code de salle, il ne doit voir que l'option de se connecter, pas « Créer un appel », pour éviter la confusion.
- **Prompt** :
  > Dans `public/client.js`, ajoute une détection du mode invitation : si l'URL contient `?room=` ou `#room=`, alors sur la page d'accueil, masquer le bouton `#create-btn` et le séparateur ` ou ` en HTML/CSS. Ajouter un petit message « Vous avez été invité à rejoindre une salle » au-dessus du formulaire. Le champ `#room-code-input` doit être prérempli avec le code extrait de l'URL. L'utilisateur peut modifier le code si nécessaire. Le bouton `#join-btn` reste visible et fonctionnel. Conserver la validation de 6 caractères. Vérifier le comportement avec et sans code dans l'URL.
- **Critères d'acceptation** :
  - Avec un code dans l'URL : le bouton « Créer un appel » est masqué, seul « Rejoindre l'appel » apparaît.
  - Sans code dans l'URL : les deux boutons apparaissent comme aujourd'hui.
  - Le code est prérempli et peut être modifié.
  - Le message d'invitation est visible uniquement en mode invitation.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `tests/media-features.test.js`.

### H1 — Double-clic : agrandir puis restaurer un flux

- **Priorité** : P2 · **Difficulté** : M · **Lot** : H
- **Objectif** : un double-clic sur un flux l'affiche en grand dans la scène ; un second double-clic le remet à sa taille et position antérieures.
- **Prompt** :
  > Sur `dblclick` d'une tuile de partage (et d'une tuile caméra de scène), mémorise le layout manuel courant (`x, y, w, h`) dans une pile par tuile puis passe la tuile en mode maximisé : `inset: 0` sur la scène, z-index au-dessus, marquage visuel discret. Un second `dblclick` restaure le layout mémorisé. La maximisation compte comme disposition manuelle (pas écrasée par le reflow auto). Ignore les `dblclick` partis des poignées, contrôles ou boutons. Coordonne-toi avec H2 (le zoom molette) pour que le double-clic réinitialise aussi le zoom.
- **Critères d'acceptation** :
  - Premier double-clic : plein cadre, la lecture continue sans coupure.
  - Second double-clic : retour exact à la taille/position antérieure.
  - Deux maximisations successives ne perdent pas l'historique.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### H2 — Zoom molette sur un flux

- **Priorité** : P2 · **Difficulté** : M · **Lot** : H
- **Objectif** : zoomer dans un flux partagé à la molette, se déplacer dedans au drag.
- **Prompt** :
  > Sur une tuile de partage, `wheel` avec Ctrl (ou molette simple au survol si le rail ne défile pas) ajuste un facteur de zoom 0,25× à 4× appliqué en `transform: scale()` sur la vidéo, origine au pointeur. Quand le zoom > 1×, le drag existant devient un pan (déplacement du contenu) au lieu de déplacer la tuile ; un marqueur visuel indique le mode. Double-clic (H1) ou bouton discret réinitialise le zoom. Empêche le `wheel` de faire défiler la page quand il est consommé.
- **Critères d'acceptation** :
  - Le zoom suit le pointeur, sans saut au changement d'échelle.
  - Le pan ne déplace plus la tuile tant que zoom > 1×.
  - Le zoom ne casse ni le drag ni le resize à 1×.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### H3 — Épinglage, bouton en coin et layout sans vide

- **Priorité** : P2 · **Difficulté** : M · **Lot** : H
- **Objectif** : remplacer Monter/Descendre par un épinglage simple, ranger le bouton de réorganisation dans un coin, et supprimer les espaces vides du layout automatique.
- **Prompt** :
  > 1) Le bouton « configuration optimale » (`optimizeSharesBtn`) déménage dans un coin de `#share-stage` : icône discrète fixe, `title` explicite, sans recouvrir les poignées. 2) Remplace les boutons Monter/Descendre par une seule icône « épingler » par tuile : un partage épinglé passe en tête de `sharePriorities` (plusieurs épingles possibles, départagées par l'ordre d'épinglage) ; les autres suivent l'ordre d'arrivée. 3) Améliore `computeAutoShareLayouts()` pour un remplissage dense : calcul par rangées adaptées au ratio de chaque flux, ajustement de la surface de chacun pour occuper tout l'espace utile sans trou (packing type étagère), recalcul au resize de la fenêtre.
- **Critères d'acceptation** :
  - Une épingle suffit à mettre un partage en priorité ; plus d'épingles = priorités décroissantes.
  - 1 à 4 partages hétérogènes : la scène est remplie sans zone morte notable.
  - Le bouton de réorganisation reste accessible en toute disposition.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### H4 — Partage masqué totalement invisible

- **Priorité** : P2 · **Difficulté** : M · **Lot** : H
- **Objectif** : un partage masqué ne laisse ni fenêtre réduite ni espace occupé ; il reste réactivable.
- **Prompt** :
  > Quand un partage est masqué (toggle D1 existant), la tuile disparaît complètement de `#share-stage` et l'auto-layout se recalcule pour les visibles. L'état « N partage(s) masqué(s) » reste visible via une pastille discrète en coin de scène et/ou la ligne du participant concerné, cliquable pour réafficher. L'audio du partage et l'émission aux autres pairs continuent.
- **Critères d'acceptation** :
  - Masquer un partage sur deux : l'autre passe plein cadre.
  - Le partage masqué se réaffiche sans coupure de flux.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### I1 — Rail et espace chat redimensionnables

- **Priorité** : P2 · **Difficulté** : M · **Lot** : I
- **Objectif** : ajuster la largeur du rail gauche et l'espace dévolu au chat.
- **Prompt** :
  > Ajoute une poignée verticale entre le rail et la scène (drag borné ~180–420 px) qui ajuste `--rail-width`, persistée dans `localStorage`. La section Chat gère une hauteur ajustable : poignée en bas de la section qui redimensionne la zone des messages (min/max bornés), persistée par section. En rail replié (icônes), comportement actuel inchangé. Le layout 3 colonnes et les sections repliables ne doivent pas régresser.
- **Critères d'acceptation** :
  - La largeur du rail se règle à la souris et survit au rechargement.
  - La zone de chat s'agrandit sans pousser les réglages hors du rail.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### I2 — Voir ou masquer son propre partage dans la scène

- **Priorité** : P2 · **Difficulté** : S/M · **Lot** : I
- **Objectif** : comme D1 pour les pairs, mais pour soi : afficher ou non sa propre tuile de partage.
- **Prompt** :
  > Dans le panneau de détail du participant local, ajoute « Mon partage dans la scène » (activé par défaut). Désactivé : la tuile locale disparaît de `#share-stage` (l'émission aux pairs et l'audio continuent), réactivable depuis la même ligne. Préférence strictement locale, persistée pour la session. S'appuie sur la mécanique de visibilité locale de D1.
- **Critères d'acceptation** :
  - Masquer son partage n'affecte ni l'émission ni ce que voient les autres.
  - Le choix survit à l'arrêt/redémarrage du partage pendant la session.
- **Fichiers** : `public/client.js`, `tests/media-features.test.js`.

### I3 — Avatars par défaut pour ceux qui n'en ont pas

- **Priorité** : P2 · **Difficulté** : M · **Lot** : I
- **Objectif** : un avatar visuel déterministe (icône/emoji coloré) pour tout participant sans image, au lieu d'un fallback neutre.
- **Prompt** :
  > Génère localement un avatar déterministe pour chaque participant dont le profil `avatar-profile` est vide : emoji ou identicon SVG dérivé d'un hash simple du peerId (ou du nom en repli), palette fixe de ~12 couleurs, rendu SVG inline sans requête réseau. Chaque navigateur calcule le même rendu pour le même peer. Affiché dans la tuile avatar et dans l'overlay OBS ; ignoré dès qu'un vrai avatar est reçu. Réagit au renommage si le hash suit le nom.
- **Critères d'acceptation** :
  - Deux participants sans avatar ont deux rendus distincts et stables.
  - L'arrivée d'un vrai avatar remplace immédiatement l'icône, partout.
- **Fichiers** : `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### J1 — Murmurer : messages texte privés

- **Priorité** : P3 · **Difficulté** : L/XL · **Lot** : J
- **Objectif** : envoyer un message texte visible d'un seul participant (« murmure »), sans canal global.
- **Prompt** :
  > Dans le menu du participant (bouton « Murmurer à … »), ouvre un mini-canal privé dans la section Chat : fil par pair avec onglet/badge non lus. Les messages partent en `chat-message` étendu `{ to: peerId, private: true }` ; le serveur ne relaie qu'au destinataire et renvoie une copie à l'émetteur, sans historique privé côté serveur (ou borné à 20). UI : messages privés groupés, teinte distincte, mention claire du destinataire. Gérer les collisions de noms par peerId, jamais par nom. Vérifie le routage avec trois onglets (le troisième ne voit rien).
- **Critères d'acceptation** :
  - Un murmure n'est visible que par l'émetteur et le destinataire.
  - L'émetteur voit ses propres messages dans le fil privé.
  - Aucun message privé ne fuite dans l'historique de salle d'un arrivant.
- **Fichiers** : `public/index.html`, `public/style.css`, `public/client.js`, `server.js`, `tests/media-features.test.js`, `scripts/audio-e2e.js`.

### K1 — Limiteurs de connexion et CPU

> **État actuel (5 novembre 2026)** : le mode éco autonome existe (140p, 1 i/s, 200 kb/s). Les limiteurs réseau/CPU et le sélecteur de presets de performance ont été retirés (sessions 7 et 13). La fiche ci-dessous décrit le projet initial, pas l'interface actuelle.

- **Priorité** : P3 · **Difficulté** : L · **Lot** : K
- **Objectif** : un « mode éco » inspiré des limiteurs d'Opera pour que les petites configs gardent un impact minimal.
- **Prompt** :
  > Ajoute un sélecteur « Mode performances » dans Réglages : Auto (défaut) / Éco / Minimal, persisté. Éco : plafonds d'émission (partage ≤ 360p/10 FPS, caméra ≤ 360p), demandes qualité basse pour tous les flux reçus, VU-mètre désactivé, détection vocale ralentie à ~5 Hz. Minimal : audio seul, partages reçus en vignette figée (`requestFrame` sur le canvas ou vidéo masquée), préviews locales coupées. L'architecture P2P à sender par spectateur suffit : pas de relais à ajouter. Affiche l'effet estimé sous le sélecteur et applique sans redémarrer l'appel quand c'est possible.
- **Critères d'acceptation** :
  - Éco réduit mesurablement les plafonds d'émission et la charge (onglet tâches).
  - Minimal garde l'audio intact.
  - Retour à Auto restaure les réglages d'origine.
- **Fichiers** : `public/index.html`, `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

### K2 — Bande d'avatars ouvrable en fenêtre séparée

- **Priorité** : P2 · **Difficulté** : M/L · **Lot** : K
- **Objectif** : afficher la bande des avatars qui parlent dans une fenêtre détachable, et pouvoir la retirer du site principal.
- **Prompt** :
  > Ajoute une icône discrète en coin de la bande d'avatars « Ouvrir dans une fenêtre » : `window.open` d'une page dédiée (sur le modèle de `overlay.html`/`overlay.js`) qui affiche les avatars parlants en temps réel via le canal overlay existant (arrivées/départs, état speaking, caméra). Combiné à G11, un réglage « Bande des avatars » permet de la retirer complètement du site principal. La fenêtre détachée survit au repli du rail et se met à jour sans rechargement.
- **Critères d'acceptation** :
  - La fenêtre détachée reflète les mêmes états que la bande (parole, avatars, caméra).
  - La bande principale peut être masquée pendant que la fenêtre reste active.
- **Fichiers** : `public/overlay.html`, `public/overlay.js`, `public/overlay.css`, `public/client.js`, `public/style.css`, `tests/media-features.test.js`.

## 5. Décisions techniques à valider

### 5.1 Avatars : pas de plafond de taille, résolution 1000×1000

Fugi n'impose pas de limite de taille de fichier, seulement une résolution maximale de 1000×1000. On reprend ce principe :

- aucune limite applicative de taille ; la limite réelle est le quota de stockage du navigateur (et le disque) ;
- l'original reste dans OPFS en local et, si nécessaire, dans un stockage objet (R2/Supabase) ;
- la résolution utilisable est plafonnée à 1000×1000 ;
- seul un proxy compressé (< 1 Mo) est envoyé aux pairs via la signalisation ;
- l'original n'est jamais converti en data URL ni envoyé dans Socket.io.

OPFS permet d'écrire en streaming sans charger le fichier en RAM. Une data URL de plusieurs Go ferait plusieurs Go de chaîne et ferait planter l'onglet.

Pour le cloud, Cloudflare R2 accepte des objets jusqu'à 5 Tio et des uploads multipart jusqu'à 4,995 Tio ; Supabase Storage propose des uploads resumables TUS. Le quota cloud éventuel doit être un quota de stockage par utilisateur, pas une limite par fichier.

Détails, options comparées et plan par phases : `docs/avatar-storage.md`.

### 5.2 Images du chat

Les images restent en mémoire côté serveur, avec un plafond par salle. Pas de stockage disque, pas de CDN, pas de fichier permanent. Les images sont compressées côté client avant envoi.

### 5.3 FPS des partages distants

Le code possède déjà un sender distinct par spectateur (`shareSenders`), ce qui permet d'appliquer un `maxFramerate` propre à chaque spectateur. Si un navigateur ignore la contrainte, le select reste fonctionnel mais peut ne pas avoir d'effet visible ; il faudra l'indiquer dans l'UI.

### 5.4 Volume au-delà de 100 %

`HTMLMediaElement.volume` plafonne à 1 : le 200 % (G5) exige un routage Web Audio local (`MediaStreamAudioSourceNode` → `GainNode` → `destination`) créé paresseusement au-dessus de 100 % et débranché en dessous, pour ne pas payer le graphe audio au quotidien.

### 5.5 Sons d'arrivée/départ

Pas de fichiers audio externes : deux motifs Web Audio générés localement, pour rester sans dépendance et sans requête réseau. L'AudioContext n'est créé qu'après un geste utilisateur (politique d'autoplay).

### 5.6 Murmures

Le routage privé passe par le serveur de signalisation (`to: peerId`), pas par une offre datachannel dédiée : plus simple, et le volume de texte est négligeable. L'identité se fait par `peerId`, jamais par nom.

### 5.7 Mode éco (K1)

L'architecture mesh à sender par spectateur permet d'appliquer des plafonds sans relais ni protocole nouveau : ce sont des contraintes d'émission (`scaleResolutionDownBy`, `maxFramerate`) et des demandes qualité côté réception, pas une reprise de la topologie.

## 6. Ordre recommandé et checkpoints

Lots A à F : terminés. Suite recommandée :

1. **Lot G — Corrections rapides** (G1 à G11, tout en S) : découper en deux sessions courtes — d'abord les corrections d'usage (G5, G7, G8, G2, G6), puis les ajouts discrets (G1, G3, G4, G9, G10, G11). Checkpoint + commit après chaque demi-lot.
2. **Lot H — Scène de partage** (H1 à H4) : zoom, double-clic, épinglage et masquage ; un checkpoint après H1+H2, un après H3+H4.
3. **Lot I — Rail et interface** (I1 à I3) : redimensionnements et avatars par défaut.
4. **K2 — Bande en fenêtre** : dépend de G11 ; un checkpoint dédié.
5. **Lot J — Murmure** (J1) : touche le serveur et la signalisation ; à valider après le reste du chat.
6. **K1 — Mode éco** : fait ; les limiteurs réseau/CPU ont été retirés en session 13.

`npm run test:audio` conseillé pour G1, G5, G9, J1 et K1 (audio/WebRTC/signalisation touchés). Le reste se contente de `npm test` + `npm run verify`.

Si le ressenti vocale (G8) ou le toast bloquant (G7) gênent en appel réel, les passer avant tout le reste : ce sont des corrections, pas des ajouts.
