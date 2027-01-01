(function () {
  "use strict";

  // Fenêtre dédiée aux presets d'avatars (lot A5). Elle partage IndexedDB/OPFS avec
  // l'appel (même origine) et le prévient par BroadcastChannel à chaque changement.
  const CHANNEL_NAME = "webrtc-call-avatar-presets";
  const PREFERENCES_KEY = "webrtc-call-avatar-preferences-v1";
  const ACTIVE_KEY = "webrtc-call-avatar-active-preset-v1";
  const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
  const DATA_URL_PATTERN = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

  const store = window.AvatarStore;
  const anim = window.AvatarAnim;
  const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(CHANNEL_NAME) : null;
  const $ = (id) => document.getElementById(id);

  const statusEl = $("ap-status");
  const listEl = $("ap-list");
  const editorEl = $("ap-editor");
  const previewPane = $("ap-preview-pane");
  const previewImage = $("ap-preview-image");
  const previewFallback = $("ap-preview-fallback");
  const nameInput = $("ap-name");
  const animateInput = $("ap-animate");
  const dimInput = $("ap-dim");
  const simulateInput = $("ap-simulate");
  const holdInput = $("ap-hold-speaking");
  const bgUndoBtn = $("ap-bg-undo");

  const animInputs = {
    amplitude: $("ap-amplitude"),
    speed: $("ap-speed"),
    randomness: $("ap-randomness"),
    spring: $("ap-spring"),
    springMs: $("ap-spring-ms"),
    dimOpacity: $("ap-dim-opacity"),
    dimGray: $("ap-dim-gray"),
    fadeIn: $("ap-fade-in"),
    fadeOut: $("ap-fade-out"),
  };
  const units = {
    amplitude: "", speed: " ms", randomness: " %", spring: " %", springMs: " ms",
    dimOpacity: " %", dimGray: " %", fadeIn: " ms", fadeOut: " ms",
  };

  let presets = [];
  let selectedId = "";
  let previewSpeaking = false;
  let previewTimer = 0;
  let bgUndo = null;
  let saveTimer = 0;

  function setStatus(message) {
    statusEl.textContent = message || "";
  }

  function notify(type, extra) {
    if (channel) channel.postMessage({ type, ...(extra || {}) });
  }

  function readPreferences() {
    try {
      const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "{}");
      return {
        bounce: stored.bounce === true,
        dimIdle: stored.dimIdle !== false,
      };
    } catch {
      return { bounce: false, dimIdle: true };
    }
  }

  function writePreferences() {
    try {
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify({
        bounce: animateInput.checked,
        dimIdle: dimInput.checked,
      }));
    } catch (error) {
      setStatus("Impossible d'enregistrer les préférences sur cet appareil.");
    }
  }

  function selected() {
    return presets.find((preset) => preset.id === selectedId) || null;
  }

  async function refreshQuota() {
    const target = $("ap-quota");
    try {
      if (navigator.storage && typeof navigator.storage.estimate === "function") {
        const estimate = await navigator.storage.estimate();
        const usedMb = (estimate.usage / (1024 * 1024)).toFixed(1);
        const quotaMb = Math.round(estimate.quota / (1024 * 1024));
        target.textContent = `Stockage utilisé : ${usedMb} Mo sur ${quotaMb} Mo disponibles.`;
        return;
      }
    } catch {}
    target.textContent = "";
  }

  function renderList() {
    listEl.replaceChildren();
    presets.forEach((preset) => {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = preset.name;
      if (preset.id === selectedId) button.setAttribute("aria-current", "true");
      button.addEventListener("click", () => selectPreset(preset.id));
      item.appendChild(button);
      listEl.appendChild(item);
    });
  }

  function renderEditor() {
    const preset = selected();
    editorEl.hidden = !preset;
    previewPane.hidden = !preset;
    if (!preset) return;
    const values = anim.normalize(preset.anim);
    nameInput.value = preset.name;
    $("ap-shortcut").value = preset.shortcut || "";
    $("ap-style").value = values.style;
    $("ap-spring-mode").value = values.springMode;
    $("ap-spring-on").value = values.springOn;
    for (const [id, src] of [
      ["ap-idle-thumb", preset.idle],
      ["ap-talking-thumb", preset.talking],
      ["ap-muted-thumb", preset.mutedImage],
      ["ap-deafened-thumb", preset.deafenedImage],
    ]) {
      const thumb = $(id);
      if (src) { thumb.src = src; thumb.hidden = false; } else { thumb.removeAttribute("src"); thumb.hidden = true; }
    }
    Object.keys(animInputs).forEach((key) => {
      animInputs[key].value = String(values[key]);
      updateOutput(key, values[key]);
    });
    const preferences = readPreferences();
    animateInput.checked = preferences.bounce;
    dimInput.checked = preferences.dimIdle;
    bgUndoBtn.hidden = !bgUndo;
    renderPreview();
  }

  function updateOutput(key, value) {
    const output = animInputs[key].parentElement.querySelector("output");
    if (output) output.textContent = `${value}${units[key]}`;
  }

  function currentAnim() {
    const raw = { style: $("ap-style").value, springMode: $("ap-spring-mode").value, springOn: $("ap-spring-on").value };
    Object.keys(animInputs).forEach((key) => { raw[key] = animInputs[key].value; });
    return anim.normalize(raw);
  }

  function renderPreview() {
    const preset = selected();
    if (!preset) return;
    const speaking = holdInput.checked || previewSpeaking;
    const stateValue = $("ap-preview-state") ? $("ap-preview-state").value : "normal";
    const source = anim.pickImage(preset, {
      speaking,
      muted: stateValue === "muted" || stateValue === "deafened",
      deafened: stateValue === "deafened",
    });
    if (source && DATA_URL_PATTERN.test(source)) {
      previewImage.src = source;
      previewImage.hidden = false;
      previewFallback.hidden = true;
    } else {
      previewImage.removeAttribute("src");
      previewImage.hidden = true;
      previewFallback.hidden = false;
    }
    anim.apply([previewImage, previewFallback], speaking, preset.anim, {
      animate: animateInput.checked,
      dim: dimInput.checked,
    });
  }

  function restartSimulation() {
    clearTimeout(previewTimer);
    previewTimer = 0;
    previewSpeaking = false;
    if (!simulateInput.checked || holdInput.checked) {
      renderPreview();
      return;
    }
    const step = () => {
      previewSpeaking = !previewSpeaking;
      renderPreview();
      previewTimer = setTimeout(step, previewSpeaking ? 2200 : 1400);
    };
    step();
  }

  async function persist(preset) {
    try {
      await store.savePreset(preset);
      notify("presets-changed", { id: preset.id });
      refreshQuota();
    } catch (error) {
      console.error("Impossible d'enregistrer le preset:", error);
      setStatus("Impossible d'enregistrer ce preset sur cet appareil.");
    }
  }

  function schedulePersist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const preset = selected();
      if (preset) persist(preset);
    }, 250);
  }

  function selectPreset(id) {
    selectedId = id;
    bgUndo = null;
    renderList();
    renderEditor();
    restartSimulation();
  }

  async function loadPresets() {
    if (!store || !store.isStorageSupported || !store.isStorageSupported()) {
      setStatus("Le stockage des avatars n'est pas disponible dans ce navigateur.");
      return;
    }
    presets = (await store.listPresets()).map(normalizePreset);
    if (!presets.length) {
      const created = await store.savePreset({ id: store.makeId(), name: "Avatar 1", anim: anim.normalize() });
      presets = [normalizePreset(created)];
      notify("presets-changed", { id: created.id });
    }
    let active = "";
    try { active = localStorage.getItem(ACTIVE_KEY) || ""; } catch {}
    selectedId = presets.some((preset) => preset.id === active) ? active : presets[0].id;
    renderList();
    renderEditor();
    restartSimulation();
    refreshQuota();
  }

  function normalizePreset(preset) {
    return {
      ...preset,
      name: String(preset.name || "Avatar").slice(0, 80),
      idle: DATA_URL_PATTERN.test(preset.idle || "") ? preset.idle : "",
      talking: DATA_URL_PATTERN.test(preset.talking || "") ? preset.talking : "",
      mutedImage: DATA_URL_PATTERN.test(preset.mutedImage || "") ? preset.mutedImage : "",
      deafenedImage: DATA_URL_PATTERN.test(preset.deafenedImage || "") ? preset.deafenedImage : "",
      anim: anim.normalize(preset.anim),
      originals: preset.originals || {},
    };
  }

  async function newPreset(source) {
    const base = source || {};
    const preset = normalizePreset({
      id: store.makeId(),
      name: base.name || `Avatar ${presets.length + 1}`,
      idle: base.idle || "",
      talking: base.talking || "",
      mutedImage: base.mutedImage || "",
      deafenedImage: base.deafenedImage || "",
      anim: base.anim || anim.normalize(),
      createdAt: Date.now(),
    });
    presets.push(preset);
    await persist(preset);
    selectPreset(preset.id);
    return preset;
  }

  async function removePreset() {
    const preset = selected();
    if (!preset) return;
    if (presets.length <= 1) {
      setStatus("Garde au moins un preset d'avatars.");
      return;
    }
    if (!window.confirm(`Supprimer le preset « ${preset.name} » ?`)) return;
    try {
      await store.deletePreset(preset.id);
    } catch (error) {
      console.error("Impossible de supprimer le preset:", error);
    }
    presets = presets.filter((candidate) => candidate.id !== preset.id);
    notify("presets-changed", { id: presets[0].id, deleted: preset.id });
    selectPreset(presets[0].id);
    refreshQuota();
  }

  function loadImage(source) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Image illisible."));
      image.src = source;
    });
  }

  async function removeBackground(dataUrl, tolerance) {
    const image = await loadImage(dataUrl);
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    const result = window.AvatarBackground.removeSolidBackground(pixels.data, width, height, tolerance);
    if (result.reason !== "ok") return { dataUrl, reason: result.reason, changed: false };
    context.putImageData(pixels, 0, 0);
    const output = canvas.toDataURL("image/webp", 0.92);
    if (!DATA_URL_PATTERN.test(output) || output.length > 350000) {
      return { dataUrl, reason: "too-large", changed: false };
    }
    return { dataUrl: output, reason: "ok", changed: true };
  }

  const BACKGROUND_MESSAGES = {
    "no-solid-background": "pas de fond uni détecté, image gardée telle quelle",
    "already-transparent": "l'image est déjà transparente",
    "too-much": "détourage trop agressif, baisse la tolérance",
    "nothing-removed": "aucun pixel de fond retiré",
    "too-large": "image détourée trop volumineuse, original gardé",
    invalid: "détourage impossible sur cette image",
  };

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} Mo`;
    return `${Math.max(1, Math.round(value / 1024))} Ko`;
  }

  async function importImage(input, key) {
    const preset = selected();
    const file = input.files && input.files[0];
    if (!preset || !file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      setStatus("Choisis un PNG, JPEG, GIF ou WebP.");
      input.value = "";
      return;
    }
    try {
      const validation = await store.validateFile(file);
      setStatus("Traitement de l'image…");
      const generated = await store.generateProxy(file, (step) => {
        if (step && step.stage === "decode") setStatus(`Lecture de l'animation : ${step.done}/${step.total} images…`);
        else if (step && step.stage === "encode") setStatus(`Compression de l'animation (essai ${step.attempt})…`);
      });
      let proxy = generated.dataUrl;
      if (!DATA_URL_PATTERN.test(proxy)) throw new Error("Format d'image non reconnu ou proxy trop volumineux.");
      const notes = [];
      bgUndo = null;
      if (generated.animationLost) notes.push("animation illisible par le navigateur : première image conservée");
      if (generated.animated) {
        if ($("ap-remove-bg").checked) notes.push("détourage ignoré : il aplatirait l'animation");
        if (generated.compressed) {
          notes.push(`animation conservée et compressée de ${formatBytes(generated.originalBytes)} à ${formatBytes(generated.proxyBytes)}, ${generated.width}×${generated.height}, ${generated.frames} images`);
        } else {
          notes.push("animation conservée");
        }
      } else if ($("ap-remove-bg").checked) {
        try {
          const cleaned = await removeBackground(proxy, Number($("ap-remove-bg-tolerance").value));
          if (cleaned.changed) {
            bgUndo = { key, previous: proxy };
            proxy = cleaned.dataUrl;
            notes.push("fond supprimé");
          } else if (BACKGROUND_MESSAGES[cleaned.reason]) {
            notes.push(BACKGROUND_MESSAGES[cleaned.reason]);
          }
        } catch (error) {
          console.error("Détourage impossible:", error);
          notes.push("détourage impossible, image gardée telle quelle");
        }
      }
      if (store.isOpfsSupported && store.isOpfsSupported() && typeof store.writeOriginal === "function") {
        try {
          await store.ensureQuota(file.size);
          const original = await store.writeOriginal(preset.id, key, file, validation.type);
          if (original) {
            const previous = preset.originals && preset.originals[key];
            if (previous && previous.name) await store.removeOriginal(previous.name);
            preset.originals = { ...(preset.originals || {}), [key]: original };
          }
        } catch (storageError) {
          notes.push(storageError && storageError.message ? storageError.message : "original non conservé");
        }
      }
      preset[key] = proxy;
      await persist(preset);
      renderEditor();
      setStatus(notes.length ? `Image chargée (${notes.join(" ; ")}).` : "Image chargée.");
    } catch (error) {
      console.error("Erreur d'import:", error);
      setStatus(error && error.message ? error.message : "Fichier image invalide ou illisible.");
    }
    input.value = "";
  }

  function exportPreset() {
    const preset = selected();
    if (!preset) return;
    const payload = {
      format: "webrtc-call-avatar-preset",
      version: 1,
      name: preset.name,
      idle: preset.idle,
      talking: preset.talking,
      mutedImage: preset.mutedImage || "",
      deafenedImage: preset.deafenedImage || "",
      anim: anim.normalize(preset.anim),
    };
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${preset.name.replace(/[^\w.-]+/g, "_") || "avatar"}.preset.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    setStatus("Preset exporté.");
  }

  async function importPresetFile(file) {
    if (!file) return;
    try {
      if (file.size > 3 * 1024 * 1024) throw new Error("Fichier de preset trop volumineux.");
      const data = JSON.parse(await file.text());
      if (!data || data.format !== "webrtc-call-avatar-preset") throw new Error("Ce fichier n'est pas un preset d'avatars.");
      const idle = DATA_URL_PATTERN.test(data.idle || "") && data.idle.length <= 350000 ? data.idle : "";
      const talking = DATA_URL_PATTERN.test(data.talking || "") && data.talking.length <= 350000 ? data.talking : "";
      const mutedImage = DATA_URL_PATTERN.test(data.mutedImage || "") && data.mutedImage.length <= 350000 ? data.mutedImage : "";
      const deafenedImage = DATA_URL_PATTERN.test(data.deafenedImage || "") && data.deafenedImage.length <= 350000 ? data.deafenedImage : "";
      await newPreset({
        name: String(data.name || "Avatar importé").slice(0, 80),
        idle,
        talking,
        mutedImage,
        deafenedImage,
        anim: anim.normalize(data.anim),
      });
      setStatus("Preset importé.");
    } catch (error) {
      setStatus(error && error.message ? error.message : "Import impossible.");
    }
  }

  function bind() {
    $("ap-new").addEventListener("click", () => newPreset());
    $("ap-duplicate").addEventListener("click", () => {
      const preset = selected();
      if (preset) newPreset({ ...preset, name: `${preset.name} (copie)`.slice(0, 80) });
    });
    $("ap-delete").addEventListener("click", removePreset);
    $("ap-export").addEventListener("click", exportPreset);
    $("ap-import").addEventListener("change", (event) => {
      importPresetFile(event.target.files && event.target.files[0]);
      event.target.value = "";
    });
    const shortcutInput = $("ap-shortcut");
    const shortcutSet = $("ap-shortcut-set");
    let capturing = false;
    function stopCapture() {
      capturing = false;
      shortcutSet.textContent = "Définir";
      document.removeEventListener("keydown", onCaptureKey, true);
    }
    function onCaptureKey(event) {
      const shortcuts = window.AvatarShortcuts;
      if (event.key === "Escape") { event.preventDefault(); stopCapture(); return; }
      const combo = shortcuts.comboFromEvent(event);
      if (!combo) return;
      event.preventDefault();
      event.stopPropagation();
      const preset = selected();
      stopCapture();
      if (!preset) return;
      const check = shortcuts.validate(combo);
      if (!check.ok) { setStatus(check.reason); return; }
      const conflict = shortcuts.findConflict(presets, preset.id, check.combo);
      if (conflict) { setStatus(`${check.combo} est déjà utilisé par « ${conflict.name} ».`); return; }
      preset.shortcut = check.combo;
      shortcutInput.value = check.combo;
      setStatus(`Raccourci ${check.combo} défini pour « ${preset.name} ».`);
      persist(preset);
    }
    shortcutSet.addEventListener("click", () => {
      if (capturing) { stopCapture(); return; }
      capturing = true;
      shortcutSet.textContent = "Appuie sur la combinaison… (Échap pour annuler)";
      document.addEventListener("keydown", onCaptureKey, true);
    });
    $("ap-shortcut-clear").addEventListener("click", () => {
      const preset = selected();
      if (!preset) return;
      stopCapture();
      preset.shortcut = "";
      shortcutInput.value = "";
      setStatus("Raccourci retiré.");
      persist(preset);
    });
    nameInput.addEventListener("input", () => {
      const preset = selected();
      if (!preset) return;
      preset.name = nameInput.value.trim().slice(0, 80) || preset.name;
      renderList();
      schedulePersist();
    });
    $("ap-idle-input").addEventListener("change", (event) => importImage(event.target, "idle"));
    $("ap-talking-input").addEventListener("change", (event) => importImage(event.target, "talking"));
    $("ap-muted-input").addEventListener("change", (event) => importImage(event.target, "mutedImage"));
    $("ap-deafened-input").addEventListener("change", (event) => importImage(event.target, "deafenedImage"));
    for (const [buttonId, key] of [["ap-muted-clear", "mutedImage"], ["ap-deafened-clear", "deafenedImage"]]) {
      $(buttonId).addEventListener("click", async () => {
        const preset = selected();
        if (!preset || !preset[key]) return;
        preset[key] = "";
        await persist(preset);
        renderEditor();
        setStatus("Image retirée : l'avatar normal sera utilisé.");
      });
    }
    $("ap-preview-state").addEventListener("change", renderPreview);
    $("ap-remove-bg-tolerance").addEventListener("input", (event) => {
      $("ap-remove-bg-tolerance-value").textContent = event.target.value;
    });
    bgUndoBtn.addEventListener("click", async () => {
      const preset = selected();
      if (!preset || !bgUndo) return;
      preset[bgUndo.key] = bgUndo.previous;
      bgUndo = null;
      await persist(preset);
      renderEditor();
      setStatus("Détourage annulé.");
    });
    const onAnimChange = () => {
      const preset = selected();
      if (!preset) return;
      preset.anim = currentAnim();
      Object.keys(animInputs).forEach((key) => updateOutput(key, preset.anim[key]));
      renderPreview();
      schedulePersist();
    };
    $("ap-style").addEventListener("change", onAnimChange);
    $("ap-spring-mode").addEventListener("change", onAnimChange);
    $("ap-spring-on").addEventListener("change", onAnimChange);
    Object.values(animInputs).forEach((input) => input.addEventListener("input", onAnimChange));
    [animateInput, dimInput].forEach((input) => input.addEventListener("change", () => {
      writePreferences();
      notify("presets-changed", { id: selectedId });
      renderPreview();
    }));
    simulateInput.addEventListener("change", restartSimulation);
    holdInput.addEventListener("change", restartSimulation);
    $("ap-reset-anim").addEventListener("click", () => {
      const preset = selected();
      if (!preset) return;
      preset.anim = anim.normalize();
      renderEditor();
      schedulePersist();
    });
    $("ap-use").addEventListener("click", () => {
      try { localStorage.setItem(ACTIVE_KEY, selectedId); } catch {}
      notify("select-preset", { id: selectedId });
      setStatus("Preset appliqué dans l'appel.");
    });
    if (channel) {
      channel.addEventListener("message", (event) => {
        // Un autre onglet a modifié les presets : on se resynchronise.
        if (event.data && event.data.type === "presets-changed" && event.data.source === "call") loadPresets();
      });
    }
  }

  bind();
  loadPresets().catch((error) => {
    console.error("Impossible de charger les presets:", error);
    setStatus("Impossible de charger les presets d'avatars.");
  });
})();
