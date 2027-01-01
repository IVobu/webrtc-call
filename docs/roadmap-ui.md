# Feuille de route UI/UX — WebRTC Call

> **État courant (5 novembre 2026)** : document historique. Le dossier n'est pas un dépôt Git et les 26 suites de `npm test` passent. La section « Performance de mon partage » a été retirée de l'interface (session 7) et les limiteurs réseau/CPU ont été supprimés (session 13) : seul le mode éco autonome subsiste. Les statuts ci-dessous gardent leur valeur historique.
>
> Document de travail — mis à jour le 21 octobre 2026.
> Aucun code applicatif n'est modifié par ce document. Il sert à valider le périmètre, l'ordre et les choix techniques avant implémentation.
> Backlog opérationnel et prompts : `docs/backlog-ui.md`. Recherche sur les avatars (résolution 1000×1000 max, sans plafond de taille) : `docs/avatar-storage.md`.

## 1. Objectif

Faire évoluer l'interface vers quelque chose de plus proche de Talky :

- une interface calme, épurée, sans fenêtres flottantes ;
- un seul panneau latéral collé au bord, avec les participants, le chat et les réglages ;
- un maximum d'espace pour la scène de partage d'écran ;
- des contrôles individuels par participant, mais discrets ;
- un chat textuel simple ;
- des presets de performance et d'avatars ;
- un lien d'invitation utilisable en un clic.

Contraintes à conserver :

- application P2P, sans serveur relais média ;
- 2 à 6 participants recommandés ;
- Chrome / Edge / Chromium en priorité ;
- le serveur Node ne doit pas devenir un serveur de médias ou de stockage d'images ;
- les modifications non commitées actuelles doivent être préservées.

## 2. Audit rapide de l'existant

| Sujet | État actuel |
|---|---|
| Mise en page | 3 colonnes : participants à gauche, partages au centre, réglages à droite, avatars sous les partages. Deux poignées de redimensionnement et deux boutons « Ancrer ». |
| Réglages | Panneau séparé à droite, avec des blocs `<details>` déjà repliables. |
| Texte en haut | `#media-status` affiche notamment « Caméra désactivée par défaut… ». |
| Caméra | Déjà désactivée au démarrage : `acquireLocalMedia()` ne demande que le micro. |
| Volume participant | Chaque ligne participant a déjà un bouton Couper et un slider de volume, toujours visibles. |
| Volume partage | Contrôles présents sur la tuile de partage sélectionnée, pas dans la ligne participant. |
| Qualité partage | Réglage global 540p/720p/1080p et 15/24/30/60 FPS, appliqué à la capture locale. Pas de contrôle par participant. |
| Lien de salle | `#room=CODE` préremplit déjà le champ « Code de salle » ; testé en E2E. |
| Actions de salle | Boutons copier lien / code / OBS / quitter cachés dans le menu `<details>` de la salle. |
| Chat | Absent. |
| Avatars | Un seul profil (idle + talking) stocké en `localStorage` sous `webrtc-call-avatar-v1`, images limitées à 250 Ko. |
| Renommage | Le pseudo est choisi avant l'appel et n'est plus modifiable ensuite. |
| Performance | Réglages de capture d'écran uniquement ; pas de limite de bitrate, pas de preset global. |

## 3. Maquette cible

```text
┌───────────────────┬──────────────────────────────────────────────────┐
│ Participants (3)  │                                                  │
│  ● Toi        ✎   │                                                  │
│  ○ Alice          │              Scène de partage                   │
│  ○ Bob            │              (plein écran, sans cadre)            │
│                   │                                                  │
│ Salle             │                                                  │
│  🦊 Renard discret│                                                  │
│  [Copier le lien] │                                                  │
│                   │                                                  │
│ ▾ Chat            │  [avatars]                          [Quitter]    │
│  Alice : Salut    │                                                  │
│  [Écrire…]        │                                                  │
│                   │                                                  │
│ ▾ Réglages        │                                                  │
│   Micro           │                                                  │
│   Partage         │                                                  │
│   Performance     │                                                  │
│   Avatar          │                                                  │
└───────────────────┴──────────────────────────────────────────────────┘
```

Principes :

- **Un seul rail** à gauche, collé au bord, rétractable en icônes.
- **Participants en haut**, **salle compacte**, **chat** au milieu, puis **réglages** en dessous : un seul panneau, pas de colonne supplémentaire.
- **La scène de partage** prend tout l'espace restant, sans marge ni cadre de fenêtre.
- **Plus de barre haute** : la salle est identifiée par un nom convivial et un emoji. Le bouton « Copier le lien » reste visible ; le code et le lien OBS ne s'affichent qu'après un clic sur la salle.
- **Quitter** devient une icône rouge accessible dans la zone centrale, en bas à droite.
- Les titres « Partages d'écran » et « Participants et avatars » sont retirés de la zone centrale ; seuls les titres du rail sont conservés.
- Les contrôles individuels apparaissent **au clic sur un participant**, dans un panneau intégré à la ligne (pas une fenêtre).
- Sur mobile, le rail devient un tiroir ou des onglets en bas. Priorité basse pour le moment.

## 4. Fonctionnalités demandées et difficulté

Échelle :

- **S — Simple** : moins d'une demi-journée, peu de risque.
- **M — Moyen** : 0,5 à 1,5 jour, touche l'UI et l'état local.
- **L — Difficile** : 1,5 à 3 jours, touche la signalisation, WebRTC ou le stockage.
- **XL — Très difficile** : plus de 3 jours, nécessite un changement de protocole ou de pipeline média.

| ID | Demande | Cible | Difficulté |
|---|---|---|---|
| UI-1 | Menus collés au bord, pas des fenêtres | Rail unique bordé, rétractable | M |
| UI-2 | Réglages sous les participants | Sections repliables dans le même rail | M |
| UI-3 | Réduire l'espace, maximiser les partages | Suppression de la colonne réglages et des resizers inutiles | M |
| UI-4 | Enlever le petit texte en haut | Suppression de `#media-status`, erreurs en toast discret | S |
| UI-5 | Caméra désactivée par défaut | Déjà le cas ; supprimer le message associé | S |
| UI-6 | Enlever le nom sous les avatars | Masquer `.video-label` dans `.avatar-strip` uniquement | S |
| UI-7 | Inspiration Talky | Restyle global : espacements, typographie, contrastes, boutons | M |
| UI-8 | Salle compacte au-dessus des réglages | Emoji + nom convivial stable ; bouton copier le lien toujours visible ; code et OBS derrière un clic | S |
| UI-9 | Quitter par icône dans la scène | Bouton rouge flottant en bas à droite de la zone centrale, avec espace réservé dans la bande d'avatars | S |
| UI-10 | Supprimer les titres de la scène | Retirer « Partages d'écran » et « Participants et avatars » ; garder les titres du rail | S |
| UI-11 | Interface plein écran sans fenêtres | Supprimer la barre haute, les cadres, les marges et les gaps ; rail et scène collés aux bords | M |
| PA-1 | Volume individuel par participant | Slider micro + volume du partage dans le détail du participant | M |
| PA-2 | Qualité reçue individuelle par partage | Chaque spectateur peut baisser la résolution d'un partage reçu | L |
| PA-2b | Qualité d'émission individuelle | Chaque partageur choisit sa qualité de capture | M (optionnel) |
| PA-3 | Contrôles au clic sur un participant | Panneau de détail intégré à la ligne | M |
| PA-4 | Se renommer en cliquant sur son nom | Édition inline + mise à jour serveur/pairs | M |
| RM-1 | Copier le lien en un clic | Bouton dans le bloc salle du rail, hors menu | S |
| RM-2 | Préremplir le code/mot de passe | Déjà fait via `#room=CODE` ; à conserver et tester | S |
| RM-3 | Copier le lien OBS en un clic | Barre haute + détail participant | S |
| CH-1 | Chat textuel | Section/onglet dans le rail, relais Socket.io | M |
| PF-1 | Presets performance façon Opera GX | Économe / Équilibré / Qualité | L |
| PF-2 | Limiter CPU, RAM, GPU, bande passante | Contraintes réelles : FPS, résolution, bitrate, animations | L |
| AV-1 | Presets d'images d'avatar | Multi-presets stockés localement, changement à la volée | L |
| AV-2 | Images locales sans upload serveur | IndexedDB + compression éventuelle | M |

