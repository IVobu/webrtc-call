// Accueil : les 4 images de l'avatar actif, chargeables directement.
(function () {
  "use strict";
  const row = document.getElementById("home-state-row");
  if (!row) return;
  const SLOTS = [["talking", "Parle"], ["idle", "Repos"], ["mutedImage", "Micro coupé"], ["deafenedImage", "Sourd"]];
  const views = SLOTS.map(([key, label]) => {
    const box = document.createElement("label");
    box.className = "home-state";
    const image = document.createElement("img");
    image.alt = "";
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/gif,image/webp";
    const action = document.createElement("span");
    action.className = "home-state-action";
    action.textContent = "Choisir";
    box.append(label, image, action, input);
    row.append(box);
    input.addEventListener("change", () => load(key, input));
    return [key, image];
  });
  function refresh() {
    const preset = getActiveAvatarPreset();
    views.forEach(([key, image]) => {
      const source = (preset && preset[key]) || "";
      if (source) image.src = source; else image.removeAttribute("src");
    });
  }
  async function load(key, input) {
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const store = getAvatarStore();
      await store.validateFile(file);
      const generated = await store.generateProxy(file);
      if (!getActiveAvatarPreset()) createAvatarPreset();
      const preset = getActiveAvatarPreset();
      preset[key] = generated.dataUrl;
      await store.savePreset(preset);
      selectAvatarPreset(preset.id);
      new BroadcastChannel(AVATAR_PRESET_CHANNEL).postMessage({ type: "presets-changed", id: preset.id });
      refresh();
    } catch (error) {
      console.error("Image d'avatar refusée:", error);
      alert("Image impossible à charger : " + (error && error.message ? error.message : error));
    }
    input.value = "";
  }
  const render = window.renderAvatarPresetGrids;
  window.renderAvatarPresetGrids = function () { const result = render.apply(this, arguments); refresh(); return result; };
  refresh();
})();

// V35.28 : installation depuis le site (le bouton n'apparaît que si le navigateur la propose).
(function () {
  const button = document.getElementById("install-app-btn");
  if (!button || typeof window.addEventListener !== "function") return;
  let pending = null;
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    pending = event;
    button.hidden = false;
  });
  button.addEventListener("click", async () => {
    if (!pending) return;
    const prompt = pending;
    pending = null;
    button.hidden = true;
    await prompt.prompt();
  });
  window.addEventListener("appinstalled", () => { button.hidden = true; });
})();
