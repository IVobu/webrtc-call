# Reprise après V35.16 — liste de Nobu

## Fait (tests Node seulement, rien d'essayé en navigateur)
- Confirmation avant fermeture de l'onglet en salle.
- Raccrocher quand le rail gauche est replié.
- Porte de bruit : fermeture après 0,8 s + seuil de maintien. Reste : vrai fondu (GainNode sur la piste envoyée).
- Retrait de l'import d'avatar OBS de l'interface (`obs-import.html`, `obs-drop.js` et l'API serveur restent, à supprimer si confirmé ; tests navigateur obs-* et settings-groups.py à adapter).

## À faire (bugs d'abord)
1. Profil chargé puis entrée immédiate : mauvaise couleur / nom « anonyme ». Attendre l'application du profil avant `join`.
2. Profil : les deux demandes d'écriture du fichier au moment de retrouver le profil, pas de bouton « autoriser » en plus.
3. Erreur TURN 700 (701 = serveur injoignable ; 700-799 = erreurs ICE côté navigateur) : demander le message exact + `turn-test.html`.
4. Firefox : reproduire. Caméra sur téléphone : reproduire (HTTPS, permissions) ; appli = PWA d'abord.
5. Créer/rejoindre : les 4 images mal alignées (« sourd »), bords blancs, « Choisir un fichier » coupé.
6. Sans profil : micro par défaut = celui qui détecte du son.
7. Fond vert : si désactivé dans le lanceur, absent de toutes les salles.
8. Chat par défaut dans le rail droit ; barre de recherche en haut.
9. Partages/streams en fenêtre détachable, comme le chat.
10. Filtres micro : RNNoise (claviers, bouche), compresseur, expandeur.
11. Whiteboard collaboratif avec Ctrl+V d'images/GIF et dessin.
12. Mises à jour pour les gens qui ont le zip : dépôt Git avec releases ; le lanceur vérifie la version, télécharge et remplace le code sans toucher `data/` ni les `*.json` de config. Vérifier que le zip partagé ne contient aucun secret (`turn.json`, `giphy.json`, `tunnel*.json`, logs, `data/`).

## Session du 28/12/2026
- Chat : colonne droite par défaut (`CHAT_PREFS_DEFAULTS.chatSide` dans client.js). Les réglages déjà enregistrés sont conservés. Non essayé en navigateur.
- `wabrtx.txt` (racine) = liste à jour. Prochaine étape : bug profil puis entrée immédiate (`joinRoom` dans client.js, profile-sync.js). Le point 8 ne garde que la barre de recherche.
- 4 images d'accueil réalignées (home-states.js, style.css) ; joinRoom attend l'application du profil (profileApplying). Non essayé en navigateur ; vérifier aussi le chargement de profil encore en lecture au moment du clic, et la couleur.
- V35.17 : profil chargé en salle appliqué à chaud (fin de client.js). À essayer en navigateur.
- V35.18 : couleur en salle + share-float.js (fenêtres dans la page). Non essayé en navigateur.
- V35.19 : mic-filters.js, SCENE_MODE (lanceur -> /api/version), recherche GIF en haut. Non essayé en navigateur ni sous Windows.
- V35.20 : whiteboard, RNNoise, micro auto, permission d'écriture, liens lanceur, update.js (nécessite update.json). Rien essayé en navigateur/Windows. Reste : caméra téléphone, Firefox, TURN 700, déplacement des images du tableau, npm install après mise à jour si les dépendances changent.
- V35.21 : tableau (images déplaçables, opacité, calage). Non essayé en navigateur. Piste anti-bruit : DeepFilterNet3 (WASM) à la place de RNNoise.