## 5. Détail des lots

### Lot 0 — Gains rapides (S)

**Objectif :** nettoyer l'interface sans toucher à l'architecture.

- Supprimer `#media-status` du haut de l'écran d'appel.
- Supprimer le warning « Caméra désactivée par défaut… » dans `acquireLocalMedia()`.
- Conserver la caméra coupée par défaut (déjà le cas).
- Masquer les noms sous les avatars de `.avatar-strip` ; garder les noms dans la liste des participants et sur les tuiles de partage.
- Regrouper les actions de salle dans le bloc salle du rail (remplacé ensuite par le lot 1b).
- Vérifier que le lien `#room=CODE` préremplit toujours le champ de connexion.
- Ajouter un bouton « Copier le lien OBS individuel » dans le détail d'un participant.

**Critères d'acceptation :**

- Plus aucun texte permanent en haut de l'appel.
- Les noms restent visibles dans la liste des participants.
- Un seul clic suffit pour copier le lien de salle.
- Le lien ouvre la page avec le code déjà rempli.

### Lot 1 — Rail unique et scène de partage prioritaire (M)

**Objectif :** remplacer les trois colonnes par un seul rail bordé.

- Fusionner `participants-sidebar` et `call-settings` dans un `<aside class="call-rail">`.
- Ordre interne : Participants → Salle → Chat → Réglages.
- Supprimer la colonne réglages et le `#settings-resizer`.
- Garder un seul bouton de repli du rail (icônes seules).
- Faire en sorte que la scène de partage occupe tout l'espace restant.
- Mettre à jour `layoutPreferences` et migrer l'ancien `webrtc-call-layout-v1`.
- Adapter le responsive : rail en tiroir sous 650 px.

**Points d'attention :**

- Le code actuel gère deux panneaux ancrables (`participantsDocked`, `settingsDocked`). Il faut simplifier sans casser les préférences existantes.
- Les tuiles de partage sont positionnées en pourcentage de `#share-stage` : vérifier le redimensionnement après fusion.

**Critères d'acceptation :**

- La scène de partage est visiblement plus large qu'aujourd'hui.
- Les réglages sont sous les participants, dans le même rail.
- Le rail peut être replié/déplié.
- Aucun resizer orphelin.

### Lot 1b — Salle compacte et interface plein écran (M)

**Objectif :** supprimer la dernière couche de « fenêtres » et rendre la salle discrète.

- Supprimer la barre haute de l'appel.
- Placer la salle dans le rail, juste au-dessus des réglages :
  - emoji + nom convivial dérivé de façon stable du code de salle ;
  - bouton « Copier le lien » toujours visible ;
  - clic sur la salle pour ouvrir le code, « Copier le code » et « Copier OBS ».
- Déplacer « Quitter » dans la zone centrale, sous forme d'icône rouge en bas à droite.
- Réserver une colonne à droite de la bande d'avatars pour que l'icône Quitter ne recouvre pas les tuiles.
- Retirer les titres « Partages d'écran » et « Participants et avatars ».
- Passer la scène en plein écran : aucun padding externe, aucun gap entre le rail et la scène, aucun cadre ni rayon sur les panneaux.
- Garder uniquement un séparateur vertical pour le rail et un séparateur horizontal au-dessus de la bande d'avatars.
- Conserver les tuiles de partage déplaçables/redimensionnables : ce sont les seules « fenêtres » qui restent, car elles portent les contrôles de qualité et de son.

**Critères d'acceptation :**

- Le code de salle n'est pas visible en permanence.
- Un clic sur la salle révèle le code et les actions Copier le code / Copier OBS.
- Le lien d'invitation reste copiable en un clic.
- L'icône Quitter est visible sans ouvrir de menu.
- Aucun titre de section dans la zone centrale.
- La scène et le rail touchent les bords de la fenêtre.
- Aucune régression sur le déplacement, le redimensionnement et la qualité des partages.

### Lot 2 — Détail participant et volumes individuels (M)

**Objectif :** rendre les contrôles discrets et contextuels.

- Cliquer sur un participant ouvre un panneau intégré avec :
  - volume du micro (slider + couper/réactiver) ;
  - volume de ses partages d'écran ;
  - qualité actuelle de son partage ;
  - bouton « Copier le lien OBS individuel » ;
  - éventuellement « Épingler » / « Masquer ».
- Le panneau se referme au clic ailleurs ou via Échap.
- Les sliders sont peu contrastés au repos et deviennent visibles au survol/focus.
- Pour soi-même : renommage inline et réglage de sa propre qualité de partage.

**Note :** le volume est un réglage **local au spectateur**. Chaque personne règle le volume qu'elle entend ; cela ne change pas le volume chez les autres.

**Critères d'acceptation :**

- Les volumes micro et partage sont réglables séparément.
- Les contrôles ne prennent pas de place tant qu'on n'ouvre pas le détail.
- Le volume est conservé pendant la session.

### Lot 3 — Chat textuel (M)

**Objectif :** un chat simple, sans fichiers ni historique permanent.

- Section « Chat » dans le rail, repliable, avec badge de messages non lus.
- Champ de saisie, touche Entrée pour envoyer, Shift+Entrée pour un retour à la ligne.
- Messages affichés avec pseudo, heure et texte.
- Relais via Socket.io : événement `chat-message`, diffusion aux membres de la salle.
- Le serveur garde les 50 derniers messages en mémoire pour les arrivants tardifs.
- Nettoyage du texte via `textContent`, limite de longueur (par exemple 500 caractères).
- Message système pour les arrivées/départs/renommages (optionnel).

**Critères d'acceptation :**

- Deux onglets dans la même salle échangent des messages.
- Un nouvel arrivant voit les 50 derniers messages.
- Aucun HTML injecté n'est interprété.
- Le chat ne bloque pas l'audio ni le partage.

### Lot 4 — Renommage et actions de salle (M)

**Objectif :** se renommer sans quitter l'appel et simplifier les liens.

