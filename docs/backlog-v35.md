# Suivi à jour au 29 décembre 2026 (V35.42)
**Cette section remplace les « à faire » plus bas, gardés comme historique.**

**Développé** : anti-bruit RNNoise, voix plus nette, compresseur, expandeur, porte de bruit en fondu (V35.42), volume du micro 0–200 % (V35.42), réglages rangés (validé), appli installable (manifeste), messages d'erreur TURN, scène complète avec barre compacte (V35.42), mise à jour depuis une release GitHub.

**Clos** : erreur TURN 700 (disparue), écriture dans le chat (ça semble bon).

**Développé, à vérifier en vrai** : détection de jeu (V35.40, Windows), écho du partage (V35.41), porte douce et volume à deux.

**TODO (notés le 29 décembre, à concevoir avant de coder)** :
- ~~Tableau et changement de taille~~ : fait en V35.44 (fond fixe, fenêtre, mode ajusté, clic molette), à vérifier à plusieurs.
- Mode scène : un cadre délimitant la partie visible, avec une zone hors champ autour pour préparer des accessoires puis les faire entrer.

**TODO** : indiquer le dépôt GitHub dans `update.json` pour la mise à jour automatique (le propriétaire le donnera le moment venu).

# Backlog V35 — demandes du 14 novembre 2026 (non faites en V34.8)

