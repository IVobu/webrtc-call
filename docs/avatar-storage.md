# Avatars — stockage, résolution et proxy d'appel

> Recherche mise à jour le 21 octobre 2026 après la précision sur Fugi : **aucune limite de taille de fichier, seulement une résolution maximale de 1000 × 1000**.
> Aucun code applicatif n'est modifié par ce document.
> Décision à valider avant d'implémenter F1 dans `docs/backlog-ui.md`.

## 1. Ce que fait Fugi

Reactive by FugiTech est un service **hébergé** : l'utilisateur se connecte avec Discord, importe ses images (au repos / en train de parler), et Fugi stocke les fichiers puis les sert à OBS via une URL. La voix Discord ne transporte jamais les images.

Fugi ne fixe donc **aucune limite de taille de fichier** : il accepte le fichier, le traite côté serveur et le ramène à **1000 × 1000 maximum**. C'est plus logique qu'un plafond en octets, car la contrainte utile est la résolution d'affichage, pas la taille du fichier source.

Pour notre application, cela change la cible :

- **pas de limite applicative de taille** ;
- **résolution maximale : 1000 × 1000** ;
- le fichier source est conservé localement (ou dans le cloud si on veut le synchroniser) ;
- un **proxy compressé** est envoyé aux pairs pour l'appel.

## 2. Limites de l'application actuelle

- `localStorage` : environ 5 Mo par origine.
- Les avatars sont convertis en data URL, avec environ 33 % de surcoût.
- Socket.io : 1 Mo par message par défaut ; les avatars passent par la signalisation.
- `MAX_AVATAR_FILE_BYTES = 250 Ko` et `isValidAvatarDataUrl` limitent déjà la taille.
- Une data URL de 2 Go ferait plus de 2,6 Go de chaîne en mémoire et ferait probablement planter l'onglet.

Conclusion : le problème n'est pas d'autoriser 2 Go dans le formulaire, mais de **ne jamais faire transiter le fichier source dans la signalisation**. Il faut changer le stockage et séparer l'original du proxy.

## 3. Principe : original vs proxy

```text
Fichier source (taille libre, résolution ≤ 1000×1000)
    |
    v
OPFS local (streaming, pas de lecture en RAM)
    |
    +--> Proxy compressé (1000×1000 max, < 1 Mo) --> avatar-profile --> pairs
    |
    +--> (optionnel) Stockage objet R2/Supabase --> URL signée --> synchronisation / téléchargement
```

- **L'original** n'est jamais converti en data URL et ne transite jamais par Socket.io.
- **Le proxy** est ce que les participants voient et ce qui est envoyé dans l'appel.
- **Le cloud** est optionnel : il sert à partager l'original, synchroniser les presets ou changer d'appareil.
- **Les presets** stockent les métadonnées + les références vers les originaux/proxys.

## 4. Options comparées

| Option | Stockage | Fichier source | Résolution | Pairs | Complexité | Verdict |
|---|---|---|---|---|---|---|
| A. OPFS local + proxy | Navigateur | Taille libre, quota navigateur | 1000×1000 max | Reçoivent le proxy | L | **Phase 1 recommandée** |
| B. Cloud objet + CDN | R2 / Supabase / B2 / MinIO | Taille libre, quota utilisateur | 1000×1000 max | URL signée ou proxy | L/XL | **Phase 2 pour le partage** |
| C. P2P chunked | Navigateurs | Taille libre | 1000×1000 max | Tous doivent être en ligne | XL | Option « télécharger l'original » |
| D. Hybride local + cloud | OPFS + objet | Taille libre | 1000×1000 max | Proxy par défaut | XL | **Cible long terme** |
| E. Intégration Fugi | Compte Fugi | Géré par Fugi | 1000×1000 | Dépend de Fugi | — | Rejeté : pas notre stockage |

## 5. Pipeline d'import

1. Sélection ou glisser-déposer d'un fichier (PNG, JPEG, WebP, GIF, APNG, éventuellement WebM).
2. Validation :
   - **pas de plafond applicatif de taille** ; on vérifie seulement l'espace disponible ;
   - magic bytes réels, pas seulement le MIME déclaré ;
   - SVG refusé (risque XSS) ;
   - dimensions maximales **1000 × 1000** pour l'avatar utilisable ; si l'image est plus grande, elle est redimensionnée ;
   - protection contre les bombes de décompression (pixels/durée) avant décodage complet.
3. Écriture de l'original dans OPFS en streaming :
   ```js
   const handle = await avatarsDir.getFileHandle(id, { create: true });
   const writable = await handle.createWritable();
   await file.stream().pipeTo(writable);
   ```
   Ne jamais utiliser `FileReader.readAsDataURL()` sur un fichier de plusieurs Go.