- Clic sur son propre nom dans la liste → champ d'édition inline.
- Validation : 1 à 20 caractères, pas de texte vide.
- Mise à jour de `peerName`, du `localStorage`, de la ligne locale et du bloc salle.
- Nouvel événement serveur `rename-peer` : mise à jour de `room.peers` et diffusion `peer-renamed`.
- Les autres participants mettent à jour la ligne, l'avatar et l'overlay OBS.
- Les actions « Copier le lien », « Copier le code » et « Copier OBS » sont accessibles en un clic.

**À trancher :** le « mot de passe » est-il le code de salle actuel ou un vrai mot de passe séparé ? Voir section 8.

**Critères d'acceptation :**

- Le nouveau nom est visible chez tous les pairs sans rechargement.
- Le lien d'invitation contient toujours le code.
- Un clic suffit pour copier chaque lien.

### Lot 5 — Presets d'avatars locaux (L)

**Objectif :** gérer plusieurs jeux d'images sans passer par le serveur.

- Écran de gestion des presets : créer, renommer, dupliquer, supprimer, activer.
- Chaque preset contient une image « au repos » et une image « quand je parle ».
- Stockage dans **IndexedDB** (plus adapté que `localStorage` pour plusieurs images).
- Migration de l'ancien profil `webrtc-call-avatar-v1`.
- Au changement de preset : mise à jour des aperçus, sauvegarde du preset actif et `sendAvatarProfile()` pour renvoyer les images aux pairs.
- Compression recommandée : redimensionner à 512 px max et exporter en WebP/JPEG de qualité 0,8. Les GIF animés peuvent être conservés tels quels ou aplatis, selon le choix.
- Limites : 10 presets, 500 Ko par image après compression.

**Point important :** « réuploader » signifie renvoyer les images aux autres navigateurs via la signalisation. Le serveur ne stocke pas les images.

**Critères d'acceptation :**

- Plusieurs presets survivent à un redémarrage du navigateur.
- Le changement de preset met à jour l'avatar local et distant.
- Aucune image n'est écrite sur le serveur.

### Lot 6 — Presets et contrôles de performance (L)

**Objectif :** réduire réellement la charge CPU/GPU/réseau, sans promettre des limites que le navigateur ne peut pas garantir.

Trois presets :

| Preset | Partage | Caméra | Bitrate indicatif | Animations |
|---|---|---|---|---|
| Économe | 540p / 15 FPS | 360p / 15 FPS | 600 kbps | désactivées |
| Équilibré | 720p / 24 FPS | 720p / 24 FPS | 1,5 Mbps | normales |
| Qualité | 1080p / 30 FPS | 1080p / 30 FPS | 4 Mbps | normales |

Contrôles fins :

- résolution et FPS de capture ;
- bitrate max par piste via `RTCRtpSender.setParameters()` ;
- préférence de dégradation (`maintain-resolution` / `maintain-framerate`) ;
- limites du nombre de partages (1 ou 2) ;
- désactivation des animations, du rebond d'avatar et des effets CSS ;
- filtres audio (écho, bruit, gain) ;
- éventuellement suggestion automatique basée sur `navigator.hardwareConcurrency` et `navigator.deviceMemory`.

**Limites honnêtes :**

- Le navigateur ne permet pas de plafonner directement la RAM ou le GPU.
- On peut réduire la charge en baissant la résolution, les FPS, le bitrate, le nombre de flux et les animations.
- Le bitrate par piste est appliqué côté émetteur ; il faut le réappliquer à chaque nouveau pair et après renégociation.

**Critères d'acceptation :**

- Le preset Économe réduit visiblement la résolution/FPS et les animations.
- Le bitrate max est appliqué aux nouveaux pairs.
- Le preset est mémorisé localement.
- Les réglages ne cassent pas les partages en cours.

### Lot 7 — Qualité reçue par partage (L)

**Objectif :** permettre à chaque spectateur de baisser la résolution d'un partage qu'il reçoit, indépendamment des autres spectateurs.

**Décision validée :** c'est ce point qui est prioritaire. La qualité d'émission paramétrable est souhaitable mais secondaire pour le moment.

Il faut distinguer deux choses :

1. **La capture** (résolution/FPS) est décidée par le navigateur qui partage.
2. **L'encodage par spectateur** est techniquement possible : l'application garde un sender par pair (`shareSenders`). Le partageur peut donc appliquer un `scaleResolutionDownBy` et un `maxBitrate` différents sur le sender de chaque spectateur.

Fonctionnement retenu :

- Chaque tuile de partage distant propose un sélecteur **Auto / 1080p / 720p / 540p / 360p**.
- Le spectateur choisit une valeur ; le client envoie `share-quality-request` au partageur.
- Le partageur applique `scaleResolutionDownBy` et `maxBitrate` sur le sender du spectateur concerné.
- Les autres spectateurs ne sont pas affectés.
- « Auto » remet l'échelle à 1 et retire la limite de bitrate.
- La résolution ne peut pas être augmentée au-delà de la capture source.
- Si le sender n'est pas encore prêt, la demande est mémorisée et réappliquée après le prochain partage.

**Limites :** le partageur continue de capturer à sa résolution source ; le gain est surtout sur la bande passante et le décodage du spectateur. Une qualité par spectateur en capture réelle nécessiterait du simulcast (XL, hors périmètre).

**Critères d'acceptation :**

- Un spectateur peut passer un partage en 360p sans changer la qualité vue par un autre spectateur.
- Le retour à Auto rétablit la qualité normale.
- Le changement ne coupe pas le partage.
- La préférence survit à la reconstruction de la tuile pendant la session.

## 6. Classement synthétique par difficulté

### S — À faire en premier

- UI-4 : supprimer le texte du haut.
- UI-5 : caméra coupée par défaut (déjà fait, nettoyer le message).
- UI-6 : retirer les noms sous les avatars.
- RM-1 : copier le lien en un clic.
- RM-2 : conserver le préremplissage du code.
- RM-3 : copier OBS en un clic.
- UI-8 : salle compacte au-dessus des réglages (fait).
- UI-9 : icône Quitter dans la zone centrale (fait).
- UI-10 : suppression des titres de la scène (fait).

### M — Cœur de la refonte

- UI-1 / UI-2 / UI-3 : rail unique, réglages dessous, scène de partage prioritaire.
- UI-7 : restyle Talky.
- UI-11 : interface plein écran sans cadres ni gaps (fait).
- PA-1 : volumes individuels micro + partage.
- PA-3 : détail participant au clic.
- PA-4 : renommage.
- CH-1 : chat.

### L — Chantiers techniques

- AV-1 : presets d'avatars avec IndexedDB.
- AV-2 : compression des images.
- PF-1 : presets de performance.
- PF-2 : contrôles fins de charge.
- PA-2 : qualité de partage par participant (option A ou B).

### XL — À éviter dans un premier temps

- Qualité par spectateur en résolution/FPS avec simulcast.
- Stockage des avatars sur le serveur.
- Relais média par le serveur.

## 7. Ordre d'implémentation recommandé

1. **Lot 0** : gains rapides, sans risque, validation visuelle immédiate.
2. **Lot 1** : rail unique et scène de partage prioritaire.
3. **Lot 1b** : salle compacte, suppression de la barre haute et interface plein écran.
4. **Lot 2** : détail participant et volumes.
5. **Lot 3 + 4** : chat, renommage, liens en un clic.
6. **Lot 5** : presets d'avatars.
7. **Lot 6** : performance.
8. **Lot 7** : qualité par participant, après validation du besoin réel.

