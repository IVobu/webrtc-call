# Webrtc V36.39

Version courante : **V36.39** (voir `CHANGELOG.md` : chaque modification, même minime, y est notée avec ses fichiers).

Application d'appel audio/vidéo P2P avec partage d'écran, auto-hébergée sur ta machine.

Dépôt public : **https://github.com/IVobu/webrtc-call** (branche `master`). Les mises à jour du dossier et de l'exe passent par ce dépôt.

## Emplacement canonique et vérification

Le dossier de travail est **`C:\Users\Nobu\webrtc-call`** (dépôt Git, branche `master`). Toujours lancer les commandes depuis ce dossier :

```bash
cd "C:\Users\Nobu\webrtc-call"
npm install
npm start
```

Puis vérifier que le serveur qui répond est bien la version courante :

```bash
npm run verify
```

Cette commande compare le dossier et les fonctionnalités réellement servies sur http://localhost:3000 avec ceux du dossier courant. La version est aussi affichée sur l'écran d'accueil et disponible sur http://localhost:3000/api/version.

Pour vérifier aussi le lien Cloudflare qui pointe vers ce serveur :

```bash
npm run verify -- https://ton-lien.trycloudflare.com
```

Si le port 3000 est déjà occupé, ne pas supposer que le serveur en cours est à jour : ouvrir `/api/version` et comparer le dossier affiché. Un serveur lancé depuis une autre copie doit être arrêté avant de relancer `npm start`.

Après une modification de `public/` : rafraîchir avec `Ctrl+Shift+R`. Après une modification de `server.js` : redémarrer avec `npm start`.

## Tests automatisés

```bash
npm test
```

Les 43 suites couvrent la régression média simulée, la reprise de salle avec sursis, les avatars, le chat, les murmures, le routage `signal`, le mode éco, le journal du chat, le fond vert, le départ téléphone, le glisser OBS et les raccourcis globaux. Aucune dépendance réseau n'est nécessaire.

## Test audio automatique

Le test `test:audio` ouvre deux onglets Chromium/Edge avec un faux microphone, crée un appel, rejoint la salle, puis vérifie le RTP audio dans les deux sens, le codec Opus et le bouton micro. Il contrôle aussi le chat (réception, échappement HTML, badge non lu) et ouvre un troisième onglet pour vérifier l'historique d'un arrivant tardif :

```bash
npm run test:audio
npm run test:audio -- https://ton-lien.trycloudflare.com
```

Le test est headless par défaut (`HEADFUL=1` pour afficher le navigateur). Il nécessite Chrome, Edge ou Chromium. Une URL Cloudflare ne sert qu'à la signalisation : le média reste en P2P direct entre les navigateurs.

## Dépôt GitHub et mises à jour

- **Mise à jour du dossier / du site** : `update.json` à la racine pointe vers `https://github.com/IVobu/webrtc-call`. Au lancement du lanceur Windows, `update.js` compare le dernier commit de `master` et remplace les fichiers uniquement si la version distante est strictement plus récente.
- **Application Windows (`Webrtc_Call.exe`)** : `npm run build:exe` construit l'exe portable avec le serveur (dont `obs-names.js`), `cloudflared.exe` et un `update.json` qui relie l'exe au dépôt par défaut (`IVobu/webrtc-call`). `Construire exe.bat` reconstruit aussi `dist\Webrtc_Call.exe` (relié au même dépôt par `DEFAULT_REPO` dans `desktop/updater.js`). Au lancement, l'exe vérifie la dernière release GitHub (`Webrtc_Call.exe`), se met à jour si elle est strictement plus récente, puis relance automatiquement la nouvelle version. Tout exe livré reste relié par défaut au dépôt.
- **Publier une version** : pousser sur `master`, puis pousser un tag `v<version>` (ex. `v36.40.0`). Le workflow `.github/workflows/release-exe.yml` construit et publie la release GitHub avec l'asset `Webrtc_Call.exe`.

## Architecture

```
Navigateur A ◄──── WebRTC P2P ────► Navigateur B
       ▲                                ▲
       │      Serveur de signalisation  │
       └────────── (Socket.io) ─────────┘
              (pas de relais média)
```

Le serveur Node.js ne fait qu'établir les connexions (signalisation). Une fois connectés, les médias (audio, vidéo, écran) circulent directement entre les navigateurs en P2P.

## Prérequis

- Node.js 16+

## Installation