4. Métadonnées dans IndexedDB : id, nom, MIME, taille, dimensions, durée, date, chemin OPFS, chemin du proxy.
5. Génération du proxy :
   - **image statique** : redimensionner à 1000 × 1000 maximum (512 px suffit pour la tuile), dessiner dans un canvas, `convertToBlob({ type: "image/webp", quality: 0.82 })` ; réduire la qualité/taille jusqu'à obtenir < 1 Mo ;
   - **GIF/APNG animé** : conserver tel quel si < 1 Mo ; sinon extraire la première frame ou convertir en WebM/VP9 avec alpha via un worker ffmpeg ;
   - **vidéo/WebM** : limiter la durée du proxy (par exemple 10–15 s) et la résolution, puis générer un proxy WebM/VP9 alpha.
6. Vérification du quota :
   - `navigator.storage.estimate()` avant l'import ;
   - `navigator.storage.persist()` pour demander un stockage persistant ;
   - message explicite si l'espace est insuffisant.
7. Envoi du proxy aux pairs via `avatar-profile` (data URL < 1 Mo ou URL CDN en phase cloud).
8. Nettoyage : révoquer les object URLs, supprimer les originaux orphelins, limiter le nombre de presets.

### Cas particulier des très gros fichiers

Un fichier de plusieurs Go avec une résolution 1000 × 1000 est probablement un PNG/APNG/GIF peu ou pas compressé. Le traiter en streaming évite de le charger en RAM. En revanche :

- un décodeur d'image peut refuser un fichier dont les dimensions internes sont énormes ;
- il faut lire les en-têtes et refuser ou convertir avant de décoder ;
- pour les cas extrêmes, un worker serveur (`sharp`/`libvips` pour les images, `ffmpeg` pour les animations) est plus robuste.

Comme la résolution finale est plafonnée à 1000 × 1000, un fichier de 2 Go n'apporte aucun détail supplémentaire à l'affichage. Il n'a de sens que comme source de très haute qualité ou comme fichier à archiver.

## 6. Stockage local : OPFS ou IndexedDB ?

| Critère | OPFS | IndexedDB |
|---|---|---|
| Gros fichiers | Excellent, streaming | Possible mais plus lourd |
| Écriture en place | Oui (sync access handles en worker) | Non |
| Quota | Quota de l'origine | Quota de l'origine |
| Support | Chrome/Edge, Firefox et Safari récents | Très large |
| Recommandation | **Originaux** | **Métadonnées et petits proxys** |

OPFS est le bon endroit pour un original volumineux. IndexedDB reste utile pour les métadonnées, les presets et les proxys. Prévoir un fallback IndexedDB si OPFS n'est pas disponible, avec un avertissement sur la taille maximale.

## 7. Phase cloud : upload direct vers l'objet

Le serveur Node ne doit **jamais** recevoir le fichier source. Il signe et coordonne :

1. Le client demande une session d'upload à `POST /api/avatars/uploads`.
2. Le serveur vérifie l'utilisateur, la salle et le quota, puis crée un upload multipart (S3/R2) ou une session TUS (Supabase).
3. Le client upload directement les parties vers le stockage objet avec les URLs présignées.
4. Le serveur finalise l'upload et enregistre les métadonnées.
5. Les pairs reçoivent une URL signée courte ou le proxy via CDN.

### Limites utiles

- **Cloudflare R2** : objet jusqu'à 5 Tio, upload multipart jusqu'à 4,995 Tio, 10 000 parties maximum.
- **Supabase Storage** : upload resumable TUS, parties de 6 Mo, URL d'upload valable jusqu'à 24 h.
- **S3/MinIO** : multipart classique, 10 000 parties maximum.

### Sécurité et coûts

- Bucket privé, URLs signées de courte durée, contrôle d'appartenance à la salle.
- Whitelist MIME + vérification des magic bytes ; analyse antivirus pour les fichiers cloud.
- Quota par utilisateur (stockage total), pas de quota par fichier ; nettoyage des fichiers orphelins.
- Exemple indicatif : 100 utilisateurs × 2 Go = 200 Go. Chez R2, le stockage est de l'ordre de quelques dollars par mois et l'egress est gratuit ; vérifier les tarifs au moment de l'implémentation.
- Alternative auto-hébergée : MinIO sur la machine, mais il faut du disque, des sauvegardes et une exposition HTTPS correcte.

## 8. Option P2P chunked (pour l'original)

Si l'original doit circuler sans cloud :

- `RTCDataChannel` en mode fiable ordonné ;
- parties de 16 à 64 Ko, `bufferedAmountLowThreshold` pour la backpressure ;
- hash par partie ou hash global streaming ;
- reprise via IndexedDB ;
- 2 Go à 10 Mbps ≈ 27 min ; à 50 Mbps ≈ 5,5 min ;
- tous les pairs doivent rester en ligne ; un arrivant tardif doit tout retélécharger.

Ce n'est pas adapté à l'avatar live. C'est éventuellement un bouton « télécharger l'original » pour les utilisateurs qui y tiennent.