Cette séquence permet d'avoir une interface nettement plus proche de Talky dès les lots 1, 1b et 2, sans attendre les chantiers lourds.

## 8. Points techniques et décisions à prendre

### 8.1 « Mot de passe » ou code de salle ?

**Décision validée :** on garde le code de salle comme mot de passe. Le lien `#room=CODE` préremplit déjà ce code.

Quand un utilisateur ouvre un lien contenant un code, l'écran d'accueil doit passer en **mode invitation** :

- masquer le bouton « Créer un appel » et le séparateur « ou » ;
- afficher uniquement le champ du nom, le code prérempli et le bouton « Rejoindre l'appel » ;
- afficher un message court indiquant qu'il a été invité ;
- conserver la possibilité de modifier le code si le lien est erroné.

Cela évite la confusion entre « créer » et « rejoindre » qui existe aujourd'hui.

### 8.2 Qualité par participant

**Décision validée :** priorité à la baisse de résolution locale des partages reçus, par spectateur et par partage. La qualité d'émission paramétrable reste optionnelle et secondaire.

Mise en œuvre : demande `share-quality-request` du spectateur vers le partageur, puis `scaleResolutionDownBy` + `maxBitrate` sur le sender du spectateur concerné. Voir lot 7.

### 8.3 Stockage des avatars

IndexedDB est recommandé pour plusieurs presets. Les images restent locales ; elles sont seulement renvoyées aux pairs via la signalisation. Prévoir une migration depuis `localStorage` et un quota.

### 8.4 Chat

Le serveur garde les messages en mémoire par salle. Pas de base de données, pas d'historique après la fermeture de la salle. Cela suffit pour l'usage demandé.

### 8.5 Performance

Les presets doivent agir sur des leviers réels : contraintes de capture, `maxBitrate`, `maxFramerate`, nombre de flux, animations CSS, filtres audio. Les curseurs « RAM/GPU » purement décoratifs sont à éviter.

### 8.6 Compatibilité

Les fonctions `RTCRtpSender.setParameters`, `getCapabilities`, `setSinkId` et `getDisplayMedia({audio:true})` varient selon les navigateurs. Prévoir des replis et des messages clairs plutôt que des erreurs silencieuses.

## 9. Décisions validées et questions restantes

### Validé

1. **Mot de passe** : code de salle actuel. Un lien avec code masque la création d'appel et ne propose que la connexion.
2. **Qualité** : priorité à la baisse de résolution des partages reçus, individuellement par spectateur et par partage. La qualité d'émission paramétrable est secondaire.
3. **Rail** : à gauche, avec les réglages sous les participants.
4. **Volume** : plus discret, avec une valeur personnalisable (pourcentage saisi).
5. **Salle** : plus de barre haute. Nom convivial + emoji dans le rail, au-dessus des réglages ; code et OBS derrière un clic ; lien d'invitation toujours copiable.
6. **Quitter** : icône dans la zone centrale, pas un bouton texte dans une barre.
7. **Plein écran** : rail et scène collés aux bords, sans cadres ni gaps. Les tuiles de partage restent des fenêtres déplaçables.
8. **Titres** : retirés de la zone centrale, conservés dans le rail.
9. **Mobile** : priorité basse ; les utilisateurs principaux sont sur PC.
10. **Chat** : 100 derniers messages gardés en mémoire par salle, sans fichier ni historique après fermeture ; badge non lu quand la section ou le rail est replié.
11. **Avatar réactif en appel** : les images se règlent en ouvrant son propre profil dans la liste des participants, plus dans la section Réglages.
12. **Sections du rail** : Participants, Salle, Chat et Réglages sont toutes repliables ; leur état est mémorisé localement.

### Reste à préciser (peut attendre l'incrément suivant)

1. **Avatars** : combien de presets, et faut-il préserver les GIF animés ?
2. **Performance** : quel preset par défaut (Équilibré recommandé) et quel matériel cible ?
3. **Chat** : historique des 50 derniers messages pour les arrivants tardifs, ou aucun historique ?
4. **Renommage** : soi-même uniquement (recommandé).
5. **OBS** : bouton global et bouton par participant conservés.

## 10. Prompts d'implémentation prêts à l'emploi

Les prompts ci-dessous sont volontairement cadrés pour éviter les régressions. Ils supposent que le dossier canonique est `C:\Users\Nobu\Downloads\WBRTCUPDATE\BETWebrtc call`. Ce dossier n'étant pas un dépôt Git, les mentions de branche et de commit sont historiques : préserver les fichiers existants et ne pas initialiser de dépôt.

### Prompt 0 — Gains rapides

```text
Dans C:\Users\Nobu\Downloads\WBRTCUPDATE\BETWebrtc call, préserve les fichiers existants.
Applique uniquement les gains rapides UI suivants :
1. Supprime le bandeau #media-status du haut de l'écran d'appel et le warning
   « Caméra désactivée par défaut… » dans acquireLocalMedia().
2. Masque les noms sous les avatars dans .avatar-strip, sans toucher aux noms
   de la liste des participants ni aux labels des tuiles de partage.
3. Regroupe les actions Copier le lien, Copier le code et Copier OBS dans le
   bloc salle compact du rail (voir lot 1b), accessibles en un clic.
4. Conserve le préremplissage du code via #room=CODE.
Ne touche pas au pipeline WebRTC. Lance npm test, npm run verify et
npm run test:audio. Montre-moi les fichiers modifiés avant de conclure ; ne pas faire de commit (dossier non Git).
```

### Prompt 1 — Rail unique

```text
Refonds la mise en page de l'appel dans C:\Users\Nobu\Downloads\WBRTCUPDATE\BETWebrtc call :
- un seul rail latéral bordé à gauche ;
- participants en haut, chat au milieu, réglages en dessous ;
- suppression de la colonne réglages et du settings-resizer ;
- rail repliable en icônes ;
- scène de partage prioritaire.
Préserve les tuiles déplaçables/redimensionnables et la migration de
webrtc-call-layout-v1. Vérifie le responsive 1000 px et 650 px.
Lance npm test, npm run verify et npm run test:audio.
```

### Prompt 2 — Détail participant

```text
Ajoute un panneau de détail intégré à chaque ligne participant :
volume micro, volume des partages, qualité actuelle, lien OBS individuel.
Le panneau s'ouvre au clic et se ferme au clic extérieur ou avec Échap.
Les sliders doivent être discrets au repos. Le volume est local au spectateur.
Conserve les fonctions existantes de mute et de volume. Ajoute les tests
correspondants dans tests/media-features.test.js.
```

### Prompt 3 — Chat et renommage

```text
Ajoute un chat textuel par salle via Socket.io (50 derniers messages en
mémoire côté serveur), avec badge non lu, Entrée pour envoyer et échappement
du HTML. Ajoute aussi le renommage de son propre pseudo par clic sur son nom,
avec événement serveur rename-peer et diffusion peer-renamed.
Teste avec deux onglets et npm test. Ne fais pas de commit (dossier non Git).
```

### Prompt 4 — Presets d'avatars

