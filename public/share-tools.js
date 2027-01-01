// Session 26 : (1) chat affichable PAR-DESSUS la zone des partages, déplaçable et redimensionnable ;
// (2) zone des partages en picture-in-picture (fenêtre flottante, Document PiP de Chrome/Edge ; à défaut, PiP vidéo
// classique sur le partage affiché). Le chat garde les mêmes éléments (mêmes id) : il est simplement déplacé dans le DOM.
(function () {
  "use strict";
  const STORAGE_KEY = "webrtc-call-chat-overlay-v1"; // préfixe « webrtc-call- » : sauvegardé avec le profil
  const stage = document.getElementById("share-stage");
  const chatSection = document.getElementById("chat-section");
  const chatPanel = chatSection && chatSection.querySelector(".chat-panel");
  const realLog = document.getElementById("chat-log");
  if (!stage || !chatSection || !chatPanel || !realLog) return;

  function readState() {
    try {
      const v = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return v && typeof v === "object" ? v : {};
    } catch (error) { return {}; }
  }
  function writeState(patch) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.assign(readState(), patch))); } catch (error) { /* stockage indisponible */ }
  }
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function makeButton(id, title, svg, right) {
    const btn = document.createElement("button");
    btn.id = id;
    btn.type = "button";
    btn.className = "share-tool-btn";
    btn.style.right = `${right}px`;
    btn.title = title;
    btn.setAttribute("aria-label", title);
    btn.innerHTML = svg;
    return btn;
  }
  const chatBtn = makeButton("chat-overlay-btn", "Afficher le chat sur la zone des partages",
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 4h16v12H8l-4 4V4Zm2 2v8.2L7.2 14H18V6H6Z"/></svg>', 48);
  const pipBtn = makeButton("share-pip-btn", "Zone des partages en fenêtre flottante (picture-in-picture)",
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 5h18v14H3V5Zm2 2v10h14V7H5Zm7 5h6v4h-6v-4Z"/></svg>', 8);
  chatBtn.title = "Afficher / masquer le chat sur la zone des partages (Alt+C)";
  // V35.33 : TOUS les partages dans une nouvelle fenêtre du navigateur (comme le chat en fenêtre).
  const winBtn = makeButton("share-window-btn", "Mettre tous les partages dans une nouvelle fenêtre",
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3ZM4 5h7v2H6v11h11v-5h2v7H4V5Z"/></svg>', 88);
  stage.append(chatBtn, pipBtn, winBtn);
  // V34.9 : mêmes actions depuis les réglages et les actions de salle.
  ["open-pip-quick", "open-pip-quick-room"].forEach((id) => { const quick = document.getElementById(id); if (quick) quick.addEventListener("click", () => pipBtn.click()); });

  ["open-share-window-quick", "open-share-window-quick-room"].forEach((id) => { const quick = document.getElementById(id); if (quick) quick.addEventListener("click", () => winBtn.click()); });

  // Réglages > Affichage : les deux boutons sont CACHÉS par défaut ; on choisit de les afficher ou non.
  const TOOLS_KEY = "webrtc-call-share-tools-v1";
  function readTools() {
    try { const v = JSON.parse(localStorage.getItem(TOOLS_KEY) || "{}"); return v && typeof v === "object" ? v : {}; } catch (error) { return {}; }
  }
  const PIP_KEY = "webrtc-call-pip-settings-v1";
  // Session 30 : défauts demandés — tous les participants, sans mon propre avatar, aucune forme (image seule), contour à la couleur, animations comme dans l'appel.
  const PIP_DEFAULTS = { avatars: "all", pos: "bottom", size: "medium", chat: true, shape: "none", border: true, names: true, anim: true, self: false, layout: "auto", dimIdle: true };
  let pipSettings = Object.assign({}, PIP_DEFAULTS);
  function loadPipSettings() {
    try { pipSettings = Object.assign({}, PIP_DEFAULTS, JSON.parse(localStorage.getItem(PIP_KEY) || "{}")); } catch (error) { pipSettings = Object.assign({}, PIP_DEFAULTS); }
  }
  function setPipSetting(key, value) {
    pipSettings[key] = value;
    try { localStorage.setItem(PIP_KEY, JSON.stringify(pipSettings)); } catch (error) { /* stockage indisponible */ }
  }
  // Session 27 : réglages des avatars du PiP (clé de réglage -> identifiant du champ ; true = case à cocher).
  const PIP_FIELDS = [
    ["avatars", "pip-avatars-mode", false], ["pos", "pip-avatars-pos", false], ["layout", "pip-avatars-layout", false],
    ["size", "pip-avatars-size", false], ["shape", "pip-avatars-shape", false], ["border", "pip-avatars-border", true],
    ["names", "pip-avatars-names", true], ["anim", "pip-avatars-anim", true], ["self", "pip-avatars-self", true],
    ["dimIdle", "pip-avatars-dim", true],
  ];
  function syncSettingsUi() {
    PIP_FIELDS.forEach(([key, id, check]) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (check) el.checked = key === "self" ? pipSettings[key] === true : pipSettings[key] !== false; else el.value = pipSettings[key];
    });
  }
  loadPipSettings();
  window.addEventListener("storage", () => { loadPipSettings(); syncSettingsUi(); });

  function applyToolVisibility() {
    const t = readTools();
    // Session 27 : chat du rail ACTIVÉ par défaut ; seul le chat flottant (fenêtre) est désactivé par défaut. Bande d'avatars affichée par défaut. La bande « cachée » reste dans la page (invisible, hors
    // flux) pour que les avatars restent disponibles dans le PiP.
    document.body.classList.toggle("rail-chat-off", t.railChat === false);
    document.body.classList.toggle("main-avatars-off", t.mainAvatars === false);
    // Session 28 : boutons PiP / chat / Réorganiser au-dessus des partages par défaut ; réglage pour les passer en dessous.
    document.body.classList.toggle("share-tools-below", t.toolsBelow === true);
    const lvl = document.getElementById("share-level-stabilize");
    if (lvl) lvl.checked = t.levelShare !== false;
    const above = document.getElementById("share-tools-above");
    if (above) above.checked = t.toolsBelow !== true;
    const rc = document.getElementById("show-rail-chat");
    const ma = document.getElementById("show-main-avatars");
    if (rc) rc.checked = t.railChat !== false;
    if (ma) ma.checked = t.mainAvatars !== false;
    // Session 30 : le bouton picture-in-picture est affiché par défaut (coché) ; le bouton du chat reste caché par défaut.
    chatBtn.classList.toggle("hidden", t.chatBtn !== true);
    pipBtn.classList.toggle("hidden", t.pipBtn === false);
    const a = document.getElementById("show-chat-btn");
    const b = document.getElementById("show-pip-btn");
    if (a) a.checked = t.chatBtn === true;
    if (b) b.checked = t.pipBtn !== false;
  }
  function setToolVisible(key, on) {
    try { localStorage.setItem(TOOLS_KEY, JSON.stringify(Object.assign(readTools(), { [key]: on }))); } catch (error) { /* stockage indisponible */ }
    applyToolVisibility();
  }
  applyToolVisibility();

  // ---- Chat flottant ----
  const overlay = document.createElement("div");
  overlay.id = "chat-overlay";
  overlay.className = "chat-overlay hidden";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Chat");
  const head = document.createElement("div");
  head.className = "chat-overlay-head";
  head.title = "Glisser pour déplacer";
  head.innerHTML = '<span class="chat-overlay-title">Chat <span class="chat-overlay-badge hidden" aria-hidden="true">0</span></span>' +
    '<span class="chat-overlay-head-actions">' +
    '<button type="button" class="chat-overlay-collapse" aria-label="Replier le chat" aria-expanded="true" title="Replier / déplier le chat">–</button>' +
    '<button type="button" class="chat-overlay-close" aria-label="Fermer le chat flottant" title="Remettre le chat dans le rail">✕</button></span>';
  // Le VRAI chat reste dans le rail de gauche. Ici : un miroir (messages recopiés) + une ligne de saisie qui envoie
  // par le vrai formulaire (mêmes destinataires, mêmes fichiers, mêmes règles).
  const body = document.createElement("div");
  body.className = "chat-overlay-body";
  const mirror = document.createElement("div");
  mirror.className = "chat-log chat-overlay-log";
  mirror.setAttribute("role", "log");
  const form = document.createElement("form");
  form.className = "chat-overlay-form";
  form.innerHTML = '<button type="button" class="chat-overlay-attach" title="Joindre un fichier" aria-label="Joindre un fichier">📎</button>' +
    '<input type="text" maxlength="500" placeholder="Écrire un message…" autocomplete="off" aria-label="Message à envoyer">' +
    '<button type="submit" class="chat-overlay-send">Envoyer</button>';
  body.append(mirror, form);
  overlay.append(head, body);

  function syncMirror() {
    const nearBottom = mirror.scrollHeight - mirror.scrollTop - mirror.clientHeight < 40;
    const clones = [...realLog.children].map((node) => {
      const clone = node.cloneNode(true);
      if (clone.querySelectorAll) clone.querySelectorAll("img[loading]").forEach((img) => { img.loading = "eager"; });
      if (clone.removeAttribute) clone.removeAttribute("id");
      clone.querySelectorAll && clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
      return clone;
    });
    mirror.replaceChildren(...clones);
    if (nearBottom) mirror.scrollTop = mirror.scrollHeight;
  }
  new MutationObserver(() => { if (!overlay.classList.contains("hidden")) syncMirror(); })
    .observe(realLog, { childList: true, subtree: true, characterData: true, attributes: true });
  // « Retirer » / « Télécharger » : on relaie vers le vrai bouton (les copies n'ont pas les écouteurs).
  mirror.addEventListener("click", (event) => {
    const pic = event.target.closest && event.target.closest(".chat-emote, .chat-image");
    if (pic && typeof window.openChatImage === "function") { window.openChatImage(pic.dataset.emoteUrl || pic.currentSrc || pic.src); return; }
    const remove = event.target.closest && event.target.closest(".chat-transfer-remove");
    if (!remove) return;
    event.preventDefault();
    const card = remove.closest(".chat-transfer");
    const real = card && [...realLog.querySelectorAll(".chat-transfer")].find((c) => c.dataset.transferId === card.dataset.transferId);
    const realBtn = real && real.querySelector(".chat-transfer-remove");
    if (realBtn) realBtn.click();
  });
  form.querySelector(".chat-overlay-attach").addEventListener("click", () => {
    const attach = document.getElementById("chat-image-btn");
    if (attach) attach.click();
  });
  form.querySelector("input").addEventListener("keydown", (event) => {
    // Flèche haut dans le champ vide : modifier mon dernier message (comme dans le chat du rail) ; Échap annule.
    const input = event.currentTarget;
    if (event.key === "ArrowUp" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !input.value && typeof window.beginChatEditLast === "function") {
      if (window.beginChatEditLast(input)) event.preventDefault();
    } else if (event.key === "Escape" && typeof window.cancelChatEdit === "function") {
      input.value = "";
      window.cancelChatEdit();
    }
  });
  form.querySelector("input").addEventListener("paste", (event) => { if (typeof window.handleChatPaste === "function") window.handleChatPaste(event); });
  overlay.addEventListener("dragover", (event) => { if (Array.from((event.dataTransfer && event.dataTransfer.types) || []).includes("Files")) event.preventDefault(); });
  overlay.addEventListener("drop", (event) => {
    const file = Array.from((event.dataTransfer && event.dataTransfer.files) || [])[0];
    if (!file) return;
    event.preventDefault();
    if (typeof attachChatImage === "function") attachChatImage(file);
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = form.querySelector("input");
    const realInput = document.getElementById("chat-input");
    const realForm = document.getElementById("chat-form");
    if (!realInput || !realForm) return;
    if (input.value.trim()) realInput.value = input.value;
    if (!realInput.value.trim() && !document.getElementById("chat-image-btn")?.classList.contains("attached")) return;
    input.value = "";
    if (typeof realForm.requestSubmit === "function") realForm.requestSubmit();
    else realForm.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
  });
  // Session 30 : redimensionnement par les 4 coins (la poignée native du navigateur n'existait qu'en bas à droite).
  ["nw", "ne", "sw", "se"].forEach((corner) => {
    const handle = document.createElement("div");
    handle.className = `chat-overlay-corner corner-${corner}`;
    handle.dataset.corner = corner;
    handle.setAttribute("aria-hidden", "true");
    overlay.append(handle);
    handle.addEventListener("pointerdown", (event) => {
      if (overlay.classList.contains("collapsed")) return;
      event.preventDefault();
      event.stopPropagation();
      const pip = inPip();
      const minW = pip ? 180 : 240, minH = pip ? 120 : 160;
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const start = { x: event.clientX, y: event.clientY, left: overlay.offsetLeft, top: overlay.offsetTop, w: overlay.offsetWidth, h: overlay.offsetHeight };
      const right = start.left + start.w, bottom = start.top + start.h;
      handle.setPointerCapture(event.pointerId);
      const move = (e) => {
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        let left = start.left, top = start.top, w = start.w, h = start.h;
        if (corner.includes("e")) w = clamp(start.w + dx, minW, sw - start.left);
        if (corner.includes("s")) h = clamp(start.h + dy, minH, sh - start.top);
        if (corner.includes("w")) { w = clamp(start.w - dx, minW, right); left = right - w; }
        if (corner.includes("n")) { h = clamp(start.h - dy, minH, bottom); top = bottom - h; }
        overlay.style.left = `${left}px`; overlay.style.top = `${top}px`;
        overlay.style.width = `${w}px`; overlay.style.height = `${h}px`;
      };
      const up = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", up);
        handle.removeEventListener("pointercancel", up);
        writeState({ [geoKey("x")]: overlay.offsetLeft, [geoKey("y")]: overlay.offsetTop, [geoKey("w")]: overlay.offsetWidth, [geoKey("h")]: overlay.offsetHeight });
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", up);
      handle.addEventListener("pointercancel", up);
    });
  });
  stage.append(overlay);

  // Session 30 : dans le picture-in-picture la fenêtre est bien plus petite que l'appel : le chat y a SA taille et SA
  // position (clés « pip… »), plafonnées à une fraction de la fenêtre, et il se replie en simple barre.
  const inPip = () => stage.classList.contains("in-pip");
  const geoKey = (name) => (inPip() ? "pip" + name[0].toUpperCase() + name.slice(1) : name);
  function applyGeometry() {
    const s = readState();
    const pip = inPip();
    const sw = stage.clientWidth, sh = stage.clientHeight;
    const maxW = pip ? Math.max(180, Math.round(sw * 0.6)) : Math.max(240, sw - 8);
    const maxH = pip ? Math.max(120, Math.round(sh * 0.5)) : Math.max(160, sh - 8);
    const w = clamp(Number(s[geoKey("w")]) || (pip ? 240 : 340), pip ? 180 : 240, maxW);
    const h = clamp(Number(s[geoKey("h")]) || (pip ? 170 : 320), pip ? 120 : 160, maxH);
    overlay.style.width = `${w}px`;
    overlay.style.height = `${h}px`;
    const kx = Number(s[geoKey("x")]), ky = Number(s[geoKey("y")]);
    const x = clamp(Number.isFinite(kx) && s[geoKey("x")] !== undefined ? kx : sw - w - 16, 0, Math.max(0, sw - w));
    const y = clamp(Number.isFinite(ky) && s[geoKey("y")] !== undefined ? ky : sh - h - 16, 0, Math.max(0, sh - h));
    overlay.style.left = `${x}px`;
    overlay.style.top = `${y}px`;
    applyCollapsed();
    syncPipVisibility();
  }

  // Repli : seule la barre d'en-tête reste ; un badge compte les messages arrivés pendant le repli.
  const collapseBtn = head.querySelector(".chat-overlay-collapse");
  const badge = head.querySelector(".chat-overlay-badge");
  let missedWhileCollapsed = 0;
  function isCollapsed() { return readState()[geoKey("collapsed")] === true; }
  function applyCollapsed() {
    const on = isCollapsed();
    overlay.classList.toggle("collapsed", on);
    collapseBtn.setAttribute("aria-expanded", String(!on));
    collapseBtn.textContent = on ? "+" : "–";
    collapseBtn.setAttribute("aria-label", on ? "Déplier le chat" : "Replier le chat");
    if (!on) missedWhileCollapsed = 0;
    badge.textContent = String(missedWhileCollapsed);
    badge.classList.toggle("hidden", !on || missedWhileCollapsed === 0);
    if (!on) { mirror.scrollTop = mirror.scrollHeight; }
  }
  function setCollapsed(on) { writeState({ [geoKey("collapsed")]: on }); applyCollapsed(); }
  collapseBtn.addEventListener("click", () => setCollapsed(!isCollapsed()));
  head.addEventListener("dblclick", (event) => { if (!event.target.closest("button")) setCollapsed(!isCollapsed()); });
  window.addEventListener("chat:new-message", (event) => {
    if (!event.detail || event.detail.own || overlay.classList.contains("hidden") || !isCollapsed()) return;
    missedWhileCollapsed += 1;
    applyCollapsed();
  });

  // Dans le PiP, selon le réglage « Chat dans le picture-in-picture » : notifications (défaut), fenêtre repliable, rien.
  function pipChatMode() {
    try { return typeof chatPrefs !== "undefined" ? chatPrefs.get().pipMode : "toast"; } catch (error) { return "toast"; }
  }
  function syncPipVisibility() {
    const pip = inPip();
    const windowMode = pipChatMode() === "window";
    // Session 30 : « Fenêtre repliable » ouvre vraiment le chat dans le PiP (avant, il fallait l'avoir ouvert avec Alt+C
    // avant d'entrer dans le PiP, et Alt+C ne marchait pas dans la fenêtre PiP : les options semblaient ne rien changer).
    if (pip && windowMode && overlay.classList.contains("hidden")) {
      overlay.dataset.pipForced = "1";
      overlay.classList.remove("hidden");
      chatBtn.classList.add("active");
      applyGeometry();
      syncMirror();
      mirror.scrollTop = mirror.scrollHeight;
    } else if ((!pip || !windowMode) && overlay.dataset.pipForced === "1") {
      delete overlay.dataset.pipForced;
      if (readState().on !== true) { overlay.classList.add("hidden"); chatBtn.classList.remove("active"); }
    }
    overlay.classList.toggle("pip-hidden", pip && !windowMode);
    const pipChatBox = document.getElementById("pip-show-chat");
    if (pipChatBox) pipChatBox.checked = windowMode;
  }
  window.addEventListener("chat:prefs-changed", syncPipVisibility);

  function setChatOverlay(on) {
    const active = !overlay.classList.contains("hidden");
    if (on === active) return;
    if (on) {
      // Session 30 : le contenu (messages ET avatars) est préparé avant l'affichage : plus d'avatars qui apparaissent
      // seuls avant le texte. La fenêtre reste invisible (classe « opening ») jusqu'au décodage des images, 350 ms au plus.
      overlay.classList.add("opening");
      overlay.classList.remove("hidden");
      chatBtn.classList.add("active");
      applyGeometry();
      syncMirror();
      mirror.scrollTop = mirror.scrollHeight;
      const pending = [...mirror.querySelectorAll("img")].map((img) => { img.loading = "eager"; return typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve(); });
      const reveal = () => { overlay.classList.remove("opening"); mirror.scrollTop = mirror.scrollHeight; };
      Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 350))]).then(reveal, reveal);
      const input = form.querySelector("input");
      if (input) input.focus({ preventScroll: true });
    } else {
      overlay.classList.remove("opening");
      overlay.classList.add("hidden");
      chatBtn.classList.remove("active");
    }
    chatBtn.setAttribute("aria-pressed", String(on));
    const box = document.getElementById("show-chat-overlay");
    if (box) box.checked = on;
    writeState({ on });
  }

  const toggleChatOverlay = () => setChatOverlay(overlay.classList.contains("hidden"));
  chatBtn.addEventListener("click", toggleChatOverlay);

  // Réglages > Affichage : case à cocher synchronisée avec le bouton et le raccourci Alt+C.
  const bordersInput = document.getElementById("show-share-borders");
  const bordersLabel = bordersInput && bordersInput.closest("label");
  if (bordersLabel) {
    const label = document.createElement("label");
    label.className = "setting-option pseudo-toggle";
    label.htmlFor = "show-chat-overlay";
    label.innerHTML = '<input type="checkbox" id="show-chat-overlay"> Chat flottant sur la zone des partages (Alt+C)';
    // V34.10 : chaque case va dans son panneau (emplacements « slot-* » de index.html) ; repli sur Affichage si absent.
    const place = (el, slotId) => { const slot = document.getElementById(slotId); if (slot) slot.append(el); else bordersLabel.after(el); };
    place(label, "slot-chat-display");
    label.querySelector("input").addEventListener("change", (event) => setChatOverlay(event.target.checked));
    const mk = (id, text, key) => {
      const l = document.createElement("label");
      l.className = "setting-option pseudo-toggle";
      l.htmlFor = id;
      l.innerHTML = `<input type="checkbox" id="${id}"> ${text}`;
      l.querySelector("input").addEventListener("change", (event) => setToolVisible(key, event.target.checked));
      return l;
    };
    const pipLabel = mk("show-pip-btn", "Afficher le bouton picture-in-picture sur les partages", "pipBtn");
    const chatBtnLabel = mk("show-chat-btn", "Afficher le bouton du chat flottant sur les partages", "chatBtn");
    place(chatBtnLabel, "slot-chat-display");
    place(pipLabel, "slot-pip");
    applyToolVisibility();

    // Chat du rail, bande d'avatars, et réglages du PiP.
    const railChatLabel = mk("show-rail-chat", "Afficher le chat dans le rail de gauche", "railChat");
    const avatarsLabel = mk("show-main-avatars", "Afficher la bande d'avatars dans la fenêtre (décoché : cachée ici, mais toujours utilisable dans le PiP)", "mainAvatars");
    // Session 28 : au-dessus (défaut) ou en dessous des partages.
    const aboveLabel = document.createElement("label");
    aboveLabel.className = "setting-option pseudo-toggle";
    aboveLabel.htmlFor = "share-tools-above";
    aboveLabel.innerHTML = '<input type="checkbox" id="share-tools-above"> Boutons Picture-in-picture, chat et Réorganiser au-dessus des partages (décoché : en dessous)';
    aboveLabel.querySelector("input").addEventListener("change", (event) => setToolVisible("toolsBelow", !event.target.checked));
    place(aboveLabel, "slot-display-tools");
    // Session 28 : niveau du son de mon partage stabilisé (défaut : activé ; s'applique au prochain partage).
    const levelLabel = mk("share-level-stabilize", "Stabiliser le volume de mon partage (monter le son de ma vidéo ne change pas le volume chez les autres ; au prochain partage)", "levelShare");
    place(levelLabel, "slot-share-audio");
    applyToolVisibility();
    place(railChatLabel, "slot-chat-display");
    place(avatarsLabel, "slot-display-visible");
    const box = document.createElement("div");
    box.className = "pip-settings";
    const sel = (id, text, options) => `<label class="setting-option">${text} : <select id="${id}">` +
      options.map(([v, t]) => `<option value="${v}">${t}</option>`).join("") + "</select></label>";
    const chk = (id, text) => `<label class="setting-option pseudo-toggle"><input type="checkbox" id="${id}"> ${text}</label>`;
    box.innerHTML =
      "<strong>Picture-in-picture</strong>" +
      sel("pip-avatars-mode", "Avatars dans le PiP", [["speaking", "Seulement ceux qui parlent"], ["all", "Tous les participants"], ["off", "Aucun (retirés)"]]) +
      chk("pip-avatars-self", "Inclure mon propre avatar") +
      sel("pip-avatars-shape", "Forme des avatars", [["circle", "Rond"], ["rounded", "Carré arrondi"], ["square", "Carré"], ["none", "Aucune (image seule, sans découpe)"]]) +
      chk("pip-avatars-border", "Contour à la couleur du participant (si une forme est choisie)") +
      chk("pip-avatars-names", "Afficher les pseudos") +
      chk("pip-avatars-anim", "Animer les avatars (mêmes animations que dans l'appel)") +
      chk("pip-avatars-dim", "Atténuer les avatars au repos (mode « Tous »)") +
      sel("pip-avatars-pos", "Position", [["top-left", "Haut gauche"], ["top", "Haut centre"], ["top-right", "Haut droite"], ["left", "Milieu gauche"], ["right", "Milieu droite"], ["bottom-left", "Bas gauche"], ["bottom", "Bas centre"], ["bottom-right", "Bas droite"]]) +
      sel("pip-avatars-layout", "Disposition", [["auto", "Automatique (colonne sur les côtés)"], ["row", "En ligne"], ["column", "En colonne"]]) +
      sel("pip-avatars-size", "Taille", [["small", "Petite"], ["medium", "Moyenne"], ["large", "Grande"], ["xlarge", "Très grande"]]) +
      chk("pip-show-chat", "Afficher le chat dans le PiP (fenêtre repliable ; décoché : simples notifications)");
    place(box, "slot-pip");
    PIP_FIELDS.forEach(([key, id, check]) => {
      const el = box.querySelector("#" + id);
      if (el) el.addEventListener("change", () => setPipSetting(key, check ? el.checked : el.value));
    });
    const pipChatBox = box.querySelector("#pip-show-chat");
    if (pipChatBox) {
      pipChatBox.checked = pipChatMode() === "window";
      pipChatBox.addEventListener("change", () => { if (typeof chatPrefs !== "undefined") chatPrefs.set({ pipMode: pipChatBox.checked ? "window" : "toast" }); });
    }
    syncSettingsUi();
  }
  const onChatShortcut = (event) => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === "KeyC") {
      event.preventDefault();
      toggleChatOverlay();
    }
  };
  document.addEventListener("keydown", onChatShortcut);
  head.querySelector(".chat-overlay-close").addEventListener("click", () => setChatOverlay(false));

  // Déplacement par l'en-tête.
  head.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    event.preventDefault();
    const startX = event.clientX - overlay.offsetLeft;
    const startY = event.clientY - overlay.offsetTop;
    head.setPointerCapture(event.pointerId);
    const move = (e) => {
      overlay.style.left = `${clamp(e.clientX - startX, 0, Math.max(0, stage.clientWidth - overlay.offsetWidth))}px`;
      overlay.style.top = `${clamp(e.clientY - startY, 0, Math.max(0, stage.clientHeight - overlay.offsetHeight))}px`;
    };
    const up = () => {
      head.removeEventListener("pointermove", move);
      head.removeEventListener("pointerup", up);
      head.removeEventListener("pointercancel", up);
      writeState({ [geoKey("x")]: overlay.offsetLeft, [geoKey("y")]: overlay.offsetTop });
    };
    head.addEventListener("pointermove", move);
    head.addEventListener("pointerup", up);
    head.addEventListener("pointercancel", up);
  });

  // Redimensionnement (poignée native CSS « resize ») : on mémorise la taille.
  if (typeof ResizeObserver === "function") {
    let first = true;
    new ResizeObserver(() => {
      if (first) { first = false; return; }
      if (overlay.classList.contains("hidden") || overlay.classList.contains("collapsed") || overlay.classList.contains("pip-hidden")) return;
      if (!overlay.offsetWidth || !overlay.offsetHeight) return;
      writeState({ [geoKey("w")]: overlay.offsetWidth, [geoKey("h")]: overlay.offsetHeight });
    }).observe(overlay);
  }
  window.addEventListener("resize", () => { if (!overlay.classList.contains("hidden")) applyGeometry(); });
  if (readState().on === true) setChatOverlay(true);

  // ---- Picture-in-picture ----
  let pipWindow = null;
  const placeholder = document.createElement("div");
  placeholder.className = "share-pip-placeholder hidden";
  placeholder.textContent = "Les partages sont dans la fenêtre flottante. Ferme-la pour les remettre ici.";
  stage.parentNode.insertBefore(placeholder, stage.nextSibling);

  function copyStyles(targetDoc) {
    [...document.styleSheets].forEach((sheet) => {
      try {
        // V35.33 : règles recopiées directement (aucun rechargement : la fenêtre est habillée tout de suite).
        let css = "";
        try { css = [...sheet.cssRules].map((rule) => rule.cssText).join("\n"); } catch (error) { css = ""; }
        if (css) {
          const style = targetDoc.createElement("style");
          style.textContent = css;
          targetDoc.head.append(style);
        } else if (sheet.href) {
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

  let speakersCanvas = null;
  let stopSpeakersTicker = () => {};
  function startSpeakersLayer() {
    speakersCanvas = document.createElement("canvas");
    speakersCanvas.className = "pip-speakers";
    stage.append(speakersCanvas);
    const paint = () => {
      const w = Math.max(1, stage.clientWidth), h = Math.max(1, stage.clientHeight);
      if (speakersCanvas.width !== w || speakersCanvas.height !== h) { speakersCanvas.width = w; speakersCanvas.height = h; }
      const ctx = speakersCanvas.getContext("2d");
      ctx.clearRect(0, 0, w, h);
      drawSpeakers(ctx, w, h, 1);
    };
    paint();
    stopSpeakersTicker = makeTicker(paint, 40); // ~25 images/s : les animations d'avatar restent fluides
  }
  function stopSpeakersLayer() {
    stopSpeakersTicker();
    stopSpeakersTicker = () => {};
    if (speakersCanvas) { speakersCanvas.remove(); speakersCanvas = null; }
  }

  // La même zone (tous les partages, avatars, chat) part soit dans le PiP, soit dans une fenêtre du navigateur.
  let stageMode = ""; // "pip" | "window"
  let callWatch = 0;

  // Un <video> qui change de document peut se mettre en pause : on le relance.
  const resumeVideos = () => stage.querySelectorAll("video").forEach((v) => { if (v.srcObject && v.paused) v.play().catch(() => {}); });

  function closePip() {
    const win = pipWindow;
    pipWindow = null;
    stageMode = "";
    clearInterval(callWatch);
    stopSpeakersLayer();
    placeholder.classList.add("hidden");
    stage.classList.remove("in-pip", "in-window");
    pipBtn.classList.remove("active");
    winBtn.classList.remove("active");
    winBtn.title = "Mettre tous les partages dans une nouvelle fenêtre";
    if (stage.parentNode !== placeholder.parentNode) placeholder.parentNode.insertBefore(stage, placeholder);
    resumeVideos();
    if (win && !win.closed) { try { win.close(); } catch (error) { /* déjà fermée */ } }
    window.dispatchEvent(new Event("resize"));
    if (!overlay.classList.contains("hidden")) applyGeometry(); else syncPipVisibility();
  }

  function mountStage(win, mode) {
    pipWindow = win;
    stageMode = mode;
    copyStyles(win.document);
    win.document.body.style.cssText = "margin:0;padding:0;background:#0a1424;height:100vh;min-height:0;overflow:hidden;";
    stage.classList.add("in-pip");
    stage.classList.toggle("in-window", mode === "window");
    win.document.body.append(stage);
    resumeVideos();
    startSpeakersLayer();
    placeholder.textContent = mode === "window"
      ? "Les partages sont dans une autre fenêtre. Ferme-la pour les remettre ici."
      : "Les partages sont dans la fenêtre flottante. Ferme-la pour les remettre ici.";
    placeholder.classList.remove("hidden");
    (mode === "window" ? winBtn : pipBtn).classList.add("active");
    if (mode === "window") winBtn.title = "Remettre les partages dans l'appel";
    win.addEventListener("pagehide", () => { if (pipWindow === win) closePip(); }, { once: true });
    // Session 30 : les raccourcis (avatars, micro, Alt+C…) restent actifs quand la fenêtre détachée a le focus :
    // ses touches sont rejouées sur la page principale (hors champs de saisie).
    ["keydown", "keyup"].forEach((type) => win.document.addEventListener(type, (event) => {
      const t = event.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const copy = new KeyboardEvent(type, { key: event.key, code: event.code, location: event.location, repeat: event.repeat, altKey: event.altKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, metaKey: event.metaKey, bubbles: true, cancelable: true });
      document.dispatchEvent(copy);
      if (copy.defaultPrevented) event.preventDefault();
    }));
    const board = stage.querySelector(".wb-tile");
    if (board && board.bindWindow) board.bindWindow(win.document); // Ctrl+V dans la fenêtre détachée
    win.addEventListener("resize", () => { if (!overlay.classList.contains("hidden")) applyGeometry(); });
    // Appel quitté : la fenêtre se referme et la zone revient à sa place.
    callWatch = setInterval(() => {
      const call = document.getElementById("call-screen");
      if (pipWindow && (pipWindow.closed || (call && call.classList.contains("hidden")))) closePip();
    }, 500);
    window.dispatchEvent(new Event("resize"));
    if (!overlay.classList.contains("hidden")) applyGeometry(); else syncPipVisibility();
  }

  async function openDocumentPip() {
    const w = clamp(Math.round(stage.clientWidth * 0.6) || 640, 320, 1280);
    const h = clamp(Math.round(stage.clientHeight * 0.6) || 360, 220, 900);
    mountStage(await window.documentPictureInPicture.requestWindow({ width: w, height: h }), "pip");
  }

  function openShareWindow() {
    const w = clamp(stage.clientWidth || 960, 640, 1600);
    const h = clamp(stage.clientHeight || 600, 400, 1000);
    const win = window.open("", "webrtc-call-shares-window", `popup,width=${w},height=${h}`);
    if (!win) {
      if (typeof setMediaStatus === "function") setMediaStatus("Le navigateur a bloqué la fenêtre des partages. Autorise les fenêtres pop-up pour ce site.");
      return;
    }
    const doc = win.document;
    doc.open();
    doc.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Partages — WebRTC Call</title></head><body></body></html>');
    doc.close();
    // Couleurs / thème posés sur <html> : repris à l'identique.
    [...document.documentElement.attributes].forEach((attr) => doc.documentElement.setAttribute(attr.name, attr.value));
    mountStage(win, "window");
  }

  winBtn.addEventListener("click", () => {
    const wasWindow = stageMode === "window";
    if (pipWindow) closePip();
    if (!wasWindow) openShareWindow();
  });
  // La fenêtre se ferme avec la page principale.
  window.addEventListener("pagehide", () => { if (pipWindow) closePip(); });

  // Minuteur de Worker : pas ralenti quand l'onglet passe en arrière-plan (ce qui est le cas d'usage du PiP).
  function makeTicker(fn, ms) {
    let worker = null, url = "", timer = 0;
    try {
      url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = fn;
    } catch (error) {
      timer = setInterval(fn, Math.max(ms, 100));
    }
    return () => {
      if (worker) { worker.terminate(); URL.revokeObjectURL(url); }
      if (timer) clearInterval(timer);
    };
  }

  // Participants affichés dans le PiP : leur avatar (ou caméra) est dessiné dans la fenêtre, selon les réglages.
  function collectSpeakers() {
    const all = pipSettings.avatars === "all";
    const withSelf = pipSettings.self === true;
    const sel = all
      ? (withSelf ? ".avatar-tile, #local-tile" : ".avatar-tile")
      : (withSelf ? ".avatar-tile.speaking, #local-tile.speaking" : ".avatar-tile.speaking");
    const tiles = new Set(document.querySelectorAll(sel));
    if (!withSelf) tiles.forEach((tile) => { if (tile.id === "local-tile") tiles.delete(tile); });
    return [...tiles].map((tile) => {
      const label = tile.querySelector(".video-label");
      const name = label ? label.textContent.trim() : "";
      const cam = tile.querySelector("video:not(.hidden)");
      const img = tile.querySelector("img.avatar-view:not(.hidden)");
      const cvs = tile.querySelector("canvas");
      let source = null;
      let animEl = null;
      if (cam && cam.videoWidth > 0 && cam.readyState >= 2) source = { el: cam, w: cam.videoWidth, h: cam.videoHeight };
      else if (img && img.complete && img.naturalWidth > 0) { source = { el: img, w: img.naturalWidth, h: img.naturalHeight }; animEl = img; }
      else if (cvs && cvs.width > 0) source = { el: cvs, w: cvs.width, h: cvs.height };
      const fb = tile.querySelector(".avatar-fallback");
      if (!animEl && !source && fb) animEl = fb;
      const bg = fb ? getComputedStyle(fb).backgroundColor : "";
      const color = (getComputedStyle(tile).getPropertyValue("--peer-color") || "").trim() || "#00d4ff";
      return { name, source, animEl, color, speaking: tile.classList.contains("speaking"), bg: bg && bg !== "rgba(0, 0, 0, 0)" ? bg : "#2b4265" };
    });
  }

  // Lit l'animation CSS en cours d'un avatar (transform + propriétés indépendantes scale / translate / rotate).
  function readAvatarAnim(el) {
    if (!el || !el.offsetWidth || !el.offsetHeight) return null;
    let cs;
    try { cs = getComputedStyle(el); } catch (error) { return null; }
    const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
    const m = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
    const tr = cs.transform || "none";
    if (tr !== "none") {
      const parts = (tr.match(/\(([^)]+)\)/) || [, ""])[1].split(",").map((v) => parseFloat(v));
      if (/^matrix3d/.test(tr) && parts.length === 16) { m.a = parts[0]; m.b = parts[1]; m.c = parts[4]; m.d = parts[5]; m.e = parts[12]; m.f = parts[13]; }
      else if (parts.length === 6) { [m.a, m.b, m.c, m.d, m.e, m.f] = parts; }
    }
    let sx = 1, sy = 1, tx = 0, ty = 0, rot = 0;
    if (cs.scale && cs.scale !== "none") { const p = cs.scale.split(/\s+/).map(parseFloat); sx = Number.isFinite(p[0]) ? p[0] : 1; sy = Number.isFinite(p[1]) ? p[1] : sx; }
    if (cs.translate && cs.translate !== "none") { const p = cs.translate.split(/\s+/); tx = num(p[0]); ty = num(p[1]); }
    if (cs.rotate && cs.rotate !== "none") { const v = parseFloat(cs.rotate); rot = /rad/.test(cs.rotate) ? v : v * Math.PI / 180; }
    const origin = (cs.transformOrigin || "").split(/\s+/);
    const ox = Number.isFinite(parseFloat(origin[0])) ? parseFloat(origin[0]) / el.offsetWidth : 0.5;
    const oy = Number.isFinite(parseFloat(origin[1])) ? parseFloat(origin[1]) / el.offsetHeight : 1;
    const identity = m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0 && sx === 1 && sy === 1 && !tx && !ty && !rot;
    return identity ? null : { m, sx, sy, tx, ty, rot, ox, oy, k: 1 / el.offsetWidth };
  }

  function shapePath(ctx, shape, x, y, size) {
    ctx.beginPath();
    if (shape === "circle") ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
    else {
      const r = shape === "rounded" ? size * 0.22 : 0;
      if (r > 0 && typeof ctx.roundRect === "function") ctx.roundRect(x, y, size, size, r);
      else if (r > 0) {
        ctx.moveTo(x + r, y); ctx.arcTo(x + size, y, x + size, y + size, r); ctx.arcTo(x + size, y + size, x, y + size, r);
        ctx.arcTo(x, y + size, x, y, r); ctx.arcTo(x, y, x + size, y, r); ctx.closePath();
      } else ctx.rect(x, y, size, size);
    }
  }

  function drawSpeakers(ctx, w, h, k) {
    if (pipSettings.avatars === "off") return;
    const list = collectSpeakers();
    if (!list.length) return;
    const factor = { small: 0.11, medium: 0.16, large: 0.24, xlarge: 0.34 }[pipSettings.size] || 0.16;
    const shape = ["circle", "rounded", "square", "none"].includes(pipSettings.shape) ? pipSettings.shape : "circle";
    const showNames = pipSettings.names !== false;
    const showBorder = pipSettings.border !== false && shape !== "none";
    const glow = pipSettings.border !== false && shape === "none"; // sans forme : le contour suit la silhouette de l'image
    const animate = pipSettings.anim !== false;
    const pos = String(pipSettings.pos || "bottom");
    const horiz = pos.includes("left") ? "L" : pos.includes("right") ? "R" : "C";
    const vert = pos.includes("top") ? "T" : pos.includes("bottom") ? "B" : "M";
    const column = pipSettings.layout === "column" || (pipSettings.layout !== "row" && horiz !== "C" && vert === "M");
    let size = Math.round(clamp(h * factor, 36, 220) * (k || 1));
    const nameH = (s) => (showNames ? Math.max(10, Math.round(s * 0.2)) + 6 : 0);
    let gap = Math.round(size * 0.22);
    // Beaucoup de participants : on réduit pour que la rangée (ou la colonne) tienne dans la fenêtre.
    const fits = (s, g) => (column
      ? list.length * (s + nameH(s)) + (list.length - 1) * g <= h - 16
      : list.length * s + (list.length - 1) * g <= w - 16);
    while (!fits(size, gap) && size > 24) { size -= 2; gap = Math.round(size * 0.22); }
    const itemH = size + nameH(size);
    const pad = animate ? Math.round(size * 0.14) : 0; // marge pour que le rebond ne sorte pas de la fenêtre
    const total = column ? list.length * itemH + (list.length - 1) * gap : list.length * size + (list.length - 1) * gap;
    const edge = 8;
    let x, y;
    if (column) {
      x = horiz === "L" ? edge : horiz === "R" ? w - size - edge : (w - size) / 2;
      y = vert === "T" ? edge + pad : vert === "B" ? h - total - edge - pad : (h - total) / 2;
    } else {
      x = horiz === "L" ? edge : horiz === "R" ? w - total - edge : (w - total) / 2;
      y = vert === "T" ? edge + pad : vert === "B" ? h - itemH - edge - pad : (h - itemH) / 2;
    }
    x = Math.max(edge / 2, x);
    list.forEach((sp) => {
      const cx = x + size / 2, cy = y + size / 2;
      ctx.save();
      ctx.globalAlpha = pipSettings.avatars === "all" && pipSettings.dimIdle !== false && !sp.speaking ? 0.55 : 1; // « tous » : ceux qui se taisent sont atténués
      // Animation : on applique la pose CSS actuelle de l'avatar (rebond, pulsation, secousse…) à tout le dessin.
      const an = animate ? readAvatarAnim(sp.animEl) : null;
      if (an) {
        const px = x + an.ox * size, py = y + an.oy * size, kk = size * an.k;
        ctx.translate(px, py);
        ctx.translate(an.tx * kk, an.ty * kk);
        if (an.rot) ctx.rotate(an.rot);
        ctx.scale(an.sx, an.sy);
        ctx.transform(an.m.a, an.m.b, an.m.c, an.m.d, an.m.e * kk, an.m.f * kk);
        ctx.translate(-px, -py);
      }
      ctx.save();
      if (shape !== "none") {
        shapePath(ctx, shape, x, y, size);
        ctx.clip();
        ctx.fillStyle = sp.bg;
        ctx.fillRect(x, y, size, size);
      }
      if (sp.source) {
        // Avec une forme : « cover » (on remplit). Sans forme : on garde les proportions de l'image (« contain »), sans fond.
        const fit = shape === "none" ? Math.min(size / sp.source.w, size / sp.source.h) : Math.max(size / sp.source.w, size / sp.source.h);
        const dw = sp.source.w * fit, dh = sp.source.h * fit;
        try {
          if (glow) {
            ctx.shadowColor = sp.color;
            ctx.shadowBlur = Math.max(4, Math.round(size * 0.07));
            ctx.drawImage(sp.source.el, cx - dw / 2, cy - dh / 2, dw, dh);
            ctx.drawImage(sp.source.el, cx - dw / 2, cy - dh / 2, dw, dh); // 2e passe : le halo devient un vrai contour
            ctx.shadowBlur = 0;
            ctx.shadowColor = "transparent";
          }
          ctx.drawImage(sp.source.el, cx - dw / 2, cy - dh / 2, dw, dh);
        } catch (error) { /* pas prête */ }
      } else {
        if (shape === "none") {
          shapePath(ctx, "circle", x, y, size); ctx.fillStyle = sp.bg; ctx.fill();
          if (glow) { ctx.lineWidth = Math.max(3, size * 0.06); ctx.strokeStyle = sp.color; ctx.stroke(); }
        }
        ctx.fillStyle = "#fff";
        ctx.font = `bold ${Math.round(size * 0.5)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText((sp.name || "?").charAt(0).toUpperCase(), cx, cy);
      }
      ctx.restore();
      if (showBorder) {
        ctx.lineWidth = Math.max(3, size * 0.06);
        ctx.strokeStyle = sp.color;
        shapePath(ctx, shape, x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, size - ctx.lineWidth);
        ctx.stroke();
      }
      ctx.restore();
      if (showNames && sp.name) {
        ctx.save();
        ctx.globalAlpha = pipSettings.avatars === "all" && pipSettings.dimIdle !== false && !sp.speaking ? 0.55 : 1;
        ctx.font = `${Math.max(10, Math.round(size * 0.2))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(0,0,0,0.8)";
        ctx.strokeText(sp.name, cx, y + size + 3);
        ctx.fillStyle = "#fff";
        ctx.fillText(sp.name, cx, y + size + 3);
        ctx.restore();
      }
      if (column) y += itemH + gap; else x += size + gap;
    });
  }

  // Chat flottant ouvert : ses derniers messages sont aussi dessinés dans l'image PiP (repli canvas).
  function drawChatOverlay(ctx, rect, k) {
    if (overlay.classList.contains("hidden") || pipChatMode() !== "window") return;
    const lines = [...mirror.children].slice(-8).map((node) => (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean);
    const x = overlay.offsetLeft * k, y = overlay.offsetTop * k, w = overlay.offsetWidth * k, h = overlay.offsetHeight * k;
    ctx.fillStyle = "rgba(10, 20, 38, 0.82)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "#2b4265";
    ctx.strokeRect(x, y, w, h);
    const fs = Math.max(11, Math.round(13 * k));
    ctx.font = `${fs}px sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#e6f0ff";
    const wrapped = [];
    lines.forEach((line) => {
      let cur = "";
      line.split(" ").forEach((word) => {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > w - 16 && cur) { wrapped.push(cur); cur = word; } else cur = test;
      });
      if (cur) wrapped.push(cur);
      wrapped.push("");
    });
    const maxLines = Math.max(1, Math.floor((h - 12) / (fs + 3)));
    wrapped.slice(-maxLines).forEach((line, i) => ctx.fillText(line, x + 8, y + 6 + i * (fs + 3), w - 16));
  }

  // Repli sans Document PiP (Firefox, Safari, Chrome en http…) : TOUS les partages visibles sont composés dans un
  // canvas, à leur position dans la zone, puis affichés par le PiP vidéo standard (une seule fenêtre pour l'ensemble).
  let composite = null;
  function stopComposite() {
    if (!composite) return;
    const c = composite;
    composite = null;
    c.stopTicker();
    c.stream.getTracks().forEach((track) => track.stop());
    c.video.srcObject = null;
    c.video.remove();
    pipBtn.classList.remove("active");
  }

  function drawComposite(c) {
    const ctx = c.canvas.getContext("2d");
    const rect = stage.getBoundingClientRect();
    const sw = Math.max(1, rect.width || stage.clientWidth || 1280);
    const sh = Math.max(1, rect.height || stage.clientHeight || 720);
    const scale = Math.min(1, 1280 / sw);
    const w = Math.round(sw * scale), h = Math.round(sh * scale);
    if (c.canvas.width !== w || c.canvas.height !== h) { c.canvas.width = w; c.canvas.height = h; }
    ctx.fillStyle = "#0a1424";
    ctx.fillRect(0, 0, w, h);
    const videos = [...stage.querySelectorAll("video")].filter((v) => v.videoWidth > 0 && v.readyState >= 2 && !v.classList.contains("hidden") && !v.closest(".hidden"));
    // Session 30 : même ordre d'empilement que dans l'appel (priorité de partage = z-index de la tuile), pas l'ordre du DOM.
    const stackOf = (v) => {
      const tile = v.closest(".share-tile, .local-share-tile, .video-tile") || v;
      const z = parseInt(getComputedStyle(tile).zIndex, 10);
      return Number.isFinite(z) ? z : 0;
    };
    videos.map((v, i) => ({ v, i, z: stackOf(v) })).sort((a, b) => a.z - b.z || a.i - b.i).map((o) => o.v).forEach((v) => {
      const r = v.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      const bx = (r.left - rect.left) * scale, by = (r.top - rect.top) * scale, bw = r.width * scale, bh = r.height * scale;
      const fit = Math.min(bw / v.videoWidth, bh / v.videoHeight);
      const dw = v.videoWidth * fit, dh = v.videoHeight * fit;
      try { ctx.drawImage(v, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh); } catch (error) { /* image pas prête */ }
    });
    drawChatOverlay(ctx, rect, scale);
    drawSpeakers(ctx, w, h, scale);
  }

  async function openVideoPip() {
    if (composite) {
      if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {});
      stopComposite();
      return;
    }
    const playing = [...stage.querySelectorAll("video")].some((v) => v.videoWidth > 0 && v.readyState >= 2 && !v.closest(".hidden"));
    if (!playing) throw new Error("Picture-in-picture : aucun partage en cours à afficher.");
    if (typeof HTMLCanvasElement.prototype.captureStream !== "function") throw new Error("Picture-in-picture : non disponible sur ce navigateur.");
    const canvas = document.createElement("canvas");
    canvas.width = 1280; canvas.height = 720;
    const stream = canvas.captureStream(15);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    video.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none;";
    document.body.append(video);
    const c = { canvas, stream, video, stopTicker: () => {} };
    composite = c;
    drawComposite(c);
    await video.play();
    c.stopTicker = makeTicker(() => drawComposite(c), 66);
    video.addEventListener("leavepictureinpicture", stopComposite, { once: true });
    try {
      await video.requestPictureInPicture();
    } catch (error) {
      stopComposite();
      throw error;
    }
    pipBtn.classList.add("active");
  }

  function notify(text) {
    if (typeof setMediaStatus === "function") setMediaStatus(text); // message transitoire (préfixe « Picture-in-picture »)
  }

  pipBtn.addEventListener("click", async () => {
    try {
      if (pipWindow) { closePip(); return; }
      if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === "function") {
        await openDocumentPip();
      } else if (document.pictureInPictureEnabled) {
        await openVideoPip();
      } else {
        notify("Picture-in-picture : non disponible ici (Chrome/Edge en HTTPS requis).");
      }
    } catch (error) {
      notify(error && /^Picture-in-picture/.test(error.message) ? error.message : "Picture-in-picture : impossible (" + (error && error.name ? error.name : "erreur") + ").");
    }
  });
})();
