/* Session 32 : version téléphone + micro maintenu en arrière-plan.
 *
 * Ce que ce script PEUT faire (limites du navigateur) :
 *  - garder l'appel vivant quand l'écran se verrouille ou qu'on change d'application : écran empêché de
 *    s'éteindre (Wake Lock), session audio maintenue (boucle silencieuse + Media Session), contextes audio
 *    relancés, micro redemandé au retour s'il a été coupé par le système ;
 *  - afficher une notification de média avec « micro » et « raccrocher » (Chrome Android).
 *
 * Ce qu'il NE PEUT PAS faire : un site fermé n'a plus de micro. La page EST l'appel (WebRTC vit dans
 * l'onglet) : onglet fermé = appel coupé. Un onglet / une appli installée en arrière-plan reste possible.
 */
(function () {
  "use strict";

  var body = document.body;
  var bridge = function () { return window.CallBackground || null; };

  // ---------- Détection téléphone ----------
  var phoneQuery = window.matchMedia ? window.matchMedia("(max-width: 820px), (pointer: coarse) and (max-height: 520px)") : null;
  function applyPhoneClass() {
    body.classList.toggle("is-phone", Boolean(phoneQuery && phoneQuery.matches));
    if (!(phoneQuery && phoneQuery.matches)) setRailOpen(false);
  }
  var canCapture = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
  body.classList.toggle("no-display-capture", !canCapture);

  // V35.0 : les navigateurs Android (Chrome, Firefox) n'offrent pas getDisplayMedia. Au lieu de cacher le bouton,
  // on explique la limite et on propose la caméra, qui reste le seul moyen de montrer quelque chose en direct.
  function explainNoDisplayCapture(event) {
    if (canCapture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var useCamera = window.confirm(
      "Le partage d'écran n'est pas possible depuis un navigateur de téléphone (Android ne l'autorise pas ; sur iPhone, il faut Safari à jour).\n\nActiver la caméra pour montrer ce que tu vois à la place ?"
    );
    if (useCamera) {
      var camera = document.getElementById("cam-btn");
      // Ne pas couper une caméra déjà active : le bouton est une bascule.
      if (camera && !camera.classList.contains("hidden") && camera.getAttribute("aria-pressed") !== "true") camera.click();
    }
  }
  ["screen-btn", "rail-screen-btn"].forEach(function (id) {
    var button = document.getElementById(id);
    if (button) button.addEventListener("click", explainNoDisplayCapture, true);
  });

  // ---------- Barre du bas ----------
  var menuBtn = document.getElementById("mobile-menu-btn");
  var hangupBtn = document.getElementById("mobile-hangup-btn");

  function setRailOpen(open) {
    body.classList.toggle("mobile-rail-open", Boolean(open));
    if (menuBtn) menuBtn.setAttribute("aria-expanded", String(Boolean(open)));
  }
  if (menuBtn) menuBtn.addEventListener("click", function () { setRailOpen(!body.classList.contains("mobile-rail-open")); });
  document.addEventListener("keydown", function (event) { if (event.key === "Escape" && body.classList.contains("mobile-rail-open")) setRailOpen(false); });

  if (hangupBtn) {
    var source = document.querySelector("#room-hangup-btn svg");
    if (source) hangupBtn.appendChild(source.cloneNode(true));
    hangupBtn.addEventListener("click", function () {
      var api = bridge();
      if (!api) return;
      if (window.confirm("Quitter l'appel ?")) { setRailOpen(false); api.hangup(); }
    });
  }
  if (phoneQuery) {
    if (typeof phoneQuery.addEventListener === "function") phoneQuery.addEventListener("change", applyPhoneClass);
    else if (typeof phoneQuery.addListener === "function") phoneQuery.addListener(applyPhoneClass);
  }
  applyPhoneClass();

  // ---------- Maintien de l'appel en arrière-plan ----------
  // 0,5 s de silence PCM 8 bits mono (WAV) en boucle : garde une session audio « en lecture ».
  var SILENT_WAV = "data:audio/wav;base64,UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAPAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
  var keepAlive = null;
  var wakeLock = null;
  var active = false;
  var hiddenTimer = null;

  function startKeepAlive() {
    if (!keepAlive) {
      keepAlive = new Audio(SILENT_WAV);
      keepAlive.loop = true;
      keepAlive.volume = 0.01;
      keepAlive.setAttribute("playsinline", "");
      keepAlive.setAttribute("aria-hidden", "true");
    }
    var attempt = keepAlive.play();
    if (attempt && typeof attempt.catch === "function") attempt.catch(function () { /* attend un geste de l'utilisateur */ });
  }
  function stopKeepAlive() {
    if (keepAlive) { try { keepAlive.pause(); } catch (error) { /* sans importance */ } }
  }

  async function requestWakeLock() {
    if (!active || document.hidden || wakeLock || !navigator.wakeLock || typeof navigator.wakeLock.request !== "function") return;
    try {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", function () { wakeLock = null; });
    } catch (error) {
      wakeLock = null; // refusé (économie d'énergie) : sans conséquence
    }
  }
  function releaseWakeLock() {
    if (wakeLock) { try { wakeLock.release(); } catch (error) { /* sans importance */ } wakeLock = null; }
  }

  // Notification média : titre = salle, boutons micro / raccrocher.
  function safeAction(name, handler) {
    try { navigator.mediaSession.setActionHandler(name, handler); } catch (error) { /* action non gérée par ce navigateur */ }
  }
  function setupMediaSession() {
    if (!("mediaSession" in navigator)) return;
    var api = bridge();
    try {
      if (typeof MediaMetadata === "function") {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: api ? api.roomName() : "Appel",
          artist: "WebRTC Call",
          artwork: [{ src: "icon-192.png", sizes: "192x192", type: "image/png" }, { src: "icon-512.png", sizes: "512x512", type: "image/png" }],
        });
      }
      navigator.mediaSession.playbackState = "playing";
    } catch (error) { /* sans importance */ }
    safeAction("togglemicrophone", function () { var a = bridge(); if (a) { a.toggleMic(); syncMicIndicator(); } });
    safeAction("hangup", function () { var a = bridge(); if (a) a.hangup(); });
    // Une pause venue du système ne doit pas arrêter l'appel : on relance la session silencieuse.
    safeAction("pause", function () { startKeepAlive(); });
    safeAction("play", function () { startKeepAlive(); });
    safeAction("stop", null);
  }
  function syncMicIndicator() {
    var api = bridge();
    if (!api || !("mediaSession" in navigator) || typeof navigator.mediaSession.setMicrophoneActive !== "function") return;
    try { navigator.mediaSession.setMicrophoneActive(api.state().micEnabled); } catch (error) { /* sans importance */ }
  }
  function clearMediaSession() {
    if (!("mediaSession" in navigator)) return;
    ["togglemicrophone", "hangup", "pause", "play"].forEach(function (name) { safeAction(name, null); });
    try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = "none"; } catch (error) { /* sans importance */ }
  }

  function resumeEverything() {
    var api = bridge();
    if (api) api.resumeAudioContexts();
    // Les lecteurs audio des participants peuvent avoir été suspendus par le système.
    Array.prototype.forEach.call(document.querySelectorAll("audio"), function (element) {
      if (element.srcObject && element.paused) { var p = element.play(); if (p && p.catch) p.catch(function () {}); }
    });
    startKeepAlive();
  }

  function onVisibilityChange() {
    if (!active) return;
    if (document.hidden) {
      // En arrière-plan : on relance régulièrement les contextes audio (les timers sont ralentis mais pas arrêtés).
      if (!hiddenTimer) hiddenTimer = setInterval(resumeEverything, 3000);
      return;
    }
    if (hiddenTimer) { clearInterval(hiddenTimer); hiddenTimer = null; }
    resumeEverything();
    requestWakeLock();
    // Micro suspendu par le système pendant l'absence : on le redemande une fois la page stabilisée.
    setTimeout(function () {
      var api = bridge();
      if (!api || !api.inCall()) return;
      api.recoverMic().catch(function () { /* l'état s'affiche dans la barre d'état de l'appel */ });
    }, 1200);
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  function enterCall() {
    active = true;
    startKeepAlive();
    requestWakeLock();
    setupMediaSession();
    syncMicIndicator();
  }
  function leaveCall() {
    active = false;
    stopKeepAlive();
    releaseWakeLock();
    clearMediaSession();
    if (hiddenTimer) { clearInterval(hiddenTimer); hiddenTimer = null; }
    setRailOpen(false);
  }

  // L'entrée / la sortie d'appel est lue régulièrement (le client n'émet pas d'évènement dédié).
  var lastRoomName = "";
  setInterval(function () {
    var api = bridge();
    var inCall = Boolean(api && api.inCall());
    if (inCall && !active) enterCall();
    else if (!inCall && active) leaveCall();
    if (inCall) {
      var name = api.roomName();
      if (name !== lastRoomName) { lastRoomName = name; setupMediaSession(); }
      syncMicIndicator();
    }
  }, 1500);

  // Premier geste : certains navigateurs refusent de lancer l'audio avant.
  document.addEventListener("pointerdown", function () { if (active) { startKeepAlive(); requestWakeLock(); } }, { passive: true });
})();