```text
Remplace le profil d'avatar unique par des presets locaux stockés dans
IndexedDB : création, renommage, duplication, suppression, activation.
Chaque preset contient une image repos et une image parlante. Migre
webrtc-call-avatar-v1. Au changement de preset, mets à jour les aperçus et
renvoie le profil aux pairs via sendAvatarProfile(). Compresse les images
raisonnablement (512 px max, WebP/JPEG), en gérant les GIF.
Aucune image ne doit être stockée sur le serveur.
```

### Prompt 5 — Performance

```text
Ajoute des presets de performance Économe / Équilibré / Qualité et des
contrôles fins : résolution, FPS, maxBitrate via RTCRtpSender.setParameters,
animations CSS, filtres audio, limite de partages. Applique les paramètres
aux nouveaux pairs et après renégociation. Sois explicite sur les limites :
pas de faux curseur RAM/GPU. Ajoute des tests et vérifie l'audio E2E.
```

### Prompt 6 — Qualité par participant

```text
Implémente d'abord l'option A : chaque participant choisit sa qualité
d'émission de partage (résolution/FPS/bitrate), visible dans son détail.
Si validé ensuite, ajoute l'option B : un spectateur envoie une demande de
bitrate max au partageur, qui applique setParameters sur le sender de ce
spectateur. Ne promets pas de résolution/FPS par spectateur sans simulcast.
```

## 11. Plan de test

### Automatique

- `npm test` : régressions média existantes.
- `npm run test:audio -- <url>` : audio bidirectionnel, micro, Opus.
- `npm run verify` : version servie.
- Nouveaux tests à ajouter :
  - chat : réception, historique, échappement HTML ;
  - renommage : événement serveur, mise à jour des pairs ;
  - presets d'avatars : migration, activation, quota ;
  - performance : application des contraintes et du bitrate ;
  - lien : préremplissage du code.

### Manuel

- Deux onglets : création, invitation, chat, renommage.
- Partages simultanés : déplacement, redimensionnement, volumes séparés.
- Passage Économe → Qualité pendant un partage.
- Changement de preset d'avatar en appel.
- Repli du rail et responsive.
- Reconnexion d'un pair après changement de qualité.

## 12. Estimation indicative

| Lot | Difficulté | Estimation |
|---|---|---|
| 0 — Gains rapides | S | 0,5 à 1 jour |
| 1 — Rail unique | M | 1 à 2 jours |
| 1b — Salle compacte et plein écran | M | 0,5 à 1 jour |
| 2 — Détail participant | M | 1 à 2 jours |
| 3 — Chat | M | 1 à 1,5 jour |
| 4 — Renommage + liens | M | 0,5 à 1 jour |
| 5 — Presets d'avatars | L | 2 à 3 jours |
| 6 — Performance | L | 2 à 4 jours |
| 7 — Qualité par participant | L à XL | 2 à 4 jours |

Total indicatif : **10 à 19 jours** pour l'ensemble, selon le niveau de finition et les allers-retours UI. Les lots 0 à 4 suffisent déjà à obtenir une interface nettement plus proche de Talky.

## 13. État d'avancement

Les premiers lots sont terminés :

1. **Lot 0** — gains rapides : fait.
2. **Lot 1** — rail unique et scène prioritaire : fait.
3. **Lot 1b** — salle compacte, suppression de la barre haute et plein écran : fait.
4. **Lot 2** — détail participant et volumes : fait.
5. **Lot 7** — qualité reçue par partage : fait.
6. **Lot 3** — chat textuel : fait (voir section 15).
7. **Lot 5 / F1 phase locale** — presets d'avatars et stockage OPFS/IndexedDB : fait (voir section 16).

La suite immédiate (détail et prompts dans `docs/backlog-ui.md`, lots G à K) :

1. **Lot G** — corrections rapides d'usage (volume 200 %, toast persistant, contour bleu, périphériques retenus, code masqué, sons join/leave, liens du chat, nommage des partages, 140p/6 FPS, deux coins, bande masquable).
2. **Lot H** — scène de partage (double-clic, zoom molette, épinglage et layout dense, masquage complet).
3. **Lot I** — rail et interface (rail/chat redimensionnables, propre partage visible, avatars par défaut).
4. **K2** — bande d'avatars en fenêtre séparée.
5. **Lot J** — murmures texte privés.
6. **K1** — limiteurs de connexion et CPU (mode éco).
7. **Lot 4** — renommage en direct et notifications d'arrivée/départ (peut fusionner avec G1/G4).
8. **Finitions mobiles** — priorité basse.

Les points de la section 9 sont validés pour les lots déjà réalisés.

## 14. Itération du 21 octobre 2026 — salle compacte et plein écran

### Priorités

| Priorité | Élément | État |
|---|---|---|
| P1 | UI-8 — salle compacte au-dessus des réglages | Implémenté |
| P1 | UI-9 — icône Quitter dans la zone centrale | Implémenté |
| P1 | UI-10 — suppression des titres de la scène | Implémenté |
| P1 | UI-11 — interface plein écran sans cadres | Implémenté |
| P2 | Chat textuel | Implémenté |
| P2 | Renommage en direct | ✔ Fait (`rename-peer`) |
| P3 | Presets d'avatars | ✔ Fait (voir section 16) |
| P3 | Presets de performance | Section retirée (session 7) ; seul le mode éco reste |
| P4 | Qualité d'émission paramétrable | Optionnel |
| P5 | Finitions mobiles | Plus tard |

### Changements retenus

- La barre haute disparaît complètement.
- La salle est déplacée dans le rail, entre les participants et les réglages.
- Le nom de salle affiché est un nom convivial stable (`animal + adjectif`) dérivé du code ; le code n'est plus visible en permanence.
- L'emoji est choisi de façon déterministe à partir du code.
- « Copier le lien » reste toujours accessible dans le bloc salle.
- Un clic sur la salle ouvre un panneau avec le code, « Copier le code » et « Copier OBS ».
- « Quitter » devient une icône ronde rouge en bas à droite de la scène, avec une colonne réservée dans la bande d'avatars.
- Les titres « Partages d'écran » et « Participants et avatars » sont supprimés.
- Le padding externe, les gaps, les bordures de panneaux et les rayons sont retirés.
- Le rail ne garde qu'une bordure verticale ; la bande d'avatars ne garde qu'une bordure horizontale.
- La scène de partage utilise un fond sombre uni, sans grille ni bordure pointillée.
- Un partage unique remplit toute la scène, sans bordure ni marge ; les partages multiples retrouvent leurs espacements et leurs poignées.
- Les tuiles de partage conservent leurs poignées, leur qualité reçue et leur volume : ce sont les seules fenêtres flottantes restantes.

### Vérifications

- `npm test` : OK.
- `npm run test:audio` : OK, audio bidirectionnel et micro validés.
- `npm run verify` : OK sur `http://localhost:3000` et sur le tunnel public.
- Vérification visuelle desktop 1440 × 900 : rail plein bord, scène plein écran, salle compacte, code masqué, icône Quitter visible.
- Vérification du lien d'invitation public : `#room=demo123` préremplit le code, masque la création d'appel et affiche uniquement « Rejoindre l'appel ».
- Aucun commit ni push sans accord explicite.

## 15. Itération du 21 octobre 2026 — chat et rail repliable

### Priorités

