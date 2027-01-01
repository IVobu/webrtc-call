/* Session 32 : utiliser une emote comme image d'avatar.
 *
 * Une emote choisie (bibliothèque du chat, récentes, lien ou ID 7tv:/twitch:/discord:/bttv:) est téléchargée
 * puis transformée en File : elle suit ensuite EXACTEMENT le même chemin qu'une image importée depuis le disque
 * (réduction, compression des animations, stockage, envoi aux autres, source OBS). Rien n'est stocké en plus.
 *
 * Utilisé par la page principale (Réglages avatar de l'appel) et par la fenêtre Reactive (avatar-presets.html).
 */
(function (root) {
  "use strict";

  var LIB_KEY = "webrtc-call-emotes-v1";
  var ALLOWED = ["image/png", "image/jpeg", "image/gif", "image/webp"];
  var MAX_BYTES = 8 * 1024 * 1024;
  var HOSTS = [
    ["cdn.discordapp.com", /^\/emojis\//], ["media.discordapp.net", /^\/emojis\//],
    ["static-cdn.jtvnw.net", /^\/emoticons\//], ["cdn.7tv.app", /^\/emote\//],
    ["cdn.betterttv.net", /^\/emote\//], ["cdn.frankerfacez.com", /^\/(emoticon|emote)\//],
    ["media.tenor.com", /\.(gif|webp|png)$/i], ["media1.tenor.com", /\.(gif|webp|png)$/i],
    ["giphy.com", /\.(gif|webp|png)$/i], ["klipy.com", /\.(gif|webp|png)$/i],
  ];

  function emoteUrl(raw) {
    var url;
    try { url = new URL(String(raw || "")); } catch (error) { return ""; }
    if (url.protocol !== "https:" || url.username || url.password) return "";
    var page = /^\/emotes\/([0-9A-Za-z]{8,32})$/.exec(url.pathname);
    if ((url.hostname === "7tv.app" || url.hostname === "www.7tv.app") && page) return "https://cdn.7tv.app/emote/" + page[1] + "/2x.webp";
    var host = url.hostname.toLowerCase();
    var ok = HOSTS.some(function (entry) { return (host === entry[0] || host.slice(-(entry[0].length + 1)) === "." + entry[0]) && entry[1].test(url.pathname); });
    return ok ? url.href : "";
  }

  // « <:nom:123> », « 7tv:ID », « twitch:ID », « discord:ID », « bttv:ID » ou un lien -> adresse d'image ("" si inconnu).
  function fromInput(input) {
    var text = String(input || "").trim();
    var pasted = /^<(a?):[A-Za-z0-9_]{2,32}:(\d{15,22})>$/.exec(text);
    if (pasted) return "https://cdn.discordapp.com/emojis/" + pasted[2] + "." + (pasted[1] ? "gif" : "webp") + "?size=128";
    var tagged = /^(7tv|twitch|discord|bttv):\s*([0-9A-Za-z_-]{1,64})$/i.exec(text);
    if (tagged) {
      var id = tagged[2];
      switch (tagged[1].toLowerCase()) {
        case "7tv": return "https://cdn.7tv.app/emote/" + id + "/4x.webp";
        case "twitch": return "https://static-cdn.jtvnw.net/emoticons/v2/" + id + "/default/dark/3.0";
        case "discord": return "https://cdn.discordapp.com/emojis/" + id + ".webp?size=128&animated=true";
        default: return "https://cdn.betterttv.net/emote/" + id + "/3x.webp";
      }
    }
    return emoteUrl(text);
  }

  function library() {
    var value = null;
    try { value = JSON.parse(root.localStorage.getItem(LIB_KEY) || "null"); } catch (error) { value = null; }
    var clean = function (list) { return Array.isArray(list) ? list.filter(function (u) { return typeof u === "string" && emoteUrl(u); }) : []; };
    return { mine: clean(value && value.mine), recent: clean(value && value.recent) };
  }

  // Les images hébergées en petit format sont agrandies quand l'hébergeur le permet (meilleure netteté en avatar).
  function biggerVariant(url) {
    return url
      .replace(/\/([1-4])x\.(webp|avif|png|gif)$/i, "/4x.$2")
      .replace(/\/emoticons\/v2\/([^/]+)\/([^/]+)\/([^/]+)\/[0-9.]+$/i, "/emoticons/v2/$1/$2/$3/3.0")
      .replace(/([?&])size=\d+/i, "$1size=128");
  }

  function sniffType(bytes) {
    var b = bytes;
    if (b.length > 3 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
    if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
    if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
    return "";
  }

  // Télécharge l'emote et renvoie un File (png/jpeg/gif/webp). Rejette avec un message lisible en cas d'échec.
  async function toFile(url) {
    var source = emoteUrl(url);
    if (!source) throw new Error("Ce lien n'est pas une emote reconnue (Discord, Twitch, 7TV, BTTV, FFZ, Tenor, Giphy, Klipy).");
    var candidates = [biggerVariant(source)];
    if (candidates[0] !== source) candidates.push(source);
    var lastError = null;
    for (var index = 0; index < candidates.length; index += 1) {
      try {
        var response = await fetch(candidates[index], { mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        var blob = await response.blob();
        if (blob.size === 0) throw new Error("fichier vide");
        if (blob.size > MAX_BYTES) throw new Error("image trop volumineuse (8 Mo maximum)");
        var type = ALLOWED.indexOf(blob.type) >= 0 ? blob.type : "";
        if (!type) type = sniffType(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
        if (!type) throw new Error("format non pris en charge");
        var ext = type.split("/")[1].replace("jpeg", "jpg");
        return new File([blob], "emote." + ext, { type: type });
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error("Impossible de télécharger cette emote (" + (lastError && lastError.message ? lastError.message : "erreur réseau") + "). Enregistre l'image puis importe-la comme fichier.");
  }

  var STYLE_ID = "emote-avatar-style";
  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      ".ea-backdrop{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:12px}" +
      ".ea-dialog{background:#1e2128;color:#eef1f6;border:1px solid #3a404b;border-radius:12px;width:min(520px,100%);max-height:min(560px,92vh);display:flex;flex-direction:column;font:14px/1.4 system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.5)}" +
      ".ea-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #3a404b}" +
      ".ea-head h2{margin:0;font-size:15px;flex:1}" +
      ".ea-x,.ea-tab,.ea-go{background:#2b303a;color:inherit;border:1px solid #3a404b;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}" +
      ".ea-tab[aria-pressed=true]{background:#3b6fd4;border-color:#3b6fd4}" +
      ".ea-tabs{display:flex;gap:6px;padding:8px 14px 0}" +
      ".ea-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:8px;padding:12px 14px;overflow:auto;min-height:96px}" +
      ".ea-cell{background:#14171c;border:2px solid transparent;border-radius:10px;padding:4px;cursor:pointer;display:flex;align-items:center;justify-content:center;aspect-ratio:1}" +
      ".ea-cell:hover,.ea-cell:focus-visible{border-color:#3b6fd4;outline:none}" +
      ".ea-cell img{max-width:100%;max-height:100%;object-fit:contain}" +
      ".ea-empty{grid-column:1/-1;color:#9aa3b2;text-align:center;padding:14px 4px}" +
      ".ea-add{display:flex;gap:6px;padding:10px 14px 12px;border-top:1px solid #3a404b}" +
      ".ea-add input{flex:1;min-width:0;background:#14171c;color:inherit;border:1px solid #3a404b;border-radius:8px;padding:8px}" +
      ".ea-status{padding:0 14px 10px;color:#ffb4a8;min-height:1.2em;font-size:13px}" +
      ".ea-status[data-ok=true]{color:#9ad9a8}";
    document.head.appendChild(style);
  }

  // Ouvre le sélecteur. onPick(File, url) est appelé avec l'image téléchargée ; renvoie une fonction de fermeture.
  function openPicker(options) {
    ensureStyle();
    var opts = options || {};
    var tab = "mine";
    var lib = library();
    if (!lib.mine.length && lib.recent.length) tab = "recent";
    var backdrop = document.createElement("div");
    backdrop.className = "ea-backdrop";
    backdrop.innerHTML =
      '<div class="ea-dialog" role="dialog" aria-modal="true" aria-label="Choisir une emote comme avatar">' +
      '<div class="ea-head"><h2></h2><button type="button" class="ea-x" aria-label="Fermer">✕</button></div>' +
      '<div class="ea-tabs"><button type="button" class="ea-tab" data-tab="mine">Ma bibliothèque</button><button type="button" class="ea-tab" data-tab="recent">Récentes</button></div>' +
      '<div class="ea-grid" role="list"></div>' +
      '<div class="ea-status" role="status" aria-live="polite"></div>' +
      '<form class="ea-add"><input type="text" placeholder="Lien d\'emote, ou 7tv:ID twitch:ID discord:ID bttv:ID" aria-label="Lien ou ID d\'une emote"><button type="submit" class="ea-go">Utiliser</button></form>' +
      "</div>";
    backdrop.querySelector("h2").textContent = opts.title || "Choisir une emote comme avatar";
    var grid = backdrop.querySelector(".ea-grid");
    var statusEl = backdrop.querySelector(".ea-status");
    var input = backdrop.querySelector("input");
    var busy = false;

    function close() {
      document.removeEventListener("keydown", onKey, true);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }
    function setStatus(text, ok) { statusEl.textContent = text || ""; statusEl.dataset.ok = ok ? "true" : "false"; }
    async function pick(url) {
      if (busy) return;
      busy = true;
      setStatus("Téléchargement de l'emote…", true);
      try {
        var file = await toFile(url);
        close();
        if (typeof opts.onPick === "function") await opts.onPick(file, url);
      } catch (error) {
        setStatus(error && error.message ? error.message : "Emote indisponible.", false);
        busy = false;
      }
    }
    function render() {
      backdrop.querySelectorAll(".ea-tab").forEach(function (button) { button.setAttribute("aria-pressed", String(button.dataset.tab === tab)); });
      grid.textContent = "";
      var list = lib[tab] || [];
      if (!list.length) {
        var empty = document.createElement("p");
        empty.className = "ea-empty";
        empty.textContent = tab === "mine"
          ? "Ta bibliothèque est vide. Clique une emote dans le chat pour l'ajouter, ou colle un lien / un ID ci-dessous."
          : "Les emotes vues dans le chat apparaissent ici.";
        grid.appendChild(empty);
        return;
      }
      list.forEach(function (url) {
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "ea-cell";
        cell.setAttribute("role", "listitem");
        cell.title = "Utiliser comme avatar";
        var img = document.createElement("img");
        img.src = url; img.alt = "emote"; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
        cell.appendChild(img);
        cell.addEventListener("click", function () { pick(url); });
        grid.appendChild(cell);
      });
    }
    function onKey(event) { if (event.key === "Escape") { event.stopPropagation(); close(); } }

    backdrop.querySelectorAll(".ea-tab").forEach(function (button) {
      button.addEventListener("click", function () { tab = button.dataset.tab; render(); });
    });
    backdrop.querySelector(".ea-x").addEventListener("click", close);
    backdrop.addEventListener("mousedown", function (event) { if (event.target === backdrop) close(); });
    backdrop.querySelector("form").addEventListener("submit", function (event) {
      event.preventDefault();
      var url = fromInput(input.value);
      if (!url) { setStatus("Lien ou ID non reconnu (Discord, Twitch, 7TV, BTTV, FFZ, Tenor, Giphy, Klipy).", false); return; }
      pick(url);
    });
    document.addEventListener("keydown", onKey, true);
    document.body.appendChild(backdrop);
    render();
    input.focus();
    return close;
  }

  root.EmoteAvatar = { fromInput: fromInput, emoteUrl: emoteUrl, library: library, toFile: toFile, openPicker: openPicker, biggerVariant: biggerVariant };
  if (typeof module !== "undefined" && module.exports) module.exports = root.EmoteAvatar;
})(typeof window !== "undefined" ? window : globalThis);