```bash
cd "C:\Users\Nobu\webrtc-call"
npm install
```

## Lancement

```bash
npm start
```

Puis ouvre http://localhost:3000 dans ton navigateur. Le message de démarrage affiche le dossier et la version réellement servis ; `/api/version` donne le même renseignement.

## Lancement en un clic (Windows)

Double-clique sur **`Lancer WebRTC.vbs`** à la racine du projet (ou sur **`WebRTC_Call_Lanceur.exe`**, qui lance ce `.vbs` sans console ; sources dans `scripts/lanceur-exe/`). C'est **le seul lanceur** : les anciens (sans TURN, avec TURN, arrière-plan, choisir le mode) ont été supprimés.

La fenêtre propose :

- **Accès** : lien public temporaire (Cloudflare gratuit, change à chaque lancement), lien public fixe (`tunnel.json`) ou local seulement (`http://localhost:3000`) ;
- **Avec TURN** : relais forcé pour les amis bloqués par leur réseau (repli automatique sur la connexion directe si le TURN est injoignable) ;
- **En arrière-plan** : la fenêtre se cache après le lancement, le site reste actif (icône près de l'horloge : *Afficher*, *Ouvrir*, *Copier le lien*, *Arrêter et quitter*) ;
- **Ouvrir le navigateur** une fois prêt (page d'attente puis lien public).

Les quatre combinaisons TURN / sans TURN × arrière-plan / fenêtre visible sont donc de simples cases. Le dernier choix est mémorisé dans `launcher-prefs.json`.

**Options avancées** (bouton en bas de la fenêtre) : port, TURN classique (`turn.json`), TURN Cloudflare (`cloudflare-turn.json`), lien fixe (`tunnel.json`), clé Giphy (`giphy.json`) et serveur de l'hôte pour l'overlay OBS (`overlay-server.json`). Chaque chargement ou enregistrement affiche « en cours... » puis la liste des fichiers trouvés ou absents. Les réglages enregistrés sont lus au prochain démarrage du serveur.

Si un ancien serveur tourne déjà sur le port (autre dossier, ou TURN différent de celui demandé), le lanceur le détecte et propose de le redémarrer. Pendant le démarrage avec TURN, il affiche « TURN chargé : N adresse(s) » ou « ATTENTION : aucune adresse TURN valide ».

Options en ligne de commande (facultatives) : `--auto` (lance sans afficher le choix, avec le dernier réglage), `--turn`, `--background`, `--no-tunnel`, `--temporary`, `--no-browser`. Le journal est `launcher.log`. Aucun terminal n'apparaît.

**Liens OBS fixes** : le lien copié est toujours `http://localhost:3000/overlay.html#follow=<clé>` (OBS tourne sur le même PC). Pour l'hôte, rien d'autre à faire. Un invité lance aussi le lanceur chez lui ; son overlay local se branche sur le site de l'hôte, dont l'adresse est transmise quand il clique sur *Copier lien OBS* (ou saisie dans Options avancées).

**Avatars dans OBS (V34.10)** : *Réglages > Raccourcis et OBS*. Une carte d'avatar de la bibliothèque se glisse sur la zone « Avatar → OBS » (ou sur `/obs-import.html`) : ses images repos / parle remplacent ton avatar dans ta source OBS, à leur taille d'origine (réduites par paliers seulement si elles dépassent la limite du serveur). Le lien de groupe affiche **tous les avatars sur une seule ligne** (les tuiles rétrécissent pour tenir dans la source) ; le sélecteur « Avatars OBS du groupe » permet de revenir au retour à la ligne (`layout=wrap` dans le lien). Un lien individuel (`peer=`) fait remplir tout le cadre de la source à l'avatar.

## Inviter des personnes à distance

Le serveur écoute sur le port 3000 de ta machine. Pour que des amis à distance puissent se connecter, expose ton serveur :

### Option 1 : Cloudflare Tunnel (recommandé, gratuit)

```bash
npm install -g cloudflared
cloudflared tunnel --url http://localhost:3000
```

### Option 2 : ngrok

```bash
npx ngrok http 3000
```

### Option 3 : même réseau local

Donne simplement ton IP locale (ex: `http://192.168.1.42:3000`).

## Relais TURN (appels à distance fiables)

Par défaut, l'application utilise uniquement des serveurs STUN publics. Derrière
certains NAT/routeurs, l'audio ou le partage d'écran peut ne passer que dans un
sens. Pour garantir le passage des médias, configure un serveur TURN (par ex.
[coturn](https://github.com/coturn/coturn)) via la variable d'environnement
`TURN_SERVERS`, puis redémarre le serveur :

```powershell
$env:TURN_SERVERS='[{"urls":"turn:turn.example.com:3478","username":"utilisateur","credential":"motdepasse"}]'
node server.js
```

Le serveur expose cette configuration sur `/ice-config`, que le navigateur
charge automatiquement au démarrage. Sans TURN, les appels fonctionnent
généralement sur le même réseau ou avec des NAT simples.

## Fonctionnement

1. **Créer un appel** — clic sur "Créer un appel", un code de 6 caractères est généré
2. **Inviter** — envoie le code (ou le lien avec `?room=CODE` ou `#room=CODE`) à tes amis
3. **Appel** — micro, caméra, partage d'écran et chat fonctionnent en P2P ; le pseudo peut être modifié dans le panneau **Salle**
4. **Quitter** — le code de salle est supprimé une fois tout le monde parti

Sur l'écran d'accueil, le code saisi est masqué. L'icône en forme d'œil le révèle
pendant trois secondes, puis il se masque automatiquement.

## Chat textuel

Le rail de gauche contient une section **Chat** repliable, avec un badge de messages
non lus. Les messages sont diffusés par Socket.io à tous les membres de la salle et
les 100 derniers restent en mémoire côté serveur pour les arrivants tardifs. Ils sont
supprimés avec la salle ; aucun message n'est écrit sur disque.

Le texte est inséré avec `textContent` : le HTML n'est jamais interprété. Un message
est limité à 500 caractères et un délai minimal de 250 ms sépare deux envois.

## Avatar réactif

Chaque participant peut définir deux images (URL ou fichier) sur la page d'accueil :

- **Image au repos** — affichée par défaut
- **Image en parlant** — affichée quand le micro détecte la parole

La détection de parole se fait localement via la Web Audio API (niveau du micro). L'état
`parle / ne parle pas` est ensuite diffusé aux autres participants pour que leur tuile
mette à jour l'avatar.

### Réactivité de la détection de parole

Le niveau du micro est mesuré toutes les 40 ms. L'allumage du contour bleu est immédiat dès
la première mesure au-dessus du seuil ; l'extinction attend une latence réglable de 100 ms à
1 s (360 ms par défaut), dans le panneau de l'avatar réactif. L'état « parle / ne parle pas »
est envoyé par un DataChannel pair à pair (canal négocié `state`, id 1) quand il est ouvert,
avec repli automatique sur le serveur de signalisation sinon. Le contour bleu peut aussi être
masqué localement avec la case « Contour bleu quand quelqu'un parle » dans **Réglages**.

### Réglages et profil

Les sections **Participants**, **Salle**, **Chat** et **Réglages** du rail sont
repliables. Les images et les options de l'avatar réactif se règlent sur l'écran
d'accueil (bloc **Avatar réactif**) et dans la fenêtre **Paramètre Reactive image**
(bouton dans ce bloc et dans le menu des presets), plus dans l'ancien panneau
masqué de l'appel conservé pour compatibilité. La caméra n'est plus un réglage du
profil d'un participant : elle s'active dans **Réglages > Caméra**, puis se pilote
avec l'icône caméra à côté du micro et du casque.

**Profil automatique (session 9, fichier local uniquement depuis la V35.4).** Les réglages (micro, volumes, raccourcis,
disposition, mode éco, pseudo…) et les presets d'avatar de **chaque personne** sont enregistrés tout seuls dans un fichier
JSON sur **son** ordinateur (`webrtc-call-reglages.json`, dossier Documents proposé par défaut, Téléchargements en repli),
puis rechargés à l'ouverture, quel que soit le serveur ou le lien (y compris chez un autre hébergeur).
Le navigateur exige un geste de l'utilisateur pour accéder à un fichier : une seule fois par adresse de site,
un bandeau propose « Retrouver mon fichier » / « Créer mon fichier » (aussi dans
**Réglages > Sauvegarde et réinitialisation**). « Retrouver mon fichier » charge le profil, puis le navigateur demande aussitôt le droit de le modifier
(sinon au prochain clic). Le détail, validé, est dans `docs/AUTORISATIONS-FICHIER.md`. En cas de refus mémorisé, le
bouton **« Choisir en écriture »** rouvre le sélecteur d'enregistrement : choisir le même fichier et confirmer
**« Remplacer »** (il est relu avant d'être modifié). Le bouton reste aussi dans
**Réglages > Sauvegarde**. Chrome / Edge / Opera uniquement pour le fichier continu ; Firefox, Safari et les téléphones
utilisent l'import/export manuel. Code : `public/profile-sync.js`. Aucun profil n'est envoyé au serveur et aucun pseudo
ne sert de clé de récupération. Si Windows refuse l'écriture (Contrôle des dossiers activé et navigateur non autorisé),
l'application affiche la marche à suivre et propose de choisir un autre fichier ; « Créer mon fichier » propose
Téléchargements comme repli.

### Périphériques et volume

Si le micro ou le haut-parleur actif est débranché, une notification persistante le nomme
et l'appel bascule sur le périphérique par défaut sans perdre le choix mémorisé. Au
rebranchement, il redevient actif tout seul (réglage désactivable). Une notification
système peut être demandée quand l'onglet est en arrière-plan.

Les curseurs de volume s'aimantent sur 0, 5, 10 … 100, 150 et 200 % (± 2 points) pendant un
glissé à la souris ou au doigt ; maintenir `Maj` règle finement. Les flèches du clavier et
le champ numérique restent libres.


Le micro, le haut-parleur et la caméra choisis sont mémorisés et réappliqués à la
prochaine session. Si un périphérique a disparu, l'application revient silencieusement
au choix par défaut. Le volume de chaque participant et de chaque partage va de 0 à
200 % ; au-delà de 100 %, un gain Web Audio est utilisé.

## Partage d'écran

Chaque partage d'écran, local ou distant, apparaît dans une tuile dédiée de la zone
« Partages d'écran ». Une tuile peut être déplacée en la faisant glisser et redimensionnée
avec l'une des deux poignées de coin (haut-gauche ou bas-droit) ; le coin opposé reste fixe.
Les partages se collent aux bords de la scène (marge 0), avec 2 % d'espace seulement entre
deux tuiles. La disposition se réorganise automatiquement tant qu'aucune tuile n'a été
déplacée manuellement.

## Micro, son et plein écran

- **Deafen** : le bouton casque, à côté du micro, coupe tout le son reçu (participants et partages). Les volumes et les « muets » par participant sont restaurés à l'identique au retour du son. Les autres voient une pastille « muet » ou « sourd » sur ta tuile.
- **Porte de bruit** : *Réglages > Filtres du microphone*. Sous le seuil (même échelle que le VU-mètre de l'avatar réactif), rien n'est envoyé. Désactivée par défaut.
- **Filtres du micro** (écho, bruit, gain automatique) : ils ne modifient que le son que tu envoies, jamais le volume que tu entends.
- **Plein écran** : bouton « Plein écran » sur chaque partage (Échap pour quitter) ; le double-clic agrandit la tuile dans la scène.
- **Réglages** : treize sous-panneaux repliables (Affichage, Image dans l'image (PiP), Raccourcis et OBS, Sons, Chat : apparence, Périphériques, Caméra, Filtres du micro, Qualité de mon partage, Qualité de mon retour, Qualité reçue, Mode scène et fond vert, Sauvegarde), état mémorisé. Les anciens limiteurs réseau/CPU ont été supprimés.
- **Caméra** : *Réglages > Caméra*. La case « Activer la caméra » ajoute l'icône caméra à côté du micro et du casque, et affiche les caméras des autres. Le sélecteur choisit la caméra ou la désactive ; le choix est mémorisé.
- **Mode éco** : *Réglages > Affichage*. Une seule case coupe les animations et impose 140p / 1 image/s / 200 kb/s à l'envoi (partages et caméra) ainsi que la même qualité demandée pour les partages reçus. En le coupant, les choix de qualité des partages reçus sont rétablis.

## Fichiers

| Fichier | Rôle |
|---------|------|
| `server.js` | Serveur Express + Socket.io (signalisation, salles, chat, murmures) |
| `public/index.html`, `public/style.css` | Interface |
| `public/client.js` | Logique WebRTC (connexions P2P, médias, partages, micro, avatars) |
| `public/avatar-*.js`, `avatar-presets.html` | Avatars : animations, détourage, stockage local, raccourcis, fenêtre des presets |
| `public/overlay.*` | Overlay OBS et bande d'avatars en fenêtre |
| `Lancer WebRTC.vbs`, `launcher/Launcher.ps1` | Lanceur unique Windows : choix, options avancées, serveur, tunnel Cloudflare |
| `tests/`, `scripts/verify.js`, `scripts/audio-e2e.js` | Tests et vérifications |
| `docs/` | Feuilles de route ; **état et suite : `docs/ETAT-ET-SUITE.md`** |

## Limites

- 2-6 participants recommandés (architecture maillage P2P)
- Nécessite HTTPS pour fonctionner hors localhost (fourni automatiquement par Cloudflare/ngrok)
- Pas d'enregistrement ; le chat est conservé en mémoire uniquement, sans historique après la fermeture de la salle

## Profil de chaque personne (réglages et avatars)

Le profil est sauvegardé uniquement dans un fichier local choisi par la personne (`profile-sync.js`). Sur une nouvelle adresse (nouveau lien temporaire), un bandeau propose **« Retrouver mon fichier »** ou **« Créer mon fichier »** ; le navigateur ne peut pas rouvrir un fichier du disque sans ce geste. Depuis la V35.5, après avoir choisi un fichier existant, un second clic sur **« Autoriser l'écriture »** est nécessaire : le sélecteur d'ouverture ne donne que la lecture, et demander l'écriture juste après lui échouait sans geste utilisateur. Depuis la V35.6, si ce clic ne provoque plus aucune demande (refus mémorisé par Opera GX), **« Choisir en écriture »** rouvre le sélecteur d'enregistrement : choisis le même fichier dans Documents et confirme **« Remplacer »** ; le fichier est relu avant la première écriture, donc il n'est pas vidé. Depuis la V35.14, une **copie de sécurité** est aussi écrite par le serveur local de ton PC (`data/local-profile/`), sans aucune autorisation du navigateur, et rechargée automatiquement si besoin. Depuis la V35.9, **« Retrouver mon fichier »** ouvre la fenêtre Ouvrir normale et le profil se charge tout de suite ; la sauvegarde automatique s'active ensuite avec **« Activer la sauvegarde »** (chaque écriture est relue ; la taille écrite s'affiche dans Réglages > Sauvegarde). **La copie serveur par pseudo et le bouton « Récupérer mon profil » ont été supprimés en V35.0 et restent supprimés en V35.6** : plus aucun réglage n'est envoyé au serveur, et aucun pseudo n'est utilisé pour récupérer un profil. Limite : le fichier est lié à l'adresse du site (API de fichiers du navigateur) ; un nouveau lien temporaire redemande donc le fichier, et un lien public fixe évite de le relier à chaque lancement. Un import pendant un appel ne recharge plus la page : les réglages sont écrits et les avatars relus, mais le rechargement complet attend la fin de l'appel.

## Journal du chat, OBS, fond vert et raccourcis globaux (V35.0)

- **Journal du chat** : le bouton de téléchargement dans le chat exporte un `.txt` ; **Réglages > Chat** propose aussi `.json`. Le journal contient les messages, murmures, pièces jointes, modifications et annonces d'arrivée/départ de la session. Il est assemblé dans la page et n'est jamais stocké sur le serveur.
- **Glisser vers OBS** : pendant un appel, faire glisser une tuile d'avatar de la bande du bas vers OBS crée une **source navigateur** à l'URL de cette personne, avec son nom et sa taille (`text/uri-list`, paramètres `layer-name`, `layer-width`, `layer-height`). OBS doit être lancé sans privilèges administrateur.
- **Mode scène et fond vert** : *Réglages > Mode scène et fond vert*. Le fond vert de scène colore la zone de partage (utile pour OBS) et le mode scène masque le rail, les réglages et les avatars. Sur chaque partage, le bouton **Fond vert** retire la couleur choisie chez le spectateur (seuil et lissage réglables) ; le flux envoyé n'est pas modifié.
- **Raccourcis globaux** : les combinaisons d'action et d'avatar qui contiennent Ctrl, Alt, Maj ou Win sont publiées au serveur local ; le lanceur Windows les enregistre avec `RegisterHotKey` et prévient la page même quand OBS est au premier plan. Les touches seules restent limitées à l'onglet actif.
- **Téléphone** : le partage d'écran n'existe pas dans les navigateurs Android (et pas dans Firefox Android). Le bouton reste visible et propose d'activer la caméra ; l'iPhone/iPad nécessite Safari à jour. Fermer l'onglet envoie une balise `/api/leave` pour un départ immédiat.
