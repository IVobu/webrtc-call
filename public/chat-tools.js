// Session 30 : outils du chat — réglages (police, couleur, avatar, son, animation, notifications),
// notifications de messages (aussi dans le picture-in-picture) et fenêtre de chat séparée (comme les avatars).
// Les préférences vivent dans `chatPrefs` (client.js, clé « webrtc-call-chat-prefs-v1 », sauvegardée avec le profil).
(function () {
  "use strict";
  if (typeof chatPrefs === "undefined") return;

  const $ = (id) => document.getElementById(id);
  const stage = $("share-stage");
  const chatSectionEl = $("chat-section");
  const chatPanelEl = chatSectionEl && chatSectionEl.querySelector(".chat-panel");
  const overlayEl = $("chat-overlay");

  function status(message) {
    if (typeof setMediaStatus === "function") setMediaStatus(message);
  }

  // ---------- Apparence : tailles des GIF, pseudos, avatars (variables CSS) ----------
  const GIF_SIZES = { small: { cell: 76, solo: 56, picker: 200 }, medium: { cell: 112, solo: 100, picker: 250 }, large: { cell: 150, solo: 150, picker: 310 }, xlarge: { cell: 210, solo: 210, picker: 400 } };
  function applyChatLook() {
    const prefs = chatPrefs.get();
    const size = GIF_SIZES[prefs.gifSize] || GIF_SIZES.large;
    const root = document.documentElement;
    root.style.setProperty("--chat-gif-cell", `${size.cell}px`);
    root.style.setProperty("--chat-gif-size", `${size.solo}px`);
    root.style.setProperty("--chat-picker-h", `${size.picker}px`);
    root.style.setProperty("--chat-name-size", `${prefs.nameSize}px`);
    root.style.setProperty("--chat-avatar-size", `${prefs.avatarSize}px`);
    root.style.setProperty("--chat-emote-size", `${prefs.emoteSize}px`);
  }
  applyChatLook();

  // ---------- Animation (classe sur <body>) ----------
  function applyAnimPref() {
    document.body.classList.toggle("chat-anim-off", chatPrefs.get().anim === false);
  }

  // ---------- Son ----------
  let audioCtx = null;
  let lastSoundAt = 0;
  function playMessageSound(force) {
    const prefs = chatPrefs.get();
    if (!force && !prefs.sound) return false;
    if (prefs.soundVolume <= 0) return false;
    const now = Date.now();
    if (!force && now - lastSoundAt < 250) return false; // rafale de messages : un seul « pop »
    lastSoundAt = now;
    if (typeof window.playRoomSound === "function" && window.playRoomSound("notify", prefs.soundVolume)) return true; // V34.11 : son imposé par le créateur
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return false;
    try {
      audioCtx = audioCtx || new Ctor();
      if (audioCtx.state === "suspended" && audioCtx.resume) audioCtx.resume().catch(() => {});
      const peak = Math.max(0.0002, (prefs.soundVolume / 100) * 0.22);
      [[880, 0], [1318.5, 0.07]].forEach(([frequency, offset]) => {
        const start = audioCtx.currentTime + offset;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "triangle";
        osc.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.16);
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  // ---------- Notifications ----------
  const toasts = document.createElement("div");
  toasts.className = "chat-toasts";
  toasts.setAttribute("role", "status");
  toasts.setAttribute("aria-live", "polite");
  document.body.append(toasts);
  const MAX_TOASTS = 4;
  const TOAST_MS = 6500;

  const inPip = () => Boolean(stage && stage.classList.contains("in-pip"));
  const overlayOpen = () => Boolean(overlayEl && !overlayEl.classList.contains("hidden") && !overlayEl.classList.contains("collapsed") && !overlayEl.classList.contains("pip-hidden"));

  // Le chat est-il déjà sous les yeux de la personne ? (sinon : notification)
  function chatIsVisible() {
    if (inPip()) return chatPrefs.get().pipMode === "window" && overlayOpen();
    if (document.hidden) return false;
    if (window.chatDetachedOpen === true) return true;
    if (overlayOpen()) return true;
    const railOff = document.body.classList.contains("rail-chat-off");
    const railCollapsed = typeof layoutPreferences !== "undefined" && layoutPreferences && layoutPreferences.railCollapsed;
    return Boolean(chatSectionEl && chatSectionEl.open && !railOff && !railCollapsed);
  }

  function shouldToast() {
    const prefs = chatPrefs.get();
    if (inPip()) return prefs.pipMode === "toast" || (prefs.pipMode === "window" && !overlayOpen() && prefs.toasts !== "off");
    if (prefs.toasts === "off") return false;
    if (prefs.toasts === "always") return true;
    return !chatIsVisible();
  }

  function toastSummary(message) {
    if (message.text) return message.text.length > 160 ? `${message.text.slice(0, 157)}…` : message.text;
    if (message.image) return "[Image]";
    if (message.file && message.file.name) return `[Fichier] ${String(message.file.name).slice(0, 60)}`;
    return "Nouveau message";
  }

  function dismissToast(node) {
    if (!node || node.dataset.leaving) return;
    node.dataset.leaving = "1";
    node.classList.add("leaving");
    setTimeout(() => node.remove(), 240);
  }

  function openChatFromToast() {
    try { window.focus(); } catch (error) { /* sans importance */ }
    if (window.chatDetachedOpen === true && chatWin && !chatWin.closed) { chatWin.focus(); return; }
    if (chatSectionEl) chatSectionEl.open = true;
    if (typeof resetChatUnread === "function") resetChatUnread();
    const input = $("chat-input");
    if (input && !inPip()) input.focus({ preventScroll: false });
  }

  function showToast(detail) {
    const message = detail.message || {};
    // Hôte : la scène quand elle est dans la fenêtre PiP (les notifications y suivent), sinon la page.
    const host = inPip() ? stage : document.body;
    if (toasts.parentNode !== host) host.append(toasts);

    const node = document.createElement("div");
    node.className = "chat-toast" + (detail.whisper ? " whisper" : "");
    node.setAttribute("role", "button");
    node.tabIndex = 0;
    const avatar = typeof createChatAvatarElement === "function"
      ? createChatAvatarElement(message.from, false, message.name)
      : document.createElement("span");
    const body = document.createElement("div");
    const name = document.createElement("span");
    name.className = "chat-toast-name";
    name.textContent = detail.whisper ? `${message.name || "Anonyme"} (murmure)` : (message.name || "Anonyme");
    const text = document.createElement("p");
    text.className = "chat-toast-text";
    text.textContent = toastSummary(message);
    body.append(name, text);
    node.append(avatar, body);
    if (typeof applyChatMessageStyle === "function") applyChatMessageStyle(node, message.style);

    let timer = setTimeout(() => dismissToast(node), TOAST_MS);
    node.addEventListener("mouseenter", () => { clearTimeout(timer); });
    node.addEventListener("mouseleave", () => { timer = setTimeout(() => dismissToast(node), 2500); });
    node.addEventListener("click", () => { dismissToast(node); openChatFromToast(); });
    node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); node.click(); } });
    toasts.append(node);
    while (toasts.children.length > MAX_TOASTS) toasts.firstElementChild.remove();
  }

  window.addEventListener("chat:new-message", (event) => {
    const detail = event.detail;
    if (!detail || detail.own) return;
    playMessageSound(false);
    if (shouldToast()) showToast(detail);
  });

  // ---------- Fenêtre de chat séparée ----------
  let chatWin = null;
  let note = null;

  function copyStylesInto(targetDoc) {
    [...document.styleSheets].forEach((sheet) => {
      try {
        if (sheet.href) {
          const link = targetDoc.createElement("link");
          link.rel = "stylesheet";
          link.href = sheet.href;
          targetDoc.head.append(link);
        } else if (sheet.ownerNode) {
          targetDoc.head.append(sheet.ownerNode.cloneNode(true));
        }
      } catch (error) { /* feuille inaccessible : ignorée */ }
    });
  }

  function reattachChat() {
    const win = chatWin;
    chatWin = null;
    window.chatDetachedOpen = false;
    if (chatPanelEl && chatSectionEl && chatPanelEl.parentNode !== chatSectionEl) chatSectionEl.append(chatPanelEl);
    if (note) { note.remove(); note = null; }
    if (chatSectionEl) chatSectionEl.classList.remove("chat-detached");
    const detachBtn = $("chat-detach-btn");
    if (detachBtn) detachBtn.textContent = "Chat en fenêtre";
    if (win && !win.closed) { try { win.close(); } catch (error) { /* déjà fermée */ } }
  }

  function detachChat() {
    if (!chatPanelEl || !chatSectionEl) return;
    if (chatWin && !chatWin.closed) { chatWin.focus(); return; }
    const win = window.open("", "webrtc-call-chat-window", "popup,width=380,height=560");
    if (!win) {
      status("Le navigateur a bloqué la fenêtre du chat. Autorise les fenêtres pop-up pour ce site.");
      return;
    }
    chatWin = win;
    const doc = win.document;
    doc.open();
    doc.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Chat — WebRTC Call</title></head><body></body></html>');
    doc.close();
    copyStylesInto(doc);
    doc.body.className = "chat-window-body";
    doc.body.append(chatPanelEl);
    window.chatDetachedOpen = true;
    chatSectionEl.classList.add("chat-detached");
    if (typeof resetChatUnread === "function") resetChatUnread();

    note = document.createElement("div");
    note.className = "chat-detached-note";
    note.textContent = "Le chat est dans une fenêtre séparée.";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "btn btn-small";
    back.textContent = "Ramener ici";
    back.addEventListener("click", reattachChat);
    note.append(document.createElement("br"), back);
    chatSectionEl.append(note);

    const detachBtn = $("chat-detach-btn");
    if (detachBtn) detachBtn.textContent = "Ramener le chat";
    win.addEventListener("pagehide", reattachChat, { once: true });
    const log = $("chat-log");
    if (log) log.scrollTop = log.scrollHeight;
  }

  function toggleDetached() {
    if (window.chatDetachedOpen === true) reattachChat(); else detachChat();
  }

  // La fenêtre se ferme avec la page principale.
  window.addEventListener("pagehide", () => { if (chatWin && !chatWin.closed) { try { chatWin.close(); } catch (error) { /* sans importance */ } } });

  // Petit bouton dans l'en-tête du chat du rail.
  const railSummary = chatSectionEl && chatSectionEl.querySelector(".rail-section-summary");
  if (railSummary) {
    const mini = document.createElement("button");
    mini.type = "button";
    mini.className = "chat-detach-mini";
    mini.textContent = "↗ Fenêtre";
    mini.title = "Sortir le chat dans une fenêtre séparée (comme les avatars)";
    mini.setAttribute("aria-label", "Sortir le chat dans une fenêtre séparée");
    mini.addEventListener("click", (event) => { event.preventDefault(); event.stopPropagation(); toggleDetached(); });
    const unread = $("chat-unread");
    if (unread) unread.after(mini); else railSummary.append(mini);
  }


  // ---------- Chat à droite de la page (option) ----------
  // Le rail de gauche reste minimal ; le chat (et ses outils emotes / GIF) peut vivre dans sa propre colonne.
  const callLayout = document.querySelector(".call-layout");
  let dock = null;
  // Session 32 : bouton visible pour changer le chat de côté (en plus de Réglages > Affichage > Chat).
  function makeSideButton(title, target) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-side-btn";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.textContent = target === "right" ? "⇥" : "⇤";
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      chatPrefs.set({ chatSide: target });
    });
    return button;
  }
  function addRailSideButton() {
    const summary = chatSectionEl && chatSectionEl.querySelector("summary");
    if (!summary || summary.querySelector(".chat-side-btn")) return;
    const button = makeSideButton("Mettre le chat à droite", "right");
    const chevron = summary.querySelector(".rail-section-chevron");
    if (chevron) summary.insertBefore(button, chevron); else summary.append(button);
  }
  function buildDock() {
    dock = document.createElement("aside");
    dock.id = "chat-dock";
    dock.className = "chat-dock";
    dock.setAttribute("aria-label", "Chat");
    // Barre de tête : bouton replier / déplier (+ pastille de messages non lus quand c'est replié).
    const head = document.createElement("div");
    head.className = "chat-dock-head";
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "chat-dock-toggle";
    toggle.innerHTML = '<span class="chat-dock-chevron" aria-hidden="true">›</span><span class="chat-dock-label">Chat</span><span class="chat-dock-badge hidden" aria-hidden="true">0</span>';
    toggle.addEventListener("click", () => chatPrefs.set({ dockCollapsed: !chatPrefs.get().dockCollapsed }));
    head.append(toggle);
    head.append(makeSideButton("Mettre le chat dans le rail de gauche", "left"));
    // Poignée pour élargir / réduire la colonne.
    const resizer = document.createElement("div");
    resizer.className = "chat-dock-resizer";
    resizer.setAttribute("aria-hidden", "true");
    resizer.title = "Glisser pour changer la largeur du chat";
    resizer.addEventListener("pointerdown", (event) => {
      if (chatPrefs.get().dockCollapsed) return;
      event.preventDefault();
      resizer.setPointerCapture(event.pointerId);
      const startX = event.clientX;
      const startW = dock.offsetWidth;
      const move = (e) => {
        const w = Math.max(240, Math.min(640, Math.round(startW + (startX - e.clientX))));
        callLayout.style.setProperty("--chat-width", `${w}px`);
      };
      const up = (e) => {
        resizer.removeEventListener("pointermove", move);
        resizer.removeEventListener("pointerup", up);
        resizer.removeEventListener("pointercancel", up);
        chatPrefs.set({ dockWidth: Math.max(240, Math.min(640, Math.round(startW + (startX - e.clientX)))) });
      };
      resizer.addEventListener("pointermove", move);
      resizer.addEventListener("pointerup", up);
      resizer.addEventListener("pointercancel", up);
    });
    dock.append(resizer, head);
    callLayout.append(dock);
    // Pastille : recopie le compteur de messages non lus du rail.
    const unread = $("chat-unread");
    const badge = head.querySelector(".chat-dock-badge");
    if (unread && badge) {
      const copy = () => { badge.textContent = unread.textContent; badge.classList.toggle("hidden", unread.classList.contains("hidden") || !Number(unread.textContent)); };
      new MutationObserver(copy).observe(unread, { childList: true, characterData: true, subtree: true, attributes: true });
      copy();
    }
  }
  function applyChatSide() {
    if (!callLayout || !chatSectionEl) return;
    addRailSideButton();
    const prefs = chatPrefs.get();
    // V35.23 : sur téléphone le chat reste dans le menu, sinon il masquait tous les réglages (dont la caméra).
    const right = prefs.chatSide === "right" && !(window.matchMedia && window.matchMedia("(max-width: 820px), (pointer: coarse) and (max-height: 520px)").matches);
    // Session 30 : « Aucun » : le chat disparaît du rail et de la colonne (Alt+C et la fenêtre de chat restent disponibles).
    document.body.classList.toggle("chat-hidden", prefs.chatSide === "off");
    if (right) {
      if (!dock) buildDock();
      if (chatSectionEl.parentNode !== dock) dock.append(chatSectionEl);
      const collapsed = prefs.dockCollapsed === true;
      // Replié : la section est « fermée », donc les nouveaux messages comptent comme non lus (pastille).
      if (chatSectionEl.open === collapsed) {
        chatSectionEl.open = !collapsed;
        if (!collapsed && typeof resetChatUnread === "function") resetChatUnread();
      }
      dock.classList.toggle("collapsed", collapsed);
      callLayout.classList.toggle("chat-collapsed", collapsed);
      callLayout.style.setProperty("--chat-width", `${Math.max(240, Math.min(640, Number(prefs.dockWidth) || 320))}px`);
      const toggle = dock.querySelector(".chat-dock-toggle");
      if (toggle) {
        toggle.setAttribute("aria-expanded", String(!collapsed));
        toggle.title = collapsed ? "Déplier le chat" : "Replier le chat";
        toggle.setAttribute("aria-label", toggle.title);
      }
    } else if (dock && chatSectionEl.parentNode === dock) {
      const rail = $("call-rail");
      // V34.9 : le chat revient à sa place d'origine (juste après « Participants »), plus tout en bas du rail.
      const anchor = $("participants-section");
      const before = $("reactive-section") || $("settings-section");
      if (rail && anchor && anchor.parentNode === rail) anchor.after(chatSectionEl);
      else if (rail && before && before.parentNode === rail) rail.insertBefore(chatSectionEl, before);
      else if (rail) rail.append(chatSectionEl);
    }
    callLayout.classList.toggle("chat-right", right);
    if (!right) callLayout.classList.remove("chat-collapsed");
    if (dock) dock.hidden = !right;
  }

  // ---------- Bibliothèque d'emotes / GIF ----------
  const LIB_KEY = "webrtc-call-emotes-v1";
  const MAX_RECENT = 48, MAX_LIB = 200;
  function readLib() {
    let v = null;
    try { v = JSON.parse(localStorage.getItem(LIB_KEY) || "null"); } catch (error) { v = null; }
    const clean = (list) => (Array.isArray(list) ? list.filter((u) => typeof u === "string" && chatEmoteUrl(u)) : []);
    return { recent: clean(v && v.recent), mine: clean(v && v.mine) };
  }
  function writeLib(lib) {
    try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); } catch (error) { /* stockage indisponible */ }
  }
  function noteSeen(url) {
    const lib = readLib();
    if (lib.recent[0] === url) return;
    lib.recent = [url, ...lib.recent.filter((u) => u !== url)].slice(0, MAX_RECENT);
    writeLib(lib);
    if (picker && !picker.hidden && tab === "recent") renderGrid();
  }
  function toggleMine(url) {
    const lib = readLib();
    const has = lib.mine.includes(url);
    lib.mine = has ? lib.mine.filter((u) => u !== url) : [url, ...lib.mine].slice(0, MAX_LIB);
    writeLib(lib);
    status(has ? "Retiré de ta bibliothèque d'emotes." : "Ajouté à ta bibliothèque d'emotes.");
    if (picker && !picker.hidden) renderGrid();
    return !has;
  }
  window.addEventListener("chat:emote-seen", (event) => { if (event.detail && event.detail.url) noteSeen(event.detail.url); });

  // Cliquer une emote dans le chat l'ajoute / la retire de la bibliothèque.
  const logEl = $("chat-log");
  if (logEl) logEl.addEventListener("click", (event) => {
    const img = event.target.closest && event.target.closest(".chat-emote");
    // Session 30 : un clic ouvre l'aperçu agrandi (l'ajout à la bibliothèque se fait depuis l'aperçu ou l'étoile du sélecteur).
    if (img && img.dataset.emoteUrl && typeof window.openChatImage === "function") window.openChatImage(img.dataset.emoteUrl);
  });
  window.addEventListener("chat:toggle-emote", (event) => { if (event.detail && event.detail.url) toggleMine(event.detail.url); });

  let picker = null, tab = "recent", gridEl = null, addInput = null, gifForm = null, gifInput = null, addForm = null;
  let gifResults = [], gifMessage = "", gifQuery = "";
  function insertIntoInput(url) {
    const input = $("chat-input");
    if (!input) return;
    const sep = input.value && !/\s$/.test(input.value) ? " " : "";
    if ((input.value + sep + url).length > 500) { status("Message trop long pour cette emote."); return; }
    input.value += sep + url + " ";
    input.focus({ preventScroll: true });
  }
  function renderGrid() {
    if (!gridEl) return;
    const lib = readLib();
    const list = tab === "gif" ? gifResults.map((g) => g.url) : tab === "recent" ? lib.recent : lib.mine;
    const wantLarge = ["large", "xlarge"].includes(chatPrefs.get().gifSize);
    const previews = tab === "gif" ? new Map(gifResults.map((g) => [g.url, (wantLarge && g.previewLarge) || g.preview])) : null;
    gridEl.replaceChildren();
    if (tab === "gif" && !list.length) {
      const p = document.createElement("p");
      p.className = "emote-empty";
      p.textContent = gifMessage || "Aucun GIF.";
      gridEl.append(p);
      return;
    }
    if (!list.length) {
      const p = document.createElement("p");
      p.className = "emote-empty";
      p.textContent = tab === "recent" ? "Les emotes vues dans le chat apparaissent ici." : "Ta bibliothèque est vide : ajoute un lien ou une ID ci-dessous, ou clique une emote dans le chat.";
      gridEl.append(p);
      return;
    }
    list.forEach((url) => {
      const cell = document.createElement("div");
      cell.className = "emote-cell";
      const use = document.createElement("button");
      use.type = "button";
      use.className = "emote-use";
      use.title = "Insérer dans le message";
      const img = document.createElement("img");
      img.src = (previews && previews.get(url)) || url; img.alt = tab === "gif" ? "GIF" : "emote"; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
      use.append(img);
      use.addEventListener("click", () => insertIntoInput(url));
      const star = document.createElement("button");
      star.type = "button";
      star.className = "emote-star";
      const mine = lib.mine.includes(url);
      star.textContent = mine ? "★" : "☆";
      star.title = mine ? "Retirer de ma bibliothèque" : "Ajouter à ma bibliothèque";
      star.addEventListener("click", () => toggleMine(url));
      cell.append(use, star);
      gridEl.append(cell);
    });
  }
  // Recherche GIPHY via le serveur (la clé reste côté serveur).
  // Session 30 : la recherche se relance à CHAQUE lettre tapée (attente de 60 ms) ;
  // une réponse plus ancienne que la dernière frappe est ignorée, et les résultats restent affichés pendant la recherche.
  let gifSeq = 0, gifController = null, gifTimer = 0;
  async function loadGifs(query) {
    gifQuery = query;
    const seq = ++gifSeq;
    if (gifController) { try { gifController.abort(); } catch (error) { /* déjà terminée */ } }
    gifController = typeof AbortController === "function" ? new AbortController() : null;
    if (!gifResults.length) { gifMessage = "Recherche…"; renderGrid(); }
    try {
      const res = await fetch(`/api/gifs/${query ? "search" : "trending"}?q=${encodeURIComponent(query)}`, { cache: "no-store", signal: gifController ? gifController.signal : undefined });
      const data = await res.json().catch(() => ({}));
      if (seq !== gifSeq) return;
      if (!res.ok || !data.success) throw new Error(data.error || "Recherche impossible.");
      gifResults = data.gifs || [];
      gifMessage = gifResults.length ? "" : "Aucun résultat.";
    } catch (error) {
      if (seq !== gifSeq || (error && error.name === "AbortError")) return;
      gifResults = [];
      gifMessage = error.message || "Recherche impossible.";
    }
    if (tab === "gif") renderGrid();
  }
  function scheduleGifSearch() {
    clearTimeout(gifTimer);
    gifTimer = setTimeout(() => loadGifs(gifInput.value.trim()), 60);
  }
  function setTab(next) {
    tab = next;
    picker.querySelectorAll(".emote-tab").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === tab)));
    picker.classList.toggle("is-gif", tab === "gif");
    if (addForm) addForm.hidden = tab !== "mine";
    if (gifForm) gifForm.hidden = tab !== "gif";
    if (tab === "gif" && !gifResults.length && gifMessage !== "Recherche…") loadGifs(gifQuery);
    else renderGrid();
  }
  function buildPicker() {
    picker = document.createElement("div");
    picker.className = "emote-picker";
    picker.hidden = true;
    picker.innerHTML = '<div class="emote-tabs"><button type="button" class="emote-tab" data-tab="recent" aria-pressed="true">Récents</button>' +
      '<button type="button" class="emote-tab" data-tab="gif" aria-pressed="false">GIF</button>' +
      '<button type="button" class="emote-tab" data-tab="mine" aria-pressed="false">Ma bibliothèque</button>' +
      '<button type="button" class="emote-close" aria-label="Fermer" title="Fermer">✕</button></div>' +
      '<div class="emote-grid"></div>' +
      '<form class="emote-add"><input type="text" placeholder="Lien d\'emote / GIF, ou 7tv:ID twitch:ID discord:ID" aria-label="Ajouter une emote ou un GIF"><button type="submit" class="btn btn-small">Ajouter</button></form>' +
      '<form class="gif-search" hidden><input type="search" placeholder="Chercher un GIF (GIPHY)…" aria-label="Chercher un GIF"><button type="submit" class="btn btn-small" title="Relancer la recherche">OK</button><span class="gif-credit">Powered by GIPHY</span></form>';
    gridEl = picker.querySelector(".emote-grid");
    addInput = picker.querySelector(".emote-add input");
    addForm = picker.querySelector(".emote-add");
    gifForm = picker.querySelector(".gif-search");
    gridEl.before(gifForm); // recherche en haut
    gifInput = gifForm.querySelector("input");
    gifForm.addEventListener("submit", (event) => { event.preventDefault(); clearTimeout(gifTimer); loadGifs(gifInput.value.trim()); });
    gifInput.addEventListener("input", scheduleGifSearch);
    picker.querySelectorAll(".emote-tab").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));
    picker.querySelector(".emote-close").addEventListener("click", () => togglePicker(false));
    picker.querySelector(".emote-add").addEventListener("submit", (event) => {
      event.preventDefault();
      const url = chatEmoteFromInput(addInput.value);
      if (!url) { status("Lien non reconnu. Hébergeurs acceptés : Discord, Twitch, 7TV, BTTV, FFZ, Tenor, Giphy, Klipy."); return; }
      const lib = readLib();
      if (!lib.mine.includes(url)) { lib.mine = [url, ...lib.mine].slice(0, MAX_LIB); writeLib(lib); }
      addInput.value = "";
      setTab("mine");
    });
    // Le sélecteur s'insère SOUS le journal : il pousse le formulaire, il ne recouvre jamais les messages.
    const form = $("chat-form");
    if (form && form.parentNode) form.parentNode.insertBefore(picker, form);
  }
  function togglePicker(open, wantedTab) {
    if (!chatPanelEl) return;
    if (!picker) buildPicker();
    const show = typeof open === "boolean" ? open : picker.hidden;
    picker.hidden = !show;
    chatSectionEl.classList.toggle("emote-open", show);
    if (show) { setTab(wantedTab || tab); if (wantedTab === "mine") addInput.focus(); if (wantedTab === "gif") gifInput.focus(); }
    chatSectionEl.classList.toggle("gif-open", show && tab === "gif");
  }

  // Petites icônes à côté de la saisie : emotes et GIF.
  const attachBtn = $("chat-image-btn");
  if (attachBtn) {
    const mkIcon = (id, label, title, onClick) => {
      const b = document.createElement("button");
      b.type = "button"; b.id = id; b.className = "chat-image-btn chat-tool-icon";
      if (label === "SMILE") b.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.5 2.3 2.2 4 2.2s3-.7 4-2.2"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>'; else b.textContent = label; b.title = title; b.setAttribute("aria-label", title);
      b.addEventListener("click", onClick);
      return b;
    };
    const emoteBtn = mkIcon("chat-emote-btn", "SMILE", "Emotes récentes et bibliothèque", () => togglePicker(picker && !picker.hidden && tab === "recent" ? false : true, "recent"));
    const gifBtn = mkIcon("chat-gif-btn", "GIF", "Rechercher un GIF (GIPHY)", () => togglePicker(picker && !picker.hidden && tab === "gif" ? false : true, "gif"));
    attachBtn.after(emoteBtn, gifBtn);
  }

  // ---------- Réglages ----------
  const fontSel = $("chat-pref-font");
  const colorInput = $("chat-pref-color");
  const colorReset = $("chat-pref-color-reset");
  const preview = $("chat-pref-preview");
  const avatarsBox = $("chat-pref-avatars");
  const soundBox = $("chat-pref-sound");
  const soundVol = $("chat-pref-sound-volume");
  const animBox = $("chat-pref-anim");
  const toastSel = $("chat-pref-toasts");
  const pipSel = $("chat-pref-pip");
  const sideSel = $("chat-pref-side");
  const rightBox = $("chat-pref-right");
  const gifSizeSel = $("chat-pref-gif-size");
  const nameSizeInput = $("chat-pref-name-size");
  const avatarSizeInput = $("chat-pref-avatar-size");
  const emoteSizeInput = $("chat-pref-emote-size");
  const loadFontsBtn = $("chat-pref-load-fonts");
  const fontsNote = $("chat-pref-fonts-note");

  // Polices installées : API « Local Font Access » (Chrome / Edge). Une police déjà choisie reste proposée même avant le chargement.
  function ensureFontOption(value) {
    if (!fontSel || !value || ![...fontSel.options].every((o) => o.value !== value)) return;
    let group = fontSel.querySelector("optgroup[data-local]");
    if (!group) { group = document.createElement("optgroup"); group.label = "Polices installées"; group.dataset.local = "1"; fontSel.append(group); }
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value.slice(6);
    option.style.fontFamily = `"${value.slice(6)}", sans-serif`;
    group.append(option);
  }
  async function loadLocalFonts() {
    if (typeof window.queryLocalFonts !== "function") { status("Polices installées : non disponibles sur ce navigateur (Chrome ou Edge requis)."); return; }
    try {
      const fonts = await window.queryLocalFonts();
      const families = [...new Set(fonts.map((f) => f.family))]
        .filter((name) => typeof name === "string" && CHAT_LOCAL_FONT_PATTERN.test(`local:${name}`))
        .sort((a, b) => a.localeCompare(b)).slice(0, 600);
      families.forEach((name) => ensureFontOption(`local:${name}`));
      if (fontsNote) fontsNote.textContent = families.length ? `${families.length} polices installées disponibles dans la liste ci-dessus.` : "Aucune police compatible trouvée.";
    } catch (error) {
      if (fontsNote) fontsNote.textContent = error && error.name === "NotAllowedError" ? "Autorisation refusée : réessaie et accepte la demande du navigateur." : "Impossible de lister les polices installées.";
    }
  }
  if (loadFontsBtn) {
    if (typeof window.queryLocalFonts !== "function") { loadFontsBtn.disabled = true; if (fontsNote) fontsNote.textContent = "Polices installées : disponibles dans Chrome et Edge seulement."; }
    else loadFontsBtn.addEventListener("click", loadLocalFonts);
  }

  function renderPreview() {
    if (!preview) return;
    const prefs = chatPrefs.get();
    preview.style.fontFamily = chatFontStack(prefs.font);
    preview.style.color = prefs.color ? readableChatColor(prefs.color) : "";
  }
  function syncUi() {
    const prefs = chatPrefs.get();
    if (prefs.font.startsWith("local:")) ensureFontOption(prefs.font);
    if (fontSel) fontSel.value = prefs.font;
    if (colorInput) colorInput.value = prefs.color || "#9fc8f5";
    if (avatarsBox) avatarsBox.checked = prefs.avatars !== false;
    if (soundBox) soundBox.checked = prefs.sound !== false;
    if (soundVol) soundVol.value = String(prefs.soundVolume);
    if (animBox) animBox.checked = prefs.anim !== false;
    if (toastSel) toastSel.value = prefs.toasts;
    if (pipSel) pipSel.value = prefs.pipMode;
    if (sideSel) sideSel.value = prefs.chatSide;
    if (rightBox) { rightBox.checked = prefs.chatSide === "right"; rightBox.disabled = prefs.chatSide === "off"; }
    if (gifSizeSel) gifSizeSel.value = prefs.gifSize;
    if (nameSizeInput) nameSizeInput.value = String(prefs.nameSize);
    if (avatarSizeInput) avatarSizeInput.value = String(prefs.avatarSize);
    if (emoteSizeInput) emoteSizeInput.value = String(prefs.emoteSize);
    const emoteOut = $("chat-pref-emote-size-value");
    if (emoteOut) emoteOut.textContent = `${prefs.emoteSize} px`;
    const nameOut = $("chat-pref-name-size-value"), avatarOut = $("chat-pref-avatar-size-value");
    if (nameOut) nameOut.textContent = `${prefs.nameSize} px`;
    if (avatarOut) avatarOut.textContent = `${prefs.avatarSize} px`;
    applyChatLook();
    applyChatSide();
    renderPreview();
    applyAnimPref();
  }
  const bind = (el, event, fn) => { if (el) el.addEventListener(event, fn); };
  bind(fontSel, "change", () => chatPrefs.set({ font: fontSel.value }));
  bind(colorInput, "input", () => chatPrefs.set({ color: colorInput.value }));
  bind(colorReset, "click", () => chatPrefs.set({ color: "" }));
  bind(avatarsBox, "change", () => chatPrefs.set({ avatars: avatarsBox.checked }));
  bind(soundBox, "change", () => chatPrefs.set({ sound: soundBox.checked }));
  bind(soundVol, "input", () => chatPrefs.set({ soundVolume: Number(soundVol.value) }));
  bind(animBox, "change", () => chatPrefs.set({ anim: animBox.checked }));
  bind(toastSel, "change", () => chatPrefs.set({ toasts: toastSel.value }));
  bind(pipSel, "change", () => chatPrefs.set({ pipMode: pipSel.value }));
  bind(sideSel, "change", () => chatPrefs.set({ chatSide: sideSel.value }));
  bind(rightBox, "change", () => chatPrefs.set({ chatSide: rightBox.checked ? "right" : "left" }));
  bind(gifSizeSel, "change", () => { chatPrefs.set({ gifSize: gifSizeSel.value }); if (picker && !picker.hidden) renderGrid(); });
  bind(nameSizeInput, "input", () => chatPrefs.set({ nameSize: Number(nameSizeInput.value) }));
  bind(avatarSizeInput, "input", () => chatPrefs.set({ avatarSize: Number(avatarSizeInput.value) }));
  bind(emoteSizeInput, "input", () => chatPrefs.set({ emoteSize: Number(emoteSizeInput.value) }));
  bind($("chat-pref-test-sound"), "click", () => playMessageSound(true));
  bind($("chat-detach-btn"), "click", toggleDetached);

  window.addEventListener("chat:prefs-changed", syncUi);
  window.addEventListener("storage", syncUi);
  syncUi();

  window.webrtcChatTools = { playMessageSound, detachChat, reattachChat, showToast };
})();