## 9. Avatars animés

Un GIF de plusieurs Go est un mauvais format pour le temps réel : décodage mémoire énorme, pas d'accélération matérielle, alpha coûteux. La recommandation :

- accepter le GIF comme source ;
- générer un proxy court (1000 × 1000 max, quelques secondes) en WebM/VP9 alpha ou WebP animé ;
- si la conversion n'est pas possible, afficher la première frame et proposer de convertir le fichier ;
- ne jamais envoyer le GIF original aux pairs.

## 10. Plan par phases

### Phase 1 — Local, résolution 1000×1000 + proxy (L)

- OPFS pour les originaux, IndexedDB pour les métadonnées.
- Import sans plafond applicatif de taille, streaming, validation, quota, migration.
- Redimensionnement à 1000 × 1000 max.
- Proxy compressé < 1 Mo envoyé aux pairs.
- Presets locaux (créer, appliquer, renommer, supprimer).
- Aucun changement serveur.

### Phase 2 — Cloud optionnel (XL)

- Upload direct R2/Supabase, URLs signées, CDN.
- Quotas par utilisateur, nettoyage, partage cross-device.
- L'original n'est téléchargé que sur action explicite.

### Phase 3 — P2P original (XL, optionnel)

- Transfert chunked pour les utilisateurs qui refusent le cloud.
- Bouton « télécharger l'original », pas de transfert automatique.

### Phase 4 — Transcodage serveur (optionnel)

- Worker `sharp`/`ffmpeg` pour les images énormes et les GIF/animations.
- À envisager seulement si les navigateurs échouent sur les fichiers réels.

## 11. Recommandation

- **Phase 1** : accepter n'importe quelle taille de fichier, plafonner la résolution à 1000 × 1000, générer un proxy et le transmettre. C'est le comportement Fugi, adapté à notre appel P2P.
- **Phase 2** : ajouter le cloud seulement si les presets doivent suivre d'un appareil à l'autre ou si les pairs doivent récupérer l'original.
- Ne pas envoyer le fichier source dans Socket.io ni dans le flux WebRTC.
- Le quota cloud, s'il est ajouté, doit être un **quota de stockage par utilisateur** (par exemple 2 Go, 10 Go ou 50 Go), pas une limite par fichier.

## 12. Questions à trancher

1. Le proxy envoyé aux pairs doit-il être en **1000 × 1000** ou en **512 × 512** (plus léger) ?
2. Les pairs doivent-ils pouvoir télécharger l'original, ou seulement voir le proxy ?
3. Le cloud est-il acceptable (coût, confidentialité) ou faut-il rester 100 % local/auto-hébergé ?
4. Quels formats faut-il supporter : PNG/JPEG/WebP/GIF/APNG/WebM ?
5. Faut-il synchroniser les presets entre appareils ?
6. Quelle durée maximale pour un avatar animé (GIF/WebM) ?

## 13. Sources

- Reactive by FugiTech : https://reactive.fugi.tech/
- MDN — Origin private file system : https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system
- MDN — `StorageManager.estimate()` : https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate
- Cloudflare R2 — Limits : https://developers.cloudflare.com/r2/platform/limits/
- Supabase Storage — Resumable Uploads : https://supabase.com/docs/guides/storage/uploads/resumable-uploads
- TUS resumable upload protocol : https://tus.io/


## 9. Avatars animés : compression qui garde l'animation (lot A8)

- **Aucune limite de taille de fichier source.** Le fichier est lu en mémoire (`arrayBuffer`) ; au-delà de ce que le navigateur peut allouer (souvent ~2 Go), un message demande de le réduire d'abord.
- **GIF ≤ ~1 Mo et ≤ 1000 px** : envoyé tel quel (pixels et transparence intacts). **WebP animé** léger : idem.
- **Plus lourd** : `AvatarAnimCompress.compressAnimated` décode les images (GIF : décodeur LZW en JavaScript ; WebP : chaque image est ré-emballée en WebP statique puis décodée par le navigateur, avec fusion alpha et effacement), les redimensionne (≤ 1000 px, plafond mémoire 256 Mo), puis réessaie avec moins de couleurs, en fusionnant des images (durées additionnées) ou en réduisant la résolution, jusqu'à passer sous le budget (~1 Mo, soit moins de 1,4 M caractères en data URL).
- **Sortie** : GIF pour un GIF (palette par coupe médiane, 1 bit de transparence, écriture différentielle) ; WebP animé pour un WebP si le navigateur sait écrire du WebP (Chrome, Edge, Firefox), sinon GIF.
- **Plancher** : 48 px de côté et 4 images ; sous ce seuil l'import échoue avec un message clair (cas pratiquement impossible).
- Le détourage de fond (A4) est ignoré sur une animation : il passe par un canevas et ne garderait qu'une image.
- L'original reste conservé tel quel dans OPFS.