| Priorité | Élément | État |
|---|---|---|
| P1 | Chat textuel au milieu du rail, repliable | Implémenté |
| P1 | Sections Participants / Salle / Chat / Réglages repliables | Implémenté |
| P1 | Réglages déplacés sous le chat | Implémenté |
| P1 | Avatar réactif déplacé dans le profil local | Implémenté |
| P2 | Renommage en direct et notifications d'arrivée/départ | ✔ Fait (`rename-peer`) |
| P2 | Plein écran / focus sur un partage et raccourcis clavier | ✔ Fait (double-clic H1, bouton « Plein écran » O1, Échap) |

### Changements retenus

- Une section **Chat** est ajoutée entre la salle et les réglages. Elle affiche l'auteur, l'heure et le texte, avec un badge de messages non lus lorsque la section ou le rail est replié.
- Les messages sont relayés par Socket.io et limités à 500 caractères ; le texte est inséré avec `textContent`.
- Le serveur conserve les 100 derniers messages en mémoire par salle. Un arrivant tardif les reçoit dans la réponse `join-room`. La salle et son historique sont supprimés quand le dernier participant part.
- Les sections **Participants**, **Salle**, **Chat** et **Réglages** sont des `<details>` indépendants. Leur état ouvert/fermé est mémorisé dans `localStorage` (`webrtc-call-rail-sections-v1`).
- La section **Réglages** passe sous le chat.
- Le bloc « Avatar réactif » quitte les réglages d'appel. Il est monté dans le panneau de détail du participant local, ouvert en cliquant sur son propre nom. La page d'accueil conserve le réglage initial des images.
- Le bouton « Quitter » et le layout plein écran restent inchangés.
- Aucun commit ni push n'a été effectué.

### Vérifications

- `npm test` : OK.
- `npm run test:audio` : OK, avec deux participants, 0 perte audio, mute/unmute, chat reçu et échappé, badge non lu et historique retrouvé par un troisième onglet.
- `npm run verify` : OK sur `http://localhost:3000`.
- Vérification visuelle desktop : chat lisible dans le rail, réglages sous le chat, profil local avec « Avatar réactif » et liens OBS.
- Les sections se replient individuellement et le rail reste défilable.

## 16. Itération du 22 octobre 2026 — presets d'avatars et stockage local

### Priorités

| Priorité | Élément | État |
|---|---|---|
| P3 | F1 phase locale — presets d'avatars nommés | Implémenté |
| P3 | Stockage OPFS/IndexedDB, résolution 1000 × 1000 max | Implémenté |
| P3 | Migration des avatars `localStorage` existants | Implémenté |
| P3 | F1 phase cloud (R2/Supabase) | Optionnel, plus tard |
| P2 | Renommage en direct et notifications d'arrivée/départ | ✔ Fait (`rename-peer`) |
| P2 | Plein écran / focus sur un partage et raccourcis clavier | ✔ Fait (double-clic H1, bouton « Plein écran » O1, Échap) |

### Changements retenus

- Nouveau module `public/avatar-store.js` : métadonnées dans IndexedDB (`webrtc-call-avatar-store-v1`), originaux dans OPFS (`avatars/`), écriture en streaming (`file.stream().pipeTo`), validation par magic bytes (PNG/GIF/JPEG/WebP).
- Aucun plafond applicatif de taille : la limite réelle est le quota du navigateur (`navigator.storage.estimate()` + `persist()` demandés à l'ouverture).
- La résolution utilisable est plafonnée à 1000 × 1000 : le proxy d'appel (WebP qualité 0,82, < 1 Mo de data URL) est le seul envoyé aux pairs via `avatar-profile` ; l'original ne quitte jamais l'appareil.
- Les GIF animés de moins de 1 Mo sont conservés animés dans le proxy ; sinon première frame.
- Un sélecteur **Preset d'avatars** (Nouveau / Renommer / Supprimer) est ajouté à la fois sur la page d'accueil et dans le panneau de réglages d'appel ; le dernier preset ne peut pas être supprimé.
- `loadAvatarProfile()` migre l'ancienne clé `webrtc-call-avatar-v1` (idle/talking/presets) vers le store à la première ouverture, puis la supprime ; sans IndexedDB, repli sur `localStorage` (presets + actif).
- Le preset actif est mémorisé (`webrtc-call-avatar-active-v1`) et appliqué au chargement ; changer de preset notifie les pairs.

### Vérifications

- `npm test` : OK, avec tests runtime du CRUD de presets (création, renommage via prompt, sélection avec notification aux pairs, suppression, garde-fou du dernier preset), de la validation magic bytes, du proxy GIF animé et de la migration legacy.
- `npm run verify` : OK sur `http://localhost:3000`.
- Vérification navigateur réelle : import d'un PNG 1600 × 1200 → proxy 1000 × 750 WebP de 10 Ko servi en data URL, original de 144 559 octets intact dans OPFS, métadonnées IndexedDB cohérentes.
- Rechargement de page : presets et avatar actif restaurés depuis IndexedDB ; renommage et suppression persistants.
- Aucun commit ni push n'a été effectué (en attente d'accord).

## 17. Itération du 22 octobre 2026 — nouvelles demandes (lots G à K)

Retours d'usage après les lots A à F. Fiches complètes, prompts et critères d'acceptation : `docs/backlog-ui.md` (sections 4bis, 5 et 6).

### Priorités