Livré en V34.8 : indicateur de chargement du profil, focus du chat sans défilement, bouton « Raccourcis » visible dans la salle.
Livré en V34.9 : réglages rangés (Affichage en 3 groupes, réglages du chat regroupés, cases d'affichage sorties de « Salle »), pseudo déplacé dans « Participants », bouton PiP dans les actions de salle, retour du chat à sa place d'origine, coupure du son des partages dans les actions de salle.
Livré en V34.10 : « Affichage » resserré (chat, PiP, volume du partage et OBS ont leur panneau), avatar glissé vers OBS à sa taille d'origine, groupe OBS sur une seule ligne (réglable), chat à droite qui défile et garde la saisie visible (cause trouvée : conteneur `::details-content` de Chrome/Edge).
Livré en V35.0 : journal du chat exportable, profil serveur supprimé, partage Firefox et message téléphone, départ `sendBeacon`, glisser d'une tuile d'avatar vers OBS (source navigateur), fond vert de scène et retrait du fond vert par partage, raccourcis globaux Windows.
Tout le reste ci-dessous est **à faire**, dans cet ordre conseillé.

## 1. À clarifier avant de coder (je n'ai pas pu reproduire sans toi)
- ~~**Chat à droite qui descend / impossible d'écrire**~~ → corrigé en V34.10 (reproduit dans Chromium : le panneau de chat grandissait avec les messages). Ancien constat : le défilement automatique du journal est correct (il ne colle en bas que si on est déjà en bas). Il me faut : le navigateur, si le chat est « à droite » ou « flottant », et si le problème arrive avec de grosses images ou des emotes. Piste testée en V34.8 : le champ de saisie ne fait plus défiler le panneau quand il prend le focus.
- **« Des fois je n'arrive pas à écrire dans le chat »** : les raccourcis clavier ne volent pas la frappe dans un champ texte (vérifié). Autres pistes : le champ est désactivé hors salle, ou un autre élément prend le focus. Il faut le moment exact où ça arrive (après un envoi ? après un clic sur une emote ? pendant un partage ?).
- **Glisser-déposer des avatars « sans l'option »** : je ne sais pas de quelle option il s'agit. Aujourd'hui, glisser un avatar sur un autre crée un dossier (`avatar-presets.js`, `dropOnPreset`). Veux-tu : (a) glisser des fichiers image depuis l'Explorateur directement dans la liste d'avatars pour les ajouter, ou (b) glisser un avatar pour le réordonner sans créer de dossier ? Capture d'écran de l'option buggée utile.

## 2. Réorganiser les paramètres de façon cohérente
Travail d'interface étendu (`index.html`, `style.css`, `client.js`). Proposition de regroupement : **Moi** (pseudo, profil, couleur), **Audio** (micro, sons, notifications), **Avatars** (presets, dossiers, animation, raccourcis), **Chat** (apparence, emotes, GIF), **Partage** (écran, caméra, scène), **Salle** (hôte : verrou, expulsion, sons communs, lien OBS), **Avancé**. À valider sur maquette avant de déplacer quoi que ce soit.

## 3. Sons d'arrivée / notification imposés par l'hôte — LIVRÉ en V34.11 (par Socket.io et en mémoire, voir ETAT-ET-SUITE ; la spec ci-dessous prévoyait HTTP + `data/sounds/`)
- Serveur : `POST /api/sounds/<arrivee|depart|notification>` réservé au créateur de la salle (même protections que `/api/profile` : en-tête `X-WRTC`, limites de taille et de nombre), fichiers dans `data/sounds/`, diffusion d'un évènement Socket.io « sons mis à jour » à toute la salle.
- Client : au lieu des sons intégrés, jouer `/sounds/<nom>` s'il existe (cache invalidé par un numéro de version). Bouton « Remettre le son d'origine ».
- Limites à décider : formats (mp3, ogg, wav), durée maximale (par ex. 5 s), poids maximal (par ex. 1 Mo).

## 4. Mode scène (grosse fonctionnalité, à découper)
Demande : l'hôte active un mode scène ; une scène (canevas) de taille double de l'actuelle ; fond définissable (couleur, image, dessin) ; incrustation chromatique (retirer un fond vert d'un partage) ; sources « OBS » ajoutées par simple lien ; tout le monde peut interagir avec les sources et partages de tout le monde.
Découpage proposé (chaque étape = une version) :
1. **Scène de base** : canevas 2× la taille actuelle, activé par l'hôte (évènement Socket.io), position / taille / ordre des tuiles partagés entre tous (état de scène côté serveur). Existe déjà en partie : tuiles de partage déplaçables (`share-tile`).
   - **Étape 1 faite en V35.32** (`public/scene.js`, évènement `scene` dans `server.js`). **V35.34** : fond partagé (couleur ou image) et verrou de l’hôte. Reste : fond dessiné, incrustation pour tous, source par lien.
2. **Fond de scène** : **fait en V35.0** pour une couleur verte configurable (fond de scène + mode scène masquant l'interface) ; image importée et dessin simple restent à faire.
3. **Incrustation chromatique** : **fait en V35.0** côté spectateur (canvas 2D, seuil et lissage réglables, bouton par partage ; le flux envoyé n'est pas modifié). L'option « pour tous » décidée par le propriétaire reste à faire.
4. **Source par lien** (type source navigateur d'OBS) : une `iframe` d'une page web sur le canevas. Limites : beaucoup de sites interdisent l'intégration (`X-Frame-Options`), et un lien arbitraire est un risque de sécurité (liste blanche ou confirmation de l'hôte).
5. **Interaction partagée** : déplacer, redimensionner, masquer, régler l'incrustation d'une source par n'importe qui, avec verrou de l'hôte.

**V35.38** : incrustation pour tous et source par lien faites. Reste à faire ensuite : détection de jeu et de launcher (§5, demandée le 28 décembre 2026).

## 5. Détection de jeu et de launcher (règles génériques, pas une exception par jeu)

**V35.40** : détection automatique dans `launcher/Launcher.ps1` (dossiers de jeux ou launcher parent), bouton « Partager le jeu » pour le seul PC du lanceur. Non essayé sous Windows. Les règles modifiables décrites ci-dessous ne sont pas faites.
Besoin reformulé en V34.9 : pas de cas particulier par jeu ; une **règle générale « launcher → application »** : quand un launcher lance une application, on connaît les deux et le partage change en conséquence.

- **Données** : liste de règles modifiable par chaque personne, par ex. `{ "launcher": "RiotClientServices.exe", "app": "League of Legends.exe", "nom": "League of Legends", "action": "proposer-partage" }`, stockée dans `game-rules.json` (modifiable dans le lanceur > Options avancées, ou dans les réglages de la page).
- **Détection** : un navigateur ne voit pas les processus. Le lanceur (`launcher/Launcher.ps1`) surveille les processus, applique les règles et prévient le serveur local (`/api/game-state`), qui prévient la page (Socket.io).
- **Réaction** : le navigateur interdit de choisir tout seul la fenêtre à capturer ; la page propose donc « League of Legends détecté : [Partager cette fenêtre] » (un clic), et peut changer le statut visible par les autres (« en jeu »). Quand l'application se ferme, la page revient au partage précédent ou le coupe.
- **À décider** : actions possibles (proposer le partage, changer d'avatar, couper le micro, statut), et si la règle est personnelle ou partagée par la salle.

