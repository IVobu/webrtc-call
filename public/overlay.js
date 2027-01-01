const peersContainer = document.getElementById("overlay-peers");
const statusLabel = document.getElementById("overlay-status");
const peers = new Map();
const avatarAnim = window.AvatarAnim;
// V35.8 : derrière un tunnel Cloudflare, le long-polling de Socket.io (une requête HTTP toutes les quelques secondes, plus les
// relances) déclenche l'erreur 1015 (limite de débit) et la source OBS reste bloquée sur « Connexion à la salle ». Pour un
// serveur distant : WebSocket seul (une seule connexion), relances espacées.
const overlayIsRemote = Boolean(window.__overlayServer) || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
const overlaySocketOptions = overlayIsRemote ? { transports: ["websocket"], reconnectionDelay: 3000, reconnectionDelayMax: 30000, randomizationFactor: 0.5 } : {};
const socket = window.__overlayServer ? io(window.__overlayServer, overlaySocketOptions) : io(overlaySocketOptions);
let overlayConnectFailures = 0;
socket.on("connect_error", (error) => {
  overlayConnectFailures += 1;
  const label = document.getElementById("overlay-status");
  if (label) label.textContent = `Serveur injoignable (${error && error.message ? error.message : "erreur"}) — nouvel essai automatique (${overlayConnectFailures}). Si « 1015 » : trop de requêtes, patiente une minute.`;
});
socket.on("connect", () => { overlayConnectFailures = 0; });
const overlayParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
const roomCode = overlayParams.get("room");
const requestedPeerId = overlayParams.get("peer");
const isValidPeerFilter = requestedPeerId === null || /^[A-Za-z0-9_-]{1,64}$/.test(requestedPeerId);
// Session 30 : « follow » = clé OBS de la personne suivie (lien qui ne change jamais, quelle que soit la salle).
const followKey = overlayParams.get("follow") || "";
const isFollowMode = /^[a-f0-9]{16,32}$/.test(followKey);
let peerFilter = requestedPeerId === "self" ? "" : (requestedPeerId || "");
const filterIsSelf = requestedPeerId === "self";
const isValidRoomCode = isFollowMode || (typeof roomCode === "string" && /^[a-z0-9]{3,10}$/i.test(roomCode));
// K2 : « view=window » = bande d'avatars détachée (fond opaque, contour de parole),
// par opposition à la source OBS transparente.
const windowMode = overlayParams.get("view") === "window";
// outline=1 : contour de parole à la couleur du participant dans la source OBS (la fenêtre d'avatars en a toujours un).
if (overlayParams.get("outline") === "1" && document.body) document.body.classList.add("overlay-outline");
// V34.10 : disposition. Source OBS d'un seul participant (peer=...) : l'avatar remplit le cadre de la source, quelle que soit sa taille.
// Groupe : tous sur UNE ligne par défaut (les tuiles rétrécissent pour tenir) ; layout=wrap rétablit le retour à la ligne.
if (document.body && !windowMode) {
  if (requestedPeerId) document.body.classList.add("overlay-single");
  else if (overlayParams.get("layout") !== "wrap") document.body.classList.add("overlay-row");
}
if (windowMode && document.body) {
  document.body.classList.add("overlay-window-mode");
  document.title = "Avatars de la salle";
}

