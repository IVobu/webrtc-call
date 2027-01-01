# Essais dans un vrai navigateur (facultatifs, hors `npm test`)

Python + Playwright + un Chrome/Chromium. `base.py` sert automatiquement `public/` du projet ; si Playwright ne trouve pas son navigateur, définir `CHROME_PATH` (chemin de l'exécutable Chrome/Edge). Les pages sont servies par un mini serveur
statique et `io()` est remplacé par un faux socket : aucun `node_modules` ni réseau nécessaire.
Lancer : `cd tests/browser && python3 chat-edit-emote.py` (chaque script affiche ses constats ; `ERRS: []` = aucune erreur JS).
Non couverts : vrai WebRTC à plusieurs, Document Picture-in-Picture (geste utilisateur requis), vrai serveur Express/Socket.io.
