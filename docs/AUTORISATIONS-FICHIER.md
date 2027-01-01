# Autorisations du fichier de profil : la méthode qui marche

**Validé par Nobu le 28 décembre 2026 (V35.30) : « les autorisations passent enfin bien ».**
Lire ce document AVANT de toucher à `public/profile-sync.js`. Ne pas « améliorer » ce parcours sans demande explicite.

## Le parcours

1. « Retrouver mon fichier » (`linkExisting`) ouvre la fenêtre **Ouvrir** normale (`showOpenFilePicker`, dossier Documents). Cela donne la lecture.
2. Juste après (`adoptHandle`), `queryPermission`, puis `requestPermission({ mode: "readwrite" })` si la réponse est `prompt` : la demande de modification **du navigateur** s'enchaîne.
3. La référence du fichier est gardée dans IndexedDB (`saveHandle`).
4. Si l'écriture n'est pas encore accordée, le profil est **quand même chargé** (`syncFromFile({ readOnly: true })`), puis `armGesture` redemande au prochain clic ou à la prochaine touche (`askAllPermissions`). Aucune fenêtre du site.
5. Seulement si le navigateur répond `denied`, le bandeau propose les boutons de secours.

## Les règles à ne pas casser

- Pas de fenêtre ou de popup du site pour demander l'écriture : seulement les demandes du navigateur.
- Charger le profil ne dépend jamais du droit d'écriture.
- Ne jamais lancer `storage.persist()` en même temps que la demande d'écriture : la demande pouvait revenir `denied` à tort.
- « Retrouver » n'utilise pas la fenêtre « Enregistrer sous » (déroutante). Elle reste réservée à « Créer mon fichier » et « Choisir en écriture ».
- L'autorisation est liée à l'adresse du site : un lien Cloudflare temporaire oblige à relier le fichier à chaque nouveau lien.

## Ce qui a échoué avant (ne pas y revenir)

| Version | Essai | Problème |
|---|---|---|
| V35.3 | Copie du profil sur le serveur, par pseudo | Abandonnée en V35.4 à la demande de Nobu |
| V35.5 | Écriture demandée par un bouton séparé | Un clic de plus, et le navigateur ne redemandait pas toujours |
| V35.7 | « Retrouver » par la fenêtre « Enregistrer sous » | Déroutant, retiré en V35.9 |
| V35.7 | `persist()` et écriture demandés ensemble | Faux refus |
| V35.22 à V35.26 | Fenêtres « Autoriser l'édition » du site | Supprimées : la demande du navigateur suffit |

Les anciens documents parlent d'une copie écrite par le serveur local (`/api/local-profile`, V35.14) : **elle n'existe plus dans le code actuel**. Le fichier choisi par la personne est la seule sauvegarde.

## Vérifier après une modification

`npm test` (suite `tests/v35-31.test.js`), puis à la main dans le navigateur utilisé : retrouver le fichier, accepter les deux demandes, changer un réglage, vérifier « Sauvegardé » dans Réglages > Sauvegarde. Le test automatique lit le code : il ne remplace pas cet essai.