function isValidAvatar(value) {
  return typeof value === "string" &&
    value.length <= 3_500_000 &&
    /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

const peerData = new Map();

// Fenêtre d'avatars : on peut retirer un avatar affiché (×), tout masquer, ou tout réafficher.
const hiddenPeerIds = new Set();
let windowToolbar = null;
let restoreButton = null;

function refreshWindowToolbar() {
  if (!windowMode || !windowToolbar) return;
  const hidden = hiddenPeerIds.size;
  restoreButton.hidden = hidden === 0;
  restoreButton.textContent = `Réafficher (${hidden})`;
  windowToolbar.hidden = peers.size === 0;
}

function setPeerHidden(peerId, hidden) {
  if (hidden) hiddenPeerIds.add(peerId);
  else hiddenPeerIds.delete(peerId);
  const tile = peers.get(peerId);
  if (tile) tile.hidden = hidden;
  refreshWindowToolbar();
}

if (windowMode && document.body) {
  windowToolbar = document.createElement("div");
  windowToolbar.className = "overlay-toolbar";
  windowToolbar.hidden = true;
  const hideAll = document.createElement("button");
  hideAll.type = "button";
  hideAll.textContent = "Tout masquer";
  hideAll.title = "Masquer tous les avatars affichés dans cette fenêtre";
  hideAll.addEventListener("click", () => [...peers.keys()].forEach((id) => setPeerHidden(id, true)));
  restoreButton = document.createElement("button");
  restoreButton.type = "button";
  restoreButton.hidden = true;
  restoreButton.title = "Réafficher les avatars retirés";
  restoreButton.addEventListener("click", () => [...hiddenPeerIds].forEach((id) => setPeerHidden(id, false)));
  windowToolbar.append(hideAll, restoreButton);
  document.body.append(windowToolbar);
}

function updatePeer(peer) {
  if (!peer || typeof peer.id !== "string" || (peerFilter && peer.id !== peerFilter)) return false;
  peerData.set(peer.id, peer);
  let tile = peers.get(peer.id);
  if (!tile) {
    tile = document.createElement("article");
    tile.className = "overlay-peer";
    const image = document.createElement("img");
    image.className = "overlay-avatar";
    image.alt = "";
    const fallback = document.createElement("div");
    fallback.className = "overlay-avatar overlay-fallback";
    fallback.textContent = "Avatar";
    fallback.hidden = true;
    const name = document.createElement("div");
    name.className = "overlay-name";
    tile.append(image, fallback, name);
    if (windowMode) {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "overlay-hide";
      close.textContent = "×";
      close.title = "Retirer cet avatar de la fenêtre";
      close.setAttribute("aria-label", "Retirer cet avatar de la fenêtre");
      close.addEventListener("click", () => setPeerHidden(peer.id, true));
      tile.append(close);
      tile.hidden = hiddenPeerIds.has(peer.id);
    }
    peersContainer.appendChild(tile);
    peers.set(peer.id, tile);
    refreshWindowToolbar();
  }

  const profile = peer.avatar || {};
  const speaking = peer.speaking === true;
  tile.classList.toggle("is-speaking", speaking);
  if (typeof profile.color === "string" && /^#[0-9a-f]{6}$/i.test(profile.color)) tile.style.setProperty("--peer-color", profile.color);
  else tile.style.removeProperty("--peer-color");
  const image = tile.querySelector("img");
  const fallback = tile.querySelector(".overlay-fallback");
  const name = tile.querySelector(".overlay-name");
  const avatar = avatarAnim.pickImage(profile, {
    speaking,
    muted: peer.muted === true,
    deafened: peer.deafened === true,
  });
  name.textContent = typeof peer.name === "string" ? peer.name : "Anonyme";
  if (isValidAvatar(avatar)) {
    image.src = avatar;
    image.hidden = false;
    fallback.hidden = true;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
    fallback.hidden = false;
  }
  avatarAnim.apply([image, fallback], speaking, profile.anim, {
    animate: profile.bounce === true,
    dim: profile.dimIdle === true,
  });
  return true;
}

// Réglage « Afficher les pseudos » de la personne à qui appartient cette source.
socket.on("overlay-prefs", ({ names } = {}) => document.body.classList.toggle("overlay-no-names", names === false));

function removePeer(peerId) {
  const tile = peers.get(peerId);
  if (tile) tile.remove();
  peers.delete(peerId);
  peerData.delete(peerId);
  hiddenPeerIds.delete(peerId);
  refreshWindowToolbar();
}

// Changement de parole seul : on réutilise le profil déjà reçu.
function updateSpeaking({ id, speaking } = {}) {
  const known = peerData.get(id);
  if (!known) return false;
  return updatePeer({ ...known, speaking: speaking === true });
}

socket.on("connect", () => {
  if (!isValidRoomCode || !isValidPeerFilter) {
    statusLabel.textContent = "Lien OBS invalide : code de salle ou filtre participant incorrect.";
    return;
  }
  socket.emit("overlay-watch", isFollowMode ? { follow: followKey } : { roomCode }, (response) => {
    if (response && response.success && response.waiting) { resetPeers(); statusLabel.textContent = "En attente d'un appel…"; return; }
    if (response && response.success && filterIsSelf && response.selfId) peerFilter = response.selfId;
    if (!response || !response.success) {
      statusLabel.textContent = response && response.error
        ? response.error
        : "Impossible de rejoindre la source OBS.";
      return;
    }
    let selectedPeerFound = false;
    response.peers.forEach((peer) => {
      if (updatePeer(peer)) selectedPeerFound = true;
    });
    if (Array.isArray(response.order)) response.order.forEach((id, index) => { const tile = peers.get(id); if (tile) tile.style.order = String(index); });
    // Après une reconnexion, retire les participants partis pendant la coupure.
    const present = new Set(response.peers.map((peer) => peer && peer.id));
    [...peers.keys()].forEach((id) => {
      if (!present.has(id)) removePeer(id);
    });
    if (selectedPeerFound || !peerFilter) statusLabel.remove();
    else statusLabel.textContent = "En attente du participant sélectionné…";
  });
});

function resetPeers() {
  peers.clear();
  peerData.clear();
  peersContainer.replaceChildren();
  if (!statusLabel.isConnected) peersContainer.before(statusLabel);
}
// Lien stable : la personne suivie vient d'entrer dans un appel (ou en est sortie).
socket.on("overlay-sync", ({ peers: list, selfId, order } = {}) => {
  resetPeers();
  if (filterIsSelf && selfId) peerFilter = selfId;
  let found = false;
  (Array.isArray(list) ? list : []).forEach((peer) => { if (updatePeer(peer)) found = true; });
  if (Array.isArray(order)) order.forEach((id, index) => { const tile = peers.get(id); if (tile) tile.style.order = String(index); });
  if (found || !peerFilter) statusLabel.remove();
});
socket.on("overlay-waiting", () => { resetPeers(); statusLabel.textContent = "En attente d'un appel…"; });
// Même ordre des avatars que dans l'appel (ordre d'arrivée décidé par le serveur).
socket.on("overlay-order", ({ order } = {}) => {
  if (!Array.isArray(order)) return;
  order.forEach((id, index) => { const tile = peers.get(id); if (tile) tile.style.order = String(index); });
  peersContainer.dataset.ordered = "1";
});
socket.on("overlay-peer", (peer) => {
  if (updatePeer(peer)) statusLabel.remove();
});
socket.on("overlay-speaking", (state) => updateSpeaking(state));
socket.on("overlay-audio", ({ id, muted, deafened } = {}) => {
  const known = peerData.get(id);
  if (known) updatePeer({ ...known, muted: muted === true, deafened: deafened === true });
});
socket.on("overlay-peer-left", ({ id }) => removePeer(id));
socket.on("overlay-ended", () => {
  if (isFollowMode) { resetPeers(); statusLabel.textContent = "En attente d'un appel…"; return; }
  peers.clear();
  peerData.clear();
  peersContainer.replaceChildren();
  statusLabel.textContent = "L'appel est terminé.";
  peersContainer.appendChild(statusLabel);
});


// Session 30 : déposer une image sur cette page (ouverte dans un navigateur, pas dans OBS) l'importe comme avatar OBS.
// La page /obs-import.html fait la même chose avec « repos » et « parle ».
if (isFollowMode && window.ObsAvatarDrop) {
  const dropApi = window.ObsAvatarDrop;
  const accepts = (event) => dropApi.hasPayload(event.dataTransfer) || dropApi.hasFiles(event.dataTransfer);
  document.addEventListener("dragover", (event) => { if (accepts(event)) event.preventDefault(); });
  document.addEventListener("drop", async (event) => {
    if (!accepts(event)) return;
    event.preventDefault();
    try {
      const result = await dropApi.collect(event.dataTransfer);
      await dropApi.send(window.__overlayServer || "", followKey, { idle: result.idle, talking: result.talking });
    } catch (error) { window.alert(error && error.message ? error.message : "Import impossible."); }
  });
}