| Priorité | Élément | Difficulté | État |
|---|---|---|---|
| P1 | G5 — volume par participant jusqu'à 200 % (aujourd'hui bloqué à 100) | S | ✔ Fait |
| P1 | G7 — toast « Caméra inchangée : … » persistant + textes d'aide superflus | S | ✔ Fait |
| P1 | G8 — contour bleu instantané à la parole | S | ✔ Fait |
| P1 | G2 — choix de micro/haut-parleur/caméra retenus entre les sessions | S | ✔ Fait |
| P1 | G6 — code de salle masqué (étoiles) sur l'écran de connexion | S | ✔ Fait |
| P2 | G1 — sons d'arrivée/départ paramétrables et enregistrés | S | ✔ Fait |
| P2 | G3 — liens cliquables dans le chat (Ctrl+V d'images déjà en place) | S | ✔ Fait |
| P2 | G4 — partages nommés au nom du participant (« Nom 1 », « Nom 2 ») | S | ✔ Fait |
| P2 | G9 — qualité reçue jusqu'à 140p et FPS jusqu'à 6 | S | ✔ Fait |
| P2 | Renommage en direct (récupéré de la branche `ivobu-webrtc-cleanup`) | S | ✔ Fait |
| P2 | G10 — deux coins de redimensionnement par tuile | S | ✔ Fait |
| P2 | G11 — bande d'avatars masquable dans les réglages | S | ✔ Fait |
| P2 | I2 — voir/masquer son propre partage dans la scène | S/M | ✔ Fait |
| P2 | H1 — double-clic pour agrandir puis restaurer un flux | M | ✔ Fait |
| P2 | H2 — zoom molette sur un flux | M | ✔ Fait |
| P2 | H3 — épinglage (plus de Monter/Descendre), bouton de réorganisation en coin, layout sans vide | M | ✔ Fait |
| P2 | H4 — partage masqué totalement invisible (ou mini-fenêtre) | M | ✔ Fait |
| P2 | I1 — rail gauche et espace chat redimensionnables | M | ✔ Fait (rail glissable, zone du chat étirable en hauteur) |
| P2 | I3 — avatars par défaut (icônes déterministes) pour ceux qui n'en ont pas | M | ✔ Fait |
| P2 | K2 — bande des avatars qui parlent ouvrable en fenêtre séparée | M/L | ✔ Fait |
| P3 | J1 — murmurer à quelqu'un en texte (canaux privés) | L/XL | ✔ Fait |
| P3 | K1 — limiteurs de connexion et usage CPU (mode éco, comme Opera) | L | Mode éco seul ; limiteurs réseau/CPU retirés en session 13 |

### Lecture rapide

- **Corrections d'abord** : G5/G7/G8/G2/G6 sont des irritants d'usage existants, tout en S — une session suffit.
- **La scène de partage concentre les nouveautés** (H1–H4) : elles réutilisent le système de tuiles déplaçables existant.
- **K2 complète G11** (bande masquable) en réutilisant le canal overlay déjà en place pour OBS.
- **J1 et K1 restent en fin de file** : ils touchent le serveur/signalisation (J1) ou le pipeline média (K1).

### Décisions techniques

Voir `docs/backlog-ui.md` section 5 : volume > 100 % par GainNode Web Audio, sons générés Web Audio sans fichiers, murmures routés par peerId via la signalisation, mode éco par contraintes d'émission (pas de relais).

### Vérifications

- Aucun code modifié dans cette itération : documentation uniquement.


## 18. Audit du 24 octobre 2026 et implémentation des éléments manquants

Audit du code (`public/client.js`, `server.js`, `public/index.html`, `public/style.css`) contre `roadmap-ui.md` et `roadmap-v2.md`. Détail dans `docs/audit-2026-10-24.md`.

Implémenté dans cette session : G1 (sons d'arrivée/départ), G3 (liens cliquables dans le chat), G4 (partages nommés « Nom N »), G10 (déjà présent via S1), G11 (avatars des autres masquables), H1 (double-clic agrandir/restaurer), H2 (zoom molette + déplacement), I1 partiel (rail redimensionnable ; zone du chat à faire), I3 (avatars par défaut déterministes), K1 partiel (mode éco : animations et effets coupés).

Deuxième lot du même jour : **H3** (épinglage : grande zone + colonne, bouton 📌 ; les flèches de priorité restent), **H4** (« Masquer » rend la tuile totalement invisible, pastille « Afficher … » pour la rappeler, l'audio continue), **I2** (case « Voir mon propre partage dans la scène » + masquage individuel), **I1** complet (zone du chat étirable en hauteur), **PF-1/PF-2** (presets Économe / Équilibré / Qualité : résolution et FPS de capture, `maxBitrate` appliqué à tous les spectateurs, nouveaux pairs inclus, mode éco ; aucun faux curseur RAM/GPU). *État actuel : la section Performance a été retirée en session 7 et les limiteurs réseau/CPU en session 13 ; il ne reste que le mode éco autonome.*

Mise à jour (5 novembre 2026) : K2, J1, A1 à A5, A7 et X2 sont faits ; les tests sont corrigés et les 26 suites passent. La section Performance a été retirée (session 7) et les limiteurs réseau/CPU supprimés (session 13). Il ne reste que X1 (`.exe`), les validations navigateur et quelques points bonus ; l'état complet est dans `docs/ETAT-ET-SUITE.md`.

## 19. Itération du 24 octobre 2026 — retours d'usage sur l'implémentation (lots L à R)

Retours après essai de l'appel réel, par-dessus l'audit du 24 octobre (section 18). Chaque point est un correctif ou un ajout demandé sur le comportement constaté. **État après la session 4 : voir la section 20** (la table ci-dessous garde l'état de départ). La difficulté suit l'échelle S/M/L/XL. Plusieurs lots prolongent des lots déjà faits (G5, G9, G11, H3, PF-2) : ils en précisent ou corrigent le comportement plutôt que de les refaire.

### Priorités

| Priorité | Lot | Élément | Difficulté | État |
|---|---|---|---|---|
| P1 | L2 | Fond gris à la parole : respecter l'opacité de l'avatar (canal alpha) | S | À faire |
| P1 | Q6 | Paramètres sous un participant lisibles / accessible (détail non masqué) | S | À faire |
| P1 | N5 | Volume auto (ducking) et volume manuel par utilisateur : pas de conflit | M | À faire |
| P1 | O4 | Épinglage « en grand » : corriger le comportement bizarre | M | À faire |
| P2 | L1 | Avatar réactif peut s'ouvrir en fenêtre externe / séparée (cf. K2) | L | À faire |
| P2 | L4 | WebP animé / GIF : l'animation se lance à l'import | M | À faire |
| P2 | L5 | « Deafen » + avatar dédié pour les états mute et deafen | L | À faire |
| P2 | M1 | Réglages avec sous-parameters (groupes / catégories) | M | À faire |
| P2 | M2 | Filtre du microphone paramétrable (echoCancellation, noiseSuppression, autoGainControl) | M | À faire |
| P2 | N1 | Clairifier si perf / mode éco agit sur mon partage ou celui des autres | M | À faire |
| P2 | N2 | Qualité du mien vs qualité de celle des autres (distinctes) | M | À faire |
| P2 | O1 | Option plein écran d'un stream | M | À faire |
| P3 | L3 | Taille d'affichage stable à l'import (pas de zoom au chargement) | S | À faire |
| P3 | L6 | Au join : preset visible directement, l'émote passe sous (couches) | M | **Abandonné** (décision du 25 octobre 2026) |
| P3 | M3 | Noisegate réglé (seuil / activation corrects) | S | À faire |
| P3 | M4 | Raccourci clavier pour changer de preset | S | À faire |
| P3 | N3 | Option 1 fps en plus bas (sous le FPS 6 de G9) | S | À faire |
| P3 | N4 | Volume sortant paramétrable par partage | M | À faire |
| P3 | O2 | Zoom pur sans obligation de déplacement sur le stream | S | À faire |
| P3 | O3 | Touche zoom-out : retirer (ne sert à rien) ou rendre utile | S | À faire |
| P3 | O5 | Bouton « réorganiser les streams » dans un coin, pas milieu-gauche | S | À faire |
| P3 | O6 | Décision : enlever l'épinglé d'écran (reprend partiellement H3) | S | À faire |
| P3 | P1 | Pas de spatialisation du son (vérifier / contrôler la sortie audio) | M | À faire |
| P3 | P2 | Sons d'arrivée / départ déterminables (rappel G1, paramétrable par utilisateur) | S | À faire |
| P3 | Q1 | Barre de défilement du rail gauche discrète (pas blanche / criarde) | S | À faire |
| P3 | Q2 | Prévisualisation d'image à l'ajout (avatar / preset) | M | À faire |
| P3 | Q3 | Options d'avatar ramenées dans la page des partages | S | **Abandonné** (décision du 25 octobre 2026) |
| P3 | Q4 | Notification système onglet en arrière-plan : clarifier ou retirer | S | À faire |
| P3 | Q5 | Onglet avatars en bas désactivable (rappel G11, toggle complet) | S | À faire |

### Décisions et notes d'interprétation

- **O6** est un retournement partiel de H3 (« épinglage, bouton 📌, zone large » marqué Fait) : on retire l'épinglé d'écran. Le reste de H3 (réorganisation, taille des tuiles) reste.
- **Q5** prolonge G11 (bande d'avatars masquable, Fait) : il s'agit du toggle complet « désactiver l'onglet avatars en bas », à vérifier qu'il existe réellement et persiste.
- **N4 / N2** se distinguent de G5 (volume par participant jusqu'à 200 %) : G5 = volume *reçu*, N4 = volume *sortant* du partage, N2 = qualité distincte mien / autres.
- **L1** reprend K2 (bande d'avatars en fenêtre séparée, à faire) mais pour l'avatar *réactif* spécifiquement.
- Les lots **L/M/N/O/P/Q** sont les nouveaux lots de cette itération ; ils suivent la suite alphabétique des lots G-K.

### Classement synthétique par difficulté

| Difficulté | Lots |
|---|---|
| S (15) | L2, Q6, L3, M3, M4, N3, O2, O3, O5, O6, P2, Q1, Q3, Q4, Q5 |
| M (12) | N5, O4, L4, M1, M2, N1, N2, O1, L6, N4, P1, Q2 |
| L (2) | L1, L5 |

### Ordre d'implémentation recommandé

- Commencer par les corrections de comportement visibles (P1) : **L2, Q6, N5, O4**.
- Enchaîner les S qui sont des réglages / retours rapides : **M3, M4, N3, P2, O2/O3/O5/O6, Q1/Q3/Q4/Q5, L3**.
- Puis les M (fonction / clarté) : **M1, M2, N1, N2, N4, P1, O1, L4, L6, Q2**.
- Terminer par les L (architecture / états) : **L1, L5**.

### À valider avant implémentation

- **O6** et **Q5** sont des décisions de retrait / ajustement sur des lots déjà faits (H3, G11) : à valider avant implémentation pour ne pas casser un comportement jugé bon ailleurs.

## 20. Session 4 (24 octobre 2026) — traitement des lots L à Q

Légende : ✔ fait · ◐ partiel · 🔍 vérifié par lecture du code, à confirmer visuellement · ❓ à préciser · ✖ non fait.

| Lot | Résultat | Détail |
|---|---|---|
| L1 | ✔ | Déjà couvert par K2 (bande d'avatars en fenêtre) et A5 (fenêtre des presets) |
| L2 | ✔ 🔍 | Cause exacte du fond gris non reproductible sans navigateur. Correctif de précaution : fond forcé transparent derrière un avatar (parole ou repos), repli masqué dès qu'une image est affichée. À confirmer à l'œil avec un PNG détouré |
| L3 | 🔍 | `object-fit: contain` partout, aucun zoom au chargement trouvé dans le code. À confirmer à l'œil |
| L4 | ✔ | Déjà couvert par A8 (GIF et WebP restent animés) |
| L5 | ✔ (session 6) | Bouton **Deafen** (casque) à côté du micro : coupe tout le son reçu (participants et partages), le « muet » par participant est mémorisé et restauré. États muet et sourd diffusés aux autres (canal pair à pair, repli signalisation, et dans le profil pour les arrivants tardifs) et affichés en pastille sur la tuile. **Session 6 : images d'avatar dédiées « micro coupé » et « sourd » par preset** (`mutedImage`, `deafenedImage`, facultatives), choix par `AvatarAnim.pickImage`, fenêtre des presets, export/import, overlay OBS. À valider à l'œil |
| L6 | ✖ abandonné | Décision du 25 octobre 2026 : on oublie ce lot. Le sélecteur de preset reste visible avant de rejoindre (A6) |
| M1 | ✔ | Réglages regroupés en 6 sous-panneaux repliables : Affichage, Sons, Performance, Périphériques, Filtres du micro, Qualité de mon partage (état mémorisé) |
| M2 | ✔ | Les trois filtres (écho, bruit, gain) existaient déjà ; regroupés et expliqués |
| M3 | ✔ | **Porte de bruit** : case + seuil (échelle du VU-mètre), mémorisée. Un clone de la piste est analysé ; sous le seuil, la piste envoyée est coupée après un délai de maintien, et l'avatar ne s'anime pas. Peut rogner une demi-syllabe à l'ouverture (mesure toutes les 40 ms) |
| M4 | ✔ | Déjà couvert par A7 (raccourcis de presets) |
| N1 | ✔ | « Performance » devient « Performance de mon partage » : agit sur ce que j'envoie et sur le mode éco de **mon** écran ; les partages des autres se règlent par tuile |
| N2 | ✔ | Qualité envoyée (« Qualité de mon partage (envoi) ») et qualité reçue (sélecteur de chaque tuile) étaient déjà séparées ; libellés clarifiés |
| N3 | ✔ | Option **1 FPS** ajoutée (réglage d'envoi et sélecteurs par partage) |
| N4 | ✔ 🔍 | **Session 5.** La piste audio du partage passe par `source → GainNode → MediaStreamDestination` avant envoi (`createShareOutputGain`). Curseur « Envoi » 0–200 % dans les réglages de la tuile locale (aimant sur valeurs rondes), mémorisé par voie (`webrtc-call-share-out-volume-v1`). Repli sur la piste brute si Web Audio est absent. Testé en simulation ; à écouter à deux |
| N5 | ✔ | Il n'existe **aucun ducking** dans le code. Le « volume automatique » est le gain automatique du navigateur sur **mon micro** (envoi) ; il ne touche pas le volume que j'entends. Libellé renommé et aide ajoutée |
| O1 | ✔ | Bouton « Plein écran » sur chaque partage (local et distant), Échap pour quitter |
| O2 | 🔍 | La molette zoome autour du pointeur ; le glisser n'est qu'optionnel pour se déplacer. Inchangé |
| O3 | ✔ | Aucune touche zoom-out n'existe dans le code : rien à retirer. Double-clic = remise à zéro du zoom |
| O4 | ✔ | Cause : le layout « épinglé » subsistait alors que le bouton 📌 n'existait plus dans les tuiles. Supprimé avec O6 |
| O5 | ✔ | Bouton « réorganiser » déplacé en haut à droite de la scène |
| O6 | ✔ | Épinglage d'écran retiré (code, styles, test). Le reste de H3 (priorités, réorganisation) est conservé |
| P1 | ✔ 🔍 | Aucune spatialisation dans le code (pas de `PannerNode`, pas de panoramique) : le son sort tel que reçu |
| P2 | ✔ | Déjà couvert par G1 (sons activables, volume réglable, mémorisés) |
| Q1 | ✔ | Barres de défilement fines et discrètes (rail, chat, listes, bande d'avatars) |
| Q2 | ✔ | Aperçus des images repos et parle dès la sélection (`renderAvatarPreviews`) |
| Q3 | ✖ abandonné | Décision du 25 octobre 2026 : on oublie ce lot |
| Q4 | ✔ | Fonction conservée (alerte de périphérique débranché), libellé clarifié |
| Q5 | ✔ | Case « Afficher les avatars des autres participants » (G11), mémorisée |
| Q6 | ✔ | Cause : la ligne de volume du participant restait à 55 % d'opacité hors survol. Maintenant pleine |
