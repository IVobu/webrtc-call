// V36.38 : « watch together » YouTube (vidéos et playlists), en appel normal comme en scène partagée.
(function () {
  "use strict";
  const stage = document.getElementById("share-stage");
  if (!stage) return;
  const make = (tag, props = {}, parent) => { const node = Object.assign(document.createElement(tag), props); parent?.appendChild(node); return node; };
  const button = (text, parent, action, title = text) => {
    const node = make("button", { type: "button", textContent: text, title }, parent);
    node.addEventListener("click", action);
    return node;
  };
  const opener = make("button", { type: "button", className: "share-board-btn watch-btn", title: "Regarder YouTube ensemble", hidden: true,
    innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"></rect><path d="M10 9l5 3-5 3z"></path></svg>' }, stage);
  opener.setAttribute("aria-label", opener.title);
  const panel = make("section", { className: "watch-panel", hidden: true }, document.body);
  panel.setAttribute("aria-label", "YouTube ensemble");
  const head = make("div", { className: "watch-row watch-head" }, panel);
  make("strong", { textContent: "YouTube ensemble" }, head);
  button("✕", head, () => close(), "Fermer chez moi");
  const linkRow = make("div", { className: "watch-row" }, panel);
  const link = make("input", { type: "url", placeholder: "Lien d'une vidéo ou d'une playlist" }, linkRow);
  link.setAttribute("aria-label", link.placeholder);
  button("Lire", linkRow, () => start(link.value));
  button("Ajouter à la liste", linkRow, () => {
    const video = link.value.match(/(?:youtu\.be\/|[?&]v=|shorts\/|live\/|embed\/)([\w-]{11})/)?.[1];
    if (!video) { status.textContent = "Colle le lien d'une vidéo. Pour une playlist : « Lire », puis « Copier la playlist »."; return; }
    socket.emit("watch", { t: "add", videos: [video] });
    link.value = "";
  });
  const screen = make("div", { className: "watch-screen" }, panel);
  const tools = make("div", { className: "watch-row" }, panel);
  button("⏮", tools, () => player?.previousVideo(), "Vidéo précédente");
  button("⏭", tools, () => player?.nextVideo(), "Vidéo suivante");
  button("Garder", tools, () => keep(), "Ajouter à mes favoris");
  const saved = make("select", {}, tools);
  saved.setAttribute("aria-label", "Mes favoris");
  button("Arrêter pour tous", tools, () => { socket.emit("watch", { t: "stop" }); reset(); });
  button("Copier la playlist", tools, () => {
    const videos = ready && current?.list ? player.getPlaylist() : null;
    if (!videos?.length) { status.textContent = "Lance d'abord une playlist."; return; }
    socket.emit("watch", { t: "add", videos: videos.slice(0, 50) });
  }, "Copier ses vidéos dans la liste de lecture");
  const queueList = make("ol", { className: "watch-queue" }, panel);
  let queue = [], dragged = 0;
  function drawQueue() {
    queueList.replaceChildren();
    queue.forEach((item, i) => {
      const line = make("li", { draggable: true }, queueList);
      if (item.uid === current?.uid) line.setAttribute("aria-current", "true");
      button(item.title, line, () => socket.emit("watch", { t: "play", uid: item.uid }), "Lire pour tous");
      const move = (to) => socket.emit("watch", { t: "move", uid: item.uid, to });
      button("↑", line, () => move(i - 1), "Monter").disabled = i === 0;
      button("↓", line, () => move(i + 1), "Descendre").disabled = i === queue.length - 1;
      button("✕", line, () => socket.emit("watch", { t: "remove", uid: item.uid }), "Retirer");
      line.addEventListener("dragstart", () => { dragged = item.uid; });
      line.addEventListener("dragover", (event) => event.preventDefault());
      line.addEventListener("drop", (event) => { event.preventDefault(); socket.emit("watch", { t: "move", uid: dragged, to: i }); });
    });
  }
  socket.on("watch-queue", (items) => { queue = Array.isArray(items) ? items : []; drawQueue(); });
  const status = make("p", {}, panel);
  status.setAttribute("role", "status");

  let player = null, ready = false, current = null, loaded = "", pending = false, quiet = 0, room = "", dismissed = "";
  const key = (s) => (s ? s.list || s.video : "");
  const expected = () => current.time + (current.playing ? (Date.now() - current.received) / 1000 : 0);

  let favorites = [];
  try { favorites = JSON.parse(localStorage.getItem("watch-saved")) || []; } catch { favorites = []; }
  function drawFavorites() {
    saved.replaceChildren();
    make("option", { value: "", textContent: "Mes favoris" }, saved);
    favorites.forEach((f) => make("option", { value: f.link, textContent: f.name }, saved));
  }
  saved.addEventListener("change", () => { if (saved.value) start(saved.value); saved.value = ""; });
  function keep() {
    if (!current) return;
    const url = current.list ? "https://www.youtube.com/playlist?list=" + current.list : "https://youtu.be/" + current.video;
    const name = (current.list ? "Playlist : " : "") + (player?.getVideoData?.().title || key(current)).slice(0, 50);
    favorites = [{ name, link: url }, ...favorites.filter((f) => f.link !== url)].slice(0, 30);
    try { localStorage.setItem("watch-saved", JSON.stringify(favorites)); status.textContent = "Ajouté à tes favoris."; } catch { status.textContent = "Ce navigateur refuse d'enregistrer."; }
    drawFavorites();
  }

  function start(text) {
    const video = text.match(/(?:youtu\.be\/|[?&]v=|shorts\/|live\/|embed\/)([\w-]{11})/)?.[1] || "";
    let list = text.match(/[?&]list=([\w-]{10,64})/)?.[1] || "";
    if (list.startsWith("RD")) list = ""; // les « mix » automatiques ne se chargent pas : on garde la vidéo
    if (!video && !list) { status.textContent = "Colle un lien YouTube valide."; return; }
    const index = list ? Math.max(0, Number(text.match(/[?&]index=(\d+)/)?.[1] || 1) - 1) : 0;
    const state = { video: list ? "" : video, list, index, time: 0, playing: true };
    socket.emit("watch", { t: "set", ...state });
    link.value = "";
    show(state);
  }
  function show(state) {
    current = { ...state, received: Date.now() };
    panel.hidden = false;
    status.textContent = "";
    drawQueue();
    if (ready) return apply();
    if (player) return;
    const create = () => {
      if (player || !current) return;
      player = new YT.Player(make("div", {}, screen), { width: "100%", height: "100%", playerVars: { playsinline: 1 }, events: {
        onReady: () => { ready = true; apply(); },
        onStateChange: (event) => { if (event.data === 1 || event.data === 2) publish(event.data === 1);
          if (event.data === 0 && current && !current.list && !panel.hidden) socket.emit("watch", { t: "ended", video: current.video }); },
        onError: () => { status.textContent = "Cette vidéo refuse la lecture hors de YouTube."; },
      } });
    };
    if (window.YT?.Player) return create();
    window.onYouTubeIframeAPIReady = create;
    if (!document.getElementById("yt-api")) make("script", { id: "yt-api", src: "https://www.youtube.com/iframe_api", onerror: (e) => { e.target.remove(); status.textContent = "YouTube est injoignable."; } }, document.head);
  }
  function apply() {
    if (!current) return;
    quiet = Date.now() + 1500;
    const time = expected(), { video, list, index, playing } = current;
    if (loaded !== key(current)) {
      loaded = key(current);
      pending = playing;
      if (list) player[playing ? "loadPlaylist" : "cuePlaylist"]({ listType: "playlist", list, index, startSeconds: time });
      else player[playing ? "loadVideoById" : "cueVideoById"]({ videoId: video, startSeconds: time });
      return;
    }
    if (list && player.getPlaylistIndex() !== index) { pending = playing; player.playVideoAt(index); return; }
    if (Math.abs(player.getCurrentTime() - time) > 1.5) player.seekTo(time, true);
    player[playing ? "playVideo" : "pauseVideo"]();
  }
  // Ne renvoie que ce qui change vraiment, pour éviter que les lecteurs se répondent en boucle.
  function publish(playing) {
    if (!current || panel.hidden) return;
    const time = player.getCurrentTime(), index = current.list ? player.getPlaylistIndex() : 0;
    if (pending && playing && index === current.index) { // fin de chargement : on rattrape le groupe
      pending = false;
      if (Math.abs(time - expected()) > 1.5) player.seekTo(expected(), true);
      return;
    }
    if (Date.now() < quiet || (playing === current.playing && index === current.index && Math.abs(time - expected()) < 3)) return;
    current = { ...current, index, time, playing, received: Date.now() };
    socket.emit("watch", { t: "set", video: current.video, list: current.list, index, time, playing });
  }
  function reset() {
    player?.destroy();
    screen.replaceChildren();
    player = null; ready = false; current = null; loaded = ""; panel.hidden = true;
  }
  function close() {
    dismissed = key(current);
    panel.hidden = true;
    if (ready) player.pauseVideo();
  }
  opener.addEventListener("click", () => {
    if (!panel.hidden) return close();
    dismissed = "";
    panel.hidden = false;
    socket.emit("watch", { t: "sync" });
  });
  head.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    const box = panel.getBoundingClientRect(), dx = event.clientX - box.left, dy = event.clientY - box.top;
    head.setPointerCapture(event.pointerId);
    head.onpointermove = (e) => Object.assign(panel.style, { right: "auto", bottom: "auto",
      left: Math.max(0, Math.min(innerWidth - 80, e.clientX - dx)) + "px", top: Math.max(0, Math.min(innerHeight - 40, e.clientY - dy)) + "px" });
    head.onlostpointercapture = () => { head.onpointermove = null; };
  });
  socket.on("watch", (state) => {
    if (!state?.video && !state?.list) return current ? reset() : undefined;
    if (dismissed === key(state)) { current = { ...state, received: Date.now() }; return; }
    show(state);
  });
  setInterval(() => {
    const next = joinedRoomCode && socket.connected ? joinedRoomCode + socket.id : "";
    opener.hidden = !next;
    if (next === room) return;
    room = next;
    reset();
    queue = [];
    drawQueue();
    dismissed = "";
    if (room) socket.emit("watch", { t: "sync" });
  }, 1000);
  drawFavorites();
})();
