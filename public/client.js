// V35.8 : par le lien Cloudflare, WebSocket seul (le long-polling déclenchait l'erreur 1015 « limite de débit » et la salle ne se rejoignait plus).
const socketIsRemote = !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
const socket = socketIsRemote ? io({ transports: ["websocket"], reconnectionDelay: 2000, reconnectionDelayMax: 20000, randomizationFactor: 0.5 }) : io();
const avatarAnim = window.AvatarAnim;

const homeScreen = document.getElementById("home-screen");
const callScreen = document.getElementById("call-screen");
const nameInput = document.getElementById("name-input");
const createBtn = document.getElementById("create-btn");
const joinCodeInput = document.getElementById("join-code-input");
const joinCodeToggle = document.getElementById("join-code-toggle");
const joinBtn = document.getElementById("join-btn");
const JOIN_CODE_REVEAL_MS = 3000;
let joinCodeRevealTimer = 0;
const homeError = document.getElementById("home-error");
const homeSubtitle = document.getElementById("home-subtitle");
const inviteNotice = document.getElementById("invite-notice");
const mediaStatus = document.getElementById("media-status");
const mediaStatusText = document.getElementById("media-status-text");
const mediaStatusClose = document.getElementById("media-status-close");
let mediaStatusTimer = 0;
const MEDIA_STATUS_TRANSIENT_MS = 5000;
const MEDIA_STATUS_TRANSIENT_PREFIXES = [
  "Picture-in-picture",
  "Plein écran :",
  "Preset d'avatars",
  "Changement de ",
  "Désactivation de ",
  "Activation de ",
  "Microphone inchangé",
  "Caméra inchangée",
  "Reconnecté",
  "Micro basculé",
  "Haut-parleur basculé",
];

function clearMediaStatusTimer() {
  if (mediaStatusTimer) {
    clearTimeout(mediaStatusTimer);
    mediaStatusTimer = 0;
  }
}

function setMediaStatus(message) {
  clearMediaStatusTimer();
  mediaStatusText.textContent = message;
  const transient = MEDIA_STATUS_TRANSIENT_PREFIXES.some((prefix) => message.startsWith(prefix));
  if (mediaStatusClose) mediaStatusClose.hidden = !message || transient;
  if (message && transient) {
    mediaStatusTimer = setTimeout(() => {
      mediaStatusTimer = 0;
      mediaStatusText.textContent = "";
      if (mediaStatusClose) mediaStatusClose.hidden = true;
    }, MEDIA_STATUS_TRANSIENT_MS);
  }
}

const roomEmoji = document.getElementById("room-emoji");
const roomLabel = document.getElementById("room-label");
// Session 18 : icônes unies (contour, couleur du texte) à la place des emojis colorés.
const UI_ICONS = {
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.3l2 2.2h8.7A1.5 1.5 0 0 1 21 8.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
  volume: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  volumeOff: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  whisper: '<path d="M4 5.5h16v10H10l-4.5 4v-4H4z"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>',
  camera: '<rect x="3" y="6.5" width="12" height="11" rx="2"/><path d="m15 11 6-3.5v9L15 13z"/>',
  cameraOff: '<rect x="3" y="6.5" width="12" height="11" rx="2"/><path d="m15 11 6-3.5v9L15 13z"/><path d="M4 4l16 16"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  lockOpen: '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-1.9"/>',
  paperclip: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L14 7.5"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  micOff: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M3 3l18 18"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  kick: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 19.5a6.5 6.5 0 0 1 13 0M16.5 8.5l5 5M21.5 8.5l-5 5"/>',
};

function uiIconSvg(name) {
  return `<svg class="ui-icon" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${UI_ICONS[name] || ""}</svg>`;
}

function setUiIcon(element, name) {
  element.innerHTML = uiIconSvg(name);
}

const roomToggleBtn = document.getElementById("room-toggle-btn");
const roomDetails = document.getElementById("room-details");
const roomCodeValue = document.getElementById("room-code-value");
const callNameInput = document.getElementById("call-name-input");
const callNameSaveBtn = document.getElementById("call-name-save-btn");
const callNameStatus = document.getElementById("call-name-status");
const copyLinkBtn = document.getElementById("copy-link-btn");
const copyCodeBtn = document.getElementById("copy-code-btn");
const roomCodeRevealBtn = document.getElementById("room-code-reveal");
const copyOverlayLinkBtn = document.getElementById("copy-overlay-link-btn");
const leaveBtn = document.getElementById("leave-btn");
const roomHangupBtn = document.getElementById("room-hangup-btn");
const shareStage = document.getElementById("share-stage");
const optimizeSharesBtn = document.getElementById("optimize-shares-btn");
const videoGrid = document.getElementById("video-grid");
const avatarStrip = document.getElementById("avatar-strip");
const participantsList = document.getElementById("participants-list");
const callLayout = document.querySelector(".call-layout");
const railToggleBtn = document.getElementById("rail-toggle-btn");
const railSections = document.querySelectorAll("[data-rail-section]");
const settingsSections = document.querySelectorAll("[data-settings-section]");
const chatSection = document.getElementById("chat-section");
const chatLog = document.getElementById("chat-log");
const chatEmpty = document.getElementById("chat-empty");
const chatStatus = document.getElementById("chat-status");
const chatForm = document.getElementById("chat-form");
const chatTarget = document.getElementById("chat-target");
const chatInput = document.getElementById("chat-input");
const chatSendBtn = document.getElementById("chat-send-btn");
const chatImageBtn = document.getElementById("chat-image-btn");
const chatImageInput = document.getElementById("chat-image-input");
const chatUnread = document.getElementById("chat-unread");
const localAvatarSettings = document.getElementById("local-avatar-settings");
const showPseudonymsInput = document.getElementById("show-pseudonyms");
const speakingOutlineInput = document.getElementById("show-speaking-outline");
const presenceSoundsInput = document.getElementById("presence-sounds-enabled");
const presenceSoundVolumeInput = document.getElementById("presence-sound-volume");
const avatarStripInput = document.getElementById("show-avatar-strip");
const avatarStripWindowButtons = [
  document.getElementById("avatar-strip-window-btn"),
  document.getElementById("open-avatar-strip-window-btn"),
];
const ecoModeInput = document.getElementById("eco-mode");
// Ancien affichage (réglages d'avatar dans la ligne du participant) : voir legacy/ancien-affichage-reglages-avatar/.
const LEGACY_AVATAR_SETTINGS_UI = false;
const showSharesInput = document.getElementById("show-shares");
const roomNameInput = document.getElementById("room-name-input");
const roomNameSaveBtn = document.getElementById("room-name-save-btn");
const noiseGateMeter = document.getElementById("noise-gate-meter");
const noiseGateMeterFill = document.getElementById("noise-gate-meter-fill");
// Le sélecteur « Performance de mon partage » a été retiré de l'interface (doublon avec « Qualité de mon partage »).
// On garde un repli sûr : sans élément dans la page, le preset reste « custom » (aucun plafond de débit caché).
const performancePresetInput = document.getElementById("performance-preset") || { value: "custom", addEventListener() {} };
const ownShareInput = document.getElementById("show-own-share");
const hiddenSharesTray = document.getElementById("hidden-shares-tray");
const railResizer = document.getElementById("rail-resizer");
const localVideo = document.getElementById("local-video");
const localShares = document.getElementById("local-shares");
const localAvatar = document.getElementById("local-avatar");
const localAvatarFallback = document.getElementById("local-avatar-fallback");
const avatarIdleInput = document.getElementById("avatar-idle-input");
const avatarTalkingInput = document.getElementById("avatar-talking-input");
const avatarIdlePreview = document.getElementById("avatar-idle-preview");
const avatarTalkingPreview = document.getElementById("avatar-talking-preview");
const avatarStatus = document.getElementById("avatar-status");
const callAvatarIdleInput = document.getElementById("call-avatar-idle-input");
const callAvatarTalkingInput = document.getElementById("call-avatar-talking-input");
const callAvatarIdlePreview = document.getElementById("call-avatar-idle-preview");
const callAvatarTalkingPreview = document.getElementById("call-avatar-talking-preview");
const callAvatarStatus = document.getElementById("call-avatar-status");
const avatarPresetSelects = Array.from(document.querySelectorAll(".avatar-preset-select"));
const avatarPresetNewButtons = Array.from(document.querySelectorAll(".avatar-preset-new"));
const avatarPresetRenameButtons = Array.from(document.querySelectorAll(".avatar-preset-rename"));
const avatarPresetDeleteButtons = Array.from(document.querySelectorAll(".avatar-preset-delete"));
const avatarBounceInput = document.getElementById("avatar-bounce");
const avatarDimIdleInput = document.getElementById("avatar-dim-idle");
const avatarAnimStyleSelect = document.getElementById("avatar-anim-style");
const avatarAnimSpringModeSelect = document.getElementById("avatar-anim-spring-mode");
const avatarAnimSpringOnSelect = document.getElementById("avatar-anim-spring-on");
const avatarAnimTransModeSelect = document.getElementById("avatar-anim-trans-mode");
const avatarAnimSection = document.getElementById("avatar-anim-section");
const avatarAnimHomeAnchor = document.getElementById("avatar-anim-home-anchor");
const callAvatarAnimSlot = document.getElementById("call-avatar-anim-slot");
const avatarAnimInputs = {
  amplitude: document.getElementById("avatar-anim-amplitude"),
  speed: document.getElementById("avatar-anim-speed"),
  randomness: document.getElementById("avatar-anim-random"),
  spring: document.getElementById("avatar-anim-spring"),
  springMs: document.getElementById("avatar-anim-spring-ms"),
  dimOpacity: document.getElementById("avatar-dim-opacity"),
  dimGray: document.getElementById("avatar-dim-gray"),
  fadeIn: document.getElementById("avatar-fade-in"),
  fadeOut: document.getElementById("avatar-fade-out"),
  transMs: document.getElementById("avatar-trans-ms"),
  transLift: document.getElementById("avatar-trans-lift"),
};
const avatarAnimUnits = {
  amplitude: "", speed: " ms", randomness: " %", spring: " %", springMs: " ms",
  dimOpacity: " %", dimGray: " %", fadeIn: " ms", fadeOut: " ms", transMs: " ms", transLift: " px",
};
const avatarAnimPreview = document.getElementById("avatar-anim-preview");
const avatarAnimPreviewImage = document.getElementById("avatar-anim-preview-image");
const avatarAnimPreviewFallback = document.getElementById("avatar-anim-preview-fallback");
const avatarRemoveBgInput = document.getElementById("avatar-remove-bg");
const avatarRemoveBgTolerance = document.getElementById("avatar-remove-bg-tolerance");
const avatarRemoveBgOutput = document.getElementById("avatar-remove-bg-tolerance-value");
const avatarRemoveBgUndoBtn = document.getElementById("avatar-remove-bg-undo");
let avatarBackgroundUndo = null;
const avatarAnimTestBtn = document.getElementById("avatar-anim-test");
const avatarAnimResetBtn = document.getElementById("avatar-anim-reset");
let avatarAnimPreviewTimer = 0;
let avatarAnimPreviewSpeaking = false;
const voiceSensitivityInput = document.getElementById("voice-sensitivity");
const voiceSensitivityValue = document.getElementById("voice-sensitivity-value");
const voiceReleaseInput = document.getElementById("voice-release");
const voiceReleaseValue = document.getElementById("voice-release-value");
const voiceMeter = document.getElementById("voice-meter");
const voiceMeterFill = document.getElementById("voice-meter-fill");
const localLabel = document.getElementById("local-label");
const micBtn = document.getElementById("mic-btn");
const deafenBtn = document.getElementById("deafen-btn");
const sharesBtn = document.getElementById("shares-btn");
const noiseGateEnabledInput = document.getElementById("noise-gate-enabled");
const noiseGateThresholdInput = document.getElementById("noise-gate-threshold");
const noiseGateThresholdValue = document.getElementById("noise-gate-threshold-value");
const camBtn = document.getElementById("cam-btn");
const screenBtn = document.getElementById("screen-btn");
const participantCount = document.getElementById("participant-count");
const audioSettingsStatus = document.getElementById("audio-settings-status");
const audioDeviceSelect = document.getElementById("audio-device-select");
const speakerDeviceSelect = document.getElementById("speaker-select");
const deviceAutoSwitchInput = document.getElementById("device-auto-switch");
const deviceSystemNotifyInput = document.getElementById("device-system-notify");
const cameraDeviceSelect = document.getElementById("camera-device-select");
const audioFilterControls = [
  { key: "echoCancellation", label: "annulation de l'écho", input: document.getElementById("echo-cancellation") },
  { key: "noiseSuppression", label: "réduction du bruit", input: document.getElementById("noise-suppression") },
  { key: "autoGainControl", label: "volume automatique", input: document.getElementById("auto-gain-control") },
];
const screenResolutionInput = document.getElementById("screen-resolution");
const screenFrameRateInput = document.getElementById("screen-frame-rate");
const screenShareStatus = document.getElementById("screen-share-status");

const supportedAudioConstraints = navigator.mediaDevices &&
  typeof navigator.mediaDevices.getSupportedConstraints === "function"
  ? navigator.mediaDevices.getSupportedConstraints()
  : {};

const DEFAULT_ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun3.l.google.com:19302" },
  { urls: "stun:stun4.l.google.com:19302" },
];
let RTC_CONFIG = { iceServers: DEFAULT_ICE_SERVERS };
// Le serveur peut fournir des serveurs TURN via TURN_SERVERS ; sans eux,
// les appels entre deux NAT symétriques peuvent perdre l'audio ou la vidéo.
const iceConfigReady = typeof fetch === "function"
  ? fetch("/ice-config", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((config) => {
        if (config && Array.isArray(config.iceServers) && config.iceServers.length) {
          RTC_CONFIG = { iceServers: config.iceServers };
          // Lanceur « (avec TURN) » : le serveur demande de passer uniquement par le relais TURN.
          if (config.iceTransportPolicy === "relay") RTC_CONFIG.iceTransportPolicy = "relay";
        }
      })
      .catch(() => {})
  : Promise.resolve();

let localStream = null;
const shareSources = new Map();
const MAX_SCREEN_SHARES = 2;
const SHARE_TILE_MIN_WIDTH = 180;
const SHARE_TILE_MIN_HEIGHT = 110;
const shareLayouts = new Map();
const sharePriorities = new Map();
let shareZIndex = 10;
let nextShareId = 1;
let pendingScreenShares = 0;
let screenShareNotice = "";
let isScreenSharing = false;
let micEnabled = true;
// L5 : « Deafen » (son reçu coupé) et états mute/deafen des autres.
let deafened = false; // casque : coupe les VOIX des participants (pas les partages)
let sharesMuted = false; // coupe le son des PARTAGES (pas les voix)
const shareAudioEls = new WeakSet(); // éléments audio qui portent le son d'un partage
function silencedFor(element) { return shareAudioEls.has(element) ? sharesMuted : deafened; }
let deafenTimer = null;
const preDeafenMuted = new WeakMap();
const remoteAudioStates = new Map();
// M3 : porte de bruit locale (n'envoie rien sous le seuil).
const NOISE_GATE_STORAGE_KEY = "webrtc-call-noise-gate-v1";
let noiseGate = { enabled: false, threshold: 12 };
let micGateClosed = false;
let speakingClone = null;
let camEnabled = true;
let roomCode = null;
let peerName = "";
let localPeerId = "";
let joinedRoomCode = null;
// V35.0 : jeton renvoyé par join-room, utilisé par la balise de fermeture (téléphone : Socket.io peut être coupé avant).
let leaveToken = "";
let reconnectingToRoom = false;
const CLIENT_ID_STORAGE_KEY = "webrtc-call-client-id-v1";
const PEER_DISCONNECT_GRACE_MS = 6000;
const PEER_RECOVERY_TIMEOUT_MS = 10000;
const PEER_MAX_RECOVERY_ATTEMPTS = 3;
const peerDisconnectTimers = new Map();
const peerRecoveryAttempts = new Map();
const peersToReannounce = new Set();

function getClientId() {
  try {
    let id = sessionStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (!id || !/^[\w-]{8,64}$/.test(id)) {
      id = typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
      sessionStorage.setItem(CLIENT_ID_STORAGE_KEY, id);
    }
    return id;
  } catch (error) {
    if (!getClientId.fallback) {
      getClientId.fallback = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
    }
    return getClientId.fallback;
  }
}
let audioTrackCapabilities = null;
let audioFiltersApplying = false;
let audioSettingsNotice = "";
const peers = new Map();
const audioSenders = new Map();
const videoSenders = new Map();
const shareSenders = new Map();
const shareTransceivers = new Map();
const shareAudioSenders = new Map();
const shareSetup = new Map();
const remoteVideos = new Map();
const remoteTiles = new Map();
const remoteAudio = new Map();
const remoteShareAudio = new Map();
const remoteShareQualities = new Map();
const remoteShareFps = new Map();
// Réglage « Qualité du partage des participants (réception) » : appliqué à tous les partages reçus, y compris futurs.
const RECEIVED_SHARE_DEFAULTS_KEY = "webrtc-call-received-share-defaults-v1";
let receivedShareQualityDefault = "auto";
let receivedShareFpsDefault = "auto";
const pendingShareFps = new Map();
const localShareFps = new Map();
const pendingShareQualities = new Map();
const participantRows = new Map();
const pendingIceCandidates = new Map();
const MAX_PENDING_ICE_CANDIDATES = 256;
const boostedAudio = new Map();
// Plafond réel du volume (saisie manuelle) : 300 %. Les barres, elles, sont physiquement
// bloquées à 200 % (VOLUME_SLIDER_MAX_PERCENT) : au-delà, il faut taper la valeur à la main.
const VOLUME_MAX_PERCENT = 300;
const VOLUME_SLIDER_MAX_PERCENT = 200;
let audioBoostContext = null;
let localParticipantRow = null;
let activeAudioDeviceId = "";
let activeSinkDeviceId = "";
let activeCameraDeviceId = "";
let switchingAudioDevice = false;
let switchingCameraDevice = false;
const AVATAR_STORAGE_KEY = "webrtc-call-avatar-v1";
const AVATAR_PREFERENCES_STORAGE_KEY = "webrtc-call-avatar-preferences-v1";
const AVATAR_ACTIVE_STORAGE_KEY = "webrtc-call-avatar-active-preset-v1";
const DEVICE_STORAGE_KEY = "webrtc-call-devices-v1";
const DEVICE_AUTO_SWITCH_STORAGE_KEY = "webrtc-call-device-auto-switch-v1";
const DEVICE_SYSTEM_NOTIFY_STORAGE_KEY = "webrtc-call-device-system-notify-v1";
const LOST_DEVICE_MEMORY_MS = 10 * 60 * 1000;
let autoDeviceSwitchEnabled = true;
let systemDeviceNotifications = false;
const knownDeviceLabels = new Map();
const lostDevices = { audio: null, speaker: null };
const autoSwitchAttempts = { audio: "", speaker: "" };
let inputDevicesEnumerated = false;
const MAX_AVATAR_DATA_URL = 3_500_000;
let devicePreferences = { audio: "", audioLabel: "", speaker: "", speakerLabel: "", camera: "__default__" };
let devicePreferencesRestored = false;
const NAME_STORAGE_KEY = "webrtc-call-name-v1";
const LAYOUT_STORAGE_KEY = "webrtc-call-layout-v1";
const PSEUDONYMS_STORAGE_KEY = "webrtc-call-show-pseudonyms-v1";
// Session 25 : animations de parole / d'inactivité coupées LOCALEMENT (sur mon écran seulement, pour tous les avatars).
const LOCAL_ANIM_OFF_STORAGE_KEY = "webrtc-call-local-anim-off-v1";
const localAnimOff = { speech: false, idle: false };
function localAnimOptions() {
  return { muteSpeech: localAnimOff.speech, muteIdle: localAnimOff.idle };
}
function refreshAllAvatarAnimations() {
  updateLocalAvatar();
  Array.from(remoteVideos.keys()).forEach((id) => updateRemoteAvatar(id));
}
function syncLocalAnimOffInputs() {
  const speech = document.getElementById("local-anim-speech-off");
  const idle = document.getElementById("local-anim-idle-off");
  if (speech) speech.checked = localAnimOff.speech;
  if (idle) idle.checked = localAnimOff.idle;
}
function setLocalAnimOff(kind, value, persist = true) {
  if (kind !== "speech" && kind !== "idle") return;
  localAnimOff[kind] = Boolean(value);
  syncLocalAnimOffInputs();
  if (persist) {
    try { localStorage.setItem(LOCAL_ANIM_OFF_STORAGE_KEY, JSON.stringify(localAnimOff)); } catch (error) { /* stockage indisponible */ }
  }
  refreshAllAvatarAnimations();
}
function loadLocalAnimOff() {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL_ANIM_OFF_STORAGE_KEY) || "{}");
    localAnimOff.speech = saved.speech === true;
    localAnimOff.idle = saved.idle === true;
  } catch (error) { /* valeurs par défaut */ }
  syncLocalAnimOffInputs();
}
const SPEAKING_OUTLINE_STORAGE_KEY = "webrtc-call-speaking-outline-v1";
const PRESENCE_SOUNDS_STORAGE_KEY = "webrtc-call-presence-sounds-v1";
const AVATAR_STRIP_STORAGE_KEY = "webrtc-call-avatar-strip-v1";
const ECO_MODE_STORAGE_KEY = "webrtc-call-eco-mode-v1";
// Le mode éco impose le plancher partout (qualité, images/s) et rétablit tout en le coupant.
const ECO_TIER = "140";
const ECO_FPS = 1;
let ecoProfile = false; // vrai quand l'utilisateur a activé le mode éco
const PERFORMANCE_PRESET_STORAGE_KEY = "webrtc-call-performance-preset-v1";
const OWN_SHARE_STORAGE_KEY = "webrtc-call-own-share-v1";
const SHARE_ZOOM_MIN = 1;
const SHARE_ZOOM_MAX = 4;
const RAIL_WIDTH_MIN = 210;
const RAIL_WIDTH_MAX = 520;
const RAIL_SECTIONS_STORAGE_KEY = "webrtc-call-rail-sections-v1";
const SETTINGS_SECTIONS_STORAGE_KEY = "webrtc-call-settings-sections-v1";
const VOICE_SENSITIVITY_STORAGE_KEY = "webrtc-call-voice-sensitivity-v1";
const VOICE_RELEASE_STORAGE_KEY = "webrtc-call-voice-release-v1";
const VOICE_TICK_MS = 40;
const VOICE_RELEASE_DEFAULT_MS = 360;
const VOICE_RELEASE_MIN_MS = 100;
const VOICE_RELEASE_MAX_MS = 1000;
let voiceReleaseMs = VOICE_RELEASE_DEFAULT_MS;
const peerStateChannels = new Map();
const VOLUME_SNAP_TOLERANCE = 2;
let volumeSnapSlider = null;
let volumeSnapBypass = false;
const MAX_CHAT_MESSAGES = 100;
const MAX_CHAT_MESSAGE_LENGTH = 500;
const MAX_CHAT_IMAGE_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_CHAT_GIF_BYTES = 2 * 1024 * 1024;
const MAX_CHAT_FILE_BYTES = 2 * 1024 * 1024;
let pendingChatFile = null;
// Session 26 : fichier de n'importe quel type, envoyé en transfert TEMPORAIRE (supprimé à l'expiration ou à la fermeture
// de la salle). Le fichier lui-même (objet File) est gardé ici jusqu'à l'envoi.
let pendingTransferFile = null;
let transferUploading = false;
let transferMaxBytes = 100 * 1024 * 1024;
const MAX_CHAT_IMAGE_DATA_URL = 1_500_000;
const CHAT_IMAGE_PATTERN = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const DEFAULT_LAYOUT = { railWidth: 240, railCollapsed: false, avatarPanelHeight: null };
const AVATAR_PANEL_MIN_HEIGHT = 72;
const AVATAR_PANEL_MIN_STAGE_HEIGHT = 150;
let chatUnreadCount = 0;
let chatSendTimer = null;
let chatSending = false;
let pendingChatImage = "";
const SHARE_QUALITY_PRESETS = {
  auto: { maxHeight: null, maxBitrate: null, maxFramerate: null },
  "1080": { maxHeight: 1080, maxBitrate: 4_500_000, maxFramerate: 30 },
  "720": { maxHeight: 720, maxBitrate: 2_500_000, maxFramerate: 30 },
  "540": { maxHeight: 540, maxBitrate: 1_200_000, maxFramerate: 24 },
  "360": { maxHeight: 360, maxBitrate: 600_000, maxFramerate: 20 },
  "240": { maxHeight: 240, maxBitrate: 350_000, maxFramerate: 15 },
  "140": { maxHeight: 140, maxBitrate: 200_000, maxFramerate: 10 },
};
const SHARE_FPS_VALUES = { auto: null, "1": 1, "6": 6, "10": 10, "15": 15, "24": 24, "30": 30, "60": 60 };
let layoutPreferences = { ...DEFAULT_LAYOUT };
const allowedAvatarTypes = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
const avatarSignatures = {
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a,
  "image/jpeg": (bytes) =>
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  "image/gif": (bytes) => {
    if (bytes.length < 6) return false;
    const header = String.fromCharCode(...bytes.subarray(0, 6));
    return header === "GIF87a" || header === "GIF89a";
  },
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP",
};
let localAvatarProfile = { idle: "", talking: "", mutedImage: "", deafenedImage: "", bounce: false, dimIdle: true, anim: avatarAnim.normalize() };
let avatarPresets = [];
// Se résout quand le premier chargement des presets (loadAvatarProfile) est terminé.
let avatarProfileReady = Promise.resolve();
let activeAvatarPresetId = "";
let avatarStoreReady = false;
let avatarStorageWarning = "";
let localSpeaking = false;
let voiceSensitivity = 50;
let speakingContext = null;
let speakingSource = null;
let speakingAnalyser = null;
let speakingTimer = null;
const remoteAvatarProfiles = new Map();
const remoteSpeakingStates = new Map();
const remoteCameraStates = new Map();
// Fonction caméra : désactivée tant qu'elle n'est pas activée dans Réglages (alors : icône caméra à côté de micro/casque).
const CAMERA_FEATURE_STORAGE_KEY = "webrtc-call-camera-feature-v1";
let cameraFeatureEnabled = false;
// Caméras de participants masquées localement (par identifiant de pair).
const hiddenRemoteCameras = new Set();

function isRemoteCameraVisible(peerId) {
  return Boolean(cameraFeatureEnabled && remoteCameraStates.get(peerId) && !hiddenRemoteCameras.has(peerId));
}
const localScenePreferences = new Map();
const sceneCameraTiles = new Map();

function isValidAvatarDataUrl(value) {
  return typeof value === "string" &&
    value.length <= MAX_AVATAR_DATA_URL &&
    /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}

function getAvatarStore() {
  return typeof window !== "undefined" ? window.AvatarStore || null : null;
}

function getAudioBoostContext() {
  if (!audioBoostContext) {
    const AudioContextCtor = window.AudioContext || (window.webkitAudioContext);
    if (!AudioContextCtor) return null;
    audioBoostContext = new AudioContextCtor();
  }
  if (audioBoostContext.state === "suspended") audioBoostContext.resume().catch(() => {});
  return audioBoostContext;
}

function teardownAudioBoost(key) {
  const nodes = boostedAudio.get(key);
  if (!nodes) return;
  boostedAudio.delete(key);
  try {
    if (nodes.source) nodes.source.disconnect();
    if (nodes.gain) nodes.gain.disconnect();
  } catch {}
  const audio = nodes.audio;
  if (audio) {
    audio.muted = Boolean(nodes.userMuted) || silencedFor(audio);
    if (audio.srcObject && !nodes.userMuted && !silencedFor(audio)) audio.play().catch(() => {});
  }
}

// Session 25 : mémoire de la SESSION ACTIVE (sessionStorage = cet onglet, cette salle). Après une déco/reco rapide
// (la mienne ou celle d'un autre), les identifiants de pair changent : on retrouve la personne par son identifiant
// stable (overlayId, dérivé de son clientId) pour lui rendre son volume, son muet et la position de ses partages.
const SESSION_MEM_KEY = "webrtc-call-session-mem-v1";
let sessionMem = null;
function sessionMemory() {
  const code = joinedRoomCode || roomCode || "";
  if (!sessionMem) {
    try { sessionMem = JSON.parse(sessionStorage.getItem(SESSION_MEM_KEY) || "null"); } catch (error) { sessionMem = null; }
  }
  if (!sessionMem || sessionMem.room !== code) sessionMem = { room: code, vol: {}, mute: {}, layout: {} };
  return sessionMem;
}
function saveSessionMemory() {
  try { sessionStorage.setItem(SESSION_MEM_KEY, JSON.stringify(sessionMem)); } catch (error) { /* sans importance */ }
}
function stableAudioKey(key) {
  const match = /^(peer|share):([^:]+)(?::(\d+))?$/.exec(String(key || ""));
  if (!match) return "";
  const sid = overlayIdFor(match[2]);
  if (!sid) return "";
  return match[1] === "share" ? `share:${sid}:${match[3] || "0"}` : `peer:${sid}`;
}
// Session 30 : le volume / muet réglé pour chaque personne est AUSSI mémorisé durablement (localStorage, donc dans le
// profil sauvegardé), par pseudo : il survit à la fermeture de l'onglet, à un nouveau lien de tunnel et à un changement
// d'identifiant technique. La mémoire de session (ci-dessus) garde la priorité dans l'appel en cours.
const PERSISTED_AUDIO_KEY = "webrtc-call-peer-audio-v1";
const PERSISTED_AUDIO_MAX = 300;
const peerKnownNames = new Map(); // identifiant de pair -> pseudo (sans pastille)
let persistedAudio = null;
function loadPersistedAudio() {
  if (persistedAudio) return persistedAudio;
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(PERSISTED_AUDIO_KEY) || "null"); } catch (error) { stored = null; }
  persistedAudio = stored && typeof stored === "object" && stored.vol && stored.mute ? stored : { vol: {}, mute: {} };
  return persistedAudio;
}
function savePersistedAudio() {
  try { localStorage.setItem(PERSISTED_AUDIO_KEY, JSON.stringify(persistedAudio)); } catch (error) { /* stockage indisponible */ }
}
function persistedAudioKey(key) {
  const match = /^(peer|share):([^:]+)(?::(\d+))?$/.exec(String(key || ""));
  if (!match) return "";
  const name = String(peerKnownNames.get(match[2]) || "").trim().toLowerCase();
  if (!name) return "";
  return match[1] === "share" ? `share:${name}:${match[3] || "0"}` : `peer:${name}`;
}
function rememberPeerName(peerId, rawName) {
  const name = typeof rawName === "string" ? rawName.replace(NAME_BADGE_PATTERN, "").trim() : "";
  if (peerId && name) peerKnownNames.set(peerId, name);
}
function recordAudioMemory(kind, key, value) {
  const stable = stableAudioKey(key);
  if (stable) {
    const mem = sessionMemory();
    mem[kind][stable] = value;
    saveSessionMemory();
  }
  const persistent = persistedAudioKey(key);
  if (persistent) {
    const store = loadPersistedAudio();
    if (store[kind][persistent] === value) return;
    delete store[kind][persistent]; // réinsère en dernier : les plus anciens partent les premiers
    store[kind][persistent] = value;
    const keys = Object.keys(store[kind]);
    if (keys.length > PERSISTED_AUDIO_MAX) keys.slice(0, keys.length - PERSISTED_AUDIO_MAX).forEach((old) => delete store[kind][old]);
    savePersistedAudio();
  }
}
function recallAudioMemory(kind, key) {
  const stable = stableAudioKey(key);
  if (stable) {
    const mem = sessionMemory();
    if (Object.prototype.hasOwnProperty.call(mem[kind], stable)) return mem[kind][stable];
  }
  const persistent = persistedAudioKey(key);
  if (persistent) {
    const store = loadPersistedAudio();
    if (Object.prototype.hasOwnProperty.call(store[kind], persistent)) return store[kind][persistent];
  }
  return undefined;
}
function rememberPeerShareLayouts(peerId) {
  const sid = overlayIdFor(peerId);
  if (!sid) return;
  const prefix = `remote-${peerId}-`;
  const mem = sessionMemory();
  shareLayouts.forEach((layout, key) => {
    if (key.startsWith(prefix) && layout && typeof layout === "object") mem.layout[`${sid}|${key.slice(prefix.length)}`] = layout;
  });
  saveSessionMemory();
}
function restorePeerShareLayouts(peerId) {
  const sid = overlayIdFor(peerId);
  if (!sid) return;
  const mem = sessionMemory();
  Object.keys(mem.layout).forEach((memKey) => {
    if (!memKey.startsWith(`${sid}|`)) return;
    const slot = memKey.slice(sid.length + 1);
    const key = `remote-${peerId}-${slot}`;
    if (!shareLayouts.has(key)) shareLayouts.set(key, mem.layout[memKey]);
  });
}
function syncParticipantVolumeUi(peerId, percentage) {
  const row = participantRows.get(peerId);
  if (!row) return;
  const range = row.querySelector(".participant-volume-row input[type=range]");
  const number = row.querySelector(".participant-volume-row input[type=number]");
  if (range) range.value = String(Math.min(VOLUME_SLIDER_MAX_PERCENT, percentage));
  if (number) number.value = String(percentage);
}
function syncParticipantMuteUi(peerId, muted) {
  const row = participantRows.get(peerId);
  const button = row && row.querySelector(".participant-mute");
  if (!button) return;
  setUiIcon(button, muted ? "volumeOff" : "volume");
  button.setAttribute("aria-pressed", String(muted));
}

function toggleAudioMute(key, audio) {
  const muted = toggleAudioMuteCore(key, audio);
  recordAudioMemory("mute", key, Boolean(muted));
  return muted;
}

function toggleAudioMuteCore(key, audio) {
  const nodes = boostedAudio.get(key);
  if (nodes && nodes.audio === audio) {
    nodes.userMuted = !nodes.userMuted;
    nodes.gain.gain.value = nodes.userMuted || silencedFor(audio) ? 0 : nodes.percentage / 100;
    audio.muted = true;
    return nodes.userMuted;
  }
  if (silencedFor(audio)) {
    // Pendant le deafen, on bascule le muet « mémorisé » : il sera restauré au retour du son.
    const current = preDeafenMuted.has(audio) ? preDeafenMuted.get(audio) : audio.muted;
    preDeafenMuted.set(audio, !current);
    return !current;
  }
  audio.muted = !audio.muted;
  return audio.muted;
}

// Valeurs rondes sur lesquelles le curseur s'aimante : 0, 5, 10 … 100, 150, 200.
function snapVolumePercent(value, tolerance = VOLUME_SNAP_TOLERANCE) {
  const number = Number(value);
  if (!Number.isFinite(number)) return number;
  const targets = [];
  for (let percent = 0; percent <= 100; percent += 5) targets.push(percent);
  targets.push(150, 200);
  let nearest = number;
  let nearestDistance = Infinity;
  for (const target of targets) {
    if (target > VOLUME_SLIDER_MAX_PERCENT) continue;
    const distance = Math.abs(number - target);
    if (distance < nearestDistance) {
      nearest = target;
      nearestDistance = distance;
    }
  }
  return nearestDistance <= tolerance ? nearest : number;
}

// L'aimant ne joue qu'au glissé à la souris ou au doigt, jamais au clavier
// (les flèches doivent pouvoir régler au pas de 1), et Maj le désactive.
function bindVolumeSnap(slider) {
  slider.addEventListener("pointerdown", () => { volumeSnapSlider = slider; });
}

function readVolumeSlider(slider) {
  const raw = Number(slider.value);
  return volumeSnapSlider === slider && !volumeSnapBypass ? snapVolumePercent(raw) : raw;
}

// Session 28 : volume choisi PAR LE SPECTATEUR pour chaque voix / partage. Il survit à tout rattachement de piste
// (l'autre change de micro, relance son partage, renégociation…) : seul un geste du spectateur le modifie.
const userVolumes = new Map();

function applyAudioVolume(key, audio, percentage) {
  const applied = applyAudioVolumeCore(key, audio, percentage);
  if (Number.isFinite(applied)) {
    userVolumes.set(key, applied);
    recordAudioMemory("vol", key, applied);
  }
  return applied;
}

function applyAudioVolumeCore(key, audio, percentage) {
  const bounded = Math.max(0, Math.min(VOLUME_MAX_PERCENT, Math.round(percentage)));
  if (!Number.isFinite(bounded)) return bounded;
  if (bounded > 100) {
    const context = getAudioBoostContext();
    if (context && audio.srcObject) {
      let nodes = boostedAudio.get(key);
      if (!nodes || nodes.audio !== audio) {
        const userMuted = audio.muted;
        teardownAudioBoost(key);
        const source = context.createMediaStreamSource(audio.srcObject);
        const gain = context.createGain();
        source.connect(gain).connect(context.destination);
        audio.muted = true;
        nodes = { source, gain, audio, percentage: bounded, userMuted };
        boostedAudio.set(key, nodes);
      }
      nodes.percentage = bounded;
      nodes.gain.gain.value = nodes.userMuted || silencedFor(audio) ? 0 : bounded / 100;
      return bounded;
    }
  }
  teardownAudioBoost(key);
  audio.volume = Math.min(1, bounded / 100);
  return bounded;
}

function getActiveAvatarPreset() {
  return avatarPresets.find((preset) => preset.id === activeAvatarPresetId) || null;
}

function renderAvatarPresetOptions() {
  renderAvatarPresetGrids();
  avatarPresetSelects.forEach((select) => {
    select.replaceChildren();
    avatarPresets.forEach((preset) => {
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name;
      option.selected = preset.id === activeAvatarPresetId;
      select.appendChild(option);
    });
    select.value = activeAvatarPresetId;
    select.disabled = avatarPresets.length === 0;
    // Plus d'icône à côté du menu : la liste suffit (retirée en session 13).
    const staleIcon = select.previousElementSibling && select.previousElementSibling.classList &&
      select.previousElementSibling.classList.contains("avatar-preset-icon") ? select.previousElementSibling : null;
    if (staleIcon && staleIcon.parentNode) staleIcon.parentNode.removeChild(staleIcon);
  });
}

// Grilles compactes de presets (accueil + réglages) : image au repos + nom, un clic = preset actif.
// Option de la bibliothèque : « Affichage dans Réglages » = menu déroulant compact (défaut) ou grille.
const LIBRARY_VIEW_STORAGE_KEY = "webrtc-call-library-view-v1";

// Session 18 : ordre des avatars dans Réglages, choisi à la main (clic molette maintenu + glisser sur un avatar).
const SETTINGS_PRESET_ORDER_KEY = "webrtc-call-settings-preset-order-v1";

function readSettingsPresetOrder() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_PRESET_ORDER_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

// Avatars connus dans l'ordre choisi ; les autres (nouveaux) suivent dans l'ordre de la bibliothèque.
function sortPresetsByOrder(presets, order) {
  const rank = new Map((order || []).map((id, index) => [id, index]));
  return presets
    .map((preset, index) => ({ preset, index }))
    .sort((a, b) => {
      const ra = rank.has(a.preset.id) ? rank.get(a.preset.id) : Infinity;
      const rb = rank.has(b.preset.id) ? rank.get(b.preset.id) : Infinity;
      if (ra !== rb) return ra < rb ? -1 : 1;
      return a.index - b.index;
    })
    .map((entry) => entry.preset);
}

// Déplace `sourceId` à la place de `targetId` (vers la droite : après lui, vers la gauche : avant lui).
function moveIdTo(list, sourceId, targetId) {
  const from = list.indexOf(sourceId);
  const to = list.indexOf(targetId);
  if (from < 0 || to < 0 || from === to) return list.slice();
  const next = list.slice();
  next.splice(from, 1);
  next.splice(to, 0, sourceId);
  return next;
}

// Réécrit l'ordre complet : les places occupées par les avatars du groupe reçoivent leur nouvel ordre, les autres ne bougent pas.
function mergeGroupOrder(fullOrder, groupNewOrder) {
  const members = new Set(groupNewOrder);
  const queue = groupNewOrder.slice();
  return fullOrder.map((id) => (members.has(id) ? queue.shift() : id));
}

function readSettingsPresetView() {
  try {
    const stored = JSON.parse(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY) || "{}");
    return ["grid", "both"].includes(stored.settingsPresetView) ? stored.settingsPresetView : "dropdown";
  } catch {
    return "dropdown";
  }
}

// Session 15 : nombre de presets montrés dans Réglages (0 = tous) et taille de leurs images, réglés dans « Paramètre Reactive image ».
function readSettingsPresetLayout() {
  try {
    const stored = JSON.parse(localStorage.getItem(LIBRARY_VIEW_STORAGE_KEY) || "{}");
    const count = Math.round(Number(stored.settingsCount));
    const size = Math.round(Number(stored.settingsSize));
    return {
      count: Number.isFinite(count) ? Math.min(100, Math.max(0, count)) : 0,
      size: Number.isFinite(size) && size > 0 ? Math.min(96, Math.max(20, size)) : 40,
    };
  } catch {
    return { count: 0, size: 40 };
  }
}

function readAvatarFolderState() {
  return window.AvatarFolders ? window.AvatarFolders.read(localStorage) : { folders: [], activeFolderId: "" };
}

function setActiveAvatarFolder(folderId) {
  if (!window.AvatarFolders) return;
  const next = window.AvatarFolders.setActiveFolder(readAvatarFolderState(), folderId);
  window.AvatarFolders.write(localStorage, next);
  renderAvatarPresetOptions();
}

// Avatars proposés dans Réglages : limités au nombre choisi (avatar actif, dossier actif, derniers utilisés, puis ordre de la bibliothèque).
function getSettingsVisiblePresets() {
  const { count } = readSettingsPresetLayout();
  if (!count || count >= avatarPresets.length) return sortPresetsByOrder(avatarPresets, readSettingsPresetOrder());
  const state = readAvatarFolderState();
  const chosen = [];
  const add = (preset) => { if (preset && !chosen.includes(preset.id) && chosen.length < count) chosen.push(preset.id); };
  add(avatarPresets.find((preset) => preset.id === activeAvatarPresetId));
  const folder = window.AvatarFolders ? window.AvatarFolders.activeFolder(state) : null;
  if (folder) folder.presetIds.forEach((id) => add(avatarPresets.find((preset) => preset.id === id)));
  readRecentPresetIds().forEach((id) => add(avatarPresets.find((preset) => preset.id === id)));
  avatarPresets.forEach(add);
  return sortPresetsByOrder(avatarPresets.filter((preset) => chosen.includes(preset.id)), readSettingsPresetOrder());
}

// Découpe la liste visible en groupes : un par dossier (non vide) puis les avatars hors dossier.
function groupSettingsPresets(visible) {
  if (!window.AvatarFolders) return [{ folder: null, presets: visible }];
  const state = readAvatarFolderState();
  const layout = window.AvatarFolders.layout(state, visible);
  const order = readSettingsPresetOrder();
  const groups = layout.folders.filter((entry) => entry.presets.length)
    .map((entry) => ({ folder: entry.folder, active: state.activeFolderId === entry.folder.id, presets: sortPresetsByOrder(entry.presets, order) }));
  if (layout.loose.length) groups.push({ folder: null, presets: sortPresetsByOrder(layout.loose, order) });
  return groups;
}

function applySettingsPresetView() {
  const view = readSettingsPresetView();
  const { size } = readSettingsPresetLayout();
  document.documentElement.style.setProperty("--settings-preset-size", `${size}px`);
  const dropdown = document.getElementById("settings-avatar-preset-dropdown");
  const grid = document.getElementById("settings-avatar-preset-grid");
  if (dropdown) dropdown.hidden = view === "grid";
  if (grid) grid.hidden = view === "dropdown";
}

function closePresetDropdowns(except) {
  document.querySelectorAll("[data-preset-dropdown]").forEach((dropdown) => {
    if (dropdown === except) return;
    const list = dropdown.querySelector(".preset-dropdown-list");
    const toggle = dropdown.querySelector(".preset-dropdown-toggle");
    if (list) list.hidden = true;
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    dropdown.classList.remove("open");
  });
}

// Menu déroulant compact : une ligne par preset, nom à gauche et mini-image à droite.
function renderAvatarPresetDropdowns() {
  document.querySelectorAll("[data-preset-dropdown]").forEach((dropdown) => {
    const toggle = dropdown.querySelector(".preset-dropdown-toggle");
    const current = dropdown.querySelector(".preset-dropdown-current");
    const list = dropdown.querySelector(".preset-dropdown-list");
    if (!toggle || !list) return;
    const active = avatarPresets.find((preset) => preset.id === activeAvatarPresetId);
    const setThumb = (img, preset) => {
      const source = preset && (preset.idle || preset.talking);
      if (source && isValidAvatarDataUrl(source)) { img.src = source; img.hidden = false; }
      else { img.removeAttribute("src"); img.hidden = true; }
    };
    if (current) current.textContent = active ? active.name : "Aucun preset";
    // Pas de mini-image sur le bouton fermé : seulement le nom du preset actif.
    list.replaceChildren();
    const appendFolderHeader = (group, target) => {
      const header = document.createElement("li");
      header.className = "preset-dropdown-folder";
      const button = document.createElement("button");
      button.type = "button";
      button.className = "preset-dropdown-folder-btn" + (group.active ? " is-on" : "");
      button.innerHTML = `${uiIconSvg("folder")} `;
      button.append(group.folder.name);
      button.title = group.active ? "Dossier actif : cliquer pour le désactiver" : "Cliquer pour activer ce dossier";
      button.addEventListener("click", (event) => { event.stopPropagation(); setActiveAvatarFolder(group.active ? "" : group.folder.id); });
      header.append(button);
      target.append(header);
    };
    const dropdownGroups = groupSettingsPresets(getSettingsVisiblePresets());
    const framedList = dropdownGroups.length > 1; // un rectangle par groupe (session 19)
    dropdownGroups.forEach((group) => {
      let target = list;
      let frame = null;
      if (framedList) {
        frame = document.createElement("li");
        frame.className = "preset-dropdown-group" + (group.folder && group.active ? " is-on" : "");
        frame.dataset.groupId = group.folder ? group.folder.id : "";
        frame.setAttribute("role", "presentation");
        target = document.createElement("ul");
        target.className = "preset-dropdown-group-list";
        target.setAttribute("role", "group");
        target.setAttribute("aria-label", group.folder ? `Dossier ${group.folder.name}` : "Hors dossier");
        frame.append(target);
      }
      if (group.folder) appendFolderHeader(group, target);
      group.presets.forEach((preset) => {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      const isActive = preset.id === activeAvatarPresetId;
      item.setAttribute("aria-selected", String(isActive));
      const option = document.createElement("button");
      option.type = "button";
      option.className = "preset-dropdown-option" + (isActive ? " is-active" : "");
      option.dataset.presetId = preset.id;
      option.dataset.group = group.folder ? group.folder.id : "";
      option.title = preset.name;
      const name = document.createElement("span");
      name.className = "preset-dropdown-name";
      name.textContent = preset.name;
      const thumb = document.createElement("img");
      thumb.className = "preset-dropdown-thumb";
      thumb.alt = "";
      setThumb(thumb, preset);
      option.append(name, thumb);
      option.addEventListener("click", () => {
        closePresetDropdowns();
        selectAvatarPreset(preset.id);
      });
      item.append(option);
      target.append(item);
      });
      if (frame) list.append(frame);
    });
    if (!dropdown.dataset.bound) {
      dropdown.dataset.bound = "1";
      toggle.addEventListener("click", () => {
        const willOpen = list.hidden;
        closePresetDropdowns(dropdown);
        list.hidden = !willOpen;
        toggle.setAttribute("aria-expanded", String(willOpen));
        dropdown.classList.toggle("open", willOpen);
      });
      dropdown.addEventListener("keydown", (event) => {
        if (event.key === "Escape") { closePresetDropdowns(); toggle.focus(); }
      });
    }
  });
}

document.addEventListener("click", (event) => {
  if (!event.target.closest || !event.target.closest("[data-preset-dropdown]")) closePresetDropdowns();
});
window.addEventListener("storage", (event) => {
  if (event.key === LIBRARY_VIEW_STORAGE_KEY) { applySettingsPresetView(); renderAvatarPresetOptions(); }
  if (event.key === SETTINGS_PRESET_ORDER_KEY) renderAvatarPresetOptions();
  if (window.AvatarFolders && event.key === window.AvatarFolders.STORAGE_KEY) renderAvatarPresetOptions();
});

// Réorganisation : clic molette maintenu sur un avatar de Réglages (grille ou menu déroulant), glisser sur un autre
// du même groupe (même dossier, ou hors dossier), relâcher.
const REORDER_ITEM_SELECTOR = ".avatar-preset-card, .preset-dropdown-option";
const REORDER_CONTAINER_SELECTOR = ".avatar-preset-grid, .preset-dropdown-list";
let presetReorder = null;

function endPresetReorder() {
  document.querySelectorAll(".reorder-locked").forEach((node) => node.classList.remove("reorder-locked"));
  if (!presetReorder) return;
  presetReorder.card.classList.remove("reorder-source");
  document.querySelectorAll(".reorder-target").forEach((node) => node.classList.remove("reorder-target"));
  document.body.classList.remove("reordering-presets");
  presetReorder = null;
}

function applySettingsPresetReorder(grid, groupId, sourceId, targetId) {
  const cards = Array.from(grid.querySelectorAll(REORDER_ITEM_SELECTOR)).filter((card) => (card.dataset.group || "") === groupId);
  const groupIds = cards.map((card) => card.dataset.presetId);
  const moved = moveIdTo(groupIds, sourceId, targetId);
  if (moved.join("|") === groupIds.join("|")) return;
  const fullOrder = sortPresetsByOrder(avatarPresets, readSettingsPresetOrder()).map((preset) => preset.id);
  try {
    localStorage.setItem(SETTINGS_PRESET_ORDER_KEY, JSON.stringify(mergeGroupOrder(fullOrder, moved)));
  } catch (error) {
    console.error("Impossible d'enregistrer l'ordre des avatars:", error);
    return;
  }
  renderAvatarPresetOptions();
}

document.addEventListener("mousedown", (event) => {
  if (event.button !== 1 || !event.target.closest) return;
  const card = event.target.closest(REORDER_ITEM_SELECTOR);
  const grid = card && card.closest(REORDER_CONTAINER_SELECTOR);
  if (!card || !grid || grid.dataset.recentOnly === "true") return;
  event.preventDefault(); // pas de défilement automatique du clic molette
  endPresetReorder();
  presetReorder = { id: card.dataset.presetId, group: card.dataset.group || "", grid, card, target: null };
  card.classList.add("reorder-source");
  document.body.classList.add("reordering-presets");
  // Les rectangles des autres groupes sont grisés : on ne peut pas y déposer l'avatar.
  grid.querySelectorAll(".avatar-preset-group, .preset-dropdown-group").forEach((frame) => {
    frame.classList.toggle("reorder-locked", (frame.dataset.groupId || "") !== presetReorder.group);
  });
});

document.addEventListener("mousemove", (event) => {
  if (!presetReorder) return;
  if ((event.buttons & 4) === 0) { endPresetReorder(); return; } // molette relâchée hors de la page
  const hovered = document.elementFromPoint(event.clientX, event.clientY);
  const over = hovered && hovered.closest ? hovered.closest(REORDER_ITEM_SELECTOR) : null;
  const valid = over && over !== presetReorder.card && over.closest(REORDER_CONTAINER_SELECTOR) === presetReorder.grid
    && (over.dataset.group || "") === presetReorder.group;
  document.querySelectorAll(".reorder-target").forEach((node) => { if (node !== over || !valid) node.classList.remove("reorder-target"); });
  presetReorder.target = valid ? over : null;
  if (valid) over.classList.add("reorder-target");
});

document.addEventListener("mouseup", (event) => {
  if (!presetReorder || event.button !== 1) return;
  const { grid, group, id, target } = presetReorder;
  const targetId = target ? target.dataset.presetId : "";
  endPresetReorder();
  if (targetId) applySettingsPresetReorder(grid, group, id, targetId);
});

document.addEventListener("auxclick", (event) => {
  if (event.button === 1 && event.target.closest && event.target.closest(REORDER_ITEM_SELECTOR)) event.preventDefault();
});
window.addEventListener("blur", endPresetReorder);
document.addEventListener("keydown", (event) => { if (event.key === "Escape") endPresetReorder(); });

// Derniers avatars utilisés (le plus récent d'abord) : sert à retrouver le dernier avatar au chargement.
const RECENT_PRESETS_STORAGE_KEY = "webrtc-call-recent-presets-v1";
const RECENT_PRESETS_MAX = 5;

function readRecentPresetIds() {
  try {
    const stored = JSON.parse(localStorage.getItem(RECENT_PRESETS_STORAGE_KEY) || "[]");
    return Array.isArray(stored) ? stored.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function rememberRecentPreset(id) {
  if (typeof id !== "string" || !id) return;
  const list = [id, ...readRecentPresetIds().filter((other) => other !== id)].slice(0, 20);
  try {
    localStorage.setItem(RECENT_PRESETS_STORAGE_KEY, JSON.stringify(list));
  } catch (error) {
    console.error("Impossible d'enregistrer les derniers avatars utilisés:", error);
  }
}

// Session 27 : l'accueil propose les 5 PREMIERS avatars de la liste des Réglages (même ordre, réorganisable là-bas),
// et non plus les 5 derniers utilisés.
function getRecentAvatarPresets() {
  const flat = [];
  groupSettingsPresets(getSettingsVisiblePresets()).forEach((group) => group.presets.forEach((preset) => {
    if (!flat.includes(preset)) flat.push(preset);
  }));
  return flat.slice(0, RECENT_PRESETS_MAX);
}

function renderAvatarPresetGrids() {
  renderAvatarPresetDropdowns();
  applySettingsPresetView();
  document.querySelectorAll(".avatar-preset-grid").forEach((grid) => {
    grid.replaceChildren();
    const recentOnly = grid.dataset.recentOnly === "true";
    const groups = recentOnly
      ? [{ folder: null, presets: getRecentAvatarPresets() }]
      : groupSettingsPresets(getSettingsVisiblePresets());
    // Session 19 : avec plusieurs groupes (dossiers, hors dossier), un rectangle englobe chaque groupe : la réorganisation
    // ne se fait qu'à l'intérieur d'un rectangle.
    const framed = !recentOnly && groups.length > 1;
    groups.forEach((group) => {
    let frame = grid;
    if (framed) {
      frame = document.createElement("div");
      frame.className = "avatar-preset-group" + (group.folder && group.active ? " is-on" : "");
      frame.dataset.groupId = group.folder ? group.folder.id : "";
      frame.setAttribute("role", "group");
      frame.setAttribute("aria-label", group.folder ? `Dossier ${group.folder.name}` : "Hors dossier");
    }
    if (group.folder) {
      const header = document.createElement("button");
      header.type = "button";
      header.className = "avatar-preset-folder-head" + (group.active ? " is-on" : "");
      header.innerHTML = `${uiIconSvg("folder")} `;
      header.append(group.folder.name);
      header.title = group.active ? "Dossier actif : cliquer pour le désactiver" : "Cliquer pour activer ce dossier";
      header.addEventListener("click", () => setActiveAvatarFolder(group.active ? "" : group.folder.id));
      frame.append(header);
    }
    group.presets.forEach((preset) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "avatar-preset-card";
      card.dataset.presetId = preset.id;
      card.dataset.group = group.folder ? group.folder.id : "";
      card.title = preset.name;
      const active = preset.id === activeAvatarPresetId;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-pressed", String(active));
      const thumb = document.createElement("span");
      thumb.className = "avatar-preset-card-thumb";
      const source = preset.idle || preset.talking;
      if (source && isValidAvatarDataUrl(source)) {
        const img = document.createElement("img");
        img.alt = "";
        img.src = source;
        thumb.append(img);
      } else {
        thumb.textContent = "∅";
      }
      const name = document.createElement("span");
      name.className = "avatar-preset-card-name";
      name.textContent = preset.name;
      card.append(thumb, name);
      // V34.10 : la carte se glisse vers la zone « Avatar → OBS » (ou /obs-import.html) avec ses deux images.
      card.draggable = true;
      card.addEventListener("dragstart", (event) => { if (window.ObsAvatarDrop) window.ObsAvatarDrop.writePayload(event.dataTransfer, preset); });
      card.addEventListener("click", () => selectAvatarPreset(preset.id));
      frame.append(card);
    });
    if (framed) grid.append(frame);
    });
  });
}

function persistAvatarFallback() {
  // Ne jamais enregistrer l'assemblage temporaire à la place de l'avatar de base.
  avatarTemp.cancel();
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify({
      idle: localAvatarProfile.idle,
      talking: localAvatarProfile.talking,
      mutedImage: localAvatarProfile.mutedImage,
      deafenedImage: localAvatarProfile.deafenedImage,
      bounce: localAvatarProfile.bounce,
      dimIdle: localAvatarProfile.dimIdle,
      anim: localAvatarProfile.anim,
      presets: avatarPresets,
      activePresetId: activeAvatarPresetId,
    }));
  } catch (error) {
    console.error("Impossible de sauvegarder les avatars localement:", error);
    avatarStorageWarning = "Stockage local saturé : le change d'avatar reste actif pour cette session.";
  }
}

async function persistAvatarState() {
  avatarTemp.cancel();
  const preset = getActiveAvatarPreset();
  if (!preset) return;
  preset.idle = localAvatarProfile.idle;
  preset.talking = localAvatarProfile.talking;
  preset.mutedImage = localAvatarProfile.mutedImage;
  preset.deafenedImage = localAvatarProfile.deafenedImage;
  preset.anim = avatarAnim.normalize(localAvatarProfile.anim);
  if (avatarStoreReady) {
    try {
      await getAvatarStore().savePreset(preset);
      avatarStorageWarning = "";
    } catch (error) {
      console.error("Impossible de sauvegarder le preset d'avatar:", error);
      avatarStorageWarning = "Preset appliqué, mais impossible de l'enregistrer sur cet appareil.";
    }
  } else {
    persistAvatarFallback();
  }
}

// Session 21 : avatar temporaire (second raccourci). Le profil affiché / envoyé est un assemblage « base + temporaire » ;
// activeAvatarPresetId reste celui de l'avatar de base, donc rien n'est écrasé dans les presets.
const avatarTemp = window.AvatarTemp
  ? window.AvatarTemp.createController({
    getActiveId: () => activeAvatarPresetId,
    getPreset: (id) => avatarPresets.find((candidate) => candidate.id === id) || null,
    normalizeAnim: (value) => avatarAnim.normalize(value),
    show: (profile) => {
      localAvatarProfile.idle = isValidAvatarDataUrl(profile.idle) ? profile.idle : "";
      localAvatarProfile.talking = isValidAvatarDataUrl(profile.talking) ? profile.talking : "";
      localAvatarProfile.mutedImage = isValidAvatarDataUrl(profile.mutedImage) ? profile.mutedImage : "";
      localAvatarProfile.deafenedImage = isValidAvatarDataUrl(profile.deafenedImage) ? profile.deafenedImage : "";
      localAvatarProfile.anim = avatarAnim.normalize(profile.anim);
      updateLocalAvatar();
      sendAvatarProfile();
    },
    restore: (baseId) => {
      const base = avatarPresets.find((candidate) => candidate.id === baseId) || avatarPresets[0];
      if (!base) return;
      applyLocalAvatarPreset(base, { keepTemp: true });
      sendAvatarProfile();
      setMediaStatus(`Retour à l'avatar : ${base.name}`);
    },
  })
  : { isActive: () => false, cancel: () => false, forget: () => false, trigger: () => ({ action: "missing" }) };

function triggerTempAvatar(presetId, entry, combo) {
  const result = avatarTemp.trigger(presetId, entry);
  const preset = avatarPresets.find((candidate) => candidate.id === presetId);
  const name = preset ? preset.name : "avatar";
  if (result.action === "started") {
    const labels = { always: "", speaking: " (seulement quand tu parles)", silent: " (seulement quand tu es silencieux)" };
    setMediaStatus(`Avatar temporaire : ${name} pendant ${result.seconds} s${labels[result.mode] || ""} (${combo})`);
  } else if (result.action === "same") {
    setMediaStatus(`« ${name} » est déjà ton avatar : le raccourci temporaire sert à l'activer depuis un autre avatar.`);
  }
  // « cancelled » : le message « Retour à l'avatar » vient du retour lui-même.
}

function applyLocalAvatarPreset(preset, options = {}) {
  if (!preset) return;
  // Un vrai changement d'avatar (ou un rechargement des presets) annule l'avatar temporaire sans le restaurer.
  if (!options.keepTemp) avatarTemp.forget();
  activeAvatarPresetId = preset.id;
  localAvatarProfile.idle = isValidAvatarDataUrl(preset.idle) ? preset.idle : "";
  localAvatarProfile.talking = isValidAvatarDataUrl(preset.talking) ? preset.talking : "";
  localAvatarProfile.mutedImage = isValidAvatarDataUrl(preset.mutedImage) ? preset.mutedImage : "";
  localAvatarProfile.deafenedImage = isValidAvatarDataUrl(preset.deafenedImage) ? preset.deafenedImage : "";
  if (preset.anim) {
    localAvatarProfile.anim = avatarAnim.normalize(preset.anim);
    renderAvatarAnimControls();
  }
  try {
    localStorage.setItem(AVATAR_ACTIVE_STORAGE_KEY, activeAvatarPresetId);
  } catch {}
  renderAvatarPresetOptions();
  renderAvatarPreviews();
  updateLocalAvatar();
}

function selectAvatarPreset(id, options = {}) {
  const preset = avatarPresets.find((candidate) => candidate.id === id);
  if (!preset) return;
  rememberRecentPreset(preset.id);
  applyLocalAvatarPreset(preset);
  if (options.notify !== false) sendAvatarProfile();
}

const MAX_AVATAR_PRESETS = 100;

function createAvatarPreset() {
  if (avatarPresets.length >= MAX_AVATAR_PRESETS) {
    setMediaStatus(`Limite de ${MAX_AVATAR_PRESETS} presets d'avatars atteinte.`);
    return;
  }
  const id = getAvatarStore() && getAvatarStore().makeId
    ? getAvatarStore().makeId()
    : `avatar-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const preset = {
    id,
    name: `Avatar ${avatarPresets.length + 1}`,
    idle: "",
    talking: "",
    mutedImage: "",
    deafenedImage: "",
    anim: avatarAnim.normalize(localAvatarProfile.anim),
    createdAt: Date.now(),
  };
  avatarPresets.push(preset);
  selectAvatarPreset(id);
  persistAvatarState();
}

function renameAvatarPreset() {
  const preset = getActiveAvatarPreset();
  if (!preset) return;
  const proposed = typeof window.prompt === "function"
    ? window.prompt("Nom du preset d'avatars", preset.name)
    : "";
  const name = String(proposed || "").trim().slice(0, 80);
  if (!name || name === preset.name) return;
  preset.name = name;
  renderAvatarPresetOptions();
  persistAvatarState();
}

async function deleteAvatarPreset() {
  const preset = getActiveAvatarPreset();
  if (!preset) return;
  if (avatarPresets.length <= 1) {
    avatarStorageWarning = "Garde au moins un preset d'avatars.";
    setAvatarStatus(avatarStorageWarning, avatarStatus);
    return;
  }
  if (typeof window.confirm === "function" && !window.confirm(`Supprimer le preset « ${preset.name} » ?`)) return;
  avatarPresets = avatarPresets.filter((candidate) => candidate.id !== preset.id);
  if (avatarStoreReady) {
    try {
      await getAvatarStore().deletePreset(preset.id);
    } catch (error) {
      console.error("Impossible de supprimer le preset d'avatar:", error);
    }
  }
  selectAvatarPreset(avatarPresets[0].id);
  persistAvatarState();
  persistAvatarFallback();
  if (typeof BroadcastChannel === "function") {
    const channel = new BroadcastChannel(AVATAR_PRESET_CHANNEL);
    channel.postMessage({ type: "presets-changed", source: "call", deleted: preset.id });
    channel.close();
  }
}

function getAvatarStatusElement(statusElement) {
  return statusElement || avatarStatus;
}

function setAvatarStatus(message, statusElement) {
  const element = getAvatarStatusElement(statusElement);
  if (element) element.textContent = message;
}

function setAvatarImage(image, fallback, source) {
  if (source && isValidAvatarDataUrl(source)) {
    image.src = source;
    image.classList.remove("hidden");
    fallback.classList.add("hidden");
  } else {
    image.removeAttribute("src");
    image.classList.add("hidden");
    fallback.classList.remove("hidden");
  }
}

// Session 32 : mon propre avatar par défaut = la même emote que celle vue par les autres (même graine : le pseudo),
// au lieu du texte « Avatar » du HTML.
function refreshLocalDefaultAvatar() {
  if (!localAvatarFallback) return;
  const seed = (typeof peerName === "string" && peerName) || (nameInput && nameInput.value.trim()) || "Anonyme";
  if (localAvatarFallback.dataset.defaultSeed === seed && localAvatarFallback.dataset.defaultAvatar === "true") return;
  applyDefaultAvatar(localAvatarFallback, seed);
  localAvatarFallback.dataset.defaultSeed = seed;
}

function updateLocalAvatar() {
  refreshLocalDefaultAvatar();
  avatarAnim.apply([localAvatar, localAvatarFallback], localSpeaking, localAvatarProfile.anim, {
    animate: localAvatarProfile.bounce,
    dim: localAvatarProfile.dimIdle,
    ...localAnimOptions(),
  });
  const source = avatarAnim.pickImage(localAvatarProfile, {
    speaking: localSpeaking,
    muted: !micEnabled,
    deafened,
  });
  setAvatarImage(localAvatar, localAvatarFallback, source);
  const localTile = document.getElementById("local-tile");
  if (localTile) localTile.classList.toggle("speaking", localSpeaking);
}

function updateRemoteAvatar(peerId) {
  const videos = remoteVideos.get(peerId);
  if (!videos) return;
  const primaryVideo = videos.get("primary") || videos.get("camera");
  if (!primaryVideo) return;
  const tile = primaryVideo.closest(".video-tile");
  const image = tile.querySelector(".avatar-view");
  const fallback = tile.querySelector(".avatar-fallback");
  if (!image || !fallback) return;
  const profile = remoteAvatarProfiles.get(peerId) || { idle: "", talking: "" };
  const speaking = remoteSpeakingStates.get(peerId) || false;
  const audioState = remoteAudioStates.get(peerId) || {};
  applyTileSpeakingColor(tile, peerColorFor(peerId));
  avatarAnim.apply([image, fallback], speaking, profile.anim, {
    animate: profile.bounce,
    dim: profile.dimIdle,
    ...localAnimOptions(),
  });
  setAvatarImage(
    image,
    fallback,
    avatarAnim.pickImage(profile, {
      speaking,
      muted: audioState.muted === true,
      deafened: audioState.deafened === true,
    })
  );
  tile.classList.toggle("speaking", speaking);
}

function emitToPeers(data) {
  peers.forEach((_pc, peerId) => {
    socket.emit("signal", { to: peerId, data });
  });
}

// État léger (parle / ne parle pas) : DataChannel pair à pair si ouvert,
// sinon repli sur la signalisation.
function sendPeerState(data) {
  const payload = JSON.stringify(data);
  peers.forEach((_pc, peerId) => {
    const channel = peerStateChannels.get(peerId);
    if (channel && channel.readyState === "open") {
      try {
        channel.send(payload);
        return;
      } catch (error) {
        console.error("Envoi sur le canal d'état impossible, repli sur la signalisation:", error);
      }
    }
    socket.emit("signal", { to: peerId, data });
  });
}

function handlePeerStateMessage(peerId, raw) {
  if (typeof raw !== "string" || raw.length > 200) return;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return;
  }
  if (data && data.type === "avatar-state" && typeof data.speaking === "boolean") {
    setRemoteSpeaking(peerId, data.speaking);
  } else if (data && data.type === "audio-state") {
    setRemoteAudioState(peerId, data);
  }
}

function openPeerStateChannel(pc, peerId) {
  if (typeof pc.createDataChannel !== "function") return;
  try {
    const channel = pc.createDataChannel("state", { negotiated: true, id: 1 });
    peerStateChannels.set(peerId, channel);
    channel.onmessage = (event) => handlePeerStateMessage(peerId, event.data);
    channel.onclose = () => {
      if (peerStateChannels.get(peerId) === channel) peerStateChannels.delete(peerId);
    };
  } catch (error) {
    console.error("Canal d'état pair à pair indisponible:", error);
  }
}

// Socket.io coupe le message au-delà de 16 Mo (maxHttpBufferSize) : le profil était alors perdu sans
// message, et c'était justement après avoir ajouté/modifié des images. On retire d'abord les images
// facultatives (sourd, puis muet, puis parle) pour rester sous la limite, et on le dit à l'utilisateur.
const AVATAR_PROFILE_MAX_CHARS = 14_500_000;
function fitAvatarProfileToLimit(data) {
  const imageKeys = ["deafenedImage", "mutedImage", "talking"];
  const size = () => ["idle", "talking", "mutedImage", "deafenedImage"]
    .reduce((total, key) => total + (typeof data[key] === "string" ? data[key].length : 0), 0);
  const dropped = [];
  for (const key of imageKeys) {
    if (size() <= AVATAR_PROFILE_MAX_CHARS) break;
    if (data[key]) { data[key] = ""; dropped.push(key); }
  }
  if (dropped.length) {
    setMediaStatus("Avatar trop lourd pour être partagé en entier : certaines images (sourd, muet ou parle) ne sont pas envoyées aux autres. Allège-les pour qu'ils les voient.");
  }
  return data;
}

function sendAvatarProfile(to) {
  const data = fitAvatarProfileToLimit({
    type: "avatar-profile",
    idle: localAvatarProfile.idle,
    talking: localAvatarProfile.talking,
    mutedImage: localAvatarProfile.mutedImage,
    deafenedImage: localAvatarProfile.deafenedImage,
    bounce: localAvatarProfile.bounce,
    dimIdle: localAvatarProfile.dimIdle,
    anim: avatarAnim.normalize(localAvatarProfile.anim),
    color: profileColor,
    colorDefined: !profileColorAuto,
    speaking: localSpeaking,
    camera: camEnabled,
    muted: !micEnabled,
    deafened,
  });
  socket.emit("overlay-state-update", data);
  if (to) socket.emit("signal", { to, data });
  else emitToPeers(data);
}

// --- L5 : Deafen + états mute / deafen visibles par les autres ---
function renderStateBadges(tile, state) {
  if (!tile || typeof tile.querySelector !== "function") return;
  let box = tile.querySelector(".avatar-state-badges");
  const active = Boolean(state && (state.muted || state.deafened));
  if (!active) {
    if (box) box.remove();
    return;
  }
  if (!box) {
    box = document.createElement("div");
    box.className = "avatar-state-badges";
    tile.appendChild(box);
  }
  const badge = document.createElement("span");
  badge.className = "avatar-state-badge";
  badge.innerHTML = `${uiIconSvg(state.deafened ? "headphones" : "micOff")} `;
  badge.append(state.deafened ? "sourd" : "muet");
  badge.title = state.deafened ? "Cette personne n'entend plus personne" : "Micro coupé";
  box.replaceChildren(badge);
}

function renderLocalStateBadges() {
  renderStateBadges(document.getElementById("local-tile"), { muted: !micEnabled, deafened });
}

function renderRemoteStateBadges(peerId) {
  const tiles = remoteTiles.get(peerId);
  if (tiles && tiles[0]) renderStateBadges(tiles[0], remoteAudioStates.get(peerId));
}

function setRemoteAudioState(peerId, data) {
  remoteAudioStates.set(peerId, { muted: data && data.muted === true, deafened: data && data.deafened === true });
  renderRemoteStateBadges(peerId);
  updateRemoteAvatar(peerId);
}

function broadcastAudioState() {
  renderLocalStateBadges();
  updateLocalAvatar();
  sendPeerState({ type: "audio-state", muted: !micEnabled, deafened });
  // Source OBS : message léger, sans les images (L5).
  socket.emit("overlay-state-update", { type: "audio-state", muted: !micEnabled, deafened });
}

function applyDeafenToMedia() {
  const media = new Set(remoteAudio.values());
  remoteShareAudio.forEach((peerAudios) => peerAudios.forEach((entry) => { if (entry && entry.audio) media.add(entry.audio); }));
  if (typeof document.querySelectorAll === "function") {
    Array.from(document.querySelectorAll("audio, video")).forEach((element) => media.add(element));
  }
  media.forEach((element) => {
    // Le casque coupe les voix ; « Partages » coupe uniquement le son des partages : les deux sont indépendants.
    const silenced = silencedFor(element);
    if (silenced) {
      if (!preDeafenMuted.has(element)) preDeafenMuted.set(element, Boolean(element.muted));
      element.muted = true;
    } else if (preDeafenMuted.has(element)) {
      element.muted = preDeafenMuted.get(element);
      preDeafenMuted.delete(element);
    }
  });
  boostedAudio.forEach((nodes) => {
    nodes.gain.gain.value = silencedFor(nodes.audio) || nodes.userMuted ? 0 : nodes.percentage / 100;
  });
}

function syncSilenceTimer() {
  if ((deafened || sharesMuted) && deafenTimer === null) {
    // Les éléments audio créés pendant la coupure (nouvel arrivant, nouveau partage) sont coupés aussi.
    deafenTimer = setInterval(applyDeafenToMedia, 1000);
  } else if (!deafened && !sharesMuted && deafenTimer !== null) {
    clearInterval(deafenTimer);
    deafenTimer = null;
  }
}

function setDeafened(value) {
  deafened = Boolean(value);
  applyDeafenToMedia();
  syncSilenceTimer();
  updateControls();
  broadcastAudioState();
  return deafened;
}

function setSharesMuted(value) {
  sharesMuted = Boolean(value);
  applyDeafenToMedia();
  syncSilenceTimer();
  updateControls();
  try { sessionStorage.setItem("webrtc-call-shares-muted", sharesMuted ? "1" : "0"); } catch (error) { /* sans importance */ }
  return sharesMuted;
}

function toggleSharesMuted() {
  return setSharesMuted(!sharesMuted);
}

function toggleDeafen() {
  return setDeafened(!deafened);
}

// --- M3 : porte de bruit ---
function loadNoiseGateSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(NOISE_GATE_STORAGE_KEY) || "{}");
    if (saved && typeof saved === "object") {
      if (typeof saved.enabled === "boolean") noiseGate.enabled = saved.enabled;
      const threshold = Number(saved.threshold);
      if (Number.isFinite(threshold)) noiseGate.threshold = Math.max(1, Math.min(60, Math.round(threshold)));
    }
  } catch (error) {
    console.error("Impossible de lire les réglages de la porte de bruit:", error);
  }
  noiseGateEnabledInput.checked = noiseGate.enabled;
  noiseGateThresholdInput.value = String(noiseGate.threshold);
  noiseGateThresholdValue.textContent = String(noiseGate.threshold);
}

function saveNoiseGateSettings() {
  try {
    localStorage.setItem(NOISE_GATE_STORAGE_KEY, JSON.stringify(noiseGate));
  } catch (error) {
    console.error("Impossible d'enregistrer les réglages de la porte de bruit:", error);
  }
}

function syncMicTracks() {
  if (!localStream) return;
  localStream.getAudioTracks().forEach((track) => {
    // V35.42 : avec la chaîne audio, la porte baisse le son en fondu au lieu de couper la piste.
    if (track.wrtcGate) {
      track.enabled = micEnabled;
      track.wrtcGate(micGateClosed);
    } else {
      track.enabled = micEnabled && !micGateClosed;
    }
  });
}

function setMicGateClosed(closed) {
  if (micGateClosed === closed) return;
  micGateClosed = closed;
  syncMicTracks();
}

function updateNoiseGateFromControls() {
  noiseGate.enabled = Boolean(noiseGateEnabledInput.checked);
  const threshold = Number(noiseGateThresholdInput.value);
  noiseGate.threshold = Number.isFinite(threshold) ? Math.max(1, Math.min(60, Math.round(threshold))) : 12;
  noiseGateThresholdValue.textContent = String(noiseGate.threshold);
  if (!noiseGate.enabled) setMicGateClosed(false);
  saveNoiseGateSettings();
}

function setRemoteSpeaking(peerId, speaking) {
  remoteSpeakingStates.set(peerId, speaking);
  updateRemoteAvatar(peerId);
}

// V34.7 : la fonction caméra reste coupée par défaut, mais s'active toute seule dès qu'un participant allume sa caméra (sans rien mémoriser :
// au prochain lancement elle est de nouveau coupée). Un choix explicite « coupée » de la personne (case décochée) est respecté.
function cameraAutoEnableAllowed() {
  try { return localStorage.getItem(CAMERA_FEATURE_STORAGE_KEY) !== "false"; } catch (error) { return true; }
}
function setRemoteCameraState(peerId, enabled) {
  if (enabled && !cameraFeatureEnabled && cameraAutoEnableAllowed()) {
    setCameraFeatureEnabled(true, false);
    if (typeof setMediaStatus === "function") setMediaStatus(`Caméra de ${getParticipantBaseName(peerId)} détectée : fonction caméra activée.`);
  }
  remoteCameraStates.set(peerId, enabled);
  const videos = remoteVideos.get(peerId);
  const video = videos && (videos.get("camera") || videos.get("primary"));
  if (video) {
    video.classList.add("hidden");
    updateRemoteAvatar(peerId);
  }
  syncSceneCameraTile(peerId);
  updateSceneChoiceControls(peerId);
  updateParticipantCameraEye(peerId);
}

// Œil caméra dans la ligne d'un participant dont la caméra est active : la masquer / la réafficher chez moi.
function updateParticipantCameraEye(peerId) {
  const row = participantRows.get(peerId);
  if (!row || typeof row.querySelector !== "function") return;
  const eye = row.querySelector(".participant-cam-eye");
  if (!eye) return;
  const active = Boolean(cameraFeatureEnabled && remoteCameraStates.get(peerId));
  const shown = !hiddenRemoteCameras.has(peerId);
  eye.classList.toggle("hidden", !active);
  setUiIcon(eye, shown ? "camera" : "cameraOff");
  const name = (row.querySelector(".participant-name") || {}).textContent || "ce participant";
  eye.title = shown ? `Masquer la caméra de ${name}` : `Afficher la caméra de ${name}`;
  eye.setAttribute("aria-label", eye.title);
  eye.setAttribute("aria-pressed", String(shown));
}

function setRemoteCameraHidden(peerId, hidden) {
  if (hidden) hiddenRemoteCameras.add(peerId);
  else hiddenRemoteCameras.delete(peerId);
  setRemoteCameraState(peerId, remoteCameraStates.get(peerId) || false);
}

function setCameraFeatureEnabled(enabled, persist = true) {
  cameraFeatureEnabled = Boolean(enabled);
  const input = document.getElementById("camera-feature-enabled");
  if (input) input.checked = cameraFeatureEnabled;
  if (callScreen) callScreen.classList.toggle("camera-feature-off", !cameraFeatureEnabled);
  const railCam = document.getElementById("rail-cam-btn");
  if (railCam) railCam.classList.toggle("hidden", !cameraFeatureEnabled);
  const mobileCam = document.getElementById("mobile-cam-btn");
  if (mobileCam) mobileCam.classList.toggle("hidden", !cameraFeatureEnabled);
  camBtn.classList.toggle("hidden", !cameraFeatureEnabled);
  if (persist) {
    try {
      localStorage.setItem(CAMERA_FEATURE_STORAGE_KEY, String(cameraFeatureEnabled));
    } catch (error) {
      console.error("Impossible d'enregistrer l'option caméra:", error);
    }
  }
  // Fonction coupée : ma caméra s'éteint et celles des autres disparaissent (les avatars reviennent).
  if (!cameraFeatureEnabled && localStream && localStream.getVideoTracks().length) {
    cameraDeviceSelect.value = "__off__";
    switchCameraDevice();
  }
  remoteVideos.forEach((_videos, peerId) => setRemoteCameraState(peerId, remoteCameraStates.get(peerId) || false));
}

function loadCameraFeaturePreference() {
  let enabled = false; // V34.7 : coupée par défaut ; elle s'active toute seule quand la caméra d'un participant arrive (voir setRemoteCameraState)
  try {
    const saved = localStorage.getItem(CAMERA_FEATURE_STORAGE_KEY);
    // V35.23 : activée par défaut sur téléphone ; un choix enregistré est respecté.
    enabled = saved === "true" || (saved === null && Boolean(window.matchMedia && window.matchMedia("(max-width: 820px), (pointer: coarse) and (max-height: 520px)").matches));
  } catch (error) {
    console.error("Impossible de lire l'option caméra:", error);
  }
  setCameraFeatureEnabled(enabled, false);
}

function getScenePreferences(peerId) {
  let preferences = localScenePreferences.get(peerId);
  if (!preferences) {
    // V35.28 : une caméra allumée s'affiche comme un partage, jamais sur la tuile avatar.
    preferences = { camera: true, share: true };
    localScenePreferences.set(peerId, preferences);
  }
  return preferences;
}

function remotePeerHasShare(peerId) {
  const videos = remoteVideos.get(peerId);
  return Boolean(videos && Array.from(videos.keys()).some((key) => key.startsWith("share-")));
}

function updateSceneChoiceControls(peerId) {
  const row = participantRows.get(peerId);
  if (!row || typeof row.querySelector !== "function") return;
  const preferences = getScenePreferences(peerId);
  const eye = row.querySelector(".participant-share-eye");
  if (eye) {
    eye.classList.toggle("hidden", !remotePeerHasShare(peerId));
    setUiIcon(eye, preferences.share ? "eye" : "eyeOff");
    eye.setAttribute("aria-pressed", String(preferences.share));
  }
  const frontButton = row.querySelector(".participant-share-front");
  if (frontButton) frontButton.classList.toggle("hidden", !remotePeerHasShare(peerId));
  const controls = row.querySelector(".participant-scene-controls");
  if (!controls) return;
  const cameraInput = controls.querySelector(".scene-camera-input");
  const shareInput = controls.querySelector(".scene-share-input");
  const shareToggle = controls.querySelector(".scene-share-toggle");
  if (cameraInput) cameraInput.checked = preferences.camera;
  if (shareInput) shareInput.checked = preferences.share;
  if (shareToggle) shareToggle.classList.toggle("hidden", !remotePeerHasShare(peerId));
}

function createSceneChoiceControls(peerId, name) {
  const preferences = getScenePreferences(peerId);
  const wrapper = document.createElement("div");
  wrapper.className = "participant-scene-controls";

  const shareToggle = document.createElement("label");
  shareToggle.className = "participant-scene-toggle scene-share-toggle";
  const shareInput = document.createElement("input");
  shareInput.type = "checkbox";
  shareInput.className = "scene-share-input";
  shareInput.checked = preferences.share;
  shareInput.addEventListener("change", () => {
    preferences.share = shareInput.checked;
    applyPeerScenePreferences(peerId);
  });
  const shareText = document.createElement("span");
  shareText.textContent = "Partage dans la scène";
  shareToggle.append(shareInput, shareText);
  shareToggle.classList.toggle("hidden", !remotePeerHasShare(peerId));

  wrapper.append(shareToggle);
  const boardView = document.createElement("button");
  boardView.type = "button";
  boardView.textContent = "Voir son tableau comme lui";
  boardView.addEventListener("click", () => window.followWhiteboard?.(peerId));
  wrapper.append(boardView);
  wrapper.title = `Choix d'affichage local pour ${name || "ce participant"}`;
  return wrapper;
}

function syncSceneCameraTile(peerId) {
  const preferences = getScenePreferences(peerId);
  const videos = remoteVideos.get(peerId);
  const sourceVideo = videos && (videos.get("camera") || videos.get("primary"));
  const canShow = preferences.camera
    && isRemoteCameraVisible(peerId)
    && sourceVideo
    && sourceVideo.srcObject;
  let tile = sceneCameraTiles.get(peerId);

  if (!canShow) {
    if (tile) {
      forgetShareTile(tile);
      tile.remove();
      sceneCameraTiles.delete(peerId);
      reflowAutoShareTiles();
      updateShareStageState();
    }
    return;
  }

  if (!tile) {
    tile = document.createElement("div");
    tile.className = "video-tile share-tile scene-camera-tile";
    tile.setAttribute("role", "group");
    const row = participantRows.get(peerId);
    const nameElement = row && row.querySelector ? row.querySelector(".participant-name") : null;
    const name = nameElement ? nameElement.textContent : "Participant";
    tile.setAttribute("aria-label", `Caméra de ${name}`);
    const label = document.createElement("span");
    label.className = "video-label share-label";
    label.textContent = name;
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.className = "screen-share";
    tile.append(video, label);
    addCameraButtons(tile, peerId);
    videoGrid.appendChild(tile);
    sceneCameraTiles.set(peerId, tile);
    registerShareTile(tile, `scene-camera-${peerId}`);
  }

  const video = tile.querySelector("video");
  if (video && video.srcObject !== sourceVideo.srcObject) {
    video.srcObject = sourceVideo.srcObject;
    if (typeof video.play === "function") video.play().catch(() => {});
  }
  tile.classList.toggle("awaiting-frames", !video || !video.videoWidth);
  reflowAutoShareTiles();
  updateShareStageState();
}

// V35.29 : miroir (chez moi) sur chaque fenêtre caméra, et changement de caméra sur la mienne.
const CAMERA_MIRROR_KEY = "webrtc-call-camera-mirror";
const mirroredCameras = new Set();
try { if (localStorage.getItem(CAMERA_MIRROR_KEY) === "true") mirroredCameras.add("local"); } catch (error) { /* stockage indisponible */ }

function realCameraIds() {
  return Array.from(cameraDeviceSelect.options || [])
    .map((option) => option.value)
    .filter((value) => value && value !== "__off__" && value !== "__default__");
}

function addCameraButtons(tile, id) {
  const bar = document.createElement("div");
  bar.className = "camera-tile-tools";
  const button = (title, text) => {
    const node = document.createElement("button");
    node.type = "button";
    node.title = title;
    node.setAttribute("aria-label", title);
    node.textContent = text;
    ["pointerdown", "dblclick"].forEach((type) => node.addEventListener(type, (event) => event.stopPropagation()));
    bar.append(node);
    return node;
  };
  const mirror = button("Retourner l'image (miroir, chez moi)", "⇋");
  const applyMirror = () => {
    tile.classList.toggle("camera-mirrored", mirroredCameras.has(id));
    mirror.setAttribute("aria-pressed", String(mirroredCameras.has(id)));
  };
  mirror.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!mirroredCameras.delete(id)) mirroredCameras.add(id);
    if (id === "local") {
      try { localStorage.setItem(CAMERA_MIRROR_KEY, String(mirroredCameras.has(id))); } catch (error) { /* stockage indisponible */ }
    }
    applyMirror();
  });
  if (id === "local" && realCameraIds().length > 1) {
    button("Changer de caméra (avant / arrière)", "⟳").addEventListener("click", (event) => {
      event.stopPropagation();
      const ids = realCameraIds();
      cameraDeviceSelect.value = ids[(ids.indexOf(activeCameraDeviceId) + 1) % ids.length];
      switchCameraDevice();
    });
  }
  applyMirror();
  tile.append(bar);
}

// V35.28 : ma caméra a aussi sa fenêtre dans la zone des partages.
function syncLocalCameraTile() {
  const track = localStream && localStream.getVideoTracks()[0];
  let tile = sceneCameraTiles.get("local");
  if (!camEnabled || !track) {
    if (tile) {
      forgetShareTile(tile);
      tile.remove();
      sceneCameraTiles.delete("local");
      reflowAutoShareTiles();
      updateShareStageState();
    }
    return;
  }
  const isNew = !tile;
  if (isNew) {
    tile = document.createElement("div");
    tile.className = "video-tile share-tile scene-camera-tile";
    tile.setAttribute("role", "group");
    tile.setAttribute("aria-label", "Ma caméra");
    const label = document.createElement("span");
    label.className = "video-label share-label";
    label.textContent = "Ma caméra";
    const video = document.createElement("video");
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.className = "screen-share";
    tile.append(video, label);
    tile.cameraVideo = video;
    addCameraButtons(tile, "local");
    videoGrid.appendChild(tile);
    sceneCameraTiles.set("local", tile);
    registerShareTile(tile, "scene-camera-local");
  }
  const video = tile.cameraVideo;
  if (video.srcObject !== localStream) {
    video.srcObject = localStream;
    if (typeof video.play === "function") video.play().catch(() => {});
  }
  if (isNew) {
    reflowAutoShareTiles();
    updateShareStageState();
  }
}

// Session 21 : flèche « Remonter » dans les participants. Quand un partage ne s'affiche pas (ou reste caché derrière
// un autre), on le réaffiche, on le passe au premier plan et on relance sa lecture.
function bringPeerShareToFront(peerId) {
  const videos = remoteVideos.get(peerId);
  const row = participantRows.get(peerId);
  const nameElement = row && typeof row.querySelector === "function" ? row.querySelector(".participant-name") : null;
  const label = nameElement ? nameElement.textContent : "ce participant";
  if (!videos || !remotePeerHasShare(peerId)) {
    setMediaStatus(`${label} ne partage rien pour le moment.`);
    return;
  }
  const preferences = getScenePreferences(peerId);
  if (!preferences.share) {
    preferences.share = true;
    applyPeerScenePreferences(peerId);
  }
  let count = 0;
  videos.forEach((video, key) => {
    if (!key.startsWith("share-")) return;
    const tile = video.closest(".share-tile");
    if (!tile) return;
    count += 1;
    tile.classList.remove("scene-hidden");
    bringShareTileToFront(tile);
    // Flux jamais démarré : on rattache le flux et on relance la lecture.
    const stream = video.srcObject;
    if (stream && !video.videoWidth) {
      video.srcObject = null;
      video.srcObject = stream;
    }
    if (typeof video.play === "function") video.play().catch(() => {});
    if (video.videoWidth > 0) tile.classList.remove("awaiting-frames");
    tile.classList.remove("share-pulse");
    if (typeof tile.offsetWidth === "number") void tile.offsetWidth; // relance l'animation
    tile.classList.add("share-pulse");
    setTimeout(() => tile.classList.remove("share-pulse"), 1400);
  });
  updateSharePriorityControls();
  updateSceneChoiceControls(peerId);
  setMediaStatus(count
    ? `Partage de ${label} remonté au premier plan.`
    : `Le partage de ${label} n'est pas encore arrivé : réessaie dans un instant.`);
}

function applyPeerScenePreferences(peerId) {
  const preferences = getScenePreferences(peerId);
  const videos = remoteVideos.get(peerId);
  if (videos) {
    videos.forEach((video, key) => {
      if (!key.startsWith("share-")) return;
      const tile = video.closest(".share-tile");
      if (!tile) return;
      const hidden = !preferences.share;
      const wasHidden = tile.classList.contains("scene-hidden");
      tile.classList.toggle("scene-hidden", hidden);
      if (tile.classList.contains("share-maximized") && typeof restoreShareTile === "function") restoreShareTile(tile);
      // Masquer ne doit JAMAIS faire perdre sa taille / sa place au partage : on garde son emplacement
      // mémorisé et on le réapplique au réaffichage (avant, il repartait à la taille « nouveau partage »).
      if (!hidden) {
        const remembered = shareLayouts.get(tile.dataset.shareKey);
        if (remembered) {
          applyShareLayout(tile, remembered);
        } else {
          const layout = findFreeShareLayout(tile);
          shareLayouts.set(tile.dataset.shareKey, layout);
          applyShareLayout(tile, layout);
        }
        // Réaffiché : il repasse au premier plan.
        if (wasHidden) bringShareTileToFront(tile);
      }
    });
  }
  syncSceneCameraTile(peerId);
  updateSceneChoiceControls(peerId);
  reflowAutoShareTiles();
  updateShareStageState();
}

function publishCameraState(enabled) {
  emitToPeers({ type: "camera-state", enabled });
}

function setLocalSpeaking(speaking) {
  if (localSpeaking === speaking) return;
  localSpeaking = speaking;
  updateLocalAvatar();
  socket.emit("overlay-state-update", { speaking });
  sendPeerState({ type: "avatar-state", speaking });
}

function stopVoiceDetection() {
  if (speakingTimer !== null) clearInterval(speakingTimer);
  speakingTimer = null;
  if (speakingAnalyser) {
    try {
      speakingAnalyser.disconnect();
    } catch (error) {
      console.error("Erreur d'arrêt de la détection vocale:", error);
    }
  }
  speakingAnalyser = null;
  if (speakingSource) {
    try {
      speakingSource.disconnect();
    } catch (error) {
      console.error("Erreur de déconnexion du micro pour la détection vocale:", error);
    }
  }
  speakingSource = null;
  if (speakingClone) {
    try {
      speakingClone.stop();
    } catch (error) {
      console.error("Erreur d'arrêt de la piste d'analyse:", error);
    }
    speakingClone = null;
  }
  setMicGateClosed(false);
  setLocalSpeaking(false);
  updateVoiceMeter(0);
  if (speakingContext) {
    speakingContext.close().catch((error) => {
      console.error("Erreur de fermeture du contexte audio:", error);
    });
  }
  speakingContext = null;
}

async function startVoiceDetection(track) {
  stopVoiceDetection();
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass || !track) return;

  try {
    speakingContext = new AudioContextClass();
    speakingAnalyser = speakingContext.createAnalyser();
    speakingAnalyser.fftSize = 256;
    speakingAnalyser.smoothingTimeConstant = 0;
    // La porte de bruit coupe la piste envoyée : on analyse donc un clone resté actif.
    const listened = track.wrtcTap || track;
    const analysisTrack = typeof listened.clone === "function" ? listened.clone() : listened;
    const usesClone = analysisTrack !== track;
    if (usesClone) {
      analysisTrack.enabled = true;
      speakingClone = analysisTrack;
    }
    speakingSource = speakingContext.createMediaStreamSource(new MediaStream([analysisTrack]));
    speakingSource.connect(speakingAnalyser);
    await speakingContext.resume();
    const samples = new Uint8Array(speakingAnalyser.fftSize);
    let aboveThreshold = 0;
    let belowThreshold = 0;
    let gateHold = 0;
    speakingTimer = setInterval(() => {
      const trackActive = usesClone ? micEnabled : track.enabled;
      if (!trackActive || track.readyState === "ended") {
        aboveThreshold = 0;
        belowThreshold = getVoiceReleaseTicks();
        updateVoiceMeter(0);
        if (micGateClosed) setMicGateClosed(false);
      } else {
        speakingAnalyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (let index = 0; index < samples.length; index += 1) {
          const amplitude = (samples[index] - 128) / 128;
          sum += amplitude * amplitude;
        }
        const rms = Math.sqrt(sum / samples.length);
        updateVoiceMeter(Math.min(100, Math.sqrt(rms) * 200));
        const { high, low } = getVoiceThresholds();
        if (rms > (localSpeaking ? low : high)) {
          aboveThreshold += 1;
          belowThreshold = 0;
        } else {
          belowThreshold += 1;
          aboveThreshold = 0;
        }
        if (document.hidden) {
          // Session 32 : en arrière-plan (écran verrouillé, autre appli) les timers sont ralentis : la porte reste ouverte
          // pour ne jamais couper la voix par erreur.
          gateHold = Math.max(gateHold, 8);
          if (micGateClosed) setMicGateClosed(false);
        } else if (usesClone && noiseGate.enabled) {
          const gateRms = (noiseGate.threshold / 200) ** 2;
          // V35.16 : porte plus douce : fermeture après 0,8 s, et seuil de maintien plus bas que le seuil d'ouverture.
          if (rms > (micGateClosed ? gateRms : gateRms * 0.5)) {
            gateHold = Math.max(getVoiceReleaseTicks(), Math.ceil(800 / VOICE_TICK_MS));
            if (micGateClosed) setMicGateClosed(false);
          } else if (gateHold > 0) {
            gateHold -= 1;
          } else if (!micGateClosed) {
            setMicGateClosed(true);
          }
          // Porte fermée : rien n'est envoyé, l'avatar ne doit pas s'animer non plus.
          if (micGateClosed) {
            aboveThreshold = 0;
            belowThreshold = Math.max(belowThreshold, getVoiceReleaseTicks());
          }
        }
      }
      if (aboveThreshold >= 1) setLocalSpeaking(true);
      if (belowThreshold >= getVoiceReleaseTicks()) setLocalSpeaking(false);
    }, VOICE_TICK_MS);
  } catch (error) {
    console.error("Détection du niveau vocal indisponible:", error);
    stopVoiceDetection();
  }
}

function renderAvatarPreviews() {
  for (const [preview, source] of [
    [avatarIdlePreview, localAvatarProfile.idle],
    [callAvatarIdlePreview, localAvatarProfile.idle],
    [avatarTalkingPreview, localAvatarProfile.talking],
    [callAvatarTalkingPreview, localAvatarProfile.talking],
  ]) {
    if (source) {
      preview.src = source;
      preview.classList.remove("hidden");
    } else {
      preview.removeAttribute("src");
      preview.classList.add("hidden");
    }
  }
  updateLocalAvatar();
}

function normalizeAvatarPreset(preset, index = 0) {
  return {
    id: String(preset && preset.id ? preset.id : `avatar-${index}-${Date.now()}`),
    name: String(preset && preset.name ? preset.name : `Avatar ${index + 1}`).slice(0, 80),
    idle: preset && isValidAvatarDataUrl(preset.idle) ? preset.idle : "",
    talking: preset && isValidAvatarDataUrl(preset.talking) ? preset.talking : "",
    mutedImage: preset && isValidAvatarDataUrl(preset.mutedImage) ? preset.mutedImage : "",
    deafenedImage: preset && isValidAvatarDataUrl(preset.deafenedImage) ? preset.deafenedImage : "",
    anim: avatarAnim.normalize(preset && preset.anim),
    originals: preset && preset.originals ? preset.originals : {},
    shortcut: preset && typeof preset.shortcut === "string" ? preset.shortcut : "",
    createdAt: Number(preset && preset.createdAt) || Date.now(),
  };
}

// Retire les avatars vides créés automatiquement (nom par défaut, sans image ni raccourci) dès qu'un vrai avatar existe.
async function pruneGhostAvatarPresets(store, presets) {
  const ghost = (p) => isBlankAvatarPreset(p) && !p.shortcut && /^(Avatar( \d+)?|Avatar local)$/.test(p.name || "");
  const real = presets.filter((p) => !ghost(p));
  const kept = real.length ? real : presets.slice(0, 1);
  for (const preset of presets) {
    if (kept.includes(preset)) continue;
    try { await store.deletePreset(preset.id); } catch (error) { console.error("Avatar vide non supprimé :", error); }
  }
  return kept;
}

async function loadAvatarProfile() {
  let storedAvatar = {};
  try {
    storedAvatar = JSON.parse(localStorage.getItem(AVATAR_STORAGE_KEY) || "{}");
  } catch (error) {
    console.error("Impossible de charger les avatars enregistrés:", error);
  }

  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem(AVATAR_PREFERENCES_STORAGE_KEY) || "{}");
  } catch {}
  localAvatarProfile.bounce = typeof preferences.bounce === "boolean"
    ? preferences.bounce
    : typeof storedAvatar.bounce === "boolean" ? storedAvatar.bounce : true; // Session 30 : par défaut l'avatar réagit quand on parle
  localAvatarProfile.dimIdle = typeof preferences.dimIdle === "boolean"
    ? preferences.dimIdle
    : typeof storedAvatar.dimIdle === "boolean" ? storedAvatar.dimIdle : true;
  avatarBounceInput.checked = localAvatarProfile.bounce;
  avatarDimIdleInput.checked = localAvatarProfile.dimIdle;

  const store = getAvatarStore();
  if (store && store.isStorageSupported()) {
    avatarStoreReady = true;
    try {
      let presets = await store.listPresets();
      // Aucun avatar, ou seulement des presets vides (ex. « Avatar 1 » créé automatiquement) : on cherche l'ancien avatar à reprendre.
      if (!presets.length || presets.every(isBlankAvatarPreset)) {
        const migrated = await store.migrateLegacy(storedAvatar);
        if (migrated.length && !migrated.every(isBlankAvatarPreset)) {
          presets = migrated;
          try { localStorage.removeItem(AVATAR_STORAGE_KEY); } catch {}
        }
      }
      if (!presets.length) {
        presets = [await store.savePreset({
          id: store.makeId(),
          name: "Avatar 1",
        })];
      }
      presets = await pruneGhostAvatarPresets(store, presets);
      avatarPresets = presets.map(normalizeAvatarPreset);
      let activeId = pickLastAvatarId(typeof storedAvatar.activePresetId === "string" ? storedAvatar.activePresetId : "");
      applyLocalAvatarPreset(avatarPresets.find((preset) => preset.id === activeId) || avatarPresets[0]);
      return;
    } catch (error) {
      console.error("Impossible d'ouvrir le stockage des avatars:", error);
      avatarStoreReady = false;
      avatarStorageWarning = "Stockage avancé indisponible : les avatars restent enregistrés dans le stockage limité du navigateur.";
    }
  }

  const legacyPresets = Array.isArray(storedAvatar.presets)
    ? storedAvatar.presets.map(normalizeAvatarPreset)
    : [];
  if (legacyPresets.length) {
    avatarPresets = legacyPresets;
  } else {
    avatarPresets = [normalizeAvatarPreset({
      id: "local",
      name: "Avatar local",
      idle: storedAvatar.idle,
      talking: storedAvatar.talking,
    })];
  }
  let activeId = "";
  try { activeId = localStorage.getItem(AVATAR_ACTIVE_STORAGE_KEY) || ""; } catch {}
  if (typeof storedAvatar.activePresetId === "string") activeId = storedAvatar.activePresetId;
  if (!activeId || !avatarPresets.some((preset) => preset.id === activeId)) activeId = avatarPresets[0].id;
  applyLocalAvatarPreset(avatarPresets.find((preset) => preset.id === activeId) || avatarPresets[0]);
  if (avatarStorageWarning) setAvatarStatus(avatarStorageWarning, avatarStatus);
}

// Session 27 : le dernier avatar utilisé est TOUJOURS celui qui se charge (au démarrage comme après le chargement d'une
// sauvegarde). Ordre : avatar actif mémorisé > dernier de la liste des récents > ancien réglage > premier de la liste.
function isBlankAvatarPreset(preset) {
  return !preset || (!preset.idle && !preset.talking && !preset.mutedImage && !preset.deafenedImage);
}

function pickLastAvatarId(legacyActive) {
  // Un preset vide ne passe jamais devant un vrai avatar (avant, « Avatar 1 » vide restait actif après l'import d'une sauvegarde).
  const blank = (preset) => !preset || (!preset.idle && !preset.talking && !preset.mutedImage && !preset.deafenedImage);
  const hasReal = avatarPresets.some((preset) => !blank(preset));
  const exists = (id) => typeof id === "string" && id && avatarPresets.some((preset) => preset.id === id && (!hasReal || !blank(preset)));
  let stored = "";
  try { stored = localStorage.getItem(AVATAR_ACTIVE_STORAGE_KEY) || ""; } catch {}
  if (exists(stored)) return stored;
  const lastUsed = readRecentPresetIds().find(exists);
  if (lastUsed) return lastUsed;
  if (exists(legacyActive)) return legacyActive;
  const firstReal = avatarPresets.find((preset) => !blank(preset));
  if (firstReal) return firstReal.id;
  return avatarPresets[0] ? avatarPresets[0].id : "";
}

function renderAvatarAnimControls() {
  const anim = avatarAnim.normalize(localAvatarProfile.anim);
  avatarAnimStyleSelect.value = anim.style;
  avatarAnimSpringModeSelect.value = anim.springMode;
  avatarAnimSpringOnSelect.value = anim.springOn;
  avatarAnimTransModeSelect.value = anim.transMode;
  Object.keys(avatarAnimInputs).forEach((key) => {
    const input = avatarAnimInputs[key];
    input.value = String(anim[key]);
    const output = document.getElementById(`${input.id}-value`);
    if (output) output.textContent = `${anim[key]}${avatarAnimUnits[key]}`;
  });
  updateAvatarAnimPreview();
}

function readAvatarAnimControls() {
  const previous = avatarAnim.normalize(localAvatarProfile.anim);
  const raw = {
    // Les réglages de repos se font dans la fenêtre des presets : on ne les écrase pas ici.
    idleStyle: previous.idleStyle,
    idleAmplitude: previous.idleAmplitude,
    idleSpeed: previous.idleSpeed,
    idleRandomness: previous.idleRandomness,
    style: avatarAnimStyleSelect.value,
    springMode: avatarAnimSpringModeSelect.value,
    springOn: avatarAnimSpringOnSelect.value,
    transMode: avatarAnimTransModeSelect.value,
  };
  Object.keys(avatarAnimInputs).forEach((key) => {
    raw[key] = avatarAnimInputs[key].value;
  });
  return avatarAnim.normalize(raw);
}

function updateAvatarAnimPreview() {
  const source = avatarAnimPreviewSpeaking
    ? localAvatarProfile.talking || localAvatarProfile.idle
    : localAvatarProfile.idle || localAvatarProfile.talking;
  setAvatarImage(avatarAnimPreviewImage, avatarAnimPreviewFallback, source);
  avatarAnim.apply(
    [avatarAnimPreviewImage, avatarAnimPreviewFallback],
    avatarAnimPreviewSpeaking,
    localAvatarProfile.anim,
    { animate: true, dim: avatarDimIdleInput.checked }
  );
}

function stopAvatarAnimPreview() {
  clearTimeout(avatarAnimPreviewTimer);
  avatarAnimPreviewTimer = 0;
  avatarAnimPreviewSpeaking = false;
  updateAvatarAnimPreview();
}

// Aperçu en direct : simule parole / silence pendant quelques secondes.
function startAvatarAnimPreview() {
  clearTimeout(avatarAnimPreviewTimer);
  let remaining = 6;
  const step = () => {
    avatarAnimPreviewSpeaking = !avatarAnimPreviewSpeaking;
    updateAvatarAnimPreview();
    remaining -= 1;
    if (remaining <= 0) {
      avatarAnimPreviewTimer = setTimeout(stopAvatarAnimPreview, 1400);
      return;
    }
    avatarAnimPreviewTimer = setTimeout(step, 1400);
  };
  step();
}

function saveAvatarAnimSettings() {
  localAvatarProfile.anim = readAvatarAnimControls();
  Object.keys(avatarAnimInputs).forEach((key) => {
    const output = document.getElementById(`${avatarAnimInputs[key].id}-value`);
    if (output) output.textContent = `${localAvatarProfile.anim[key]}${avatarAnimUnits[key]}`;
  });
  persistAvatarState();
  updateLocalAvatar();
  updateAvatarAnimPreview();
  sendAvatarProfile();
}

function resetAvatarAnimSettings() {
  localAvatarProfile.anim = avatarAnim.normalize();
  renderAvatarAnimControls();
  persistAvatarState();
  updateLocalAvatar();
  sendAvatarProfile();
}

function saveAvatarPreferences() {
  localAvatarProfile.bounce = avatarBounceInput.checked;
  localAvatarProfile.dimIdle = avatarDimIdleInput.checked;
  try {
    localStorage.setItem(AVATAR_PREFERENCES_STORAGE_KEY, JSON.stringify({
      bounce: localAvatarProfile.bounce,
      dimIdle: localAvatarProfile.dimIdle,
    }));
    if (!avatarStoreReady) persistAvatarFallback();
  } catch (error) {
    console.error("Impossible d'enregistrer les préférences d'avatar:", error);
    avatarStatus.textContent = "Préférence appliquée, mais impossible à enregistrer sur cet appareil.";
  }
  persistAvatarState();
  updateLocalAvatar();
  sendAvatarProfile();
}

function clampVoiceSensitivity(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 50;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function getVoiceThresholds(sensitivity = voiceSensitivity) {
  const normalized = clampVoiceSensitivity(sensitivity);
  const high = 0.08 - (normalized / 100) * 0.065;
  return { high, low: high * 0.6 };
}

function getVoiceReleaseTicks() {
  return Math.max(1, Math.round(voiceReleaseMs / VOICE_TICK_MS));
}

function applyVoiceRelease(value, options = {}) {
  const number = Number(value);
  voiceReleaseMs = Number.isFinite(number)
    ? Math.min(VOICE_RELEASE_MAX_MS, Math.max(VOICE_RELEASE_MIN_MS, Math.round(number)))
    : VOICE_RELEASE_DEFAULT_MS;
  if (voiceReleaseInput) voiceReleaseInput.value = String(voiceReleaseMs);
  if (voiceReleaseValue) voiceReleaseValue.textContent = `${voiceReleaseMs} ms`;
  if (options.save === false) return;
  try {
    localStorage.setItem(VOICE_RELEASE_STORAGE_KEY, String(voiceReleaseMs));
  } catch (error) {
    console.error("Impossible d'enregistrer la latence d'extinction:", error);
  }
}

function loadVoiceRelease() {
  let stored = VOICE_RELEASE_DEFAULT_MS;
  try {
    const raw = localStorage.getItem(VOICE_RELEASE_STORAGE_KEY);
    if (raw !== null) stored = Number(raw);
  } catch (error) {
    console.error("Impossible de charger la latence d'extinction:", error);
  }
  applyVoiceRelease(stored, { save: false });
}

let voiceLevelChannel = null;
let voiceLevelListeners = 0;
let voiceLevelLastSent = -1;

function updateVoiceMeter(level = 0) {
  const normalized = Math.max(0, Math.min(100, Math.round(level)));
  if (voiceMeterFill) voiceMeterFill.style.width = `${normalized}%`;
  if (voiceMeter) voiceMeter.setAttribute("aria-valuenow", String(normalized));
  if (noiseGateMeterFill) noiseGateMeterFill.style.width = `${normalized}%`;
  if (noiseGateMeter) noiseGateMeter.setAttribute("aria-valuenow", String(normalized));
  // La fenêtre « Paramètre Reactive image » affiche le même VU-mètre : on lui envoie le niveau tant qu'elle écoute.
  if (voiceLevelChannel && voiceLevelListeners > 0 && normalized !== voiceLevelLastSent) {
    voiceLevelLastSent = normalized;
    voiceLevelChannel.postMessage({ type: "voice-level", level: normalized });
  }
}

function applyVoiceSensitivity(value, options = {}) {
  voiceSensitivity = clampVoiceSensitivity(value);
  if (voiceSensitivityInput) voiceSensitivityInput.value = String(voiceSensitivity);
  if (voiceSensitivityValue) voiceSensitivityValue.textContent = String(voiceSensitivity);
  if (options.save === false) return;
  try {
    localStorage.setItem(VOICE_SENSITIVITY_STORAGE_KEY, String(voiceSensitivity));
  } catch (error) {
    console.error("Impossible d'enregistrer la sensibilité vocale:", error);
  }
}

function loadVoiceSensitivity() {
  let stored = 50;
  try {
    const raw = localStorage.getItem(VOICE_SENSITIVITY_STORAGE_KEY);
    if (raw !== null) stored = Number(raw);
  } catch (error) {
    console.error("Impossible de charger la sensibilité vocale:", error);
  }
  applyVoiceSensitivity(Number.isFinite(stored) ? stored : 50, { save: false });
  updateVoiceMeter(0);
}

function loadImageElement(source) {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image illisible."));
    image.src = source;
  });
}

const AVATAR_BACKGROUND_MESSAGES = {
  "no-solid-background": "pas de fond uni détecté, image gardée telle quelle",
  "already-transparent": "l'image est déjà transparente",
  "too-much": "détourage trop agressif, baisse la tolérance",
  "nothing-removed": "aucun pixel de fond retiré",
  invalid: "détourage impossible sur cette image",
  "too-large": "image détourée trop volumineuse, original gardé",
  unsupported: "détourage indisponible dans ce navigateur",
};

// Supprime un fond uni par diffusion depuis les bords (A4). Renvoie toujours une
// image valide : l'original si le détourage n'est pas possible ou pas pertinent.
async function removeAvatarBackground(dataUrl, tolerance) {
  const tools = window.AvatarBackground;
  if (!tools || typeof window.Image !== "function" || typeof document.createElement !== "function") {
    return { dataUrl, reason: "unsupported", changed: false };
  }
  const image = await loadImageElement(dataUrl);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return { dataUrl, reason: "unsupported", changed: false };
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, width, height);
  const result = tools.removeSolidBackground(pixels.data, width, height, tolerance);
  if (result.reason !== "ok") return { dataUrl, reason: result.reason, changed: false };
  context.putImageData(pixels, 0, 0);
  const output = canvas.toDataURL("image/webp", 1); // 1 = sans perte
  if (!isValidAvatarDataUrl(output)) return { dataUrl, reason: "too-large", changed: false };
  return { dataUrl: output, reason: "ok", changed: true, removed: result.removed };
}

function updateAvatarBackgroundControls() {
  const tolerance = Number(avatarRemoveBgTolerance.value) || 0;
  avatarRemoveBgOutput.textContent = String(tolerance);
  avatarRemoveBgUndoBtn.classList.toggle("hidden", !avatarBackgroundUndo);
}

function undoAvatarBackgroundRemoval() {
  if (!avatarBackgroundUndo) return;
  const { profileKey, previous, preview } = avatarBackgroundUndo;
  avatarBackgroundUndo = null;
  localAvatarProfile[profileKey] = previous;
  if (preview) {
    preview.src = previous;
    preview.classList.remove("hidden");
  }
  renderAvatarPreviews();
  persistAvatarState();
  updateLocalAvatar();
  sendAvatarProfile();
  updateAvatarBackgroundControls();
  setAvatarStatus("Détourage annulé : image d'origine rétablie.", avatarStatus);
}

function formatAvatarBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} Mo`;
  return `${Math.max(1, Math.round(value / 1024))} Ko`;
}

async function importAvatar(input, profileKey, preview, statusElement = avatarStatus, fileOverride = null) {
  const file = fileOverride || (input.files && input.files[0]);
  if (!file) return;
  if (!allowedAvatarTypes.has(file.type)) {
    statusElement.textContent = "Choisis un PNG, JPEG, GIF ou WebP. Les SVG et autres formats ne sont pas acceptés.";
    input.value = "";
    return;
  }
  const store = getAvatarStore();
  if (!store || typeof store.validateFile !== "function") {
    statusElement.textContent = "Le module de stockage des avatars n'est pas disponible.";
    input.value = "";
    return;
  }

  try {
    const validation = await store.validateFile(file);
    let proxy = "";
    let resized = false;
    let animatedInfo = null;
    let animationLostNote = "";
    if (typeof store.generateProxy === "function" &&
        (typeof window.createImageBitmap === "function" || typeof window.Image === "function")) {
      statusElement.textContent = "Traitement de l'image…";
      const generated = await store.generateProxy(file, (step) => {
        if (step && step.stage === "decode") statusElement.textContent = `Lecture de l'animation : ${step.done}/${step.total} images…`;
        else if (step && step.stage === "encode") statusElement.textContent = `Compression de l'animation (essai ${step.attempt})…`;
      });
      proxy = generated.dataUrl;
      resized = generated.resized;
      animatedInfo = generated.animated ? generated : null;
      if (generated.animationLost) animationLostNote = "animation illisible par le navigateur : première image conservée";
    } else {
      proxy = await readChatFileAsDataUrl(file);
    }
    if (!isValidAvatarDataUrl(proxy)) throw new Error("Format d'image non reconnu ou proxy trop volumineux.");

    let backgroundNote = "";
    avatarBackgroundUndo = null;
    if (animatedInfo && avatarRemoveBgInput.checked) {
      backgroundNote = "détourage ignoré : il aplatirait l'animation";
    } else if (avatarRemoveBgInput.checked) {
      try {
        const cleaned = await removeAvatarBackground(proxy, Number(avatarRemoveBgTolerance.value));
        if (cleaned.changed) {
          avatarBackgroundUndo = { profileKey, previous: proxy, preview };
          proxy = cleaned.dataUrl;
          backgroundNote = "fond supprimé";
        } else {
          backgroundNote = AVATAR_BACKGROUND_MESSAGES[cleaned.reason] || "";
        }
      } catch (backgroundError) {
        console.error("Détourage impossible:", backgroundError);
        backgroundNote = "détourage impossible, image gardée telle quelle";
      }
    }
    updateAvatarBackgroundControls();

    let originalWarning = "";
    if (store.isOpfsSupported && store.isOpfsSupported() && typeof store.writeOriginal === "function") {
      try {
        await store.ensureQuota(file.size);
        const preset = getActiveAvatarPreset();
        const original = await store.writeOriginal(activeAvatarPresetId, profileKey, file, validation.type);
        if (original && preset) {
          const previous = preset.originals && preset.originals[profileKey];
          if (previous && previous.name && typeof store.removeOriginal === "function") {
            await store.removeOriginal(previous.name);
          }
          preset.originals = { ...(preset.originals || {}), [profileKey]: original };
        }
      } catch (storageError) {
        console.error("Impossible de conserver l'image d'origine:", storageError);
        originalWarning = storageError && storageError.message
          ? ` ${storageError.message}`
          : " L'image d'origine n'a pas pu être conservée.";
      }
    }

    localAvatarProfile[profileKey] = proxy;
    preview.src = proxy;
    preview.classList.remove("hidden");
    renderAvatarPreviews();
    await persistAvatarState();
    const qualities = [];
    if (animatedInfo && animatedInfo.compressed) {
      qualities.push(`animation conservée et compressée de ${formatAvatarBytes(animatedInfo.originalBytes)} à ${formatAvatarBytes(animatedInfo.proxyBytes)}, ${animatedInfo.width}×${animatedInfo.height}, ${animatedInfo.frames} images`);
    } else if (animatedInfo) {
      qualities.push("animation conservée");
    } else if (resized || validation.width > 2000 || validation.height > 2000) qualities.push("redimensionné à 2000 px max");
    if (animationLostNote) qualities.push(animationLostNote);
    if (originalWarning) qualities.push(originalWarning.trim());
    if (backgroundNote) qualities.push(backgroundNote);
    statusElement.textContent = qualities.length
      ? `Avatar chargé (${qualities.join(" ; ")}).`
      : peers.size
        ? "Avatar chargé et partagé avec les participants de l'appel."
        : "Avatar chargé. Il sera partagé au début de l'appel.";
    sendAvatarProfile();
    input.value = "";
  } catch (error) {
    console.error("Erreur d'import de l'avatar:", error);
    const message = error && error.message ? error.message : "";
    statusElement.textContent = /SVG|format|correspond|invalide|illisible|sécurité|volumineux|compression|animation|mémoire/i.test(message)
      ? (message.includes("invalide") ? message : `Fichier image invalide : ${message}`)
      : "Fichier image invalide ou illisible. Essaie un PNG, JPEG, GIF ou WebP exporté.";
  }
}

const ROOM_NAME_ADJECTIVES = [
  "paisible", "discret", "curieux", "agile", "solaire", "nocturne", "malin", "doux",
  "vif", "calme", "lunaire", "sauvage", "brillant", "secret", "joyeux", "rêveur",
];
const ROOM_NAME_ANIMALS = [
  "renard", "hibou", "loutre", "panda", "faucon", "dauphin", "lynx", "hérisson",
  "colibri", "orque", "castor", "chamois", "geai", "phoque", "blaireau", "martre",
];

// Emojis de salle : autorisés (session 19). Même index que ROOM_NAME_ANIMALS.
const ROOM_NAME_EMOJIS = ["🦊", "🦉", "🦦", "🐼", "🦅", "🐬", "🐆", "🦔", "🐦", "🐋", "🦫", "🐐", "🦌", "🦭", "🦡", "🐺"];

function generateRoomCode() {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function getRoomDisplayName(code = roomCode) {
  const normalized = String(code || "").toLowerCase();
  if (!normalized) return { emoji: "🔒", name: "Salle sécurisée" };
  let hash = 0;
  for (let i = 0; i < normalized.length; i++) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  const adjective = ROOM_NAME_ADJECTIVES[hash % ROOM_NAME_ADJECTIVES.length];
  const animalIndex = Math.floor(hash / ROOM_NAME_ADJECTIVES.length) % ROOM_NAME_ANIMALS.length;
  const animal = ROOM_NAME_ANIMALS[animalIndex];
  return {
    emoji: ROOM_NAME_EMOJIS[animalIndex],
    name: `${animal.charAt(0).toUpperCase()}${animal.slice(1)} ${adjective}`,
  };
}

// Nom de salle choisi par un participant (partagé avec toute la salle par le serveur). Vide = nom automatique.
let roomCustomName = "";

// Session 14 : seul le créateur renomme la salle ; les autres proposent un nom (une fois par minute).
let roomCreatorId = "";

function isRoomCreator() {
  return Boolean(roomCreatorId) && roomCreatorId === localPeerId;
}

// Session 15 : le créateur peut verrouiller la salle et expulser des participants.
let roomLocked = false;

function updateRoomLockControls() {
  // Un seul cadenas (dans le détail de la salle) : fermé = verrouillée, ouvert = déverrouillée.
  const button = document.getElementById("room-lock-btn");
  const creator = isRoomCreator();
  if (button) {
    setUiIcon(button, roomLocked ? "lock" : "lockOpen");
    button.classList.toggle("is-locked", roomLocked);
    button.disabled = !creator;
    button.setAttribute("aria-pressed", String(roomLocked));
    const state = roomLocked ? "Salle verrouillée" : "Salle déverrouillée";
    button.title = creator ? `${state} : cliquer pour ${roomLocked ? "déverrouiller" : "verrouiller"}` : state;
    button.setAttribute("aria-label", button.title);
  }
  participantRows.forEach((row) => {
    const kick = row.querySelector(".participant-kick-btn");
    if (kick) kick.classList.toggle("hidden", !creator);
  });
}

function setRoomLocked(locked, announce, by) {
  const changed = roomLocked !== Boolean(locked);
  roomLocked = Boolean(locked);
  updateRoomLockControls();
  if (announce && changed) {
    appendSystemChatMessage(roomLocked
      ? `${by || "Le créateur"} a verrouillé la salle : personne de nouveau ne peut entrer.`
      : `${by || "Le créateur"} a déverrouillé la salle.`);
  }
}

function requestRoomLock(locked) {
  socket.emit("lock-room", { locked }, (response) => {
    if (!response || !response.success) {
      setMediaStatus((response && response.error) || "Impossible de modifier le verrou de la salle.");
      updateRoomLockControls();
    }
  });
}

function requestKick(peerId, name) {
  if (!isRoomCreator()) return;
  if (typeof window.confirm === "function" && !window.confirm(`Expulser ${name || "ce participant"} de la salle ? Il ne pourra pas revenir avant 10 minutes.`)) return;
  socket.emit("kick-peer", { peerId }, (response) => {
    if (!response || !response.success) setMediaStatus((response && response.error) || "Expulsion impossible.");
  });
}

function updateRoomNameControls() {
  updateRoomLockControls();
  if (!roomNameSaveBtn) return;
  const creator = isRoomCreator();
  roomNameSaveBtn.textContent = creator ? "Renommer" : "Proposer";
  roomNameSaveBtn.title = creator
    ? "Renommer la salle pour tout le monde"
    : "Proposer ce nom au créateur de la salle (une proposition par minute)";
  if (roomNameInput) {
    roomNameInput.setAttribute("aria-label", creator ? "Nom de la salle" : "Nom de salle à proposer au créateur");
    roomNameInput.placeholder = creator ? "Nom de la salle" : "Proposer un nom de salle";
  }
}

function updateRoomIdentity() {
  updateRoomNameControls();
  const display = getRoomDisplayName(roomCode);
  if (roomEmoji) roomEmoji.textContent = display.emoji;
  roomLabel.textContent = roomCustomName || display.name;
  if (roomNameInput && document.activeElement !== roomNameInput) roomNameInput.value = roomCustomName || display.name;
  renderRoomCode();
}

function submitRoomName() {
  if (!roomCode || !roomNameInput) return;
  const wanted = roomNameInput.value.replace(/\s+/g, " ").trim().slice(0, 40);
  if (isRoomCreator()) {
    socket.emit("rename-room", { name: wanted }, (response) => {
      if (!response || !response.success) {
        setMediaStatus((response && response.error) || "Impossible de renommer la salle.");
      }
    });
    return;
  }
  if (!wanted) {
    setMediaStatus("Écris le nom que tu veux proposer.");
    return;
  }
  socket.emit("suggest-room-name", { name: wanted }, (response) => {
    if (!response || !response.success) {
      setMediaStatus((response && response.error) || "Impossible d'envoyer la proposition.");
      return;
    }
    setMediaStatus(`Proposition « ${response.name} » envoyée au créateur de la salle.`);
    updateRoomIdentity();
  });
}

// Notifications du créateur : une carte par proposition, avec Accepter / Refuser.
function getRoomSuggestionBox() {
  let box = document.getElementById("room-suggestions");
  if (!box) {
    box = document.createElement("div");
    box.id = "room-suggestions";
    box.className = "room-suggestions";
    box.setAttribute("role", "region");
    box.setAttribute("aria-label", "Propositions de nom de salle");
    box.setAttribute("aria-live", "polite");
    document.body.appendChild(box);
  }
  return box;
}

function showRoomNameSuggestion({ suggestionId, name, from }) {
  if (!suggestionId || typeof name !== "string" || !name) return;
  const box = getRoomSuggestionBox();
  const card = document.createElement("div");
  card.className = "room-suggestion";
  card.dataset.suggestionId = suggestionId;
  const text = document.createElement("p");
  text.className = "room-suggestion-text";
  text.textContent = `${displayName(typeof from === "string" && from ? from : "Un participant")} propose de renommer la salle en « ${name} »`;
  const actions = document.createElement("div");
  actions.className = "room-suggestion-actions";
  const answer = (accept) => {
    socket.emit("answer-room-name", { suggestionId, accept }, (response) => {
      if (!response || !response.success) setMediaStatus((response && response.error) || "Réponse non prise en compte.");
    });
    card.remove();
  };
  const accept = document.createElement("button");
  accept.type = "button";
  accept.className = "btn btn-small";
  accept.textContent = "Accepter";
  accept.addEventListener("click", () => answer(true));
  const refuse = document.createElement("button");
  refuse.type = "button";
  refuse.className = "btn btn-small btn-secondary";
  refuse.textContent = "Refuser";
  refuse.addEventListener("click", () => answer(false));
  actions.append(accept, refuse);
  card.append(text, actions);
  box.appendChild(card);
}

function clearRoomNameSuggestions() {
  const box = document.getElementById("room-suggestions");
  if (box) box.replaceChildren();
}

let roomCodeRevealed = false;

function renderRoomCode() {
  const hasCode = Boolean(roomCode);
  roomCodeValue.textContent = hasCode ? (roomCodeRevealed ? roomCode : "••••••") : "";
  if (roomCodeRevealBtn) {
    roomCodeRevealBtn.setAttribute("aria-pressed", String(roomCodeRevealed));
    roomCodeRevealBtn.setAttribute("aria-label", roomCodeRevealed ? "Masquer le code" : "Afficher le code");
    roomCodeRevealBtn.title = roomCodeRevealed ? "Masquer le code" : "Afficher le code";
  }
}

function setRoomDetailsOpen(open) {
  roomDetails.classList.toggle("hidden", !open);
  roomToggleBtn.setAttribute("aria-expanded", String(open));
}

function toggleRoomDetails() {
  setRoomDetailsOpen(roomDetails.classList.contains("hidden"));
}

// Session 30 : préférences du chat (police, couleur, avatar, son, animation, notifications). Stockées dans le profil
// (préfixe « webrtc-call- ») ; l'interface est dans public/chat-tools.js. Police et couleur sont envoyées avec chaque message.
const CHAT_PREFS_KEY = "webrtc-call-chat-prefs-v1";
const CHAT_FONT_STACKS = {
  default: "",
  serif: 'Georgia, "Times New Roman", serif',
  mono: 'Consolas, "Lucida Console", monospace',
  comic: '"Comic Sans MS", "Comic Neue", cursive',
  script: '"Segoe Script", "Brush Script MT", cursive',
  impact: 'Impact, "Arial Narrow Bold", sans-serif',
  rounded: '"Trebuchet MS", "Segoe UI", sans-serif',
  typewriter: '"Courier New", Courier, monospace',
};
const CHAT_PREFS_DEFAULTS = {
  font: "default", color: "", avatars: true,
  sound: true, soundVolume: 50, anim: true,
  toasts: "auto", // auto = notification quand le chat n'est pas visible | always | off
  chatSide: "right", // left = rail gauche | right = colonne à droite (défaut)
  pipMode: "toast", // chat dans le PiP : toast (notifications) | window (fenêtre) | off
  dockCollapsed: false, // colonne de droite repliée en fine barre
  gifSize: "large", // taille des GIF / emotes seuls : small | medium | large | xlarge (sélecteur ET messages)
  nameSize: 11, // taille des pseudos dans le chat (px)
  avatarSize: 24, // taille des avatars devant les pseudos (px)
  emoteSize: 40, // V34.6 : taille des emotes dans une phrase (px), réglable de 24 à 96
};
// Polices installées sur l'ordinateur : identifiant « local:Nom ». Le nom est filtré (jamais de CSS libre) ; un
// destinataire qui n'a pas la police voit la police par défaut.
const CHAT_LOCAL_FONT_PATTERN = /^local:[\p{L}\p{N} ._\-]{1,60}$/u;
function chatFontStack(font) {
  if (typeof font !== "string") return "";
  if (Object.prototype.hasOwnProperty.call(CHAT_FONT_STACKS, font)) return CHAT_FONT_STACKS[font];
  if (CHAT_LOCAL_FONT_PATTERN.test(font)) return `"${font.slice(6)}", sans-serif`;
  return "";
}
const chatPrefs = {
  get() {
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(CHAT_PREFS_KEY) || "{}") || {}; } catch (error) { stored = {}; }
    const prefs = Object.assign({}, CHAT_PREFS_DEFAULTS, stored);
    if (!Object.prototype.hasOwnProperty.call(CHAT_FONT_STACKS, prefs.font) && !CHAT_LOCAL_FONT_PATTERN.test(String(prefs.font))) prefs.font = "default";
    if (!["small", "medium", "large", "xlarge"].includes(prefs.gifSize)) prefs.gifSize = "large";
    prefs.nameSize = Math.max(9, Math.min(20, Number(prefs.nameSize) || 11));
    prefs.avatarSize = Math.max(14, Math.min(48, Number(prefs.avatarSize) || 24));
    prefs.emoteSize = Math.max(24, Math.min(96, Number(prefs.emoteSize) || 40));
    if (!/^#[0-9a-fA-F]{6}$/.test(String(prefs.color || ""))) prefs.color = "";
    return prefs;
  },
  set(patch) {
    const next = Object.assign(this.get(), patch || {});
    try { localStorage.setItem(CHAT_PREFS_KEY, JSON.stringify(next)); } catch (error) { /* stockage indisponible */ }
    try { window.dispatchEvent(new CustomEvent("chat:prefs-changed", { detail: next })); } catch (error) { /* sans importance */ }
    return next;
  },
  style() {
    const prefs = this.get();
    const style = {};
    if (prefs.font !== "default") style.font = prefs.font;
    if (prefs.color) style.color = prefs.color;
    return Object.keys(style).length ? style : undefined;
  },
};

// Une couleur trop sombre serait illisible sur le fond du chat : on l'éclaircit à l'affichage seulement.
function readableChatColor(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ""));
  if (!m) return "";
  const [r, g, b] = [m[1], m[2], m[3]].map((v) => parseInt(v, 16));
  const lin = (c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  if (lum >= 0.18) return `#${m[1]}${m[2]}${m[3]}`;
  const mix = Math.min(0.75, (0.18 - lum) * 3.5);
  const up = (c) => Math.round(c + (255 - c) * mix).toString(16).padStart(2, "0");
  return `#${up(r)}${up(g)}${up(b)}`;
}

function applyChatMessageStyle(element, style) {
  if (!element || !style || typeof style !== "object") return;
  const stack = typeof style.font === "string" ? chatFontStack(style.font) : "";
  if (stack) element.style.fontFamily = stack;
  if (typeof style.color === "string" && /^#[0-9a-fA-F]{6}$/.test(style.color)) {
    element.style.setProperty("--chat-custom-color", readableChatColor(style.color));
    element.classList.add("chat-styled");
  }
}

// Avatar affiché devant le pseudo : image « repos » du participant (moi ou lui), sinon l'avatar par défaut.
function createChatAvatarElement(peerId, own, name) {
  const profile = own ? localAvatarProfile : remoteAvatarProfiles.get(peerId);
  const source = profile && isValidAvatarDataUrl(profile.idle) ? profile.idle : (profile && isValidAvatarDataUrl(profile.talking) ? profile.talking : "");
  if (source) {
    const image = document.createElement("img");
    image.className = "chat-avatar";
    image.src = source;
    image.alt = "";
    image.loading = "lazy";
    return image;
  }
  const fallback = document.createElement("span");
  fallback.className = "chat-avatar chat-avatar-default";
  fallback.setAttribute("aria-hidden", "true");
  applyDefaultAvatar(fallback, name || peerId || "?");
  fallback.removeAttribute("aria-label");
  return fallback;
}

function formatChatTime(timestamp) {
  const date = new Date(Number(timestamp) || Date.now());
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

function isValidChatImageDataUrl(value) {
  if (typeof value !== "string" || !CHAT_IMAGE_PATTERN.test(value)) return false;
  const isGif = value.startsWith("data:image/gif;");
  // GIF et WebP : animations possibles, donc même plafond (T27).
  return value.length <= (isGif || value.startsWith("data:image/webp;") ? 2_800_000 : MAX_CHAT_IMAGE_DATA_URL);
}

function formatFileSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${bytes} o`;
}

function isValidTransferFile(file) {
  return Boolean(file) && typeof file === "object" && file.transfer === true &&
    typeof file.id === "string" && /^[a-f0-9]{32}$/.test(file.id) &&
    typeof file.name === "string" && Number.isFinite(Number(file.size));
}

function formatTransferExpiry(expiresAt) {
  const minutes = Math.max(0, Math.round((Number(expiresAt) - Date.now()) / 60000));
  return minutes <= 1 ? "expire dans moins d'une minute" : `expire dans ${minutes} min`;
}

function isValidChatFile(file) {
  return Boolean(file) && typeof file === "object" && typeof file.name === "string" &&
    typeof file.data === "string" && file.data.length <= 2_800_000 &&
    /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/]+={0,2}$/i.test(file.data);
}

function openChatImage(source) {
  const isEmoteUrl = typeof source === "string" && typeof chatEmoteUrl === "function" && Boolean(chatEmoteUrl(source));
  if ((!isValidChatImageDataUrl(source) && !isEmoteUrl) || !document.body) return;
  if (document.querySelector(".chat-lightbox")) document.querySelector(".chat-lightbox").remove();
  const overlay = document.createElement("div");
  overlay.className = "chat-lightbox";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", "Image du chat agrandie");
  const image = document.createElement("img");
  image.src = source;
  image.alt = "Image partagée dans le chat";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "chat-lightbox-close";
  close.setAttribute("aria-label", "Fermer l'image");
  close.textContent = "×";
  const closeOverlay = () => { overlay.remove(); document.removeEventListener("keydown", onEscape, true); };
  const onEscape = (event) => { if (event.key === "Escape") { event.stopPropagation(); closeOverlay(); } };
  document.addEventListener("keydown", onEscape, true);
  close.addEventListener("click", closeOverlay);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeOverlay();
  });
  overlay.append(image, close);
  if (isEmoteUrl) {
    // Emote / GIF : on peut l'ajouter à sa bibliothèque depuis l'aperçu.
    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn btn-small chat-lightbox-save";
    save.textContent = "Ajouter à ma bibliothèque / retirer";
    save.addEventListener("click", () => { try { window.dispatchEvent(new CustomEvent("chat:toggle-emote", { detail: { url: source } })); } catch (error) { /* sans importance */ } });
    overlay.append(save);
  }
  document.body.appendChild(overlay);
}
window.openChatImage = openChatImage;

function readChatFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result || "")));
    reader.addEventListener("error", () => reject(reader.error || new Error("Lecture impossible")));
    reader.readAsDataURL(file);
  });
}

function loadChatImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => reject(new Error("Image illisible")));
    image.src = source;
  });
}

// Session 8 : recompresse un GIF / WebP animé trop lourd pour le chat en gardant l'animation.
// Renvoie une data URL valide, ou "" si le fichier n'est pas animé (le chemin classique prend alors le relais).
async function compressAnimatedForChat(file) {
  const codec = window.AvatarAnimCompress;
  if (!codec) return "";
  const bytes = new Uint8Array(await file.arrayBuffer());
  let details;
  try { details = codec.inspect(bytes); } catch { return ""; }
  if (!details.animated) return "";
  const budgetBytes = 1_900_000; // data URL ≈ 2,53 Mo, sous le plafond de 2,8 Mo
  chatStatus.textContent = "Compression de l'animation…";
  const deps = details.kind === "webp" ? codec.browserDeps() : {};
  if (details.kind === "webp" && !(await codec.canEncodeWebp())) delete deps.encodeStaticWebp;
  const result = await codec.compressAnimated(bytes, {
    budgetBytes,
    deps,
    onProgress: (event) => {
      if (event && event.stage === "decode") chatStatus.textContent = `Lecture de l'animation… ${event.done}/${event.total}`;
      else if (event && event.stage === "encode") chatStatus.textContent = `Compression de l'animation… essai ${event.attempt}`;
    },
  });
  const dataUrl = codec.bytesToDataUrl(result.bytes, result.mime);
  if (!isValidChatImageDataUrl(dataUrl)) throw new Error("L'animation reste trop lourde après compression.");
  return dataUrl;
}

async function prepareChatImageFile(file) {
  if (!file) return "";
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
    throw new Error("Choisis une image PNG, JPEG, WebP ou GIF.");
  }
  if (file.size > MAX_CHAT_IMAGE_INPUT_BYTES) {
    throw new Error("L'image dépasse 5 Mo.");
  }
  if (file.type === "image/gif") {
    if (file.size > MAX_CHAT_GIF_BYTES) {
      // Session 8 : un GIF animé trop lourd est recompressé (il reste animé) au lieu d'être refusé.
      const squeezed = await compressAnimatedForChat(file);
      if (squeezed) return squeezed;
      throw new Error("Un GIF animé est limité à 2 Mo.");
    }
    const dataUrl = await readChatFileAsDataUrl(file);
    if (!isValidChatImageDataUrl(dataUrl)) throw new Error("GIF trop volumineux.");
    return dataUrl;
  }

  if (file.type === "image/webp" && file.size <= MAX_CHAT_GIF_BYTES) {
    // T27 : un WebP animé est envoyé tel quel (le redessiner sur un canvas figerait l'animation).
    try {
      const codec = window.AvatarAnimCompress;
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (codec && codec.inspect(bytes).animated) {
        const animated = await readChatFileAsDataUrl(file);
        if (isValidChatImageDataUrl(animated)) return animated;
      }
    } catch (error) {
      console.error("Analyse du WebP impossible, compression classique:", error);
    }
  }
  if (file.type === "image/webp" && file.size > MAX_CHAT_GIF_BYTES) {
    // Session 8 : un WebP animé de plus de 2 Mo était redessiné sur un canvas, donc figé dans le chat.
    const squeezed = await compressAnimatedForChat(file);
    if (squeezed) return squeezed;
  }
  const source = await readChatFileAsDataUrl(file);
  const image = await loadChatImage(source);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.width || 1, image.height || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.width || 1) * scale));
  canvas.height = Math.max(1, Math.round((image.height || 1) * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Compression d'image indisponible.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  let quality = 0.82;
  let result = canvas.toDataURL("image/webp", quality);
  while (result.length > MAX_CHAT_IMAGE_DATA_URL && quality > 0.42) {
    quality -= 0.08;
    result = canvas.toDataURL("image/webp", quality);
  }
  if (result.length > MAX_CHAT_IMAGE_DATA_URL) {
    throw new Error("L'image reste trop lourde après compression.");
  }
  return result;
}

async function attachChatFile(file) {
  if (!file) return;
  pendingChatFile = null;
  pendingChatImage = "";
  if (file.size <= 0) {
    pendingTransferFile = null;
    if (chatImageBtn) chatImageBtn.classList.remove("attached");
    chatStatus.textContent = "Ce fichier est vide.";
    return;
  }
  if (file.size > transferMaxBytes) {
    pendingTransferFile = null;
    if (chatImageBtn) chatImageBtn.classList.remove("attached");
    chatStatus.textContent = `Fichier trop lourd (${formatFileSize(file.size)}, maximum ${formatFileSize(transferMaxBytes)}). `;
    const link = document.createElement("a");
    link.href = "https://www.swisstransfer.com"; link.target = "_blank"; link.rel = "noopener";
    link.textContent = "L'envoyer par SwissTransfer, puis coller le lien ici";
    chatStatus.append(link);
    return;
  }
  pendingTransferFile = file;
  if (chatImageBtn) chatImageBtn.classList.add("attached");
  chatStatus.textContent = `${file.name || "Fichier"} (${formatFileSize(file.size)}) prêt à envoyer : transfert temporaire, supprimé à l'expiration ou quand la salle se vide.`;
}

// Envoi d'un fichier : réservation par la socket (quotas), puis téléversement HTTP avec progression.
function uploadTransferFile(file, text, done) {
  transferUploading = true;
  socket.emit("file-offer", { name: file.name || "fichier", size: file.size, type: file.type || "", text }, (offer) => {
    if (!offer || !offer.success) {
      transferUploading = false;
      done((offer && offer.error) || "Envoi du fichier refusé.");
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/files/upload/${encodeURIComponent(offer.token)}`);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      chatStatus.textContent = `Envoi de ${file.name} : ${Math.round((event.loaded / event.total) * 100)} %`;
    };
    xhr.onload = () => {
      transferUploading = false;
      if (xhr.status >= 200 && xhr.status < 300) return done("");
      let message = "Envoi du fichier impossible.";
      try { message = JSON.parse(xhr.responseText).error || message; } catch (error) { /* réponse non JSON (ex. limite du tunnel) */ }
      if (xhr.status === 413) message = "Fichier refusé : trop lourd pour le serveur ou le tunnel.";
      done(message);
    };
    xhr.onerror = () => { transferUploading = false; done("Envoi interrompu (réseau)."); };
    xhr.onabort = () => { transferUploading = false; done("Envoi annulé."); };
    xhr.send(file);
  });
}

async function attachChatImage(file) {
  if (!file) return;
  // Tout fichier est accepté : les images passent par la compression, le reste est joint tel quel.
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) {
    pendingChatImage = "";
    return attachChatFile(file);
  }
  pendingChatFile = null;
  pendingTransferFile = null;
  chatStatus.textContent = "Préparation de l'image…";
  try {
    pendingChatImage = await prepareChatImageFile(file);
    if (chatImageBtn) chatImageBtn.classList.add("attached");
    chatStatus.textContent = "Image prête à envoyer.";
  } catch (error) {
    pendingChatImage = "";
    // Session 26 : une image trop lourde pour l'aperçu du chat part simplement comme fichier à télécharger.
    return attachChatFile(file);
  }
}

function createChatMessageElement(message) {
  const own = Boolean(message.from && message.from === localPeerId);
  const article = document.createElement("article");
  article.className = "chat-message";
  if (own) article.classList.add("own");
  if (message.private === true) article.classList.add("whisper");
  if (message.id) article.dataset.messageId = message.id;
  if (typeof message.text === "string") article.dataset.rawText = message.text;

  const meta = document.createElement("div");
  meta.className = "chat-meta";
  const author = document.createElement("span");
  author.className = "chat-author";
  // Session 30 : mon propre pseudo (jamais « Toi ») ; avatar devant le pseudo ; police et couleur choisies par l'expéditeur.
  const ownLabel = displayName(message.name || peerName || "") || "Moi";
  const prefsNow = chatPrefs.get();
  applyChatMessageStyle(article, message.style || (own ? chatPrefs.style() : null));
  let whisperTag = null;
  if (message.private === true) {
    // Le destinataire est nommé sans ambiguïté ; l'identité technique reste l'identifiant de pair.
    author.textContent = own
      ? `${ownLabel} → ${message.toName || "Anonyme"}`
      : `${message.name || "Anonyme"} → toi`;
    whisperTag = document.createElement("span");
    whisperTag.className = "chat-whisper-tag";
    whisperTag.textContent = "Murmure";
  } else {
    author.textContent = own ? ownLabel : message.name || "Anonyme";
  }
  const time = document.createElement("time");
  time.className = "chat-time";
  time.dateTime = new Date(Number(message.timestamp) || Date.now()).toISOString();
  time.textContent = formatChatTime(message.timestamp);
  const who = document.createElement("span");
  who.className = "chat-who";
  if (prefsNow.avatars !== false) who.append(createChatAvatarElement(message.from, own, own ? ownLabel : message.name));
  who.append(author);
  if (whisperTag) meta.append(whisperTag);
  meta.append(who, time);
  if (message.edited === true) {
    const tag = document.createElement("span");
    tag.className = "chat-edited-tag";
    tag.textContent = "(modifié)";
    meta.append(tag);
  }

  article.append(meta);
  if (isValidChatImageDataUrl(message.image)) {
    const image = document.createElement("img");
    image.className = "chat-image";
    image.src = message.image;
    image.alt = "Image partagée dans le chat";
    image.loading = "lazy";
    image.addEventListener("click", () => openChatImage(message.image));
    article.append(image);
  }
  if (isValidTransferFile(message.file)) {
    article.append(createTransferFileElement(message.file, own));
  } else if (isValidChatFile(message.file)) {
    const link = document.createElement("a");
    link.className = "chat-file";
    // Toujours en téléchargement : le contenu n'est jamais interprété par la page.
    link.href = message.file.data.replace(/^data:[^;]+;/, "data:application/octet-stream;");
    link.download = String(message.file.name).slice(0, 120);
    link.innerHTML = `${uiIconSvg("paperclip")} `;
    link.append(String(message.file.name).slice(0, 120));
    link.title = "Télécharger le fichier";
    article.append(link);
  }
  if (message.text) {
    const text = document.createElement("p");
    text.className = "chat-text";
    setChatTextContent(text, message.text);
    article.append(text);
  }
  return article;
}

// Carte d'un fichier en transfert temporaire : télécharger, retirer (expéditeur), ou « expiré ».
function createTransferFileElement(file, own) {
  const card = document.createElement("div");
  card.className = "chat-transfer";
  card.dataset.transferId = file.id;
  const info = document.createElement("div");
  info.className = "chat-transfer-info";
  const name = document.createElement("span");
  name.className = "chat-transfer-name";
  name.innerHTML = `${uiIconSvg("paperclip")} `;
  name.append(String(file.name).slice(0, 120));
  const meta = document.createElement("span");
  meta.className = "chat-transfer-meta";
  const setMeta = () => {
    meta.textContent = file.expired
      ? "Expiré : le fichier a été supprimé du serveur"
      : `${formatFileSize(Number(file.size))} · ${formatTransferExpiry(file.expiresAt)}`;
  };
  setMeta();
  info.append(name, meta);
  card.append(info);
  if (file.expired) {
    card.classList.add("expired");
    return card;
  }
  const actions = document.createElement("div");
  actions.className = "chat-transfer-actions";
  const download = document.createElement("a");
  download.className = "btn btn-small chat-transfer-download";
  // Toujours en téléchargement (le serveur répond en pièce jointe binaire) : le contenu n'est jamais interprété.
  download.href = `/api/files/download/${file.id}`;
  download.download = String(file.name).slice(0, 120);
  download.textContent = "Télécharger";
  actions.append(download);
  if (own) {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn btn-small btn-danger chat-transfer-remove";
    remove.textContent = "Retirer";
    remove.title = "Supprimer le fichier du serveur maintenant";
    remove.addEventListener("click", () => {
      remove.disabled = true;
      socket.emit("file-delete", { id: file.id }, (response) => {
        if (!response || !response.success) {
          remove.disabled = false;
          chatStatus.textContent = (response && response.error) || "Suppression impossible.";
        }
      });
    });
    actions.append(remove);
  }
  card.append(actions);
  return card;
}

function markTransferExpired(id) {
  if (!chatLog || typeof id !== "string") return;
  chatLog.querySelectorAll(".chat-transfer").forEach((card) => {
    if (card.dataset.transferId !== id) return;
    card.classList.add("expired");
    card.querySelector(".chat-transfer-actions")?.remove();
    const meta = card.querySelector(".chat-transfer-meta");
    if (meta) meta.textContent = "Expiré : le fichier a été supprimé du serveur";
  });
}

socket.on("file-expired", ({ id } = {}) => markTransferExpired(id));

// T20 : annonce discrète d'arrivée / de départ dans le fil du chat (jamais dans l'historique serveur).
// V35.0 : journal du chat exportable (aucun stockage serveur). Les entrées sont tenues à jour par identifiant :
// l'historique relu après une reconnexion ne crée pas de doublons, et une modification remplace le texte.
const chatJournalEntries = [];
const chatJournalById = new Map();
function chatJournalAttachment(message) {
  if (!message || typeof message !== "object") return null;
  if (isValidTransferFile(message.file)) {
    return { name: String(message.file.name || "fichier").slice(0, 240), type: String(message.file.type || ""), size: Number(message.file.size) || 0, image: false };
  }
  if (isValidChatFile(message.file)) {
    return { name: String(message.file.name || "fichier").slice(0, 240), type: String(message.file.type || ""), size: 0, image: false };
  }
  if (isValidChatImageDataUrl(message.image)) {
    return { name: "image", type: "image", size: 0, image: true };
  }
  return null;
}
function recordChatJournal(message, own) {
  if (!message || typeof message !== "object") return;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  const attachment = chatJournalAttachment(message);
  if (!text && !attachment) return;
  const entry = {
    id: typeof message.id === "string" ? message.id : "",
    time: Number(message.timestamp) || Date.now(),
    kind: "message",
    name: own ? (displayName(peerName) || "Moi") : (message.name || "Anonyme"),
    text,
    private: message.private === true,
    to: message.private === true ? String(message.toName || "") : "",
    edited: message.edited === true,
    attachments: attachment ? [attachment] : [],
  };
  if (entry.id && chatJournalById.has(entry.id)) {
    const existing = chatJournalById.get(entry.id);
    Object.assign(existing, entry);
    return;
  }
  if (entry.id) chatJournalById.set(entry.id, entry);
  chatJournalEntries.push(entry);
}
function recordSystemJournal(text) {
  if (!text) return;
  chatJournalEntries.push({ id: "", time: Date.now(), kind: "system", name: "Système", text: String(text), private: false, to: "", edited: false, attachments: [] });
}
function chatJournalMeta() {
  const code = joinedRoomCode || roomCode || "";
  const name = (typeof roomCustomName === "string" && roomCustomName) || (code ? getRoomDisplayName(code).name : "");
  return { room: code, roomName: name, exportedAt: Date.now() };
}
function downloadChatJournal(format) {
  const journal = window.ChatJournal;
  if (!journal || typeof journal.exportFile !== "function") {
    if (chatStatus) chatStatus.textContent = "Journal du chat indisponible dans cette page.";
    return;
  }
  try {
    const file = journal.exportFile(chatJournalEntries, chatJournalMeta(), format === "json" ? "json" : "txt");
    const blob = new Blob([file.body], { type: file.mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    if (chatStatus) chatStatus.textContent = `Journal exporté (${chatJournalEntries.length} entrée${chatJournalEntries.length > 1 ? "s" : ""}).`;
  } catch (error) {
    console.error("Export du journal impossible:", error);
    if (chatStatus) chatStatus.textContent = "Export du journal impossible.";
  }
}
window.downloadChatJournal = downloadChatJournal;

function appendSystemChatMessage(text) {
  if (!chatLog || !text) return;
  const line = document.createElement("p");
  line.className = "chat-system";
  line.textContent = text;
  chatLog.append(line);
  recordSystemJournal(text);
  if (chatEmpty) chatEmpty.classList.add("hidden");
  scrollChatToBottom();
}

function updateChatEmptyState() {
  if (!chatEmpty) return;
  chatEmpty.classList.toggle("hidden", chatLog.children.length > 0);
}

function updateChatUnread() {
  if (!chatUnread) return;
  chatUnread.textContent = String(chatUnreadCount);
  chatUnread.classList.toggle("hidden", chatUnreadCount === 0);
  chatUnread.setAttribute(
    "aria-label",
    `${chatUnreadCount} message${chatUnreadCount > 1 ? "s" : ""} non lu${chatUnreadCount > 1 ? "s" : ""}`
  );
}

function resetChatUnread() {
  chatUnreadCount = 0;
  updateChatUnread();
}

function scrollChatToBottom() {
  if (chatLog) chatLog.scrollTop = chatLog.scrollHeight;
}

function appendChatMessage(message, options = {}) {
  if (!message || typeof message !== "object") return;
  const text = typeof message.text === "string" ? message.text.trim() : "";
  const image = isValidChatImageDataUrl(message.image) ? message.image : "";
  const hasFile = isValidTransferFile(message.file) || isValidChatFile(message.file);
  if (!text && !image && !hasFile) return;
  const own = Boolean(message.from && message.from === localPeerId);
  const nearBottom =
    chatLog.scrollHeight - chatLog.scrollTop - chatLog.clientHeight < 48;

  recordChatJournal({ ...message, text, image }, own);
  const messageElement = createChatMessageElement({ ...message, text, image });
  chatLog.appendChild(messageElement);
  while (chatLog.children.length > MAX_CHAT_MESSAGES) {
    chatLog.children[0].remove();
  }
  updateChatEmptyState();

  const chatDetached = typeof window !== "undefined" && window.chatDetachedOpen === true;
  if (!options.silent && !own && !chatDetached && (!chatSection.open || layoutPreferences.railCollapsed)) {
    chatUnreadCount += 1;
    updateChatUnread();
  }
  if (own || nearBottom || options.forceScroll) scrollChatToBottom();
  if (!options.silent) {
    // Session 30 : petite animation d'arrivée + évènement pour le son et les notifications (public/chat-tools.js).
    messageElement.classList.add("is-new");
    setTimeout(() => messageElement.classList.remove("is-new"), 1100);
    try {
      window.dispatchEvent(new CustomEvent("chat:new-message", { detail: { message: { ...message, text, image }, own, whisper: message.private === true, element: messageElement } }));
    } catch (error) { /* environnement sans CustomEvent */ }
  }
}

function renderChatHistory(messages = []) {
  // Les murmures ne sont jamais dans l'historique du serveur : après une reconnexion on garde
  // ceux déjà affichés plutôt que de les faire disparaître.
  const keptWhispers = Array.from(chatLog.children).filter((node) => node.classList.contains("whisper"));
  chatLog.replaceChildren();
  resetChatUnread();
  messages.forEach((message) => appendChatMessage(message, { silent: true }));
  keptWhispers.forEach((node) => chatLog.appendChild(node));
  updateChatEmptyState();
  scrollChatToBottom();
}

function clearChat() {
  if (chatSendTimer !== null) {
    clearTimeout(chatSendTimer);
    chatSendTimer = null;
  }
  chatSending = false;
  chatSendBtn.disabled = false;
  pendingChatImage = "";
  pendingChatFile = null;
  pendingTransferFile = null;
  if (chatImageBtn) chatImageBtn.classList.remove("attached");
  if (chatImageInput) chatImageInput.value = "";
  chatLog.replaceChildren();
  chatJournalEntries.length = 0;
  chatJournalById.clear();
  chatInput.value = "";
  chatStatus.textContent = "";
  chatTarget.value = "";
  syncChatTargets();
  resetChatUnread();
  updateChatEmptyState();
}

// --- J1 : murmures ---
// La liste des destinataires suit les lignes de participants (le nom affiché est celui du rail).
function syncChatTargets() {
  const previous = chatTarget.value;
  const options = [];
  participantRows.forEach((_row, peerId) => {
    if (peerId === localPeerId) return;
    options.push({ id: peerId, name: getParticipantBaseName(peerId) });
  });
  chatTarget.replaceChildren();
  const everyone = document.createElement("option");
  everyone.value = "";
  everyone.textContent = "Tout le monde";
  chatTarget.appendChild(everyone);
  options.forEach(({ id, name }) => {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = `Murmure : ${name}`;
    chatTarget.appendChild(option);
  });
  const stillThere = previous && options.some((option) => option.id === previous);
  chatTarget.value = stillThere ? previous : "";
  // T20 : le départ est annoncé dans le fil (« X a quitté la salle ») ; pas de message de statut ici.
  updateChatTargetStyle();
}

function updateChatTargetStyle() {
  const row = chatTarget.closest ? chatTarget.closest(".chat-target-row") : null;
  // T14 : plus de sélecteur « À » permanent ; la ligne n'apparaît que pendant un murmure.
  if (row) {
    row.classList.toggle("whispering", chatTarget.value !== "");
    row.classList.toggle("hidden", chatTarget.value === "");
  }
  const whisperLabel = document.getElementById("chat-whisper-label");
  if (whisperLabel) {
    whisperLabel.textContent = chatTarget.value ? `Murmure à ${getParticipantBaseName(chatTarget.value)}` : "";
  }
  chatInput.placeholder = chatTarget.value
    ? `Murmurer à ${getParticipantBaseName(chatTarget.value)}…`
    : "Écrire un message…";
}

function startWhisperTo(peerId) {
  if (!peerId || peerId === localPeerId || !participantRows.has(peerId)) return false;
  chatSection.open = true;
  syncChatTargets();
  chatTarget.value = peerId;
  updateChatTargetStyle();
  resetChatUnread();
  chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
  return true;
}

function handleIncomingWhisper(message) {
  if (!message || message.private !== true) return;
  if (typeof message.from !== "string" || typeof message.to !== "string") return;
  // Un murmure ne porte jamais d'image : on ignore tout ce qui y serait glissé.
  appendChatMessage({ ...message, image: "" });
}

// Session 30 : modifier mon dernier message avec la flèche haut (champ vide) ; Entrée valide, Échap annule.
let chatEditingId = "";
function lastOwnEditableMessage() {
  const nodes = Array.from(chatLog.querySelectorAll(".chat-message.own:not(.whisper)"));
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const node = nodes[i];
    if (node.dataset.messageId && typeof node.dataset.rawText === "string") return node;
  }
  return null;
}
function cancelChatEdit(silent) {
  if (!chatEditingId) return;
  chatEditingId = "";
  chatLog.querySelectorAll(".chat-message.editing").forEach((node) => node.classList.remove("editing"));
  chatInput.classList.remove("editing");
  if (!silent) chatStatus.textContent = "";
}
function beginChatEditLast(sourceInput) {
  const node = lastOwnEditableMessage();
  if (!node) return false;
  chatEditingId = node.dataset.messageId;
  chatLog.querySelectorAll(".chat-message.editing").forEach((n) => n.classList.remove("editing"));
  node.classList.add("editing");
  chatInput.value = node.dataset.rawText;
  if (sourceInput && sourceInput !== chatInput) sourceInput.value = node.dataset.rawText;
  chatInput.classList.add("editing");
  chatStatus.textContent = "Modification de ton dernier message : Entrée pour valider, Échap pour annuler.";
  const target = sourceInput || chatInput;
  try { target.focus(); const end = target.value.length; target.setSelectionRange(end, end); } catch (error) { /* sans importance */ }
  return true;
}
window.beginChatEditLast = beginChatEditLast;
window.cancelChatEdit = cancelChatEdit;
function submitChatEdit(text) {
  const id = chatEditingId;
  const node = chatLog.querySelector(`.chat-message[data-message-id="${CSS.escape(id)}"]`);
  if (!id || !node) { cancelChatEdit(); chatInput.value = ""; return; }
  if (!text || text === node.dataset.rawText) { cancelChatEdit(); chatInput.value = ""; return; }
  chatSending = true;
  chatSendBtn.disabled = true;
  socket.emit("chat-edit", { id, text }, (response) => {
    chatSending = false;
    chatSendBtn.disabled = false;
    if (!response || !response.success) { chatStatus.textContent = (response && response.error) || "Modification impossible."; return; }
    cancelChatEdit(true);
    chatInput.value = "";
    chatStatus.textContent = "";
    chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
  });
}
function applyChatEdit(detail) {
  if (!detail || typeof detail.id !== "string") return;
  const text = typeof detail.text === "string" ? detail.text : "";
  // Le journal garde la version à jour même si le message n'est plus affiché dans le fil.
  const journalEntry = chatJournalById.get(detail.id);
  if (journalEntry) { journalEntry.text = text; journalEntry.edited = true; }
  const node = chatLog.querySelector(`.chat-message[data-message-id="${CSS.escape(detail.id)}"]`);
  if (!node) return;
  node.dataset.rawText = text;
  let paragraph = node.querySelector(".chat-text");
  if (!text) { if (paragraph) paragraph.remove(); return; }
  if (!paragraph) { paragraph = document.createElement("p"); paragraph.className = "chat-text"; node.append(paragraph); }
  paragraph.replaceChildren();
  setChatTextContent(paragraph, text);
  const meta = node.querySelector(".chat-meta");
  if (meta && !meta.querySelector(".chat-edited-tag")) {
    const tag = document.createElement("span");
    tag.className = "chat-edited-tag";
    tag.textContent = "(modifié)";
    meta.append(tag);
  }
}

function sendChatMessage() {
  if (chatSending) return;
  if (chatEditingId) { submitChatEdit(chatInput.value.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH)); return; }
  const text = chatInput.value.trim().slice(0, MAX_CHAT_MESSAGE_LENGTH);
  const image = pendingChatImage;
  const file = pendingChatFile;
  const transferFile = pendingTransferFile;
  const whisperTo = chatTarget.value;
  if (!text && !image && !file && !transferFile) {
    chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
    return;
  }
  if (!roomCode) {
    chatStatus.textContent = "Tu n'es pas dans une salle.";
    return;
  }
  if (whisperTo && (image || file || transferFile)) {
    chatStatus.textContent = "Les images et fichiers ne sont pas envoyés en murmure : retire la pièce jointe ou reviens au chat de salle (✕).";
    return;
  }
  if (whisperTo && !text) {
    chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
    return;
  }

  if (transferFile) {
    if (transferUploading) return;
    chatSending = true;
    chatSendBtn.disabled = true;
    chatStatus.textContent = `Envoi de ${transferFile.name}…`;
    uploadTransferFile(transferFile, text, (errorMessage) => {
      chatSending = false;
      chatSendBtn.disabled = false;
      if (errorMessage) {
        chatStatus.textContent = errorMessage;
        return;
      }
      pendingTransferFile = null;
      if (chatImageBtn) chatImageBtn.classList.remove("attached");
      chatInput.value = "";
      chatStatus.textContent = "";
      chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
    });
    return;
  }

  chatSending = true;
  chatSendBtn.disabled = true;
  chatStatus.textContent = "";
  const finish = (errorMessage = "") => {
    if (chatSendTimer !== null) {
      clearTimeout(chatSendTimer);
      chatSendTimer = null;
    }
    chatSending = false;
    chatSendBtn.disabled = false;
    chatStatus.textContent = errorMessage;
  };
  chatSendTimer = setTimeout(() => {
    finish("Le message n'a pas pu être envoyé.");
  }, 5000);
  const outgoingEvent = whisperTo ? "whisper" : "chat-message";
  const outgoingPayload = whisperTo ? { to: whisperTo, text, style: chatPrefs.style() } : { text, image: image || undefined, file: file || undefined, style: chatPrefs.style() };
  socket.emit(outgoingEvent, outgoingPayload, (response) => {
    if (!chatSending) return;
    if (!response || !response.success) {
      finish(response && response.error ? response.error : "Message non envoyé.");
      return;
    }
    pendingChatImage = "";
    pendingChatFile = null;
    if (chatImageBtn) chatImageBtn.classList.remove("attached");
    chatInput.value = "";
    finish();
    chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
  });
}

function getRoomCodeFromHash() {
  // Priorité au query param (?room=), puis au hash (#room=)
  const urlParams = new URLSearchParams(window.location.search);
  let code = urlParams.get("room");
  if (!code) {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    code = hashParams.get("room");
  }
  return code && /^[a-z0-9]{3,10}$/i.test(code) ? code : "";
}

function maskJoinCode() {
  if (joinCodeRevealTimer) {
    clearTimeout(joinCodeRevealTimer);
    joinCodeRevealTimer = 0;
  }
  if (!joinCodeInput) return;
  joinCodeInput.type = "password";
  if (joinCodeToggle) {
    joinCodeToggle.setAttribute("aria-pressed", "false");
    joinCodeToggle.setAttribute("aria-label", "Afficher le code de salle");
    joinCodeToggle.title = "Afficher le code pendant 3 secondes";
  }
}

function revealJoinCode() {
  if (!joinCodeInput) return;
  if (joinCodeRevealTimer) clearTimeout(joinCodeRevealTimer);
  joinCodeInput.type = "text";
  if (joinCodeToggle) {
    joinCodeToggle.setAttribute("aria-pressed", "true");
    joinCodeToggle.setAttribute("aria-label", "Masquer le code de salle");
    joinCodeToggle.title = "Masquer le code";
  }
  joinCodeRevealTimer = setTimeout(() => {
    joinCodeRevealTimer = 0;
    maskJoinCode();
  }, JOIN_CODE_REVEAL_MS);
}

function toggleJoinCodeVisibility() {
  if (joinCodeInput && joinCodeInput.type === "text") {
    maskJoinCode();
  } else {
    revealJoinCode();
  }
}

function makeRoomLink(code = roomCode) {
  const url = new URL("/", window.location.origin);
  if (code) url.hash = new URLSearchParams({ room: code }).toString();
  return url.toString();
}

// Identifiant OBS public et stable de chaque participant (fourni par le serveur).
const peerOverlayIds = new Map();

function rememberOverlayId(peerId, overlayId) {
  if (typeof peerId === "string" && typeof overlayId === "string" && overlayId) {
    peerOverlayIds.set(peerId, overlayId);
  }
}

function overlayIdFor(peerId) {
  return peerOverlayIds.get(peerId) || "";
}

// Session 30 : clé OBS persistante de cette personne (jamais envoyée aux autres : seul son hachage sert d'identifiant public).
// Les liens OBS « suivent » cette clé : ils ne changent plus quand le code de salle change.
const OBS_ID_STORAGE_KEY = "webrtc-call-obs-id-v1";
function getObsId() {
  try {
    let id = localStorage.getItem(OBS_ID_STORAGE_KEY) || "";
    if (!/^[a-f0-9]{16,32}$/.test(id)) {
      const bytes = new Uint8Array(12);
      crypto.getRandomValues(bytes);
      id = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem(OBS_ID_STORAGE_KEY, id);
    }
    return id;
  } catch (error) {
    return "";
  }
}

// V36.21 : le serveur rend la clé liée au pseudo ; on l'adopte pour que « Copier lien OBS » reste identique.
function adoptObsId(id) {
  if (!/^[a-f0-9]{16,32}$/.test(id || "")) return;
  try { localStorage.setItem(OBS_ID_STORAGE_KEY, id); } catch (error) { /* stockage indisponible */ }
}

// Session 34 : le lien OBS est FIXE : toujours http://localhost:<port>/overlay.html (OBS tourne sur le même PC que le navigateur).
const OBS_LOCAL_PORT = 3000;
function isLocalHostName(name) { return /^(localhost|127\.0\.0\.1|\[::1\])$/.test(name || ""); }
// Invité sans lanceur : localhost ne répond pas chez lui, son lien doit viser le site de l'hôte.
let localObsServer = true;
if (!isLocalHostName(window.location.hostname) && typeof fetch === "function") {
  Promise.resolve(fetch(`http://localhost:${OBS_LOCAL_PORT}/api/version`, { mode: "no-cors" })).catch(() => { localObsServer = false; });
}
function overlayBaseOrigin() {
  return isLocalHostName(window.location.hostname) || !localObsServer ? window.location.origin : `http://localhost:${OBS_LOCAL_PORT}`;
}
// Invité (site ouvert via le lien de l'hôte) : transmet au serveur local l'adresse du site de l'hôte, pour que le lien fixe s'y branche.
function announceOverlayServer() {
  if (isLocalHostName(window.location.hostname)) return;
  try {
    fetch(`http://localhost:${OBS_LOCAL_PORT}/api/overlay-server`, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: window.location.origin }).catch(() => {});
  } catch (error) { /* pas de serveur local chez l'invité : le lanceur le dira */ }
}
// V36.25 : script OBS (obs/webrtc-liens.lua). On lui envoie notre clé ; il lit l'adresse du site dans l'en-tête Origin.
const OBS_SCRIPT_URL = "http://127.0.0.1:47615/maj";
let obsScriptTimer = 0;
function notifyObsScript() {
  if (isLocalHostName(window.location.hostname) || typeof fetch !== "function") return;
  const key = getObsId();
  if (!key) return;
  Promise.resolve(fetch(OBS_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "text/plain" }, body: key }))
    .then((response) => response.json())
    .then((data) => { if (data && data.changed > 0) setMediaStatus("Tes sources OBS ont été mises à jour."); })
    .catch(() => { /* pas de script OBS sur ce PC */ });
}
// Répété : OBS peut être ouvert après l'arrivée dans la salle.
function watchObsScript() {
  notifyObsScript();
  if (!obsScriptTimer) obsScriptTimer = setInterval(notifyObsScript, 15000);
}
// V34.10 : disposition des avatars du groupe dans OBS. « row » (défaut, aussi pour les anciens liens) = tous sur une ligne ; « wrap » = retour à la ligne.
const OBS_LAYOUT_STORAGE_KEY = "webrtc-call-obs-layout-v1";
function obsLayoutPreference() {
  try { return localStorage.getItem(OBS_LAYOUT_STORAGE_KEY) === "wrap" ? "wrap" : "row"; } catch (error) { return "row"; }
}
function makeOverlayLink(code = roomCode, peerId = "", view = "") {
  const url = new URL("/overlay.html", view === "window" ? window.location.origin : overlayBaseOrigin());
  const follow = getObsId();
  if (follow) {
    const params = new URLSearchParams({ follow });
    if (peerId) params.set("peer", peerId);
    if (view === "window") params.set("view", "window");
    else if (!peerId && obsLayoutPreference() === "wrap") params.set("layout", "wrap");
    url.hash = params.toString();
    return url.toString();
  }
  if (code) {
    const params = new URLSearchParams({ room: code });
    if (peerId) params.set("peer", peerId);
    if (view === "window") params.set("view", "window");
    else if (!peerId && obsLayoutPreference() === "wrap") params.set("layout", "wrap");
    url.hash = params.toString();
  }
  return url.toString();
}

function clearRoomCodeFromAddress() {
  if (!window.location.hash || !window.history || typeof window.history.replaceState !== "function") return;
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
}

function saveName() {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, nameInput.value);
  } catch (error) {
    console.error("Impossible d'enregistrer le pseudo localement:", error);
    homeError.textContent = "Pseudo conservé uniquement pour cette visite.";
  }
}

function loadName() {
  try {
    nameInput.value = localStorage.getItem(NAME_STORAGE_KEY) || "";
  } catch (error) {
    console.error("Impossible de charger le pseudo enregistré:", error);
  }
}

function loadDevicePreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(DEVICE_STORAGE_KEY) || "{}");
    devicePreferences = {
      audio: typeof stored.audio === "string" ? stored.audio : "",
      audioLabel: typeof stored.audioLabel === "string" ? stored.audioLabel : "",
      speaker: typeof stored.speaker === "string" ? stored.speaker : "",
      speakerLabel: typeof stored.speakerLabel === "string" ? stored.speakerLabel : "",
      camera: typeof stored.camera === "string" && stored.camera !== "__off__"
        ? stored.camera
        : "__default__",
      cameraLabel: typeof stored.cameraLabel === "string" ? stored.cameraLabel : "",
    };
  } catch (error) {
    console.error("Impossible de charger les périphériques enregistrés:", error);
    devicePreferences = { audio: "", audioLabel: "", speaker: "", speakerLabel: "", camera: "__default__", cameraLabel: "" };
  }
}

function preferredDeviceLabel(id, previousId, previousLabel) {
  if (!id) return "";
  return knownDeviceLabels.get(id) || (id === previousId ? previousLabel : "") || "";
}

// `kinds` : "audio", "speaker" ou "camera" (liste possible). Chaque réglage ne met à jour QUE sa propre mémoire :
// changer de haut-parleur n'écrase plus un micro mémorisé qui n'est pas branché.
function saveDevicePreferences(kinds) {
  const only = kinds ? [].concat(kinds) : ["audio", "speaker", "camera"];
  const next = Object.assign({}, devicePreferences);
  if (only.includes("audio")) {
    next.audio = audioDeviceSelect.value || "";
    next.audioLabel = preferredDeviceLabel(audioDeviceSelect.value, devicePreferences.audio, devicePreferences.audioLabel);
  }
  if (only.includes("speaker")) {
    next.speaker = speakerDeviceSelect.value || "";
    next.speakerLabel = preferredDeviceLabel(speakerDeviceSelect.value, devicePreferences.speaker, devicePreferences.speakerLabel);
  }
  if (only.includes("camera")) {
    next.camera = cameraDeviceSelect.value && cameraDeviceSelect.value !== "__off__"
      ? cameraDeviceSelect.value
      : "__default__";
    next.cameraLabel = next.camera === "__default__" ? "" : preferredDeviceLabel(next.camera, devicePreferences.camera, devicePreferences.cameraLabel);
  }
  devicePreferences = next;
  try {
    localStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify(devicePreferences));
  } catch (error) {
    console.error("Impossible d'enregistrer les périphériques:", error);
  }
}

function clampRailWidth(value) {
  const width = Number(value);
  return Number.isFinite(width) ? Math.min(RAIL_WIDTH_MAX, Math.max(RAIL_WIDTH_MIN, width)) : DEFAULT_LAYOUT.railWidth;
}

function loadLayoutPreferences() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(LAYOUT_STORAGE_KEY) || "{}");
  } catch (error) {
    console.error("Impossible de charger la disposition enregistrée:", error);
  }
  const layout = {
    railWidth: clampRailWidth(
      saved.railWidth === undefined
        ? saved.participantsWidth === undefined
          ? DEFAULT_LAYOUT.railWidth
          : saved.participantsWidth
        : saved.railWidth
    ),
    railCollapsed: saved.railCollapsed === true,
    avatarPanelHeight: saved.avatarPanelHeight,
  };
  applyLayoutPreferences(layout);
  return layout;
}

function saveLayoutPreferences() {
  try {
    localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(layoutPreferences));
  } catch (error) {
    console.error("Impossible d'enregistrer la disposition:", error);
  }
}

// Micro / casque / partage : dans « Options d'appel » (sous Participants), ou en haut du rail quand il est replié.
function placeRailQuickControls() {
  const controls = document.getElementById("rail-quick-controls");
  const body = document.getElementById("call-options-body");
  const header = document.querySelector("#call-rail .rail-header");
  if (!controls || !body || !header) return;
  if (layoutPreferences.railCollapsed) {
    if (controls.parentElement !== header.parentElement) header.after(controls);
  } else if (controls.parentElement !== body) {
    body.append(controls);
  }
}

// Hauteur de la barre d'avatars : null = automatique (comme avant), sinon en pixels.
function clampAvatarPanelHeight(value) {
  if (value === null || value === undefined || value === "") return null;
  const height = Number(value);
  if (!Number.isFinite(height)) return null;
  const main = callLayout ? callLayout.querySelector(".call-main") : null;
  const available = main && main.clientHeight ? main.clientHeight - AVATAR_PANEL_MIN_STAGE_HEIGHT : Infinity;
  const max = Math.max(AVATAR_PANEL_MIN_HEIGHT, available);
  return Math.round(Math.min(max, Math.max(AVATAR_PANEL_MIN_HEIGHT, height)));
}

function applyLayoutPreferences(layout = layoutPreferences) {
  layoutPreferences = {
    railWidth: clampRailWidth(layout.railWidth),
    railCollapsed: layout.railCollapsed === true,
    avatarPanelHeight: clampAvatarPanelHeight(layout.avatarPanelHeight),
  };
  if (callLayout) {
    if (layoutPreferences.avatarPanelHeight === null) {
      callLayout.style.removeProperty("--avatar-panel-height");
    } else {
      callLayout.style.setProperty("--avatar-panel-height", `${layoutPreferences.avatarPanelHeight}px`);
    }
    callLayout.classList.toggle("avatar-panel-sized", layoutPreferences.avatarPanelHeight !== null);
  }
  callLayout.style.setProperty(
    "--rail-width",
    `${layoutPreferences.railCollapsed ? 44 : layoutPreferences.railWidth}px`
  );
  callLayout.classList.toggle("rail-collapsed", layoutPreferences.railCollapsed);
  placeRailQuickControls();
  if (railToggleBtn) {
    railToggleBtn.textContent = layoutPreferences.railCollapsed ? "›" : "‹";
    railToggleBtn.title = layoutPreferences.railCollapsed
      ? "Déployer le rail"
      : "Replier le rail";
    railToggleBtn.setAttribute("aria-expanded", String(!layoutPreferences.railCollapsed));
    railToggleBtn.setAttribute("aria-label", railToggleBtn.title);
  }
}

function toggleRail() {
  const wasCollapsed = layoutPreferences.railCollapsed;
  layoutPreferences.railCollapsed = !layoutPreferences.railCollapsed;
  applyLayoutPreferences();
  saveLayoutPreferences();
  if (wasCollapsed && !layoutPreferences.railCollapsed && chatSection.open) {
    resetChatUnread();
    scrollChatToBottom();
  }
}

function loadRailSectionPreferences() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(RAIL_SECTIONS_STORAGE_KEY) || "{}");
  } catch (error) {
    console.error("Impossible de charger les sections du rail:", error);
  }
  railSections.forEach((section) => {
    const key = section.dataset.railSection;
    if (typeof saved[key] === "boolean") section.open = saved[key];
  });
}

function saveRailSectionPreferences() {
  const state = {};
  railSections.forEach((section) => {
    state[section.dataset.railSection] = section.open;
  });
  try {
    localStorage.setItem(RAIL_SECTIONS_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Impossible d'enregistrer les sections du rail:", error);
  }
}

function bindRailSectionPreferences() {
  railSections.forEach((section) => {
    section.addEventListener("toggle", () => {
      saveRailSectionPreferences();
      if (section === chatSection && section.open) {
        resetChatUnread();
        scrollChatToBottom();
      }
    });
  });
}

function loadSettingsSectionPreferences() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_SECTIONS_STORAGE_KEY) || "{}");
  } catch (error) {
    console.error("Impossible de charger les sous-panneaux de réglages:", error);
  }
  settingsSections.forEach((section) => {
    const key = section.dataset.settingsSection;
    if (typeof saved[key] === "boolean") section.open = saved[key];
  });
}

function saveSettingsSectionPreferences() {
  const state = {};
  settingsSections.forEach((section) => {
    state[section.dataset.settingsSection] = section.open;
  });
  try {
    localStorage.setItem(SETTINGS_SECTIONS_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Impossible d'enregistrer les sous-panneaux de réglages:", error);
  }
}

function bindSettingsSectionPreferences() {
  settingsSections.forEach((section) => {
    section.addEventListener("toggle", saveSettingsSectionPreferences);
  });
}

function updateInviteMode() {
  const code = getRoomCodeFromHash();
  const invited = Boolean(code);
  homeScreen.classList.toggle("invite-mode", invited);
  if (inviteNotice) {
    inviteNotice.classList.toggle("hidden", !invited);
    inviteNotice.textContent = invited
      ? "Tu as été invité à rejoindre un appel. Vérifie le code, entre ton nom, puis connecte-toi."
      : "";
  }
  if (homeSubtitle) {
    homeSubtitle.textContent = invited
      ? "Tu as été invité à rejoindre une salle. Aucun appel ne sera créé."
      : "Appel audio/vidéo P2P — sans inscription, sans serveur relais";
  }
  joinBtn.textContent = invited ? "Rejoindre l'appel" : "Rejoindre un appel";
  if (invited) joinCodeInput.value = code;
  maskJoinCode();
  return invited;
}

function setPseudonymsVisible(visible, persist = true) {
  showPseudonymsInput.checked = visible;
  callScreen.classList.toggle("pseudos-hidden", !visible);
  shareStage.classList.toggle("pseudos-hidden", !visible); // la scène peut être détachée dans une autre fenêtre
  if (!persist) return;
  announceOverlayNames(visible);
  try {
    localStorage.setItem(PSEUDONYMS_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer la préférence d'affichage des pseudos:", error);
  }
}

// Mes sources OBS suivent le même réglage (elles ont leur propre stockage : on passe par le serveur).
function announceOverlayNames(visible = showPseudonymsInput.checked) {
  const obsId = getObsId();
  if (obsId) socket.emit("overlay-names", { obsId, visible });
}

function loadPseudonymPreference() {
  let visible = true;
  try {
    const stored = localStorage.getItem(PSEUDONYMS_STORAGE_KEY);
    if (stored === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire la préférence d'affichage des pseudos:", error);
  }
  setPseudonymsVisible(visible, false);
}

// --- G1 : sons d'arrivée / départ (Web Audio, aucun fichier) ---
let presenceSoundSettings = { enabled: true, volume: 50 };
let presenceAudioContext = null;

function loadPresenceSoundSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(PRESENCE_SOUNDS_STORAGE_KEY) || "{}");
    if (typeof saved.enabled === "boolean") presenceSoundSettings.enabled = saved.enabled;
    const volume = Number(saved.volume);
    if (Number.isFinite(volume)) presenceSoundSettings.volume = Math.min(100, Math.max(0, volume));
  } catch (error) {
    console.error("Impossible de lire les sons d'arrivée/départ:", error);
  }
  presenceSoundsInput.checked = presenceSoundSettings.enabled;
  presenceSoundVolumeInput.value = String(presenceSoundSettings.volume);
}

function savePresenceSoundSettings() {
  presenceSoundSettings = {
    enabled: presenceSoundsInput.checked,
    volume: Math.min(100, Math.max(0, Number(presenceSoundVolumeInput.value) || 0)),
  };
  try {
    localStorage.setItem(PRESENCE_SOUNDS_STORAGE_KEY, JSON.stringify(presenceSoundSettings));
  } catch (error) {
    console.error("Impossible d'enregistrer les sons d'arrivée/départ:", error);
  }
}

function playPresenceSound(kind) {
  if (!presenceSoundSettings.enabled || presenceSoundSettings.volume <= 0) return false;
  if (playRoomSound(kind === "join" ? "join" : "leave", presenceSoundSettings.volume)) return true; // V34.11 : son imposé par le créateur
  const AudioContextCtor =
    typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!AudioContextCtor) return false;
  try {
    presenceAudioContext = presenceAudioContext || new AudioContextCtor();
    const ctx = presenceAudioContext;
    if (ctx.state === "suspended" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
    const notes = kind === "join" ? [523.25, 783.99] : [659.25, 392.0];
    const peak = Math.max(0.0002, (presenceSoundSettings.volume / 100) * 0.25);
    notes.forEach((frequency, index) => {
      const start = ctx.currentTime + index * 0.11;
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.18);
    });
    return true;
  } catch (error) {
    console.error("Impossible de jouer le son de présence:", error);
    return false;
  }
}

// --- G11 : bande d'avatars masquable ---
function setAvatarStripVisible(visible, persist = true) {
  avatarStripInput.checked = visible;
  callScreen.classList.toggle("avatar-strip-hidden", !visible);
  if (!persist) return;
  try {
    localStorage.setItem(AVATAR_STRIP_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer l'affichage de la bande d'avatars:", error);
  }
}

function loadAvatarStripPreference() {
  let visible = true;
  try {
    if (localStorage.getItem(AVATAR_STRIP_STORAGE_KEY) === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire l'affichage de la bande d'avatars:", error);
  }
  setAvatarStripVisible(visible, false);
}

// --- K2 : bande d'avatars dans une fenêtre séparée ---
// La fenêtre est une page overlay en mode « window » : elle suit la salle via le canal overlay
// (arrivées, départs, parole, changement d'avatar) et reste active même si la bande est masquée ici.
// Limite : l'overlay ne reçoit pas la vidéo, donc pas d'affichage de caméra dans cette fenêtre.
let avatarStripWindow = null;

function openAvatarStripWindow() {
  if (!roomCode) {
    setMediaStatus("Rejoins d'abord une salle pour ouvrir la fenêtre des avatars.");
    return null;
  }
  if (avatarStripWindow && !avatarStripWindow.closed) {
    avatarStripWindow.focus();
    return avatarStripWindow;
  }
  avatarStripWindow = window.open(
    makeOverlayLink(roomCode, "", "window"),
    "webrtc-call-avatar-strip",
    "popup,width=560,height=280"
  );
  if (!avatarStripWindow) {
    setMediaStatus("Le navigateur a bloqué la fenêtre. Autorise les fenêtres pop-up pour ce site.");
  }
  return avatarStripWindow;
}

// --- K1 (partiel) : mode éco = moins d'animations et d'effets, pas de faux plafond CPU/RAM ---
function setEcoMode(enabled, persist = true) {
  ecoModeInput.checked = enabled;
  callScreen.classList.toggle("eco-mode", enabled);
  if (document.documentElement && document.documentElement.classList) document.documentElement.classList.toggle("eco-mode", enabled);
  if (!persist) return;
  try {
    localStorage.setItem(ECO_MODE_STORAGE_KEY, String(enabled));
  } catch (error) {
    console.error("Impossible d'enregistrer le mode éco:", error);
  }
}

function loadEcoModePreference() {
  let enabled = false;
  try {
    enabled = localStorage.getItem(ECO_MODE_STORAGE_KEY) === "true";
  } catch (error) {
    console.error("Impossible de lire le mode éco:", error);
  }
  ecoProfile = enabled;
  setEcoMode(enabled, false);
  if (enabled) startEcoLoop();
}

// Active / coupe le profil éco complet : animations coupées, qualité et images/s au plus bas
// (envoi et réception, tous participants). En le coupant, les choix de qualité sont rétablis.
async function setEcoProfile(enabled, persist = true) {
  ecoProfile = Boolean(enabled);
  setEcoMode(ecoProfile, persist);
  if (ecoProfile) startEcoLoop();
  else stopEcoLoop();
  await applyEcoSendLimits();
  ecoEnforceReceive();
}


// --- Session 9 : profil automatique ---
// La sauvegarde / restauration des réglages et des presets se fait toute seule dans un fichier JSON
// local de l'utilisateur : voir public/profile-sync.js (aucun export / import manuel).
const PROFILE_KEY_PREFIX = "webrtc-call-";
const PROFILE_EXCLUDED_KEYS = new Set([CLIENT_ID_STORAGE_KEY]); // l'identité technique n'est jamais copiée

function profileStatus(message) {
  const target = document.getElementById("profile-status");
  if (target) target.textContent = message;
}

// Remet tous les réglages à leur valeur par défaut. Conservés : le pseudo, les presets d'avatar
// (et le preset actif) et l'identité technique. Le rechargement applique les valeurs par défaut partout.
function resetSettingsToDefaults() {
  if (!window.confirm("Remettre tous les réglages à leur valeur par défaut ? (micro, volumes, raccourcis, disposition, limiteurs, mode éco…)\nTon pseudo et tes presets d'avatar sont conservés. La page sera rechargée et tu quitteras l'appel en cours.")) {
    return;
  }
  const keep = new Set([CLIENT_ID_STORAGE_KEY, NAME_STORAGE_KEY, AVATAR_STORAGE_KEY, AVATAR_ACTIVE_STORAGE_KEY]);
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PROFILE_KEY_PREFIX) && !keep.has(key)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    profileStatus("Impossible de réinitialiser les réglages.");
    return;
  }
  profileStatus("Réglages remis par défaut. Rechargement…");
  setTimeout(() => window.location.reload(), 400);
}

function bindProfileControls() {
  const resetButton = document.getElementById("settings-reset");
  if (resetButton) resetButton.addEventListener("click", resetSettingsToDefaults);
  // Le stockage durable est demandé par profile-sync.js, groupé avec l'autorisation du fichier de sauvegarde (un seul geste).
}

// --- G3 : liens cliquables dans le chat (http/https uniquement, DOM sans innerHTML) ---
function splitChatLinks(text) {
  const parts = [];
  // Session 30 : les emotes Discord collées telles quelles (<:nom:123456789012345678> ou <a:nom:…> animée) sont reconnues.
  const pattern = /<a?:[A-Za-z0-9_]{2,32}:\d{15,22}>|https?:\/\/[^\s<>"']+/gi;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    let raw = match[0];
    const discord = /^<(a?):[A-Za-z0-9_]{2,32}:(\d{15,22})>$/.exec(raw);
    if (discord) {
      if (match.index > cursor) parts.push({ value: text.slice(cursor, match.index) });
      parts.push({ value: raw, href: `https://cdn.discordapp.com/emojis/${discord[2]}.${discord[1] ? "gif" : "webp"}?size=96` });
      cursor = match.index + raw.length;
      continue;
    }
    const trailing = raw.match(/[.,;:!?)\]}]+$/);
    if (trailing) raw = raw.slice(0, raw.length - trailing[0].length);
    let href = "";
    try {
      const url = new URL(raw);
      if (url.protocol === "http:" || url.protocol === "https:") href = url.href;
    } catch (error) {
      href = "";
    }
    if (!href) continue;
    if (match.index > cursor) parts.push({ value: text.slice(cursor, match.index) });
    parts.push({ value: raw, href });
    cursor = match.index + raw.length;
    pattern.lastIndex = cursor;
  }
  if (cursor < text.length) parts.push({ value: text.slice(cursor) });
  return parts;
}

// Session 30 : emotes / GIF. Un lien vers une image d'un hébergeur connu (Discord, Twitch, 7TV, BTTV, FFZ, Tenor, Giphy,
// Klipy) est affiché comme emote dans le chat (pas de liste blanche côté serveur : le texte reste du texte).
const EMOTE_HOSTS = [
  ["cdn.discordapp.com", /^\/emojis\//], ["media.discordapp.net", /^\/emojis\//],
  ["static-cdn.jtvnw.net", /^\/emoticons\//], ["cdn.7tv.app", /^\/emote\//],
  ["cdn.betterttv.net", /^\/emote\//], ["cdn.frankerfacez.com", /^\/(emoticon|emote)\//],
  ["media.tenor.com", /\.(gif|webp|png)$/i], ["media1.tenor.com", /\.(gif|webp|png)$/i],
  ["giphy.com", /\.(gif|webp|png)$/i],
  ["klipy.com", /\.(gif|webp|png)$/i],
];
// V34.6 : emotes nettes. Les hébergeurs servent souvent la plus petite version (Discord ?size=48, 7TV 1x, Twitch 1.0) : on demande une grande.
function upscaleEmoteUrl(href) {
  try {
    const url = new URL(href);
    const host = url.hostname.toLowerCase();
    if ((host === "cdn.discordapp.com" || host === "media.discordapp.net") && /^\/emojis\//.test(url.pathname)) {
      url.searchParams.set("size", "128"); // Discord accepte de 16 à 4096 : 128 reste net même en grand
      url.searchParams.set("quality", "lossless");
      return url.href;
    }
    if (host === "cdn.7tv.app") return url.href.replace(/\/[1-3]x\.(webp|avif|png|gif)$/i, "/4x.$1");
    if (host === "static-cdn.jtvnw.net") return url.href.replace(/\/[12]\.0$/, "/3.0");
    if (host === "cdn.betterttv.net") return url.href.replace(/\/[12]x(\.webp)?$/i, "/3x$1");
    if (host === "cdn.frankerfacez.com") return url.href.replace(/\/[12]$/, "/4");
  } catch (error) { /* adresse inchangée */ }
  return href;
}
function chatEmoteUrl(raw) {
  let url;
  try { url = new URL(String(raw || "")); } catch (error) { return ""; }
  if (url.protocol !== "https:" || url.username || url.password) return "";
  // Page d'une emote 7TV (7tv.app/emotes/<id>) -> son image.
  const page = /^\/emotes\/([0-9A-Za-z]{8,32})$/.exec(url.pathname);
  if ((url.hostname === "7tv.app" || url.hostname === "www.7tv.app") && page) return `https://cdn.7tv.app/emote/${page[1]}/2x.webp`;
  const host = url.hostname.toLowerCase();
  const ok = EMOTE_HOSTS.some(([name, path]) => (host === name || host.endsWith(`.${name}`)) && path.test(url.pathname));
  return ok ? upscaleEmoteUrl(url.href) : "";
}
// « 7tv:ID », « twitch:ID », « discord:ID », « bttv:ID » ou un lien -> adresse d'image.
function chatEmoteFromInput(input) {
  const text = String(input || "").trim();
  const pasted = /^<(a?):[A-Za-z0-9_]{2,32}:(\d{15,22})>$/.exec(text); // emote Discord copiée-collée
  if (pasted) return `https://cdn.discordapp.com/emojis/${pasted[2]}.${pasted[1] ? "gif" : "webp"}?size=96`;
  const tagged = /^(7tv|twitch|discord|bttv):\s*([0-9A-Za-z_-]{1,64})$/i.exec(text);
  if (tagged) {
    const id = tagged[2];
    switch (tagged[1].toLowerCase()) {
      case "7tv": return `https://cdn.7tv.app/emote/${id}/2x.webp`;
      case "twitch": return `https://static-cdn.jtvnw.net/emoticons/v2/${id}/default/dark/2.0`;
      case "discord": return `https://cdn.discordapp.com/emojis/${id}.webp?size=64&animated=true`;
      default: return `https://cdn.betterttv.net/emote/${id}/2x.webp`;
    }
  }
  return chatEmoteUrl(text);
}

function createChatEmoteElement(url, soloSize) {
  const image = document.createElement("img");
  image.className = "chat-emote" + (soloSize ? " chat-emote-solo" : "");
  image.src = upscaleEmoteUrl(url);
  image.alt = "emote";
  image.loading = "lazy";
  image.decoding = "async";
  image.referrerPolicy = "no-referrer";
  image.title = "Clique pour agrandir";
  image.dataset.emoteUrl = url;
  image.addEventListener("error", () => { image.classList.add("chat-emote-broken"); image.alt = "(emote indisponible)"; });
  try { window.dispatchEvent(new CustomEvent("chat:emote-seen", { detail: { url } })); } catch (error) { /* sans importance */ }
  return image;
}

function setChatTextContent(element, text) {
  const parts = splitChatLinks(text);
  if (!parts.some((part) => part.href)) {
    element.textContent = text;
    return;
  }
  const solo = parts.every((part) => (part.href ? Boolean(chatEmoteUrl(part.href)) : !part.value.trim()));
  parts.forEach((part) => {
    const emote = part.href ? chatEmoteUrl(part.href) : "";
    if (emote) {
      element.append(createChatEmoteElement(emote, solo));
    } else if (part.href) {
      const link = document.createElement("a");
      link.className = "chat-link";
      link.href = part.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = part.value;
      element.append(link);
    } else {
      const span = document.createElement("span");
      span.textContent = part.value;
      element.append(span);
    }
  });
}

// --- G4 : partages nommés au nom du participant ---
// Pastille ajoutée à côté de certains pseudos (clin d'œil) ; jamais envoyée aux autres.
const NAME_BADGES = { hynomy: "tu est sénile" };
const NAME_BADGE_PATTERN = /\s*\((?:tu est sénile)\)\s*$/;

function displayName(rawName) {
  const name = typeof rawName === "string" ? rawName : "";
  const badge = NAME_BADGES[name.trim().toLowerCase()];
  return badge ? `${name} (${badge})` : name;
}

function getParticipantBaseName(peerId) {
  const row = participantRows.get(peerId);
  const nameElement = row && row.querySelector ? row.querySelector(".participant-name") : null;
  const raw = nameElement && nameElement.textContent ? nameElement.textContent : "";
  return raw.replace(NAME_BADGE_PATTERN, "").replace(/\s*\(Toi\)\s*$/, "").trim() || "Participant";
}

// Session 14 : noms de partages personnalisés (renommage local, par partage).
const shareCustomNames = new Map();

function shareNameKey(peerId, slot) {
  return `${peerId}:${slot}`;
}

function formatShareLabel(peerId, slot) {
  const custom = shareCustomNames.get(shareNameKey(peerId, slot));
  if (custom) return custom;
  return `${getParticipantBaseName(peerId)} ${slot + 1}`;
}

function startShareRename(label, key, defaultText) {
  if (!label || label.querySelector("input")) return;
  const current = label.textContent;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "share-label-input";
  input.maxLength = 30;
  input.value = current;
  input.setAttribute("aria-label", "Nom du partage");
  let done = false;
  const finish = (commit) => {
    if (done) return;
    done = true;
    const value = commit ? input.value.trim().slice(0, 30) : "";
    if (commit) {
      if (value && value !== defaultText) shareCustomNames.set(key, value);
      else shareCustomNames.delete(key);
    }
    label.textContent = commit ? (shareCustomNames.get(key) || defaultText) : current;
    refreshHiddenSharesTray();
  };
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") finish(true);
    else if (event.key === "Escape") finish(false);
  });
  input.addEventListener("pointerdown", (event) => event.stopPropagation());
  input.addEventListener("dblclick", (event) => event.stopPropagation());
  input.addEventListener("blur", () => finish(true));
  label.textContent = "";
  label.append(input);
  input.focus();
  input.select();
}

// Le nom du partage est cliquable (au survol) pour le renommer : plus de bouton crayon.
function makeShareLabelRenamable(label, getKey, getDefault) {
  label.classList.add("renamable");
  label.title = "Cliquer pour renommer ce partage (visible seulement chez toi)";
  label.addEventListener("click", (event) => {
    if (label.querySelector("input")) return;
    event.stopPropagation();
    startShareRename(label, getKey(), getDefault());
  });
  return label;
}

function refreshShareLabels(peerId) {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll(".share-label[data-peer-id]").forEach((label) => {
    if (label.dataset.peerId !== peerId) return;
    label.textContent = formatShareLabel(peerId, Number(label.dataset.shareSlot) || 0);
  });
}

// --- I3 : avatars par défaut déterministes (initiale + teinte dérivées du pseudo) ---

function hashString(value) {
  let hash = 0;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

// Session 19 : les emojis restent autorisés pour les profils (avatar par défaut = animal + teinte dérivés du pseudo).
const DEFAULT_AVATAR_EMOJIS = ["🦊", "🐼", "🐯", "🐸", "🐙", "🦉", "🐧", "🦄", "🐳", "🦁", "🐨", "🐰", "🦋", "🐢", "🦖", "🐝"];

// V35.47 : numéro d'anonyme de 0 à 99. Un pseudo saisi reste limité à 20 caractères.
const ANONYMOUS_NAME = /^Anonyme \d{1,2}$/;
const clipPeerName = (name) => (ANONYMOUS_NAME.test(name) ? name : name.slice(0, 20));
function randomAnonymousName() {
  return "Anonyme " + Math.floor(Math.random() * 100);
}

// V35.46 : les anonymes ont bien plus d'emotes, deux teintes, et 1 chance sur 20 d'être « dorés » ou « arc-en-ciel ».
// Tout se déduit du nom tiré au hasard : chacun dans la salle voit donc la même chose, sans rien envoyer de plus.
const ANONYMOUS_DEFAULT_AVATAR_EMOJIS = "🦊 🐼 🐯 🐸 🐙 🦉 🐧 🦄 🐳 🦁 🐨 🐰 🦋 🐢 🦖 🐝 🐶 🐱 🐭 🐹 🐻 🐮 🐷 🐵 🐔 🦆 🦅 🦇 🐺 🐗 🐴 🐞 🐌 🐍 🦎 🐊 🐅 🐆 🦓 🦍 🐘 🦏 🐪 🦒 🦘 🐐 🦌 🐩 🦚 🦜 🦢 🦩 🦝 🦨 🦡 🦫 🦦 🦥 🐿️ 🦔 🐉 🦕 🐬 🐟 🐠 🐡 🦈 🐋 🦭 🦑 🦐 🦞 🦀 👻 👽 👾 🤖 🎃 💀 🤡 👹 👺 🧙 🧛 🧜 🧚 🧞 🧟 🥷 🦸 🦹 🤠 🥸 😎 🤓 🫠 🤯 🥶 🥵 🍕 🌮 🍩 🍪 🥐 🥑 🍍 🍉 🍓 🥝 🌶️ 🍄 🌵 🌻 🍀 🔥 ⚡ 🌈 ⭐ 🌙 🪐 ☄️ ❄️ 🌊 🎲 🎸 🎮 🚀 🛸 💎 👑 🔮 🧊 🪩".split(" ");

function getDefaultAvatar(seed) {
  const hash = hashString(seed);
  if (ANONYMOUS_NAME.test(seed)) {
    const mix = (n) => (Math.imul(hash ^ (n * 0x9e3779b1), 0x85ebca6b) >>> 7);
    const hue = mix(2) % 360;
    const rare = mix(4) % 20;
    return {
      emoji: ANONYMOUS_DEFAULT_AVATAR_EMOJIS[mix(1) % ANONYMOUS_DEFAULT_AVATAR_EMOJIS.length],
      hue,
      hue2: (hue + 40 + (mix(3) % 280)) % 360,
      style: rare === 0 ? "rainbow" : rare === 1 ? "gold" : "duo",
    };
  }
  return {
    emoji: DEFAULT_AVATAR_EMOJIS[hash % DEFAULT_AVATAR_EMOJIS.length],
    hue: (hash >>> 4) % 360,
  };
}

function applyDefaultAvatar(element, seed) {
  const avatar = getDefaultAvatar(seed);
  element.textContent = avatar.emoji;
  element.dataset.defaultAvatar = "true";
  element.setAttribute("aria-label", "Avatar par défaut");
  element.style.setProperty("--default-avatar-hue", String(avatar.hue));
  element.style.setProperty("--default-avatar-hue2", String(avatar.hue2 ?? avatar.hue));
  if (avatar.style) element.dataset.avatarStyle = avatar.style;
  else delete element.dataset.avatarStyle;
}

// --- H1 / H2 : double-clic pour agrandir, molette pour zoomer ---
const shareTileZoom = new WeakMap();
const shareTilePreMaximize = new WeakMap();
let maximizedShareTile = null;

function getShareTileVideo(tile) {
  return tile && typeof tile.querySelector === "function" ? tile.querySelector("video") : null;
}

function clampSharePan(state, rect) {
  const minX = Math.min(0, rect.width * (1 - state.scale));
  const maxX = Math.max(0, rect.width * (1 - state.scale));
  const minY = Math.min(0, rect.height * (1 - state.scale));
  const maxY = Math.max(0, rect.height * (1 - state.scale));
  state.x = Math.min(maxX, Math.max(minX, state.x));
  state.y = Math.min(maxY, Math.max(minY, state.y));
}

function applyShareTileZoom(tile, state) {
  const video = getShareTileVideo(tile);
  if (!video) return;
  const zoomed = Math.abs(state.scale - 1) > 0.001;
  const transform = zoomed
    ? `translate(${state.x.toFixed(1)}px, ${state.y.toFixed(1)}px) scale(${state.scale.toFixed(3)})`
    : "";
  video.style.transformOrigin = "0 0";
  video.style.transform = transform;
  syncChromaCanvasTransform(tile);
  tile.classList.toggle("share-zoomed", zoomed);
  tile.dataset.shareZoom = state.scale.toFixed(2);
}

function resetShareTileZoom(tile) {
  const state = { scale: 1, x: 0, y: 0 };
  shareTileZoom.set(tile, state);
  applyShareTileZoom(tile, state);
}

function isShareTileZoomed(tile) {
  const state = shareTileZoom.get(tile);
  return Boolean(state) && Math.abs(state.scale - 1) > 0.001;
}

function handleShareTileWheel(tile, event) {
  if (isShareInteractiveTarget(event.target)) return;
  if (!getShareTileVideo(tile) || typeof tile.getBoundingClientRect !== "function") return;
  const rect = tile.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  event.preventDefault();
  const state = shareTileZoom.get(tile) || { scale: 1, x: 0, y: 0 };
  const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
  let scale = Math.min(SHARE_ZOOM_MAX, Math.max(SHARE_ZOOM_MIN, state.scale * factor));
  if (Math.abs(scale - 1) < 0.04) scale = 1;
  const pointerX = (event.clientX || 0) - rect.left;
  const pointerY = (event.clientY || 0) - rect.top;
  const ratio = scale / state.scale;
  const next = {
    scale,
    x: pointerX - (pointerX - state.x) * ratio,
    y: pointerY - (pointerY - state.y) * ratio,
  };
  if (scale === 1) {
    next.x = 0;
    next.y = 0;
  }
  clampSharePan(next, rect);
  shareTileZoom.set(tile, next);
  applyShareTileZoom(tile, next);
}

function startSharePan(tile, event) {
  const state = shareTileZoom.get(tile);
  if (!state || typeof tile.getBoundingClientRect !== "function") return;
  event.preventDefault();
  const rect = tile.getBoundingClientRect();
  const startX = event.clientX;
  const startY = event.clientY;
  const origin = { x: state.x, y: state.y };
  tile.classList.add("panning");
  const onMove = (moveEvent) => {
    if (moveEvent.buttons === 0) {
      onEnd();
      return;
    }
    state.x = origin.x + moveEvent.clientX - startX;
    state.y = origin.y + moveEvent.clientY - startY;
    clampSharePan(state, rect);
    applyShareTileZoom(tile, state);
  };
  const onEnd = () => {
    tile.classList.remove("panning");
    ;(tile.ownerDocument || document).removeEventListener("pointermove", onMove);
    ;(tile.ownerDocument || document).removeEventListener("pointerup", onEnd);
    ;(tile.ownerDocument || document).removeEventListener("pointercancel", onEnd);
  };
  ;(tile.ownerDocument || document).addEventListener("pointermove", onMove);
  ;(tile.ownerDocument || document).addEventListener("pointerup", onEnd);
  ;(tile.ownerDocument || document).addEventListener("pointercancel", onEnd);
}

const SHARE_MAXIMIZED_MESSAGE = "Plein écran : double-clic ou Échap pour quitter (déplacement et redimensionnement bloqués).";

function restoreShareTile(tile) {
  const previous = shareTilePreMaximize.get(tile);
  if (!previous) return false;
  shareTilePreMaximize.delete(tile);
  tile.classList.remove("share-maximized");
  if (tile.dataset.shareKey) shareLayouts.set(tile.dataset.shareKey, previous);
  applyShareLayout(tile, previous);
  if (maximizedShareTile === tile) maximizedShareTile = null;
  updateShareStageState();
  // Le message de plein écran disparaît avec lui (sans effacer un autre message arrivé entre-temps).
  if (mediaStatusText.textContent === SHARE_MAXIMIZED_MESSAGE) setMediaStatus("");
  return true;
}

function toggleShareFullscreen(tile) {
  if (document.fullscreenElement && typeof document.exitFullscreen === "function") {
    document.exitFullscreen().catch(() => {});
    return false;
  }
  if (tile && typeof tile.requestFullscreen === "function") {
    const result = tile.requestFullscreen();
    if (result && typeof result.catch === "function") {
      result.catch(() => setMediaStatus("Le navigateur a refusé le plein écran pour ce partage."));
    }
    return true;
  }
  setMediaStatus("Le plein écran n'est pas disponible dans ce navigateur.");
  return false;
}

// T11 : en plein écran, les options de survol (voir style.css, .mouse-active) ne s'affichent que
// si la souris a bougé dans les 2 dernières secondes.
const FULLSCREEN_MOUSE_IDLE_MS = 2000;
let fullscreenMouseTile = null;
let fullscreenMouseTimer = null;

function markFullscreenMouseActive() {
  const tile = fullscreenMouseTile;
  if (!tile || !tile.classList) return;
  tile.classList.add("mouse-active");
  clearTimeout(fullscreenMouseTimer);
  fullscreenMouseTimer = setTimeout(() => {
    if (tile.classList) tile.classList.remove("mouse-active");
  }, FULLSCREEN_MOUSE_IDLE_MS);
}

function handleFullscreenChangeForMouse() {
  if (fullscreenMouseTile) {
    clearTimeout(fullscreenMouseTimer);
    if (fullscreenMouseTile.classList) fullscreenMouseTile.classList.remove("mouse-active");
    if (typeof fullscreenMouseTile.removeEventListener === "function") {
      fullscreenMouseTile.removeEventListener("mousemove", markFullscreenMouseActive);
    }
    fullscreenMouseTile = null;
  }
  const element = document.fullscreenElement;
  if (element && element.classList && typeof element.addEventListener === "function") {
    fullscreenMouseTile = element;
    element.addEventListener("mousemove", markFullscreenMouseActive);
    // Les options restent masquées tant que la souris n'a pas bougé.
    element.classList.remove("mouse-active");
  }
}

if (typeof document.addEventListener === "function") {
  document.addEventListener("fullscreenchange", handleFullscreenChangeForMouse);
}

function createShareFullscreenButton(tile) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "share-fullscreen-btn";
  button.setAttribute("aria-label", "Plein écran");
  button.title = "Afficher ce partage en plein écran (Échap pour quitter)";
  // T7 : icône (quatre coins) au lieu du mot « Plein écran ».
  if (typeof document.createElementNS === "function") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5");
    svg.append(path);
    button.append(svg);
  } else {
    button.textContent = "⛶";
  }
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    toggleShareFullscreen(tile);
  });
  return button;
}

function toggleShareTileMaximized(tile) {
  const key = tile.dataset.shareKey;
  if (!key) return false;
  if (restoreShareTile(tile)) return false;
  if (maximizedShareTile && maximizedShareTile !== tile) restoreShareTile(maximizedShareTile);
  saveShareTileLayout(tile);
  const previous = shareLayouts.get(key) || { x: 0.06, y: 0.06, w: 0.44, h: 0.44, manual: false };
  shareTilePreMaximize.set(tile, { ...previous });
  const full = { x: 0, y: 0, w: 1, h: 1, manual: true };
  shareLayouts.set(key, full);
  applyShareLayout(tile, full);
  bringShareTileToFront(tile);
  tile.classList.add("share-maximized");
  maximizedShareTile = tile;
  updateShareStageState();
  setMediaStatus(SHARE_MAXIMIZED_MESSAGE);
  return true;
}

function handleShareTileDoubleClick(tile, event) {
  if (isShareInteractiveTarget(event.target)) return;
  if (isShareTileZoomed(tile)) {
    resetShareTileZoom(tile);
    return;
  }
  toggleShareTileMaximized(tile);
}

// --- I1 : rail redimensionnable ---
function setRailWidth(width, persist = false) {
  applyLayoutPreferences({ ...layoutPreferences, railWidth: width });
  if (persist) saveLayoutPreferences();
}

function bindRailResizer() {
  if (!railResizer) return;
  railResizer.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || layoutPreferences.railCollapsed) return;
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = layoutPreferences.railWidth;
    railResizer.classList.add("dragging");
    const onMove = (moveEvent) => {
      if (moveEvent.buttons === 0) {
        onEnd();
        return;
      }
      setRailWidth(startWidth + moveEvent.clientX - startX);
    };
    const onEnd = () => {
      railResizer.classList.remove("dragging");
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
      saveLayoutPreferences();
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);
  });
  railResizer.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    setRailWidth(layoutPreferences.railWidth + (event.key === "ArrowRight" ? 16 : -16), true);
  });
  railResizer.addEventListener("dblclick", () => setRailWidth(DEFAULT_LAYOUT.railWidth, true));
}

function setAvatarPanelHeight(height, persist = false) {
  applyLayoutPreferences({ ...layoutPreferences, avatarPanelHeight: height });
  if (persist) saveLayoutPreferences();
}

function bindAvatarPanelResizer() {
  const resizer = document.getElementById("avatar-resizer");
  const panel = document.querySelector(".avatar-panel");
  if (!resizer || !panel) return;
  resizer.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = panel.getBoundingClientRect().height;
    resizer.classList.add("dragging");
    if (typeof resizer.setPointerCapture === "function") {
      try { resizer.setPointerCapture(event.pointerId); } catch (error) { /* capture indisponible */ }
    }
    const onMove = (moveEvent) => {
      if (moveEvent.buttons === 0) {
        onEnd();
        return;
      }
      // Tirer vers le haut agrandit la barre d'avatars.
      setAvatarPanelHeight(startHeight - (moveEvent.clientY - startY));
    };
    const onEnd = () => {
      resizer.classList.remove("dragging");
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onEnd);
      document.removeEventListener("pointercancel", onEnd);
      saveLayoutPreferences();
    };
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onEnd);
    document.addEventListener("pointercancel", onEnd);
  });
  resizer.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const current = layoutPreferences.avatarPanelHeight || panel.getBoundingClientRect().height;
    setAvatarPanelHeight(current + (event.key === "ArrowUp" ? 16 : -16), true);
  });
  resizer.addEventListener("dblclick", () => setAvatarPanelHeight(null, true));
  window.addEventListener("resize", () => {
    if (layoutPreferences.avatarPanelHeight !== null) setAvatarPanelHeight(layoutPreferences.avatarPanelHeight);
  });
}

// --- PF-1 / PF-2 : presets de performance (leviers réels : capture, débit, animations) ---
// Aucun curseur RAM/GPU : le navigateur ne permet pas de les plafonner.
const PERFORMANCE_PRESETS = {
  eco: { label: "Économe", resolution: "540", frameRate: "15", bitrate: 600000, eco: true, maxShares: 1 },
  balanced: { label: "Équilibré", resolution: "720", frameRate: "24", bitrate: 1500000, eco: false, maxShares: 2 },
  quality: { label: "Qualité", resolution: "1080", frameRate: "30", bitrate: 4000000, eco: false, maxShares: 2 },
};
let performancePresetName = "custom";
let performanceBitrateCap = 0;

// Nombre de partages que CE preset autorise (PF-2) ; les emplacements techniques restent MAX_SCREEN_SHARES.
function currentShareLimit() {
  const preset = PERFORMANCE_PRESETS[performancePresetName];
  return Math.min(MAX_SCREEN_SHARES, preset && preset.maxShares ? preset.maxShares : MAX_SCREEN_SHARES);
}

function applyPerformancePreset(name, { persist = true, touchEco = true } = {}) {
  const preset = PERFORMANCE_PRESETS[name];
  performancePresetName = preset ? name : "custom";
  performanceBitrateCap = preset ? preset.bitrate : 0;
  performancePresetInput.value = performancePresetName;
  if (preset) {
    screenResolutionInput.value = preset.resolution;
    screenFrameRateInput.value = preset.frameRate;
    if (touchEco) setEcoMode(preset.eco, persist);
    applyScreenShareSettings().catch(() => {});
  }
  reapplyPendingShareQualities();
  if (typeof refreshScreenShareStatus === "function") refreshScreenShareStatus();
  if (!persist) return;
  try {
    localStorage.setItem(PERFORMANCE_PRESET_STORAGE_KEY, performancePresetName);
  } catch (error) {
    console.error("Impossible d'enregistrer le preset de performance:", error);
  }
}

function loadPerformancePreset() {
  // Plus de sélecteur dans l'interface : un ancien preset mémorisé ne doit pas plafonner le débit en silence.
  try {
    localStorage.removeItem(PERFORMANCE_PRESET_STORAGE_KEY);
  } catch (error) {
    console.error("Impossible d'effacer le preset de performance:", error);
  }
  applyPerformancePreset("custom", { persist: false, touchEco: false });
}

function markPerformancePresetCustom() {
  if (performancePresetName !== "custom") applyPerformancePreset("custom");
}

// --- Mode éco : plancher d'envoi et de réception ---
// (Les anciens limiteurs réseau et CPU ont été supprimés : ils ne servaient à rien.)
// Le mode éco impose 140p / 1 image/s / 200 kb/s par flux à l'envoi, et demande la même chose
// aux autres pour tous les partages reçus. En le coupant, les choix de l'utilisateur sont rétablis.
const ECO_QUALITY_RUNGS = ["1080", "720", "540", "360", "240", "140"]; // du meilleur au plus économe
const ECO_TICK_MS = 2000;
let ecoTimer = null;
let ecoShareDirty = false; // des plafonds éco sont posés sur des senders
let ecoCameraTouched = false;
const ecoReceiveChoice = new Map(); // « pair:slot » → choix de l'utilisateur (qualité, fps)
const ecoReceiveApplied = new Map(); // « pair:slot » → dernière valeur imposée par le mode éco

function ecoQualityMin(a, b) {
  const ia = ECO_QUALITY_RUNGS.indexOf(String(a));
  const ib = ECO_QUALITY_RUNGS.indexOf(String(b));
  if (ia < 0 && ib < 0) return "auto";
  if (ia < 0) return ECO_QUALITY_RUNGS[ib];
  if (ib < 0) return ECO_QUALITY_RUNGS[ia];
  return ECO_QUALITY_RUNGS[Math.max(ia, ib)];
}

function ecoFpsMin(a, b) {
  const na = Number(a);
  const nb = Number(b);
  const va = Number.isFinite(na) && na > 0;
  const vb = Number.isFinite(nb) && nb > 0;
  if (!va && !vb) return "auto";
  if (!va) return String(nb);
  if (!vb) return String(na);
  return String(Math.min(na, nb));
}

// Plafonds d'émission du mode éco, ou null.
function ecoSendLimits() {
  if (!ecoProfile) return null;
  return { maxBitrate: 200_000, maxHeight: Number(ECO_TIER), maxFps: ECO_FPS };
}

// Mêmes plafonds sur la caméra (les partages passent par applyShareQualityForViewer).
async function applyEcoToCamera() {
  const limits = ecoSendLimits();
  if (!limits && !ecoCameraTouched) return;
  for (const sender of videoSenders.values()) {
    if (!sender || typeof sender.getParameters !== "function" || !sender.track) continue;
    let parameters;
    try {
      parameters = sender.getParameters();
    } catch (error) {
      continue;
    }
    if (!parameters || !Array.isArray(parameters.encodings) || parameters.encodings.length === 0) continue;
    const settings = typeof sender.track.getSettings === "function" ? sender.track.getSettings() : {};
    const sourceHeight = Number(settings.height) || 0;
    parameters.encodings.forEach((encoding) => {
      if (limits) {
        if (limits.maxBitrate) encoding.maxBitrate = limits.maxBitrate;
        if (limits.maxFps) encoding.maxFramerate = limits.maxFps;
        if (limits.maxHeight && sourceHeight > limits.maxHeight) {
          encoding.scaleResolutionDownBy = Math.min(8, sourceHeight / limits.maxHeight);
        }
      } else {
        delete encoding.maxBitrate;
        delete encoding.maxFramerate;
        encoding.scaleResolutionDownBy = 1;
      }
    });
    try {
      await sender.setParameters(parameters);
    } catch (error) {
      console.warn("Mode éco : impossible de régler la caméra:", error);
    }
  }
  ecoCameraTouched = Boolean(limits);
}

function applyEcoSendLimits() {
  // Passage en « sale » le temps de repasser sur TOUS les senders : indispensable aussi
  // quand on retire les plafonds, sinon les partages sans réglage individuel resteraient bridés.
  const active = Boolean(ecoSendLimits());
  ecoShareDirty = ecoShareDirty || active;
  reapplyPendingShareQualities();
  ecoShareDirty = active;
  return applyEcoToCamera();
}

// Applique le plancher à chaque partage reçu, sans écraser le choix de l'utilisateur :
// son choix est mémorisé et rétabli dès que le mode éco est coupé.
function ecoEnforceReceive() {
  const ceiling = ecoProfile ? { quality: ECO_TIER, fps: String(ECO_FPS) } : { quality: "auto", fps: "auto" };
  const children = videoGrid && videoGrid.children ? Array.from(videoGrid.children) : [];
  const seen = new Set();
  children.forEach((tile) => {
    if (!tile || typeof tile.querySelector !== "function") return;
    const label = tile.querySelector(".share-label");
    const peerId = label && label.dataset ? label.dataset.peerId : "";
    const slot = label && label.dataset ? Number(label.dataset.shareSlot) : NaN;
    if (!peerId || !Number.isInteger(slot) || slot < 0) return;
    const key = `${peerId}:${slot}`;
    seen.add(key);
    const currentQuality = remoteShareQualities.get(key) || receivedShareQualityDefault;
    const currentFps = remoteShareFps.get(key) || receivedShareFpsDefault;
    const applied = ecoReceiveApplied.get(key);
    const choice = ecoReceiveChoice.get(key);
    // Si la valeur en place n'est pas celle que nous avions imposée, c'est l'utilisateur qui l'a changée.
    const userQuality = applied && choice && currentQuality === applied.quality ? choice.quality : currentQuality;
    const userFps = applied && choice && currentFps === applied.fps ? choice.fps : currentFps;
    const targetQuality = ecoQualityMin(userQuality, ceiling.quality);
    const targetFps = ecoFpsMin(userFps, ceiling.fps);
    if (targetQuality !== currentQuality) {
      requestRemoteShareQuality(peerId, slot, targetQuality);
      const select = tile.querySelector(".share-quality-select");
      if (select) select.value = targetQuality;
    }
    if (targetFps !== currentFps) {
      requestRemoteShareFps(peerId, slot, targetFps);
      const select = tile.querySelector(".share-fps-select");
      if (select) select.value = targetFps;
    }
    if (targetQuality === userQuality && targetFps === userFps) {
      ecoReceiveApplied.delete(key);
      ecoReceiveChoice.delete(key);
    } else {
      ecoReceiveApplied.set(key, { quality: targetQuality, fps: targetFps });
      ecoReceiveChoice.set(key, { quality: userQuality, fps: userFps });
    }
  });
  Array.from(ecoReceiveApplied.keys()).forEach((key) => {
    if (!seen.has(key)) {
      ecoReceiveApplied.delete(key);
      ecoReceiveChoice.delete(key);
    }
  });
}

// Tant que le mode éco est actif, on repasse régulièrement sur les partages reçus (nouveaux partages inclus).
function startEcoLoop() {
  if (ecoTimer || !ecoProfile) return;
  ecoTimer = setInterval(() => ecoEnforceReceive(), ECO_TICK_MS);
}

function stopEcoLoop() {
  if (ecoTimer) clearInterval(ecoTimer);
  ecoTimer = null;
}

function ecoReset() {
  stopEcoLoop();
  ecoReceiveApplied.clear();
  ecoReceiveChoice.clear();
  ecoShareDirty = false;
  ecoCameraTouched = false;
}

// --- Qualité du « retour » : ce que JE vois de mon propre partage (n'affecte pas l'envoi) ---
// L'aperçu lit un clone de la piste vidéo auquel on applique ses propres contraintes.
const RETURN_SHARE_STORAGE_KEY = "webrtc-call-return-share-v1";
let returnShareQuality = "auto";
let returnShareFps = "auto";

function applyReturnPreview(source) {
  if (!source || !source.tile || typeof source.tile.querySelector !== "function") return;
  const video = source.tile.querySelector("video");
  if (!video) return;
  if (source.returnTrack) {
    try { source.returnTrack.stop(); } catch (error) { /* ignoré */ }
    source.returnTrack = null;
  }
  if ((returnShareQuality === "auto" && returnShareFps === "auto") || !source.track || typeof source.track.clone !== "function") {
    video.srcObject = source.stream;
    return;
  }
  const clone = source.track.clone();
  const constraints = {};
  const height = Number(returnShareQuality);
  if (Number.isFinite(height) && height > 0) {
    constraints.height = { max: height };
    constraints.width = { max: Math.round((height * 16) / 9) };
  }
  const fps = Number(returnShareFps);
  if (Number.isFinite(fps) && fps > 0) constraints.frameRate = { max: fps };
  if (typeof clone.applyConstraints === "function") {
    Promise.resolve(clone.applyConstraints(constraints)).catch((error) => console.warn("Retour : contraintes refusées:", error));
  }
  source.returnTrack = clone;
  video.srcObject = new MediaStream([clone]);
}

function applyReturnPreviewToAll() {
  shareSources.forEach((source) => applyReturnPreview(source));
}

function saveReturnShareSettings() {
  try {
    localStorage.setItem(RETURN_SHARE_STORAGE_KEY, JSON.stringify({ quality: returnShareQuality, fps: returnShareFps }));
  } catch (error) {
    console.error("Impossible d'enregistrer la qualité du retour:", error);
  }
}

function loadReturnShareSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(RETURN_SHARE_STORAGE_KEY) || "{}");
    returnShareQuality = ["auto", "720", "540", "360", "240", "140"].includes(String(saved.quality)) ? String(saved.quality) : "auto";
    returnShareFps = ["auto", "1", "6", "10", "15", "24", "30"].includes(String(saved.fps)) ? String(saved.fps) : "auto";
  } catch (error) {
    returnShareQuality = "auto";
    returnShareFps = "auto";
  }
  syncReturnShareControls();
  const qualityInput = document.getElementById("return-share-quality");
  const fpsInput = document.getElementById("return-share-fps");
  if (qualityInput) {
    qualityInput.addEventListener("change", () => setReturnShareSettings(qualityInput.value, returnShareFps));
  }
  if (fpsInput) {
    fpsInput.addEventListener("change", () => setReturnShareSettings(returnShareQuality, fpsInput.value));
  }
}

// Qualité du retour : réglable dans « Qualité de mon partage » et au survol de la tuile de mon partage.
function syncReturnShareControls() {
  document.querySelectorAll("#return-share-quality, .share-return-quality").forEach((el) => { el.value = returnShareQuality; });
  document.querySelectorAll("#return-share-fps, .share-return-fps").forEach((el) => { el.value = returnShareFps; });
}

function setReturnShareSettings(quality, fps) {
  returnShareQuality = quality;
  returnShareFps = fps;
  syncReturnShareControls();
  saveReturnShareSettings();
  applyReturnPreviewToAll();
}

function createReturnShareControls() {
  const wrap = document.createElement("div");
  wrap.className = "share-return-controls";
  const make = (cls, label, options, current, onChange) => {
    const control = document.createElement("label");
    control.className = "share-quality-control";
    control.title = label;
    const select = document.createElement("select");
    select.className = cls;
    select.setAttribute("aria-label", label);
    options.forEach(([value, text]) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.appendChild(option);
    });
    select.value = current;
    select.addEventListener("change", () => onChange(select.value));
    control.appendChild(select);
    return control;
  };
  wrap.append(
    make("share-return-quality", "Qualité de mon retour (aperçu seulement)", [
      ["auto", "Auto"], ["720", "720p"], ["540", "540p"],
      ["360", "360p"], ["240", "240p"], ["140", "140p"],
    ], returnShareQuality, (value) => setReturnShareSettings(value, returnShareFps)),
    make("share-return-fps", "Fluidité de mon retour (aperçu seulement)", [
      ["auto", "Auto"], ["1", "1 FPS"], ["6", "6 FPS"], ["10", "10 FPS"],
      ["15", "15 FPS"], ["24", "24 FPS"], ["30", "30 FPS"],
    ], returnShareFps, (value) => setReturnShareSettings(returnShareQuality, value)),
  );
  return wrap;
}

// --- Paramètre de salle : afficher / masquer toute la scène des partages ---
const SHARES_VISIBLE_STORAGE_KEY = "webrtc-call-shares-visible-v1";

function setSharesVisible(visible, persist = true) {
  if (showSharesInput) showSharesInput.checked = visible;
  callScreen.classList.toggle("shares-hidden", !visible);
  if (!persist) return;
  try {
    localStorage.setItem(SHARES_VISIBLE_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer l'affichage des partages:", error);
  }
}

function loadSharesVisiblePreference() {
  let visible = true;
  try {
    if (localStorage.getItem(SHARES_VISIBLE_STORAGE_KEY) === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire l'affichage des partages:", error);
  }
  setSharesVisible(visible, false);
}

// --- H4 / I2 : partage masqué = tuile totalement invisible + pastille de rappel ---
let ownShareVisible = true;

function isShareTileUserHidden(tile) {
  return Boolean(tile && tile.classList && tile.classList.contains("share-user-hidden"));
}

function refreshHiddenSharesTray() {
  if (!hiddenSharesTray) return;
  const chips = [];
  [videoGrid, localShares].forEach((container) => {
    if (!container || !container.children) return;
    Array.from(container.children).forEach((tile) => {
      if (!isShareTileUserHidden(tile)) return;
      const labelNode = typeof tile.querySelector === "function" ? tile.querySelector(".share-label") : null;
      const name = labelNode && labelNode.textContent ? labelNode.textContent : "partage";
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "hidden-share-chip";
      chip.textContent = `Afficher ${name}`;
      chip.title = `Réafficher ${name} dans la scène`;
      chip.addEventListener("click", () => setShareTileHidden(tile, false));
      chips.push(chip);
    });
  });
  hiddenSharesTray.replaceChildren(...chips);
  hiddenSharesTray.classList.toggle("hidden", chips.length === 0);
}

function setShareTileHidden(tile, hidden) {
  if (!tile || !tile.classList) return false;
  const wasHidden = tile.classList.contains("share-user-hidden");
  tile.classList.toggle("share-user-hidden", hidden);
  if (hidden && tile.classList.contains("share-maximized") && typeof restoreShareTile === "function") {
    restoreShareTile(tile);
  }
  if (!hidden && wasHidden) {
    // Réaffichage : même taille et même place qu'avant le masquage, et au premier plan.
    const key = tile.dataset && tile.dataset.shareKey;
    const remembered = key ? shareLayouts.get(key) : null;
    if (remembered) applyShareLayout(tile, remembered);
    bringShareTileToFront(tile);
  }
  reflowAutoShareTiles();
  updateShareStageState();
  return true;
}

function setOwnShareVisible(visible, persist = true) {
  ownShareVisible = visible;
  ownShareInput.checked = visible;
  if (localShares && localShares.children) {
    Array.from(localShares.children).forEach((tile) => setShareTileHidden(tile, !visible));
  }
  if (!persist) return;
  try {
    localStorage.setItem(OWN_SHARE_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer l'affichage de son partage:", error);
  }
}

function loadOwnSharePreference() {
  let visible = true;
  try {
    if (localStorage.getItem(OWN_SHARE_STORAGE_KEY) === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire l'affichage de son partage:", error);
  }
  setOwnShareVisible(visible, false);
}

// --- Couleur de profil (bordures de partage, poignées, contour OBS) ---
const PROFILE_COLOR_STORAGE_KEY = "webrtc-call-profile-color-v1";
const SHARE_BORDERS_STORAGE_KEY = "webrtc-call-share-borders-v1";
let profileColor = "#4da3ff";
const peerColors = new Map();

function isHexColor(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let sat = 0;
  if (d) {
    sat = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, sat * 100, l * 100];
}

function hslToHex(h, sat, l) {
  const s = Math.min(100, Math.max(0, sat)) / 100;
  const light = Math.min(100, Math.max(0, l)) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(light, 1 - light);
  const f = (n) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, "0");
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

// Session 28 : les couleurs créées AUTOMATIQUEMENT (première couleur de profil, couleur de repli d'un participant inconnu)
// s'éloignent des couleurs déjà utilisées dans la salle. Seule la teinte compte (les gris sont ignorés).
const MIN_HUE_GAP = 30;
function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}
function colorHue(hex) {
  const [h, sat] = hexToHsl(hex);
  return sat < 15 ? null : h;
}
// Teinte la plus éloignée de toutes celles déjà prises. AUCUN hasard : le résultat est fixé par `seed` (0 par défaut).
// Sert uniquement de repli provisoire pour un participant dont la vraie couleur (attribuée par le serveur) n'est pas encore connue.
function pickDistinctColor(usedColors, seed) {
  const fixed = Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 0;
  const hues = (usedColors || []).filter(isHexColor).map(colorHue).filter((h) => h !== null);
  if (!hues.length) return hslToHex(fixed % 360, 70, 62);
  const scored = [];
  for (let h = 0; h < 360; h += 2) scored.push([h, Math.min(...hues.map((x) => hueDistance(h, x)))]);
  const best = Math.max(...scored.map((c) => c[1]));
  const top = scored.filter((c) => c[1] >= best - 3);
  return hslToHex(top[fixed % top.length][0], 70, 62);
}
function colorsInUse(exceptPeerId) {
  const list = isHexColor(profileColor) ? [profileColor] : [];
  peerColors.forEach((color, id) => { if (id !== exceptPeerId && isHexColor(color)) list.push(color); });
  return list;
}

// Version désaturée pour les poignées : visible sans être criarde sur le partage.
function softenColor(hex) {
  const [h, sat, l] = hexToHsl(hex);
  return hslToHex(h, sat * 0.5, Math.min(75, Math.max(45, l)));
}

function applyShareColor(tile, color) {
  if (!tile || !tile.style) return;
  if (isHexColor(color)) {
    tile.style.setProperty("--share-color", color);
    tile.style.setProperty("--share-color-soft", softenColor(color));
  } else {
    tile.style.removeProperty("--share-color");
    tile.style.removeProperty("--share-color-soft");
  }
}

// Session 26 : un participant dont la couleur n'est pas (encore) connue avait des contours GRIS (bordure de partage,
// contour de parole). On lui attribue une couleur stable dérivée de son identifiant ; sa vraie couleur la remplace
// dès qu'elle arrive.
const fallbackPeerColors = new Map();
function fallbackPeerColor(peerId) {
  if (fallbackPeerColors.has(peerId)) return fallbackPeerColors.get(peerId);
  let hash = 0;
  const text = String(peerId || "");
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  const used = colorsInUse(peerId);
  fallbackPeerColors.forEach((color, id) => { if (id !== peerId) used.push(color); });
  const color = pickDistinctColor(used, hash);
  fallbackPeerColors.set(peerId, color); // stable tant que la vraie couleur n'est pas connue
  return color;
}

function peerColorFor(peerId) {
  return peerColors.get(peerId) || fallbackPeerColor(peerId);
}

function applyPeerShareColors(peerId) {
  const color = peerColorFor(peerId);
  (remoteTiles.get(peerId) || []).forEach((tile) => applyShareColor(tile, color));
}

function applyOwnShareColors() {
  document.querySelectorAll(".local-share-tile").forEach((tile) => applyShareColor(tile, profileColor));
}

function applyTileSpeakingColor(tile, color) {
  if (!tile || !tile.style) return;
  if (isHexColor(color)) tile.style.setProperty("--peer-color", color);
  else if (typeof tile.style.removeProperty === "function") tile.style.removeProperty("--peer-color");
}

// Règle des couleurs (30 octobre 2026) : une couleur DÉFINIE par la personne est enregistrée (navigateur + petit fichier du serveur,
// par pseudo) et jamais modifiée. Sans couleur définie, le SERVEUR attribue UNE couleur par défaut, fixe (pas de hasard) et différente de
// celle de tous les pseudos déjà enregistrés ; elle est reprise à chaque connexion et dans toutes les salles (voir colors-store.js).
const peerColorDefined = new Set(); // participants dont la couleur est définie (pas celle par défaut)
const DEFAULT_PROFILE_COLOR = "#4da3ff"; // provisoire, le temps de recevoir la couleur attribuée par le serveur
let profileColorAuto = true;
// auto = true : couleur par défaut attribuée par le serveur (gardée en cache local, mais jamais traitée comme « définie »).
function setProfileColor(color, persist = true, broadcast = true, auto = false) {
  if (!isHexColor(color)) return;
  profileColor = color.toLowerCase();
  profileColorAuto = auto === true;
  const input = document.getElementById("profile-color-input");
  if (input) input.value = profileColor;
  applyTileSpeakingColor(document.getElementById("local-tile"), profileColor);
  applyOwnShareColors();
  const connected = typeof socket !== "undefined" && socket && socket.connected;
  if (persist) {
    try {
      localStorage.setItem(PROFILE_COLOR_STORAGE_KEY, JSON.stringify(profileColorAuto ? { color: profileColor, auto: true } : { color: profileColor, defined: true }));
    } catch (error) {
      console.error("Impossible d'enregistrer la couleur de profil:", error);
    }
    if (!profileColorAuto && broadcast && connected) {
      const who = (nameInput && nameInput.value.trim()) || peerName || "";
      if (who) socket.emit("save-color", { name: who, color: profileColor });
    }
  }
  if (broadcast && connected && roomCode) sendAvatarProfile();
}

function loadProfileColor() {
  let color = "";
  let auto = false;
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_COLOR_STORAGE_KEY) || "{}");
    if (isHexColor(saved.color)) { color = saved.color; auto = saved.auto === true; }
  } catch (error) {
    console.error("Impossible de lire la couleur de profil:", error);
  }
  // Pas de couleur définie : on garde la dernière couleur par défaut connue (ou une couleur neutre) ; le serveur donne la bonne à l'entrée.
  setProfileColor(color || DEFAULT_PROFILE_COLOR, false, true, auto || !color);
}

function setShareBordersVisible(visible, persist = true) {
  const input = document.getElementById("show-share-borders");
  if (input) input.checked = visible;
  callScreen.classList.toggle("share-borders-off", !visible);
  if (!persist) return;
  try {
    localStorage.setItem(SHARE_BORDERS_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer les bordures de partage:", error);
  }
}

function loadShareBordersPreference() {
  let visible = true;
  try {
    if (localStorage.getItem(SHARE_BORDERS_STORAGE_KEY) === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire les bordures de partage:", error);
  }
  setShareBordersVisible(visible, false);
}

// Bloc « Ma couleur » : affiché uniquement quand on déplie sa propre ligne dans Participants.
function createProfileColorBlock() {
  const block = document.createElement("div");
  block.className = "participant-color-block";
  const label = document.createElement("label");
  label.setAttribute("for", "profile-color-input");
  label.textContent = "Ma couleur";
  const input = document.createElement("input");
  input.type = "color";
  input.id = "profile-color-input";
  input.value = profileColor;
  input.setAttribute("aria-label", "Ma couleur de profil");
  input.title = "Couleur de ta parole, de tes bordures de partage et de tes poignées";
  input.addEventListener("input", () => setProfileColor(input.value, true, false)); // mémorisée dès le choix, diffusée à la validation
  input.addEventListener("change", () => setProfileColor(input.value));
  block.append(label, input);
  return block;
}

function bindProfileColorControls() {
  const borders = document.getElementById("show-share-borders");
  if (borders) borders.addEventListener("change", () => setShareBordersVisible(borders.checked));
}

function setSpeakingOutlineVisible(visible, persist = true) {
  speakingOutlineInput.checked = visible;
  callScreen.classList.toggle("speaking-outline-hidden", !visible);
  if (!persist) return;
  try {
    localStorage.setItem(SPEAKING_OUTLINE_STORAGE_KEY, String(visible));
  } catch (error) {
    console.error("Impossible d'enregistrer la préférence du contour de parole:", error);
  }
}

function loadSpeakingOutlinePreference() {
  let visible = true;
  try {
    if (localStorage.getItem(SPEAKING_OUTLINE_STORAGE_KEY) === "false") visible = false;
  } catch (error) {
    console.error("Impossible de lire la préférence du contour de parole:", error);
  }
  setSpeakingOutlineVisible(visible, false);
}

function isAudioFilterSupported(key) {
  return Boolean(supportedAudioConstraints[key]) &&
    (!audioTrackCapabilities || Object.prototype.hasOwnProperty.call(audioTrackCapabilities, key));
}

// Session 14 : filtres du micro (écho, bruit, volume auto) mémorisés, donc inclus dans la sauvegarde des réglages.
const AUDIO_FILTERS_STORAGE_KEY = "webrtc-call-audio-filters-v1";

function loadAudioFilterPreferences() {
  try {
    const stored = JSON.parse(localStorage.getItem(AUDIO_FILTERS_STORAGE_KEY) || "{}");
    audioFilterControls.forEach(({ key, input }) => {
      if (input && typeof stored[key] === "boolean") input.checked = stored[key];
    });
  } catch (error) {
    console.error("Impossible de lire les filtres du micro:", error);
  }
}

function saveAudioFilterPreferences() {
  const values = {};
  audioFilterControls.forEach(({ key, input }) => { if (input) values[key] = input.checked; });
  try {
    localStorage.setItem(AUDIO_FILTERS_STORAGE_KEY, JSON.stringify(values));
  } catch (error) {
    console.error("Impossible d'enregistrer les filtres du micro:", error);
  }
}

function getAudioFilterConstraints() {
  const constraints = {};
  audioFilterControls.forEach(({ key, input }) => {
    if (isAudioFilterSupported(key)) {
      constraints[key] = { ideal: input.checked };
    }
  });
  // V36.21 : micro en mono, sinon certaines interfaces audio n'envoient que sur une oreille.
  constraints.channelCount = { ideal: 1 };
  return constraints;
}

function addPreferredDevice(constraints, deviceId) {
  if (deviceId) constraints.deviceId = { exact: deviceId };
  return constraints;
}

function getSelectedCameraConstraints() {
  const deviceId = cameraDeviceSelect.value;
  if (deviceId === "__off__") return false;
  const constraints = getVideoConstraints();
  return deviceId && deviceId !== "__default__"
    ? addPreferredDevice(constraints, deviceId)
    : constraints;
}

function replaceSelectOptions(select, devices, defaultOption) {
  // `preferred` : préférence mémorisée à restaurer au premier remplissage (les options n'existaient pas encore,
  // un simple `select.value = ...` avant le remplissage était ignoré et le micro par défaut reprenait la main).
  let selectedValue = select.value;
  if (defaultOption.preferred) {
    const match = findDeviceByIdOrLabel(devices, defaultOption.preferred, defaultOption.preferredLabel);
    if (match) selectedValue = match.deviceId;
    else if (defaultOption.secondary && defaultOption.preferred === defaultOption.secondary.value) selectedValue = defaultOption.preferred;
  }
  select.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = defaultOption.value;
  placeholder.textContent = defaultOption.label;
  select.appendChild(placeholder);
  if (defaultOption.secondary) {
    const secondary = document.createElement("option");
    secondary.value = defaultOption.secondary.value;
    secondary.textContent = defaultOption.secondary.label;
    select.appendChild(secondary);
  }

  devices.forEach((device, index) => {
    const option = document.createElement("option");
    option.value = device.deviceId;
    option.textContent = device.label || `${defaultOption.deviceLabel} ${index + 1}`;
    select.appendChild(option);
  });

  const available = devices.some((device) => device.deviceId === selectedValue);
  const isSecondary = defaultOption.secondary && selectedValue === defaultOption.secondary.value;
  select.value = available || isSecondary ? selectedValue : defaultOption.value;
  return available;
}

function loadDeviceBehaviorPreferences() {
  try {
    autoDeviceSwitchEnabled = localStorage.getItem(DEVICE_AUTO_SWITCH_STORAGE_KEY) !== "false";
    systemDeviceNotifications = localStorage.getItem(DEVICE_SYSTEM_NOTIFY_STORAGE_KEY) === "true" &&
      typeof Notification !== "undefined" && Notification.permission === "granted";
  } catch (error) {
    console.error("Impossible de lire les préférences de bascule des périphériques:", error);
  }
  deviceAutoSwitchInput.checked = autoDeviceSwitchEnabled;
  deviceSystemNotifyInput.checked = systemDeviceNotifications;
}

function storeDeviceBehaviorPreference(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch (error) {
    console.error("Impossible d'enregistrer la préférence des périphériques:", error);
  }
}

async function setSystemDeviceNotifications(enabled) {
  if (!enabled) {
    systemDeviceNotifications = false;
  } else if (typeof Notification === "undefined") {
    systemDeviceNotifications = false;
    setMediaStatus("Les notifications système ne sont pas disponibles dans ce navigateur.");
  } else {
    let permission = Notification.permission;
    if (permission === "default") {
      try {
        permission = await Notification.requestPermission();
      } catch (error) {
        console.error("Demande de permission de notification impossible:", error);
      }
    }
    systemDeviceNotifications = permission === "granted";
    if (!systemDeviceNotifications) {
      setMediaStatus("Les notifications système sont bloquées : autorise-les dans le navigateur.");
    }
  }
  deviceSystemNotifyInput.checked = systemDeviceNotifications;
  storeDeviceBehaviorPreference(DEVICE_SYSTEM_NOTIFY_STORAGE_KEY, systemDeviceNotifications);
}

function notifyDeviceEvent(message) {
  setMediaStatus(message);
  if (!systemDeviceNotifications || typeof Notification === "undefined") return;
  if (!document.hidden || Notification.permission !== "granted") return;
  try {
    new Notification("Appel WebRTC", { body: message });
  } catch (error) {
    console.error("Notification système impossible:", error);
  }
}

function rememberLostDevice(kind, id, label) {
  lostDevices[kind] = { id, label, at: Date.now() };
}

function findDeviceByIdOrLabel(devices, id, label) {
  return (id && devices.find((device) => device.deviceId === id)) ||
    (label && devices.find((device) => device.label && device.label === label)) ||
    null;
}

// Un périphérique à rebrancher : celui perdu récemment, sinon la préférence mémorisée.
function findArrivedDevice(kind, devices, preferredId, preferredLabel, activeId, eligible) {
  const lost = lostDevices[kind];
  const lostRecent = lost && Date.now() - lost.at <= LOST_DEVICE_MEMORY_MS;
  const target = (lostRecent && findDeviceByIdOrLabel(devices, lost.id, lost.label)) ||
    (eligible ? findDeviceByIdOrLabel(devices, preferredId, preferredLabel) : null);
  if (!target || target.deviceId === activeId) {
    autoSwitchAttempts[kind] = "";
    return null;
  }
  return autoSwitchAttempts[kind] === target.deviceId ? null : target;
}

async function autoSwitchArrivedDevices(audioDevices, outputDevices) {
  if (!autoDeviceSwitchEnabled || !localStream) return;

  const micTarget = findArrivedDevice(
    "audio", audioDevices, devicePreferences.audio, devicePreferences.audioLabel,
    activeAudioDeviceId, localStream.getAudioTracks().length > 0
  );
  if (micTarget && !switchingAudioDevice) {
    autoSwitchAttempts.audio = micTarget.deviceId;
    audioDeviceSelect.value = micTarget.deviceId;
    await switchAudioDevice();
    if (activeAudioDeviceId === micTarget.deviceId) {
      lostDevices.audio = null;
      autoSwitchAttempts.audio = "";
      notifyDeviceEvent(`Micro basculé sur : ${micTarget.label || "nouveau micro"}`);
    }
  }

  const speakerTarget = findArrivedDevice(
    "speaker", outputDevices, devicePreferences.speaker, devicePreferences.speakerLabel,
    activeSinkDeviceId, true
  );
  if (speakerTarget) {
    autoSwitchAttempts.speaker = speakerTarget.deviceId;
    speakerDeviceSelect.value = speakerTarget.deviceId;
    await switchAudioOutputDevice();
    if (activeSinkDeviceId === speakerTarget.deviceId) {
      lostDevices.speaker = null;
      autoSwitchAttempts.speaker = "";
      notifyDeviceEvent(`Haut-parleur basculé sur : ${speakerTarget.label || "nouveau haut-parleur"}`);
    }
  }
}

async function handleAudioInputLost(track) {
  if (!localStream || !localStream.getTracks().includes(track)) return;
  const lostId = activeAudioDeviceId ||
    (typeof track.getSettings === "function" && track.getSettings().deviceId) || "";
  const label = track.label || knownDeviceLabels.get(lostId) || "microphone";
  localStream.removeTrack(track);
  track.stop();
  rememberLostDevice("audio", lostId, label);
  activeAudioDeviceId = "";
  stopVoiceDetection();
  let remoteTrackCleared = true;
  try {
    await replaceSenderTracks(audioSenders.values(), null, track);
  } catch (error) {
    remoteTrackCleared = false;
    console.error("Erreur de désactivation du microphone WebRTC:", error);
  }
  refreshAudioFilterControls();
  // Repli sur le micro par défaut sans écraser le choix mémorisé : il sert à D2 au rebranchement.
  audioDeviceSelect.value = "";
  await switchAudioDevice({ persist: false });
  const suffix = activeAudioDeviceId
    ? "Bascule sur le micro par défaut."
    : "Choisis un autre microphone.";
  const warning = remoteTrackCleared ? "" : " Sa piste distante n'a pas pu être arrêtée.";
  notifyDeviceEvent(`Micro déconnecté : ${label}. ${suffix}${warning}`);
}

async function handleAudioOutputLost() {
  const lostId = activeSinkDeviceId;
  const label = knownDeviceLabels.get(lostId) || "haut-parleur";
  rememberLostDevice("speaker", lostId, label);
  activeSinkDeviceId = "";
  speakerDeviceSelect.value = "";
  for (const element of document.querySelectorAll("video, audio")) {
    if (typeof element.setSinkId !== "function") continue;
    try {
      await element.setSinkId("");
    } catch (error) {
      console.error("Retour au haut-parleur par défaut impossible:", error);
    }
  }
  notifyDeviceEvent(`Haut-parleur déconnecté : ${label}. Bascule sur le haut-parleur par défaut.`);
}

async function refreshInputDevices() {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.enumerateDevices !== "function") {
    setMediaStatus("La liste des périphériques n'est pas disponible dans ce navigateur.")
    return;
  }

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const audioDevices = devices.filter((device) => device.kind === "audioinput");
    const videoDevices = devices.filter((device) => device.kind === "videoinput");
    const audioOutputDevices = devices.filter((device) => device.kind === "audiooutput");
    inputDevicesEnumerated = true;
    devices.forEach((device) => {
      if (device.deviceId && device.label) knownDeviceLabels.set(device.deviceId, device.label);
    });
    // Avant la permission micro, Chrome renvoie des identifiants vides : on attend de vraies infos pour restaurer.
    const idsKnown = audioDevices.some((device) => device.deviceId);
    const restoring = !devicePreferencesRestored && idsKnown;
    const audioSelectedAvailable = replaceSelectOptions(audioDeviceSelect, audioDevices, {
      value: "",
      label: "Microphone par défaut",
      deviceLabel: "Microphone",
      preferred: restoring && !activeAudioDeviceId ? devicePreferences.audio : "",
      preferredLabel: devicePreferences.audioLabel,
    });
    const speakerSelectedAvailable = replaceSelectOptions(speakerDeviceSelect, audioOutputDevices, {
      value: "",
      label: "Haut-parleur par défaut",
      deviceLabel: "Haut-parleur",
      preferred: restoring && !activeSinkDeviceId ? devicePreferences.speaker : "",
      preferredLabel: devicePreferences.speakerLabel,
    });
    const cameraSelectedAvailable = replaceSelectOptions(cameraDeviceSelect, videoDevices, {
      value: "__default__",
      label: "Caméra par défaut",
      deviceLabel: "Caméra",
      secondary: { value: "__off__", label: "Caméra désactivée" },
      preferred: restoring && !activeCameraDeviceId && devicePreferences.camera !== "__default__" ? devicePreferences.camera : "",
      preferredLabel: devicePreferences.cameraLabel,
    });
    if (restoring) {
      if (!activeSinkDeviceId && speakerSelectedAvailable) {
        activeSinkDeviceId = speakerDeviceSelect.value;
      }
      devicePreferencesRestored = true;
    }
    // Une préférence absente est conservée : elle sert à rebasculer au rebranchement (D2).

    if (activeAudioDeviceId && !audioDevices.some((device) => device.deviceId === activeAudioDeviceId)) {
      const lostTrack = localStream && localStream.getAudioTracks()[0];
      if (lostTrack) {
        await handleAudioInputLost(lostTrack);
      } else {
        setMediaStatus("Le microphone actif a été débranché. Choisis un autre périphérique d'entrée.")
      }
    } else if (activeSinkDeviceId && !audioOutputDevices.some((device) => device.deviceId === activeSinkDeviceId)) {
      await handleAudioOutputLost();
    } else if (activeCameraDeviceId && !videoDevices.some((device) => device.deviceId === activeCameraDeviceId)) {
      setMediaStatus("La caméra active a été débranchée. Choisis une autre caméra ou désactive-la.")
    } else if ((!audioSelectedAvailable && audioDeviceSelect.value) ||
               (!speakerSelectedAvailable && speakerDeviceSelect.value) ||
               (!cameraSelectedAvailable && cameraDeviceSelect.value !== "__default__" &&
                cameraDeviceSelect.value !== "__off__")) {
      setMediaStatus("Un périphérique sélectionné n'est plus disponible. Choisis-en un autre.")
    }
    await autoSwitchArrivedDevices(audioDevices, audioOutputDevices);
  } catch (error) {
    console.error("Erreur de liste des périphériques:", error);
    setMediaStatus("Impossible de lire la liste des périphériques. Vérifie les permissions et réessaie.")
  }
}

function refreshAudioFilterControls() {
  const unsupported = [];
  audioFilterControls.forEach(({ key, label, input }) => {
    const supported = isAudioFilterSupported(key);
    input.disabled = audioFiltersApplying || !supported;
    if (!supported) unsupported.push(label);
  });

  const track = localStream && localStream.getAudioTracks()[0];
  // Session 18 : plus de phrase d'état des filtres quand le micro est actif.
  const status = track
    ? ""
    : localStream
      ? "Aucune piste micro n'est active ; les filtres audio ne s'appliquent pas à cet appel."
      : "Les options cochées seront demandées au navigateur au démarrage.";
  const unavailable = unsupported.length
    ? ` Non disponible : ${unsupported.join(", ")}.`
    : "";
  audioSettingsStatus.textContent = `${status}${unavailable} ${audioSettingsNotice}`.trim();
}

async function applyAudioFilterChanges(event) {
  const track = localStream && localStream.getAudioTracks()[0];
  if (!track) {
    audioSettingsNotice = "";
    refreshAudioFilterControls();
    return;
  }

  const input = event.currentTarget;
  const previousValue = !input.checked;
  if (typeof track.applyConstraints !== "function") {
    input.checked = previousValue;
    audioSettingsNotice = "Ce navigateur ne permet pas de modifier les filtres pendant l'appel.";
    refreshAudioFilterControls();
    return;
  }

  audioFiltersApplying = true;
  audioSettingsNotice = "";
  refreshAudioFilterControls();
  try {
    await track.applyConstraints(getAudioFilterConstraints());
  } catch (err) {
    input.checked = previousValue;
    audioSettingsNotice = `Modification impossible : ${err.message}`;
    console.error("Erreur application des filtres audio:", err);
  } finally {
    audioFiltersApplying = false;
    refreshAudioFilterControls();
  }
}

function getVideoConstraints() {
  return { width: { ideal: 1280 }, height: { ideal: 720 } };
}

async function acquireLocalMedia() {
  const wantedId = audioDeviceSelect.value || devicePreferences.audio;
  const wantedLabel = devicePreferences.audioLabel;
  let audioStream;
  let usedFallback = false;
  try {
    audioStream = await navigator.mediaDevices.getUserMedia({
      audio: addPreferredDevice(getAudioFilterConstraints(), wantedId),
      video: false,
    });
  } catch (error) {
    // Identifiant périmé (nouvelle adresse du site, micro rebranché) : on ouvre le micro par défaut,
    // ce qui donne la permission et donc les NOMS des périphériques, puis on retrouve le micro mémorisé par son nom.
    if (!wantedId || (error && error.name !== "OverconstrainedError" && error.name !== "NotFoundError")) throw error;
    audioStream = await navigator.mediaDevices.getUserMedia({ audio: getAudioFilterConstraints(), video: false });
    usedFallback = true;
  }

  if (usedFallback || (wantedId && !audioStream.getAudioTracks().some((t) => t.getSettings().deviceId === wantedId) && wantedLabel)) {
    try {
      const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
      const match = findDeviceByIdOrLabel(devices, wantedId, wantedLabel);
      const currentId = audioStream.getAudioTracks()[0] && audioStream.getAudioTracks()[0].getSettings().deviceId;
      if (match && match.deviceId && match.deviceId !== currentId) {
        const better = await navigator.mediaDevices.getUserMedia({
          audio: addPreferredDevice(getAudioFilterConstraints(), match.deviceId),
          video: false,
        });
        audioStream.getTracks().forEach((track) => track.stop());
        audioStream = better;
        usedFallback = false;
      }
    } catch (error) {
      console.error("Micro mémorisé introuvable, micro par défaut conservé:", error);
    }
  }

  const audioTracks = audioStream.getAudioTracks();
  if (!audioTracks.length) {
    audioStream.getTracks().forEach((track) => track.stop());
    throw new Error("Le navigateur n'a fourni aucune piste micro.");
  }

  activeAudioDeviceId = audioTracks[0].getSettings().deviceId || audioDeviceSelect.value;
  await refreshInputDevices();
  if (activeAudioDeviceId) audioDeviceSelect.value = activeAudioDeviceId;
  // Micro mémorisé retrouvé (même sous un nouvel identifiant) : on met la préférence à jour.
  // Micro mémorisé absent : la préférence reste intacte (rebascule automatique au rebranchement).
  if (!usedFallback) saveDevicePreferences("audio");

  await refreshInputDevices();

  return {
    stream: new MediaStream(audioTracks),
    warning: "",
  };
}

function getMediaAccessErrorMessage(error, device = "microphone") {
  const deviceLabel = device === "caméra" ? "la caméra" : "le microphone";
  const devicePreposition = device === "caméra" ? "à la caméra" : "au microphone";
  const deviceBusyMessage = device === "caméra"
    ? "La caméra est occupée ou bloquée par le système."
    : "Le microphone est occupé ou bloqué par le système.";
  const unsupportedDeviceMessage = device === "caméra"
    ? "La caméra ne prend pas en charge les réglages demandés."
    : "Le microphone ne prend pas en charge les réglages demandés.";
  if (window.isSecureContext === false || !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function") {
    return `Accès ${devicePreposition} indisponible : ouvre l'adresse HTTPS dans un navigateur récent.`;
  }

  switch (error && error.name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return `L'accès ${devicePreposition} a été refusé par le navigateur ou le système. Vérifie les permissions de cet appareil pour le site.`;
    case "NotFoundError":
    case "DevicesNotFoundError":
      return `Aucun appareil compatible pour ${deviceLabel} n'a été détecté. Branche ou active-le, puis réessaie.`;
    case "NotReadableError":
    case "TrackStartError":
      return `${deviceBusyMessage} Ferme les autres applications qui l'utilisent, puis réessaie.`;
    case "OverconstrainedError":
    case "ConstraintNotSatisfiedError":
      return `${unsupportedDeviceMessage} Essaie un autre appareil ou navigateur.`;
    case "SecurityError":
      return `Le navigateur a bloqué l'accès ${devicePreposition}. Utilise l'adresse HTTPS et vérifie les permissions du site.`;
    default:
      return `Impossible d'ouvrir ${deviceLabel} (${error && error.name ? error.name : "erreur inconnue"}). Vérifie les permissions du navigateur et du système.`;
  }
}

async function getLocalStream() {
  try {
    await refreshInputDevices();
    if (window.isSecureContext === false || !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function") {
      throw new Error("Le navigateur ne fournit pas getUserMedia dans ce contexte.");
    }

    const result = await acquireLocalMedia();
    localStream = result.stream;
    setMediaStatus(result.warning || "");
    micEnabled = true;
    camEnabled = false;
    const audioTrack = localStream.getAudioTracks()[0];
    if (audioTrack) watchInputTrack(audioTrack, "audio");
    localStream.getVideoTracks().forEach((track) => watchInputTrack(track, "video"));
    startVoiceDetection(audioTrack);
    audioTrackCapabilities = audioTrack && typeof audioTrack.getCapabilities === "function"
      ? audioTrack.getCapabilities()
      : null;
    audioSettingsNotice = "";
    homeError.textContent = "";
    refreshAudioFilterControls();
    localVideo.srcObject = localStream;
    updateControls();
    return true;
  } catch (err) {
    console.error("Erreur getUserMedia:", err);
    audioSettingsNotice = getMediaAccessErrorMessage(err, "micro");
    homeError.textContent = audioSettingsNotice;
    refreshAudioFilterControls();
    return false;
  }
}

function updateControls() {
  micBtn.classList.toggle("active", micEnabled);
  micBtn.classList.toggle("danger", !micEnabled);
  micBtn.title = micEnabled ? "Couper le micro" : "Activer le micro";
  micBtn.setAttribute("aria-label", micBtn.title);
  micBtn.setAttribute("aria-pressed", String(micEnabled));
  deafenBtn.classList.toggle("active", !deafened);
  deafenBtn.classList.toggle("danger", deafened);
  deafenBtn.title = deafened ? "Réactiver le son" : "Couper le son (casque)";
  deafenBtn.setAttribute("aria-label", deafenBtn.title);
  deafenBtn.setAttribute("aria-pressed", String(deafened));
  if (sharesBtn) {
    sharesBtn.classList.toggle("active", !sharesMuted);
    sharesBtn.classList.toggle("danger", sharesMuted);
    sharesBtn.title = sharesMuted ? "Réactiver le son des partages" : "Couper le son des partages (les voix restent audibles)";
    sharesBtn.setAttribute("aria-label", sharesBtn.title);
    sharesBtn.setAttribute("aria-pressed", String(sharesMuted));
  }
  deafenBtn.title = deafened ? "Réactiver les voix" : "Couper les voix (casque) — les partages restent audibles";
  deafenBtn.setAttribute("aria-label", deafenBtn.title);
  camBtn.classList.toggle("active", camEnabled);
  camBtn.classList.toggle("danger", !camEnabled);
  camBtn.title = camEnabled ? "Désactiver la caméra" : "Activer la caméra";
  camBtn.setAttribute("aria-label", camBtn.title);
  camBtn.setAttribute("aria-pressed", String(camEnabled));
  const camLabel = camBtn.querySelector(".ctrl-label");
  if (camLabel) camLabel.textContent = camEnabled ? "Caméra activée" : "Caméra désactivée";
  screenBtn.classList.toggle("active", isScreenSharing);
  screenBtn.classList.toggle("danger", isScreenSharing);
  screenBtn.title = isScreenSharing ? "Arrêter le partage d'écran" : "Partager un écran ou une fenêtre";
  screenBtn.setAttribute("aria-label", screenBtn.title);
  screenBtn.setAttribute("aria-pressed", String(isScreenSharing));
  localVideo.classList.add("hidden");
  syncLocalCameraTile();
  updateLocalAvatar();
}

// Réorganisation : les partages se collent aux bords de la scène (marge 0) ; seul l'espace entre deux partages reste (2 %).
const SHARE_EDGE_GAP = 0;
const SHARE_TILE_GAP = 0;
// Un nouveau partage apparaît à 50 % de la scène (largeur et hauteur) au lieu de la remplir.
const SHARE_NEW_SCALE = 0.5;

function getShareStageMetrics() {
  if (!shareStage || typeof shareStage.getBoundingClientRect !== "function") return null;
  const rect = shareStage.getBoundingClientRect();
  const width = shareStage.clientWidth || Math.round(rect.width || 0);
  const height = shareStage.clientHeight || Math.round(rect.height || 0);
  if (!width || !height) return null;
  return {
    left: rect.left + (shareStage.clientLeft || 0),
    top: rect.top + (shareStage.clientTop || 0),
    width,
    height,
  };
}

function getShareTiles() {
  const tiles = [];
  [videoGrid, localShares].forEach((container) => {
    if (!container || !container.children) return;
    Array.from(container.children).forEach((child) => {
      if (!child.classList) return;
      if (child.classList.contains("scene-hidden")) return;
      if (child.classList.contains("share-user-hidden")) return;
      // V35.31 : le tableau fermé n'est pas un partage (sinon emplacement « undefined » et erreur au départ d'un participant).
      if (child.classList.contains("wb-tile") && child.style.display === "none") return;
      if (child.classList.contains("share-tile") || child.classList.contains("local-share-tile")) {
        tiles.push(child);
      }
    });
  });
  return tiles;
}

function getOrderedShareTiles() {
  return getShareTiles().sort((a, b) => {
    const aKey = a.dataset.shareKey;
    const bKey = b.dataset.shareKey;
    return (sharePriorities.get(bKey) || 0) - (sharePriorities.get(aKey) || 0);
  });
}

function updateShareStageState() {
  if (!shareStage || !shareStage.classList) return;
  const tiles = getShareTiles();
  shareStage.classList.toggle("has-shares", tiles.length > 0);
  // « single-share » (sans bordure) seulement si l'unique partage remplit la scène (réorganisation ou plein écran).
  const only = tiles.length === 1 ? shareLayouts.get(tiles[0].dataset.shareKey) : null;
  shareStage.classList.toggle("single-share", Boolean(only) && only.w >= 0.98 && only.h >= 0.98);
  if (optimizeSharesBtn) optimizeSharesBtn.disabled = tiles.length === 0;
  refreshHiddenSharesTray();
}

function normalizeShareLayout(layout) {
  const w = Math.min(1, Math.max(0.06, Number(layout.w) || 0.48));
  const h = Math.min(1, Math.max(0.06, Number(layout.h) || 0.48));
  const x = Math.min(Math.max(0, Number(layout.x) || 0), Math.max(0, 1 - w));
  const y = Math.min(Math.max(0, Number(layout.y) || 0), Math.max(0, 1 - h));
  return { x, y, w, h, manual: Boolean(layout.manual) };
}

function applyShareLayout(tile, layout) {
  const normalized = normalizeShareLayout(layout);
  tile.style.left = `${(normalized.x * 100).toFixed(3)}%`;
  tile.style.top = `${(normalized.y * 100).toFixed(3)}%`;
  tile.style.width = `${(normalized.w * 100).toFixed(3)}%`;
  tile.style.height = `${(normalized.h * 100).toFixed(3)}%`;
  tile.style.right = "auto";
  tile.style.bottom = "auto";
  return normalized;
}

function bringShareTileToFront(tile) {
  shareZIndex += 1;
  tile.style.zIndex = String(shareZIndex);
}

function applySharePriorityZIndices() {
  const ordered = getOrderedShareTiles();
  shareZIndex += 1;
  const base = shareZIndex;
  ordered.forEach((tile, index) => {
    tile.style.zIndex = String(base + index);
  });
  shareZIndex = base + ordered.length;
  updateSharePriorityControls();
}

function updateSharePriorityControls() {
  const ordered = getOrderedShareTiles();
  ordered.forEach((tile, index) => {
    const controls = tile.querySelector ? tile.querySelector(".share-priority-controls") : null;
    if (!controls) return;
    const value = controls.querySelector ? controls.querySelector(".share-priority-value") : null;
    const up = controls.querySelector ? controls.querySelector(".share-priority-up") : null;
    const down = controls.querySelector ? controls.querySelector(".share-priority-down") : null;
    if (value) value.textContent = `P${index + 1}`;
    if (up) up.disabled = index === 0;
    if (down) down.disabled = index === ordered.length - 1;
  });
}

function moveSharePriority(tile, direction) {
  if (!tile || !tile.dataset || !tile.dataset.shareKey) return false;
  const ordered = getOrderedShareTiles();
  const index = ordered.indexOf(tile);
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length) return false;
  const other = ordered[targetIndex];
  const tileKey = tile.dataset.shareKey;
  const otherKey = other.dataset.shareKey;
  const tilePriority = sharePriorities.get(tileKey) || 0;
  sharePriorities.set(tileKey, sharePriorities.get(otherKey) || 0);
  sharePriorities.set(otherKey, tilePriority);
  applySharePriorityZIndices();
  reflowAutoShareTiles();
  return true;
}

function optimizeShareLayouts() {
  const metrics = getShareStageMetrics();
  if (!metrics) return false;
  // Action volontaire : tous les partages visibles sont rangés (le mien aussi), collés aux bords de la scène.
  const tiles = getOrderedShareTiles();
  if (!tiles.length) return false;
  const layouts = computeAutoShareLayouts(tiles, metrics);
  tiles.forEach((tile, index) => {
    const layout = normalizeShareLayout(layouts[index]);
    shareLayouts.set(tile.dataset.shareKey, layout);
    applyShareLayout(tile, layout);
    if (typeof tile.classList.contains === "function" && tile.classList.contains("share-maximized") && typeof restoreShareTile === "function") {
      restoreShareTile(tile);
    }
  });
  applySharePriorityZIndices();
  updateShareStageState();
  return true;
}

function computeAutoShareLayouts(tiles, metrics) {
  const count = tiles.length;
  if (!count) return [];
  if (count === 1) return [{ x: SHARE_EDGE_GAP, y: SHARE_EDGE_GAP, w: 1 - 2 * SHARE_EDGE_GAP, h: 1 - 2 * SHARE_EDGE_GAP, manual: false }];
  const availableWidth = metrics ? metrics.width : 1280;
  const gap = SHARE_TILE_GAP;
  let columns;
  if (count === 1) {
    columns = 1;
  } else if (count === 2) {
    columns = availableWidth >= 640 ? 2 : 1;
  } else if (count <= 4) {
    columns = availableWidth >= 560 ? 2 : 1;
  } else {
    columns = availableWidth >= 980 ? 3 : 2;
  }
  columns = Math.min(columns, count);
  const rows = Math.ceil(count / columns);
  const width = Math.max(0.06, (1 - 2 * SHARE_EDGE_GAP - gap * (columns - 1)) / columns);
  const height = Math.max(0.06, (1 - 2 * SHARE_EDGE_GAP - gap * (rows - 1)) / rows);
  // La dernière rangée incomplète s'élargit : aucun trou.
  const inLastRow = count - (rows - 1) * columns;
  const lastWidth = (1 - 2 * SHARE_EDGE_GAP - gap * (inLastRow - 1)) / inLastRow;
  return Array.from({ length: count }, (_, index) => ({
    x: SHARE_EDGE_GAP + (index % columns) * ((Math.floor(index / columns) === rows - 1 ? lastWidth : width) + gap),
    y: SHARE_EDGE_GAP + Math.floor(index / columns) * (height + gap),
    w: Math.floor(index / columns) === rows - 1 ? lastWidth : width,
    h: height,
    manual: false,
  }));
}

// Un partage déjà placé ne bouge ni ne change de taille tout seul (arrivée, départ ou masquage d'un autre partage) :
// seule la réorganisation volontaire (bouton) range tout le monde. On ne place ici que ceux qui n'ont pas encore d'emplacement.
function reflowAutoShareTiles() {
  const metrics = getShareStageMetrics();
  if (!metrics) return false;
  let placed = false;
  getOrderedShareTiles().reverse().forEach((tile) => {
    if (shareLayouts.has(tile.dataset.shareKey)) return;
    const layout = applyShareLayout(tile, findFreeShareLayout(tile));
    shareLayouts.set(tile.dataset.shareKey, layout);
    placed = true;
  });
  updateShareStageState();
  return placed;
}

function shareLayoutOverlap(a, b) {
  if (!a || !b) return 0;
  const overlapX = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const overlapY = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return overlapX * overlapY;
}

function findFreeShareLayout(tile) {
  // Un nouveau partage fait SHARE_NEW_SCALE de la scène (50 %). Le premier est centré ; les suivants prennent
  // le coin (ou le centre) le moins chevauché par les partages déjà présents. Les autres ne sont jamais redimensionnés.
  const size = SHARE_NEW_SCALE;
  const far = 1 - size;
  const existing = getShareTiles()
    .filter((other) => other !== tile)
    .map((other) => shareLayouts.get(other.dataset.shareKey))
    .filter(Boolean);
  if (!existing.length) return { x: far / 2, y: far / 2, w: size, h: size, manual: false };
  const cells = [
    { x: 0, y: 0 },
    { x: far, y: 0 },
    { x: 0, y: far },
    { x: far, y: far },
    { x: far / 2, y: far / 2 },
  ].map((cell) => ({ ...cell, w: size, h: size, manual: false }));
  let best = cells[0];
  let bestScore = Number.POSITIVE_INFINITY;
  cells.forEach((cell) => {
    const score = existing.reduce((total, layout) => total + shareLayoutOverlap(cell, layout), 0);
    if (score < bestScore - 1e-9) {
      best = cell;
      bestScore = score;
    }
  });
  return { ...best };
}

function saveShareTileLayout(tile) {
  const metrics = getShareStageMetrics();
  if (!metrics || typeof tile.getBoundingClientRect !== "function") return;
  const rect = tile.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const layout = normalizeShareLayout({
    x: (rect.left - metrics.left) / metrics.width,
    y: (rect.top - metrics.top) / metrics.height,
    w: rect.width / metrics.width,
    h: rect.height / metrics.height,
    manual: true,
  });
  shareLayouts.set(tile.dataset.shareKey, layout);
  applyShareLayout(tile, layout);
  updateShareStageState();
}

function isShareInteractiveTarget(target) {
  return Boolean(
    target &&
    typeof target.closest === "function" &&
    target.closest("button, input, select, textarea, a, .share-audio-controls, .share-resize-handle, .share-label.renamable")
  );
}

function bindShareTilePointerControls(tile, resizeHandles) {
  const startDrag = (event) => {
    if (event.isPrimary === false) return;
    if (isShareInteractiveTarget(event.target)) return;
    // T26 : en zoom, le clic milieu déplace l'image ; le clic gauche déplace toujours la fenêtre.
    if (event.button === 1) {
      if (isShareTileZoomed(tile)) {
        bringShareTileToFront(tile);
        startSharePan(tile, event);
      }
      return;
    }
    if (event.button !== 0) return;
    if (tile.classList.contains("share-maximized")) return;
    const metrics = getShareStageMetrics();
    if (!metrics || typeof tile.getBoundingClientRect !== "function") return;
    const rect = tile.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    event.preventDefault();
    bringShareTileToFront(tile);
    // Un geste précédent resté coincé (bouton relâché hors fenêtre) ne doit jamais bloquer le suivant.
    if (typeof tile.__shareDragCleanup === "function") tile.__shareDragCleanup();
    tile.classList.add("dragging");
    if (typeof tile.setPointerCapture === "function") {
      try { tile.setPointerCapture(event.pointerId); } catch (error) { /* capture indisponible : on continue sans */ }
    }
    const zoomK = tile.offsetWidth ? rect.width / tile.offsetWidth : 1;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left - metrics.left;
    const startTop = rect.top - metrics.top;
    const maxLeft = Math.max(0, metrics.width - rect.width);
    const maxTop = Math.max(0, metrics.height - rect.height);

    const onMove = (moveEvent) => {
      if (moveEvent.buttons === 0) {
        onEnd();
        return;
      }
      const left = Math.min(maxLeft, Math.max(0, startLeft + moveEvent.clientX - startX));
      const top = Math.min(maxTop, Math.max(0, startTop + moveEvent.clientY - startY));
      tile.style.left = `${(left) / zoomK}px`;
      tile.style.top = `${(top) / zoomK}px`;
      tile.style.width = `${(rect.width) / zoomK}px`;
      tile.style.height = `${(rect.height) / zoomK}px`;
    };
    const onEnd = () => {
      tile.classList.remove("dragging");
      tile.__shareDragCleanup = null;
      ;(tile.ownerDocument || document).removeEventListener("pointermove", onMove);
      ;(tile.ownerDocument || document).removeEventListener("pointerup", onEnd);
      ;(tile.ownerDocument || document).removeEventListener("pointercancel", onEnd);
      window.removeEventListener("blur", onEnd);
      if (typeof tile.releasePointerCapture === "function") {
        try { tile.releasePointerCapture(event.pointerId); } catch (error) { /* déjà relâché */ }
      }
      saveShareTileLayout(tile);
    };
    tile.__shareDragCleanup = onEnd;
    ;(tile.ownerDocument || document).addEventListener("pointermove", onMove);
    ;(tile.ownerDocument || document).addEventListener("pointerup", onEnd);
    ;(tile.ownerDocument || document).addEventListener("pointercancel", onEnd);
    window.addEventListener("blur", onEnd);
  };

  const startResize = (event, corner = "br") => {
    if (event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    // En plein écran (double-clic) la fenêtre ne se redimensionne pas : on rappelle comment en sortir.
    if (tile.classList.contains("share-maximized")) {
      setMediaStatus(SHARE_MAXIMIZED_MESSAGE);
      return;
    }
    const fromTopLeft = corner === "tl";
    const metrics = getShareStageMetrics();
    if (!metrics || typeof tile.getBoundingClientRect !== "function") return;
    const rect = tile.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    bringShareTileToFront(tile);
    tile.classList.add("resizing");
    const zoomK = tile.offsetWidth ? rect.width / tile.offsetWidth : 1;
    const startX = event.clientX;
    const startY = event.clientY;
    const startLeft = rect.left - metrics.left;
    const startTop = rect.top - metrics.top;
    const maxWidth = Math.max(1, fromTopLeft ? startLeft + rect.width : metrics.width - startLeft);
    const maxHeight = Math.max(1, fromTopLeft ? startTop + rect.height : metrics.height - startTop);
    const minWidth = Math.min(SHARE_TILE_MIN_WIDTH, maxWidth);
    const minHeight = Math.min(SHARE_TILE_MIN_HEIGHT, maxHeight);

    const onMove = (moveEvent) => {
      if (moveEvent.buttons === 0) {
        onEnd();
        return;
      }
      const deltaX = moveEvent.clientX - startX;
      const deltaY = moveEvent.clientY - startY;
      const width = Math.min(
        maxWidth,
        Math.max(minWidth, rect.width + (fromTopLeft ? -deltaX : deltaX))
      );
      const height = Math.min(
        maxHeight,
        Math.max(minHeight, rect.height + (fromTopLeft ? -deltaY : deltaY))
      );
      // Depuis le coin haut-gauche, c'est le coin opposé (bas-droit) qui reste fixe.
      tile.style.left = `${(fromTopLeft ? startLeft + rect.width - width : startLeft) / zoomK}px`;
      tile.style.top = `${(fromTopLeft ? startTop + rect.height - height : startTop) / zoomK}px`;
      tile.style.width = `${(width) / zoomK}px`;
      tile.style.height = `${(height) / zoomK}px`;
    };
    const onEnd = () => {
      tile.classList.remove("resizing");
      ;(tile.ownerDocument || document).removeEventListener("pointermove", onMove);
      ;(tile.ownerDocument || document).removeEventListener("pointerup", onEnd);
      ;(tile.ownerDocument || document).removeEventListener("pointercancel", onEnd);
      saveShareTileLayout(tile);
    };
    ;(tile.ownerDocument || document).addEventListener("pointermove", onMove);
    ;(tile.ownerDocument || document).addEventListener("pointerup", onEnd);
    ;(tile.ownerDocument || document).addEventListener("pointercancel", onEnd);
  };

  tile.addEventListener("pointerdown", startDrag);
  resizeHandles.forEach((handle) => {
    handle.addEventListener("pointerdown", (event) =>
      startResize(event, handle.dataset.corner === "tl" ? "tl" : "br")
    );
  });
}

// Un partage « sélectionné » (clic dessus) se désélectionne en cliquant ailleurs ou avec Échap, même s'il est le seul.
// Qualité et fluidité ne s'affichent qu'au survol (voir style.css) : la sélection ne les garde plus à l'écran.
function clearShareSelection(exceptTile = null) {
  if (typeof document.querySelectorAll !== "function") return;
  document.querySelectorAll(".share-tile.selected, .local-share-tile.selected").forEach((tile) => {
    if (tile !== exceptTile) tile.classList.remove("selected");
  });
}
document.addEventListener("pointerdown", (event) => {
  const target = event.target;
  const insideTile = target && typeof target.closest === "function" ? target.closest(".share-tile, .local-share-tile") : null;
  clearShareSelection(insideTile);
  const active = document.activeElement;
  if (!active || !active.classList || !(active.classList.contains("share-tile") || active.classList.contains("local-share-tile"))) return;
  if (insideTile === active) return;
  active.blur();
}, true);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  clearShareSelection();
  const active = document.activeElement;
  if (active && active.classList && (active.classList.contains("share-tile") || active.classList.contains("local-share-tile"))) active.blur();
});

function ensureShareTileChrome(tile) {
  if (tile.dataset.shareChromeReady === "true") return;
  tile.dataset.shareChromeReady = "true";
  tile.tabIndex = 0;
  tile.title = "Glisser pour déplacer · redimensionner par les coins · double-clic : plein écran · en zoom, clic milieu pour se déplacer dans l'image";
  if (!tile.getAttribute("aria-label")) {
    tile.setAttribute("aria-label", "Partage d'écran déplaçable");
  }
  tile.setAttribute("aria-roledescription", "Partage déplaçable");

  const resizeHandle = document.createElement("span");
  resizeHandle.className = "share-resize-handle";
  resizeHandle.dataset.corner = "br";
  resizeHandle.setAttribute("aria-hidden", "true");
  resizeHandle.title = "Redimensionner";
  const resizeHandleTopLeft = document.createElement("span");
  resizeHandleTopLeft.className = "share-resize-handle share-resize-handle-tl";
  resizeHandleTopLeft.dataset.corner = "tl";
  resizeHandleTopLeft.setAttribute("aria-hidden", "true");
  resizeHandleTopLeft.title = "Redimensionner";
  tile.append(resizeHandle, resizeHandleTopLeft);
  // V35.0 : retrait du fond vert, réglable tuile par tuile (jamais appliqué aux caméras de scène).
  if (!tile.classList.contains("scene-camera-tile") && !tile.classList.contains("wb-tile") && !tile.querySelector(".chroma-toggle-btn")) {
    const chromaButton = document.createElement("button");
    chromaButton.type = "button";
    chromaButton.className = "share-visibility-btn chroma-toggle-btn";
    chromaButton.textContent = "Fond vert";
    chromaButton.title = "Retirer le fond vert de ce partage chez moi (seuil et lissage dans Réglages)";
    chromaButton.setAttribute("aria-pressed", "false");
    chromaButton.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleChromaKey(tile);
    });
    tile.append(chromaButton);
  }
  tile.addEventListener("click", () => bringShareTileToFront(tile));
  tile.addEventListener("dblclick", (event) => handleShareTileDoubleClick(tile, event));
  tile.addEventListener("wheel", (event) => handleShareTileWheel(tile, event), { passive: false });
  // Le clic milieu ne doit pas lancer le défilement automatique du navigateur pendant le déplacement dans l'image.
  tile.addEventListener("mousedown", (event) => {
    if (event.button === 1 && isShareTileZoomed(tile)) event.preventDefault();
  });
  bindShareTilePointerControls(tile, [resizeHandle, resizeHandleTopLeft]);
}

function registerShareTile(tile, key) {
  if (!tile) return;
  tile.dataset.shareKey = key;
  if (!sharePriorities.has(key)) {
    const highest = Math.max(-1, ...Array.from(sharePriorities.values()));
    sharePriorities.set(key, highest + 1);
  }
  ensureShareTileChrome(tile);
  // Session 19 : un partage qui arrive (le mien ou celui d'un autre) passe au premier plan, sauf si un partage est en plein écran.
  const isNewShare = !shareLayouts.has(key) && /^(remote|local)-/.test(key);
  let layout = shareLayouts.get(key);
  if (layout) {
    layout = applyShareLayout(tile, layout);
    shareLayouts.set(key, layout);
  } else {
    // Nouveau partage (le mien comme celui d'un autre) : emplacement libre à 50 %, sans toucher aux partages déjà là.
    layout = applyShareLayout(tile, findFreeShareLayout(tile));
    shareLayouts.set(key, layout);
  }
  applySharePriorityZIndices();
  if (isNewShare && !maximizedShareTile) bringShareTileToFront(tile);
  updateShareStageState();
}

function forgetShareTile(tile) {
  if (!tile) return;
  const key = tile.dataset.shareKey;
  const layout = key ? shareLayouts.get(key) : null;
  if (key && layout && !layout.manual) {
    shareLayouts.delete(key);
  }
  if (key) sharePriorities.delete(key);
}

function cleanupShareLayoutsForPeer(peerId) {
  const prefix = `remote-${peerId}-`;
  Array.from(shareLayouts.keys()).forEach((key) => {
    if (key.startsWith(prefix)) shareLayouts.delete(key);
  });
  Array.from(sharePriorities.keys()).forEach((key) => {
    if (key.startsWith(prefix)) sharePriorities.delete(key);
  });
}

// Le pair au plus petit identifiant relance l'offre : évite deux offres croisées.
function isRecoveryInitiator(peerId) {
  return String(localPeerId) < String(peerId);
}

function clearPeerDisconnectTimer(peerId) {
  const timer = peerDisconnectTimers.get(peerId);
  if (timer) clearTimeout(timer);
  peerDisconnectTimers.delete(peerId);
}

function handlePeerConnectionState(peerId, pc) {
  if (peers.get(peerId) !== pc) return;
  const state = pc.connectionState;
  if (state === "connected") {
    clearPeerDisconnectTimer(peerId);
    peerRecoveryAttempts.delete(peerId);
    // Filet de sécurité : une fois la liaison établie, on renvoie notre avatar (un envoi
    // précoce par la signalisation peut arriver avant que l'autre ait créé ma tuile).
    sendAvatarProfile(peerId);
    if (peersToReannounce.delete(peerId)) {
      shareSources.forEach((source) => {
        socket.emit("signal", { to: peerId, data: { type: "share-started", slot: source.slot } });
      });
    }
    return;
  }
  if (state === "disconnected") {
    // État souvent transitoire : on laisse le navigateur se rétablir seul.
    if (peerDisconnectTimers.has(peerId)) return;
    peerDisconnectTimers.set(
      peerId,
      setTimeout(() => {
        peerDisconnectTimers.delete(peerId);
        if (peers.get(peerId) === pc && pc.connectionState === "disconnected") {
          recoverPeer(peerId, pc).catch((err) => console.error("Reprise du pair impossible:", err));
        }
      }, PEER_DISCONNECT_GRACE_MS)
    );
    return;
  }
  if (state === "failed") {
    clearPeerDisconnectTimer(peerId);
    recoverPeer(peerId, pc).catch((err) => console.error("Reprise du pair impossible:", err));
  }
}

async function recoverPeer(peerId, pc) {
  if (peers.get(peerId) !== pc || !socket.connected || !joinedRoomCode) return;
  const attempts = (peerRecoveryAttempts.get(peerId) || 0) + 1;
  peerRecoveryAttempts.set(peerId, attempts);
  peersToReannounce.add(peerId);

  if (attempts > PEER_MAX_RECOVERY_ATTEMPTS) {
    // Dernier recours : on se réinscrit à la salle, tout le monde reconstruit.
    peerRecoveryAttempts.delete(peerId);
    setMediaStatus("Connexion instable : réinscription à la salle…");
    rejoinRoom();
    return;
  }

  if (isRecoveryInitiator(peerId)) {
    if (attempts === 1 && typeof pc.restartIce === "function" && pc.signalingState === "stable") {
      // Étape 1 : simple redémarrage ICE, sans casser les flux.
      try {
        pc.restartIce();
        const offer = await pc.createOffer({ iceRestart: true });
        await pc.setLocalDescription(offer);
        socket.emit("signal", { to: peerId, data: { type: "sdp", sdp: pc.localDescription } });
      } catch (error) {
        console.warn("restartIce a échoué, reconstruction de la connexion:", error);
        await rebuildPeerConnection(peerId);
        return;
      }
    } else {
      await rebuildPeerConnection(peerId);
      return;
    }
  }
  // Si la reprise n'aboutit pas dans le délai, on passe à l'étape suivante.
  clearPeerDisconnectTimer(peerId);
  peerDisconnectTimers.set(
    peerId,
    setTimeout(() => {
      peerDisconnectTimers.delete(peerId);
      const current = peers.get(peerId);
      if (current && current.connectionState !== "connected") {
        recoverPeer(peerId, current).catch((err) => console.error("Reprise du pair impossible:", err));
      }
    }, PEER_RECOVERY_TIMEOUT_MS)
  );
}

// Reconstruit uniquement la connexion WebRTC : la ligne participant, l'avatar
// et les réglages locaux (volume, scène) sont conservés.
async function resetPeerConnection(peerId) {
  const pc = peers.get(peerId);
  clearPeerDisconnectTimer(peerId);
  if (pc) {
    pc.onconnectionstatechange = null;
    pc.close();
  }
  peers.delete(peerId);
  audioSenders.delete(peerId);
  videoSenders.delete(peerId);
  shareSenders.delete(peerId);
  shareTransceivers.delete(peerId);
  shareSetup.delete(peerId);
  shareAudioSenders.delete(peerId);
  pendingIceCandidates.delete(peerId);
  for (let slot = 0; slot < MAX_SCREEN_SHARES; slot += 1) removeRemoteShare(peerId, slot);
}

async function rebuildPeerConnection(peerId) {
  if (!remoteVideos.has(peerId)) return;
  await resetPeerConnection(peerId);
  peersToReannounce.add(peerId);
  if (isRecoveryInitiator(peerId)) {
    await callPeer(peerId);
  } else {
    // L'autre côté enverra l'offre ; filet de sécurité si elle n'arrive pas.
    peerDisconnectTimers.set(
      peerId,
      setTimeout(() => {
        peerDisconnectTimers.delete(peerId);
        const current = peers.get(peerId);
        if (!current || current.connectionState !== "connected") {
          const attempts = (peerRecoveryAttempts.get(peerId) || 0) + 1;
          peerRecoveryAttempts.set(peerId, attempts);
          if (attempts > PEER_MAX_RECOVERY_ATTEMPTS) {
            peerRecoveryAttempts.delete(peerId);
            rejoinRoom();
          } else {
            rebuildPeerConnection(peerId).catch(() => {});
          }
        }
      }, PEER_RECOVERY_TIMEOUT_MS)
    );
  }
}

function newRtcPeerConnection() {
  // Une entrée TURN invalide fait lever une exception ici : sans ce filet, aucune connexion ne se crée et on
  // n'entend plus personne (alors que les avatars et les sons du site marchent). On retombe alors sur STUN seul.
  try {
    return new RTCPeerConnection(RTC_CONFIG);
  } catch (error) {
    console.warn("Configuration TURN refusée par le navigateur, repli sur STUN seul :", error);
    RTC_CONFIG = { iceServers: DEFAULT_ICE_SERVERS };
    setMediaStatus("TURN invalide ignoré : connexion directe uniquement (voir turn.json).");
    return new RTCPeerConnection(RTC_CONFIG);
  }
}

// Rend visible un échec TURN (sinon il reste silencieux : « ça ne marche pas » sans savoir pourquoi).
function describeTurnError(event, relayForced) {
  const url = String((event && event.url) || "");
  if (!/^turns?:/i.test(url)) return "";
  const code = Number(event.errorCode);
  if (code === 401) return "TURN : identifiants refusés (erreur 401). Vérifie le nom d'utilisateur et le mot de passe dans turn.json.";
  if (relayForced) return `TURN : serveur injoignable (${url}, erreur ${code || "?"}). Réseau ou pare-feu qui bloque ce port ?`;
  return "";
}

// V36.23 : Firefox réclame de l'Opus stéréo (stereo=1) ; le micro partait alors sur deux canaux et pouvait
// n'arriver que dans une oreille. On impose le mono sur la première section audio (le micro), pas sur le son des partages.
function forceMonoMic(description) {
  const parts = String(description.sdp || "").split(/(?=^m=)/m);
  const mic = parts.findIndex((part) => part.startsWith("m=audio"));
  const opus = mic < 0 ? null : /^a=rtpmap:(\d+) opus\//im.exec(parts[mic]);
  if (!opus) return description;
  parts[mic] = parts[mic].replace(new RegExp(`^(a=fmtp:${opus[1]} )([^\\r\\n]*)`, "m"), (line, head, params) =>
    head + params.split(";").filter((p) => p && !/^\s*(sprop-)?stereo=/.test(p)).concat("stereo=0", "sprop-stereo=0").join(";"));
  return { type: description.type, sdp: parts.join("") };
}

function createPeerConnection(peerId, options = {}) {
  const pc = newRtcPeerConnection();
  let turnErrorShown = false;
  let relayFound = false;
  if (pc.addEventListener) pc.addEventListener("icecandidate", (event) => { if (event.candidate && event.candidate.type === "relay") relayFound = true; });
  pc.onicecandidateerror = (event) => {
    const message = describeTurnError(event, RTC_CONFIG.iceTransportPolicy === "relay");
    if (!message) return;
    console.warn(message, event.errorText || "");
    if (turnErrorShown) return;
    turnErrorShown = true;
    // V35.23 : une adresse TURN en échec (701) est normale si une autre fonctionne ; on n'alerte que sans aucun relais.
    setTimeout(() => { if (!relayFound && !Array.from(peers.values()).some((p) => p.connectionState === "connected") && pc.connectionState !== "connected" && pc.connectionState !== "closed") setMediaStatus(message); }, 8000);
  };
  openPeerStateChannel(pc, peerId);

  // Relais forcé (lanceur « avec TURN ») : si le TURN ne donne aucun candidat relay, ou si la connexion n'aboutit
  // pas en quelques secondes, on repasse automatiquement en connexion directe plutôt que de rester sans son.
  if (RTC_CONFIG.iceTransportPolicy === "relay") {
    let relayCandidates = 0;
    let relayTimer = null;
    const stopRelayWatch = () => { if (relayTimer) { clearTimeout(relayTimer); relayTimer = null; } };
    const giveUpRelay = (reason) => {
      stopRelayWatch();
      if (peers.get(peerId) !== pc || RTC_CONFIG.iceTransportPolicy !== "relay") return;
      console.warn("TURN inutilisable, repli sur la connexion directe :", reason);
      RTC_CONFIG = { iceServers: RTC_CONFIG.iceServers };
      setMediaStatus("TURN inutilisable (" + reason + ") : connexion directe à la place. Teste ton TURN sur /turn-test.html");
      rebuildPeerConnection(peerId).catch(() => {});
    };
    pc.addEventListener("icecandidate", (event) => { if (event.candidate && event.candidate.type === "relay") relayCandidates += 1; });
    pc.addEventListener("icegatheringstatechange", () => {
      if (pc.iceGatheringState === "complete" && relayCandidates === 0) giveUpRelay("aucun candidat relais obtenu");
    });
    pc.addEventListener("connectionstatechange", () => {
      if (pc.connectionState === "connected" || pc.connectionState === "closed") stopRelayWatch();
    });
    relayTimer = setTimeout(() => {
      if (pc.connectionState !== "connected") giveUpRelay("pas de connexion après 12 s");
    }, 12000);
  }

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      socket.emit("signal", { to: peerId, data: { type: "ice", candidate: event.candidate } });
    }
  };

  // Aucun onnegotiationneeded : l'offre initiale est créée explicitement par
  // callPeer(), puis les pistes sont remplacées via replaceTrack() (sans
  // renégociation). Cela évite les offres concurrentes entre les deux pairs.

  pc.ontrack = async (event) => {
    if (event.track.kind === "audio") {
      let peerShareAudioSenders = shareAudioSenders.get(peerId);
      if (!peerShareAudioSenders) {
        // Le pair qui répond n'a pas encore associé ses transmetteurs :
        // on les déduit de l'offre distante (le premier audio est le micro).
        const audioTransceivers = pc.getTransceivers().filter(
          (t) => t.receiver.track && t.receiver.track.kind === "audio"
        );
        peerShareAudioSenders = audioTransceivers
          .slice(1, 1 + MAX_SCREEN_SHARES)
          .map((t) => t.sender);
      }
      const shareAudioSlot = event.transceiver
        ? peerShareAudioSenders.indexOf(event.transceiver.sender)
        : -1;
      if (shareAudioSlot >= 0) {
        const attachShareAudio = () => {
          const current = remoteShareAudio.get(peerId);
          if (!current || !current.has(shareAudioSlot)) {
            attachRemoteShareAudio(peerId, shareAudioSlot, event.track);
          }
        };
        // Le transmetteur audio existe dès la négociation. Si le pair arrête
        // puis relance son partage, l'entrée audio a été supprimée : on la
        // recrée au retour du média.
        event.track.addEventListener("unmute", attachShareAudio);
        attachShareAudio();
      } else {
        const audio = remoteAudio.get(peerId);
        if (audio) {
          teardownAudioBoost(`peer:${peerId}`);
          audio.srcObject = new MediaStream([event.track]);
          // Volume défini par le spectateur : prioritaire (sinon volume mémorisé d'une reconnexion rapide).
          const pendingPercent = Number(audio.dataset && audio.dataset.pendingPercent);
          const keptPercent = userVolumes.has(`peer:${peerId}`) ? userVolumes.get(`peer:${peerId}`) : pendingPercent;
          if (Number.isFinite(keptPercent) && (userVolumes.has(`peer:${peerId}`) || keptPercent > 100)) {
            audio.dataset.pendingPercent = "";
            syncParticipantVolumeUi(peerId, applyAudioVolume(`peer:${peerId}`, audio, keptPercent));
          }
          const resumeAudio = () => {
            if (typeof audio.play === "function") audio.play().catch(() => {});
          };
          if (event.track.muted) {
            event.track.addEventListener("unmute", resumeAudio);
          } else {
            resumeAudio();
          }
          await applySinkId(audio, activeSinkDeviceId);
        }
      }
      return;
    }
    if (event.track.kind !== "video") return;
    const stream = event.streams[0] || new MediaStream([event.track]);
    const peerStreamVideos = remoteVideos.get(peerId);
    if (!peerStreamVideos) return;
    let peerShareTransceivers = shareTransceivers.get(peerId);
    let peerShareSenders = shareSenders.get(peerId);
    if (!peerShareTransceivers) {
      // Même logique que pour l'audio : le premier transmetteur vidéo est la
      // caméra, les suivants correspondent aux partages d'écran.
      const videoTransceivers = pc.getTransceivers().filter(
        (t) => t.receiver.track && t.receiver.track.kind === "video"
      );
      peerShareTransceivers = videoTransceivers.slice(1, 1 + MAX_SCREEN_SHARES);
    }
    if (!peerShareSenders) {
      peerShareSenders = peerShareTransceivers.map((t) => t.sender);
    }
    let shareSlot = event.transceiver
      ? peerShareTransceivers.indexOf(event.transceiver)
      : -1;
    // Fallback 1: match by sender (utile si l'identité du transceiver change).
    if (shareSlot < 0 && event.transceiver?.sender) {
      shareSlot = peerShareSenders.indexOf(event.transceiver.sender);
    }
    // Fallback 2: match by mid (transceiver réutilisé après renégociation).
    if (shareSlot < 0 && event.transceiver?.mid) {
      shareSlot = peerShareTransceivers.findIndex(
        (t) => t.mid && t.mid === event.transceiver.mid
      );
    }
    const streamKey = shareSlot >= 0 ? `share-${shareSlot}` : "camera";

    const attachVideo = async () => {
      let video = peerStreamVideos.get(streamKey);
      if (!video) {
        if (shareSlot >= 0) {
          const tile = document.createElement("div");
          tile.className = "video-tile share-tile awaiting-frames";
          tile.tabIndex = 0;
          tile.setAttribute("role", "group");
          tile.setAttribute("aria-label", `Partage d'écran ${shareSlot + 1}`);
          const selectTile = () => {
            clearShareSelection(tile);
            tile.classList.add("selected");
          };
          tile.addEventListener("click", selectTile);
          tile.addEventListener("keydown", (keyEvent) => {
            if (keyEvent.key !== "Enter" && keyEvent.key !== " ") return;
            keyEvent.preventDefault();
            selectTile();
          });
          const extraVideo = document.createElement("video");
          extraVideo.autoplay = true;
          extraVideo.playsInline = true;
          extraVideo.muted = false;
          extraVideo.classList.add("screen-share");
          const label = document.createElement("span");
          label.className = "video-label share-label";
          label.textContent = formatShareLabel(peerId, shareSlot);
          label.dataset.peerId = peerId;
          label.dataset.shareSlot = String(shareSlot);
          const visibilityButton = document.createElement("button");
          visibilityButton.type = "button";
          visibilityButton.className = "share-visibility-btn";
          visibilityButton.textContent = "Masquer";
          visibilityButton.setAttribute("aria-pressed", "false");
          visibilityButton.title = "Masquer ce partage (il reste audible, une pastille permet de le réafficher)";
          visibilityButton.addEventListener("click", () => setShareTileHidden(tile, true));
          const qualityControl = document.createElement("label");
          qualityControl.className = "share-quality-control";
          qualityControl.title = `Qualité reçue du partage ${shareSlot + 1}`;
          const qualitySelect = document.createElement("select");
          qualitySelect.className = "share-quality-select";
          qualitySelect.setAttribute("aria-label", `Qualité reçue du partage ${shareSlot + 1}`);
          [
            ["auto", "Auto"],
            ["1080", "1080p"],
            ["720", "720p"],
            ["540", "540p"],
            ["360", "360p"],
            ["240", "240p"],
            ["140", "140p"],
          ].forEach(([value, text]) => {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = text;
            qualitySelect.appendChild(option);
          });
          const knownQuality = remoteShareQualities.get(`${peerId}:${shareSlot}`);
          qualitySelect.value = knownQuality || receivedShareQualityDefault;
          if (!knownQuality && receivedShareQualityDefault !== "auto") {
            requestRemoteShareQuality(peerId, shareSlot, receivedShareQualityDefault);
          }
          qualitySelect.addEventListener("change", () => {
            const selected = requestRemoteShareQuality(peerId, shareSlot, qualitySelect.value);
            qualitySelect.value = selected;
          });
          qualityControl.appendChild(qualitySelect);
          const shareSettings = document.createElement("div");
          shareSettings.className = "share-settings";
          shareSettings.append(qualityControl);
          const knownFps = remoteShareFps.get(`${peerId}:${shareSlot}`);
          if (!knownFps && receivedShareFpsDefault !== "auto") {
            requestRemoteShareFps(peerId, shareSlot, receivedShareFpsDefault);
          }
          const fpsControl = createShareFpsSelect(
            knownFps || receivedShareFpsDefault,
            (value) => requestRemoteShareFps(peerId, shareSlot, value),
            `Fluidité reçue du partage ${shareSlot + 1}`
          );
          shareSettings.append(fpsControl.control);
          makeShareLabelRenamable(
            label,
            () => shareNameKey(peerId, shareSlot),
            () => `${getParticipantBaseName(peerId)} ${shareSlot + 1}`
          );
          tile.append(extraVideo, label, visibilityButton, createShareFullscreenButton(tile), shareSettings);
          ensureRemoteShareAudioControls(peerId, shareSlot, tile);
          videoGrid.appendChild(tile);
          registerShareTile(tile, `remote-${peerId}-${shareSlot}`);
          remoteTiles.get(peerId).push(tile);
          applyShareColor(tile, peerColorFor(peerId));
          setTimeout(() => reattachRemoteShareAudio(peerId, shareSlot), 0);
          applyPeerScenePreferences(peerId);
          video = extraVideo;
        } else {
          video = peerStreamVideos.get("camera") || peerStreamVideos.get("primary");
        }
        peerStreamVideos.set(streamKey, video);
        if (shareSlot >= 0) updateSceneChoiceControls(peerId);
      }
      if (!video) return;
      video.srcObject = stream;
      if (shareSlot >= 0) {
        const tile = video.closest(".share-tile");
        const revealTile = () => {
          if (video.videoWidth > 0 && tile) tile.classList.remove("awaiting-frames");
        };
        video.addEventListener("loadedmetadata", revealTile, { once: true });
        video.addEventListener("resize", revealTile, { once: true });
        revealTile();
        // Un partage qui arrive « muet » ne démarrait parfois jamais chez les autres : on relance la lecture dès que des images arrivent.
        const resumeShare = () => {
          if (video.srcObject !== stream) return;
          if (typeof video.play === "function") video.play().catch(() => {});
          revealTile();
        };
        event.track.addEventListener("unmute", resumeShare);
        if (!event.track.muted) resumeShare();
      }
      if (shareSlot < 0) {
        video.classList.add("hidden");
        updateRemoteAvatar(peerId);
        syncSceneCameraTile(peerId);
        const resumeVideo = () => {
          if (typeof video.play === "function") video.play().catch(() => {});
        };
        if (event.track.muted) {
          event.track.addEventListener("unmute", resumeVideo);
        } else {
          resumeVideo();
        }
      }
      await applySinkId(video, activeSinkDeviceId);
      if (!video.dataset.remoteTrackEndedBound) {
        video.dataset.remoteTrackEndedBound = "true";
        event.track.addEventListener("ended", () => {
          if (video.srcObject !== stream) return;
          video.srcObject = null;
          const currentVideos = remoteVideos.get(peerId);
          if (!currentVideos || video !== currentVideos.get(streamKey)) return;
          if (shareSlot >= 0) {
            removeRemoteShare(peerId, shareSlot);
            return;
          }
          currentVideos.delete(streamKey);
          const tile = video.closest(".video-tile");
          if (tile && tile !== remoteTiles.get(peerId)[0]) {
            tile.remove();
            const tiles = remoteTiles.get(peerId);
            tiles.splice(tiles.indexOf(tile), 1);
          }
        }, { once: true });
      }
    };

    if (shareSlot >= 0) {
      // Le transmetteur de partage existe dès la négociation, mais le média
      // n'arrive que lorsque le pair lance réellement son partage. On attend
      // donc l'événement "unmute" avant de créer la tuile (et on le réécoute
      // pour les partages suivants sur le même transmetteur).
      event.track.addEventListener("unmute", () => {
        attachVideo().catch((err) => {
          console.error("Erreur affichage du partage distant:", err);
        });
      });
      if (event.track.muted) return;
    }

    await attachVideo();
  };

  pc.onconnectionstatechange = () => handlePeerConnectionState(peerId, pc);

  peers.set(peerId, pc);
  if (options.answerer) {
    // Les transmetteurs seront associés aux m-lines de l'offre distante dans
    // bindLocalMediaTransceivers(), après setRemoteDescription().
    shareSetup.set(peerId, Promise.resolve());
  } else {
    setupLocalMediaTransceivers(pc, peerId);
  }
  return pc;
}

function setupLocalMediaTransceivers(pc, peerId) {
  const cameraTrack = localStream && localStream.getVideoTracks()[0];
  const audioTrack = localStream && localStream.getAudioTracks()[0];
  const audioSender = audioTrack
    ? pc.addTrack(audioTrack, localStream)
    : pc.addTransceiver("audio", { direction: "sendrecv" }).sender;
  const videoSender = cameraTrack
    ? pc.addTrack(cameraTrack, localStream)
    : pc.addTransceiver("video", { direction: "sendrecv" }).sender;
  const peerShareTransceivers = Array.from({ length: MAX_SCREEN_SHARES }, () =>
    pc.addTransceiver("video", { direction: "sendrecv" })
  );
  const peerShareSenders = peerShareTransceivers.map((t) => t.sender);
  const peerShareAudioSenders = Array.from({ length: MAX_SCREEN_SHARES }, () =>
    pc.addTransceiver("audio", { direction: "sendrecv" }).sender
  );

  audioSenders.set(peerId, audioSender);
  videoSenders.set(peerId, videoSender);
  shareSenders.set(peerId, peerShareSenders);
  shareTransceivers.set(peerId, peerShareTransceivers);
  shareAudioSenders.set(peerId, peerShareAudioSenders);
  shareSetup.set(peerId, Promise.all(Array.from(shareSources.values()).flatMap((source) => [
    peerShareSenders[source.slot].replaceTrack(source.track),
    peerShareAudioSenders[source.slot].replaceTrack(source.audioTrack || null),
  ])));
  reapplyPendingShareQualities();
}

async function bindLocalMediaTransceivers(pc, peerId) {
  const audioTrack = localStream && localStream.getAudioTracks()[0];
  const cameraTrack = localStream && localStream.getVideoTracks()[0];
  const transceivers = pc.getTransceivers();
  const audioTransceivers = transceivers.filter(
    (t) => t.receiver.track && t.receiver.track.kind === "audio"
  );
  const videoTransceivers = transceivers.filter(
    (t) => t.receiver.track && t.receiver.track.kind === "video"
  );
  const micTransceiver = audioTransceivers.shift() || null;
  const cameraTransceiver = videoTransceivers.shift() || null;
  const shareVideoTransceivers = videoTransceivers.slice(0, MAX_SCREEN_SHARES);
  const shareAudioTransceivers = audioTransceivers.slice(0, MAX_SCREEN_SHARES);

  if (micTransceiver) {
    micTransceiver.direction = "sendrecv";
    if (audioTrack) await micTransceiver.sender.replaceTrack(audioTrack);
    audioSenders.set(peerId, micTransceiver.sender);
  }
  if (cameraTransceiver) {
    cameraTransceiver.direction = "sendrecv";
    if (cameraTrack) await cameraTransceiver.sender.replaceTrack(cameraTrack);
    videoSenders.set(peerId, cameraTransceiver.sender);
  }

  const peerShareSenders = shareVideoTransceivers.map((transceiver) => {
    transceiver.direction = "sendrecv";
    return transceiver.sender;
  });
  const peerShareAudioSenders = shareAudioTransceivers.map((transceiver) => {
    transceiver.direction = "sendrecv";
    return transceiver.sender;
  });
  shareTransceivers.set(peerId, shareVideoTransceivers);
  shareSenders.set(peerId, peerShareSenders);
  shareAudioSenders.set(peerId, peerShareAudioSenders);

  const setupTasks = [];
  shareSources.forEach((source) => {
    const videoSender = peerShareSenders[source.slot];
    const audioSender = peerShareAudioSenders[source.slot];
    if (videoSender) setupTasks.push(videoSender.replaceTrack(source.track));
    if (audioSender) setupTasks.push(audioSender.replaceTrack(source.audioTrack || null));
  });
  const setup = Promise.all(setupTasks);
  shareSetup.set(peerId, setup);
  await setup;
  reapplyPendingShareQualities();
}

function reattachRemoteShareAudio(peerId, slot) {
  const pc = peers.get(peerId);
  if (!pc || typeof pc.getTransceivers !== "function") return;
  const senders = shareAudioSenders.get(peerId);
  const transceivers = pc.getTransceivers();
  let transceiver = senders && senders[slot] ? transceivers.find((t) => t.sender === senders[slot]) : null;
  if (!transceiver) {
    // Même déduction que dans ontrack : le premier audio est le micro, les suivants les partages.
    const audioTransceivers = transceivers.filter((t) => t.receiver && t.receiver.track && t.receiver.track.kind === "audio");
    transceiver = audioTransceivers[1 + slot] || null;
  }
  const track = transceiver && transceiver.receiver && transceiver.receiver.track;
  if (!track || track.readyState === "ended") return;
  const existing = remoteShareAudio.get(peerId)?.get(slot);
  if (existing) {
    if (existing.audio.srcObject && typeof existing.audio.play === "function" && existing.audio.paused) {
      existing.audio.play().catch(() => {});
    }
    return;
  }
  attachRemoteShareAudio(peerId, slot, track);
}

function attachRemoteShareAudio(peerId, slot, track) {
  let peerAudios = remoteShareAudio.get(peerId);
  if (!peerAudios) {
    peerAudios = new Map();
    remoteShareAudio.set(peerId, peerAudios);
  }
  let shareAudio = peerAudios.get(slot);
  if (!shareAudio) {
    const audio = document.createElement("audio");
    audio.autoplay = true;
    audio.playsInline = true;
    audio.volume = 1;
    audio.hidden = true;
    shareAudioEls.add(audio);
    if (sharesMuted) { preDeafenMuted.set(audio, false); audio.muted = true; }
    shareAudio = { audio, controls: null };
    peerAudios.set(slot, shareAudio);
  }
  const mediaStream = new MediaStream([track]);
  const shareVolumeKey = `share:${peerId}:${slot}`;
  teardownAudioBoost(shareVolumeKey);
  shareAudio.audio.srcObject = mediaStream;
  // Le volume choisi par le spectateur est conservé quand l'autre relance ou modifie son partage.
  const memShareVolume = userVolumes.has(shareVolumeKey) ? userVolumes.get(shareVolumeKey) : recallAudioMemory("vol", shareVolumeKey);
  if (typeof memShareVolume === "number") {
    applyAudioVolume(shareVolumeKey, shareAudio.audio, memShareVolume);
  } else {
    shareAudio.audio.volume = 1;
  }
  if (recallAudioMemory("mute", `share:${peerId}:${slot}`) === true) toggleAudioMuteCore(`share:${peerId}:${slot}`, shareAudio.audio);
  const resumeShareAudio = () => {
    if (typeof shareAudio.audio.play === "function") {
      shareAudio.audio.play().catch(() => {});
    }
  };
  if (track.muted) {
    track.addEventListener("unmute", resumeShareAudio);
  } else {
    resumeShareAudio();
  }
  const video = remoteVideos.get(peerId)?.get(`share-${slot}`);
  const tile = video && video.closest(".share-tile");
  if (tile) ensureRemoteShareAudioControls(peerId, slot, tile);
  track.addEventListener("ended", () => {
    if (shareAudio.audio.srcObject !== mediaStream) return;
    teardownAudioBoost(`share:${peerId}:${slot}`);
    shareAudio.audio.srcObject = null;
    if (shareAudio.controls) shareAudio.controls.remove();
    const current = remoteShareAudio.get(peerId);
    if (current && current.get(slot) === shareAudio) {
      current.delete(slot);
      if (current.size === 0) remoteShareAudio.delete(peerId);
    }
  }, { once: true });
}

function ensureRemoteShareAudioControls(peerId, slot, tile) {
  const shareAudio = remoteShareAudio.get(peerId)?.get(slot);
  if (!shareAudio || shareAudio.controls) return;
  const controls = document.createElement("div");
  controls.className = "share-audio-controls";
  controls.dataset.peerId = peerId;
  controls.dataset.shareSlot = String(slot);
  controls.setAttribute("aria-label", `Commandes audio du partage ${slot + 1}`);
  const label = document.createElement("label");
  label.textContent = `Son ${slot + 1}`;
  label.setAttribute("for", `share-audio-volume-${peerId}-${slot}`);
  const muteButton = document.createElement("button");
  muteButton.type = "button";
  muteButton.textContent = "Couper";
  muteButton.setAttribute("aria-label", `Couper l'audio du partage ${slot + 1}`);
  muteButton.setAttribute("aria-pressed", "false");
  if (recallAudioMemory("mute", `share:${peerId}:${slot}`) === true) {
    muteButton.textContent = "Réactiver";
    muteButton.setAttribute("aria-pressed", "true");
  }
  muteButton.addEventListener("click", () => {
    const muted = toggleAudioMute(`share:${peerId}:${slot}`, shareAudio.audio);
    muteButton.textContent = muted ? "Réactiver" : "Couper";
    muteButton.setAttribute(
      "aria-label",
      `${muted ? "Réactiver" : "Couper"} l'audio du partage ${slot + 1}`
    );
    muteButton.setAttribute("aria-pressed", String(muted));
  });
  const volume = document.createElement("input");
  volume.id = `share-audio-volume-${peerId}-${slot}`;
  volume.type = "range";
  volume.min = "0";
  volume.max = String(VOLUME_SLIDER_MAX_PERCENT);
  volume.step = "1";
  bindVolumeSnap(volume);
  const memShare = userVolumes.has(`share:${peerId}:${slot}`) ? userVolumes.get(`share:${peerId}:${slot}`) : recallAudioMemory("vol", `share:${peerId}:${slot}`);
  volume.value = String(Math.min(VOLUME_SLIDER_MAX_PERCENT, typeof memShare === "number" ? memShare : Math.round(shareAudio.audio.volume * 100)));
  volume.setAttribute("aria-label", `Volume de l'audio du partage ${slot + 1}`);
  const volumeValue = document.createElement("output");
  volumeValue.className = "share-audio-volume-value";
  volumeValue.textContent = `${volume.value}%`;
  // Saisie manuelle : seule façon de dépasser 200 % (jusqu'à VOLUME_MAX_PERCENT).
  const volumeNumber = document.createElement("input");
  volumeNumber.type = "number";
  volumeNumber.className = "share-audio-volume-number";
  volumeNumber.min = "0";
  volumeNumber.max = String(VOLUME_MAX_PERCENT);
  volumeNumber.step = "1";
  volumeNumber.inputMode = "numeric";
  volumeNumber.value = volume.value;
  volumeNumber.setAttribute("aria-label", `Volume personnalisé de l'audio du partage ${slot + 1} en pourcentage`);
  volumeNumber.title = `Valeur personnalisée (0 à ${VOLUME_MAX_PERCENT} %) : la barre s'arrête à ${VOLUME_SLIDER_MAX_PERCENT} %`;
  const applyShareVolume = (requested) => {
    const percentage = applyAudioVolume(`share:${peerId}:${slot}`, shareAudio.audio, requested);
    volume.value = String(percentage);
    volumeNumber.value = String(percentage);
    volumeValue.textContent = `${percentage}%`;
  };
  volume.addEventListener("input", () => applyShareVolume(readVolumeSlider(volume)));
  volumeNumber.addEventListener("input", () => {
    if (volumeNumber.value === "") return;
    const requested = Number(volumeNumber.value);
    if (Number.isFinite(requested)) applyShareVolume(requested);
  });
  volumeNumber.addEventListener("change", () => {
    if (volumeNumber.value === "") applyShareVolume(Number(volume.value));
  });
  controls.append(label, muteButton, volume, volumeValue, volumeNumber, shareAudio.audio);
  tile.appendChild(controls);
  shareAudio.controls = controls;
}

function addRemoteVideo(peerId, name) {
  if (remoteVideos.has(peerId)) return;
  ensureLocalParticipantRow();

  const tile = document.createElement("div");
  tile.className = "video-tile avatar-tile";
  tile.id = `tile-${peerId}`;
  const video = document.createElement("video");
  video.id = `video-${peerId}`;
  video.autoplay = true;
  video.playsInline = true;
  video.classList.add("hidden");
  const avatarFallback = document.createElement("div");
  avatarFallback.className = "avatar-fallback";
  applyDefaultAvatar(avatarFallback, name || peerId);
  const avatarImage = document.createElement("img");
  avatarImage.className = "avatar-view hidden";
  avatarImage.alt = "Avatar du participant";

  const label = document.createElement("span");
  label.className = "video-label";
  label.textContent = displayName(name || peerId.slice(0, 6));

  tile.append(avatarFallback, avatarImage, video, label);
  avatarStrip.appendChild(tile);
  remoteVideos.set(peerId, new Map([["primary", video], ["camera", video]]));
  remoteTiles.set(peerId, [tile]);
  const audio = document.createElement("audio");
  audio.autoplay = true;
  audio.playsInline = true;
  audio.volume = 1;
  audio.hidden = true;
  remoteAudio.set(peerId, audio);
  rememberPeerName(peerId, name || "");
  // Session 25 : volume / muet / positions de partage retrouvés après une déco-reco rapide.
  const memVolume = recallAudioMemory("vol", `peer:${peerId}`);
  const memMuted = recallAudioMemory("mute", `peer:${peerId}`) === true;
  if (typeof memVolume === "number") {
    audio.volume = Math.min(1, memVolume / 100);
    audio.dataset.pendingPercent = String(memVolume);
  }
  if (memMuted) audio.muted = true;
  restorePeerShareLayouts(peerId);
  const row = createParticipantRow(peerId, name || peerId.slice(0, 6), audio);
  participantRows.set(peerId, row);
  participantsList.appendChild(row);
  if (memMuted) syncParticipantMuteUi(peerId, true);
  if (typeof memVolume === "number") syncParticipantVolumeUi(peerId, memVolume);
  syncChatTargets();
  updateRemoteAvatar(peerId);
  renderRemoteStateBadges(peerId);
  setRemoteCameraState(peerId, remoteCameraStates.get(peerId) || false);
  updateParticipantCount();
  applyAvatarOrder();
}

function removePeer(peerId) {
  rememberPeerShareLayouts(peerId);
  clearPeerDisconnectTimer(peerId);
  peerRecoveryAttempts.delete(peerId);
  peersToReannounce.delete(peerId);
  const pc = peers.get(peerId);
  if (pc) {
    pc.onconnectionstatechange = null;
    pc.close();
    peers.delete(peerId);
    audioSenders.delete(peerId);
    videoSenders.delete(peerId);
    shareSenders.delete(peerId);
    shareTransceivers.delete(peerId);
    shareSetup.delete(peerId);
    shareAudioSenders.delete(peerId);
    pendingIceCandidates.delete(peerId);
  }
  peerStateChannels.delete(peerId);
  (remoteTiles.get(peerId) || []).forEach((tile) => tile.remove());
  remoteTiles.delete(peerId);
  const sceneCameraTile = sceneCameraTiles.get(peerId);
  if (sceneCameraTile) {
    forgetShareTile(sceneCameraTile);
    sceneCameraTile.remove();
    sceneCameraTiles.delete(peerId);
  }
  localScenePreferences.delete(peerId);
  cleanupShareLayoutsForPeer(peerId);
  remoteVideos.delete(peerId);
  remoteAvatarProfiles.delete(peerId);
  peerColors.delete(peerId);
  peerColorDefined.delete(peerId);
  fallbackPeerColors.delete(peerId);
  remoteSpeakingStates.delete(peerId);
  remoteCameraStates.delete(peerId);
  hiddenRemoteCameras.delete(peerId);
  const audio = remoteAudio.get(peerId);
  if (audio) audio.srcObject = null;
  remoteAudio.delete(peerId);
  teardownAudioBoost(`peer:${peerId}`);
  const shareAudio = remoteShareAudio.get(peerId);
  if (shareAudio) {
    shareAudio.forEach(({ audio, controls }, slot) => {
      audio.srcObject = null;
      teardownAudioBoost(`share:${peerId}:${slot}`);
      if (controls) controls.remove();
    });
  }
  remoteShareAudio.delete(peerId);
  clearRemoteShareQualities(peerId);
  Array.from(pendingShareQualities.keys()).forEach((key) => {
    if (key.startsWith(`${peerId}:`)) pendingShareQualities.delete(key);
  });
  const participantRow = participantRows.get(peerId);
  if (participantRow) participantRow.remove();
  participantRows.delete(peerId);
  syncChatTargets();
  updateParticipantCount();
  reflowAutoShareTiles();
  updateShareStageState();
}

async function replaceSenderTracks(senders, newTrack, rollbackTrack) {
  const changed = [];
  try {
    for (const sender of senders) {
      await sender.replaceTrack(newTrack);
      changed.push(sender);
    }
  } catch (error) {
    await Promise.all(changed.map((sender) =>
      sender.replaceTrack(rollbackTrack).catch((rollbackError) => {
        console.error("Erreur de restauration d'une piste WebRTC:", rollbackError);
      })
    ));
    throw error;
  }
}

function watchInputTrack(track, kind) {
  track.addEventListener("ended", () => {
    if (!localStream || !localStream.getTracks().includes(track)) return;

    if (kind === "audio") {
      handleAudioInputLost(track).catch((error) => {
        console.error("Erreur de gestion du micro débranché:", error);
        setMediaStatus("Le microphone a été débranché. Choisis un autre microphone.");
      });
      return;
    }
    localStream.removeTrack(track);
    activeCameraDeviceId = "";
    camEnabled = false;
    publishCameraState(false);
    sendAvatarProfile();
    setMediaStatus("La caméra a été débranchée. Choisis une autre caméra ou désactive-la.")
    replaceSenderTracks(videoSenders.values(), null, track).catch((error) => {
      console.error("Erreur de désactivation de la caméra WebRTC:", error);
      setMediaStatus("La caméra a été débranchée et sa piste distante n'a pas pu être arrêtée.")
    });
    localVideo.srcObject = localStream;
    updateControls();
    refreshInputDevices();
  }, { once: true });
}

async function switchAudioDevice(options) {
  // Un événement DOM passé en argument ne désactive pas la sauvegarde.
  const persist = !(options && options.persist === false);
  if (switchingAudioDevice || !localStream) return;
  switchingAudioDevice = true;
  const previousTrack = localStream.getAudioTracks()[0] || null;
  let newTrack;
  setMediaStatus("Changement de microphone…")
  try {
    const constraints = addPreferredDevice(
      getAudioFilterConstraints(),
      audioDeviceSelect.value
    );
    const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints, video: false });
    newTrack = stream.getAudioTracks()[0];
    stream.getTracks().filter((track) => track !== newTrack).forEach((track) => track.stop());
    if (!newTrack) throw new Error("Aucune piste micro n'a été fournie.");

    newTrack.enabled = micEnabled && !micGateClosed;
    await replaceSenderTracks(audioSenders.values(), newTrack, previousTrack);
    if (previousTrack) localStream.removeTrack(previousTrack);
    localStream.addTrack(newTrack);
    activeAudioDeviceId = newTrack.getSettings().deviceId || audioDeviceSelect.value;
    if (activeAudioDeviceId) audioDeviceSelect.value = activeAudioDeviceId;
    watchInputTrack(newTrack, "audio");
    if (previousTrack) previousTrack.stop();
    audioTrackCapabilities = typeof newTrack.getCapabilities === "function"
      ? newTrack.getCapabilities()
      : null;
    await startVoiceDetection(newTrack);
    setMediaStatus("")
    refreshAudioFilterControls();
    if (persist) saveDevicePreferences("audio");
    await refreshInputDevices();
  } catch (error) {
    if (newTrack && !localStream.getTracks().includes(newTrack)) newTrack.stop();
    audioDeviceSelect.value = activeAudioDeviceId || "";
    console.error("Erreur de changement de microphone:", error);
    setMediaStatus(`Microphone inchangé : ${getMediaAccessErrorMessage(error, "micro")}`)
    // Le choix de l'utilisateur reste mémorisé même si ce micro n'a pas pu s'ouvrir maintenant.
  } finally {
    switchingAudioDevice = false;
  }
}

async function applySinkId(element, deviceId) {
  if (!deviceId || typeof element.setSinkId !== "function") return;
  try {
    await element.setSinkId(deviceId);
  } catch (error) {
    console.error("Erreur de sélection du périphérique de sortie audio:", error);
  }
}

async function switchAudioOutputDevice() {
  if (!speakerDeviceSelect) return;
  const deviceId = speakerDeviceSelect.value;
  activeSinkDeviceId = deviceId;
  const mediaElements = document.querySelectorAll("video, audio");
  for (const element of mediaElements) {
    await applySinkId(element, deviceId);
  }
  saveDevicePreferences("speaker");
}

async function switchCameraDevice() {
  if (switchingCameraDevice || !localStream) return;
  switchingCameraDevice = true;
  const previousTrack = localStream.getVideoTracks()[0] || null;
  let newTrack = null;
  const constraints = getSelectedCameraConstraints();
  setMediaStatus(constraints === false ? "Désactivation de la caméra…" : "Changement de caméra…");
  try {
    if (constraints !== false) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: constraints });
      newTrack = stream.getVideoTracks()[0] || null;
      stream.getTracks().filter((track) => track !== newTrack).forEach((track) => track.stop());
      if (!newTrack) throw new Error("Aucune piste caméra n'a été fournie.");
      newTrack.enabled = previousTrack ? previousTrack.enabled : true;
    }

    await replaceSenderTracks(videoSenders.values(), newTrack, previousTrack);
    if (previousTrack) localStream.removeTrack(previousTrack);
    if (newTrack) {
      localStream.addTrack(newTrack);
      activeCameraDeviceId = newTrack.getSettings().deviceId || (
        cameraDeviceSelect.value === "__default__" ? "" : cameraDeviceSelect.value
      );
      watchInputTrack(newTrack, "video");
    } else {
      activeCameraDeviceId = "";
    }
    if (previousTrack) previousTrack.stop();
    camEnabled = Boolean(newTrack && newTrack.enabled);
    publishCameraState(camEnabled);
    sendAvatarProfile();
    if (activeCameraDeviceId) cameraDeviceSelect.value = activeCameraDeviceId;
    localVideo.srcObject = localStream;
    setMediaStatus("")
    updateControls();
    await refreshInputDevices();
    saveDevicePreferences("camera");
  } catch (error) {
    if (newTrack && !localStream.getTracks().includes(newTrack)) newTrack.stop();
    cameraDeviceSelect.value = activeCameraDeviceId || "__default__";
    console.error("Erreur de changement de caméra:", error);
    setMediaStatus(`Caméra inchangée : ${getMediaAccessErrorMessage(error, "caméra")}`)
  } finally {
    switchingCameraDevice = false;
  }
}

function updateParticipantCount() {
  const count = remoteVideos.size + 1;
  participantCount.textContent = `(${count})`;
}

function createParticipantRow(peerId, name, audio = null) {
  const row = document.createElement("div");
  row.className = "participant-row";
  row.dataset.peerId = peerId;
  if (!audio) row.classList.add("local");
  const nameButton = document.createElement("button");
  nameButton.type = "button";
  nameButton.className = "participant-name-button";
  nameButton.setAttribute("aria-expanded", "false");
  const nameLabel = document.createElement("span");
  nameLabel.className = "participant-name";
  nameLabel.textContent = displayName(name || "Anonyme");
  nameButton.appendChild(nameLabel);
  const details = document.createElement("div");
  details.className = "participant-details hidden";
  const menu = document.createElement("div");
  menu.className = "participant-overlay-menu";
  const ownOverlayButton = document.createElement("button");
  ownOverlayButton.type = "button";
  ownOverlayButton.textContent = "Copier lien OBS individuel";
  ownOverlayButton.addEventListener("click", () => {
    // L'identifiant est relu au clic : il reste valable après une reconnexion.
    const overlayId = overlayIdFor(peerId === localPeerId || !peerId ? localPeerId : peerId);
    if (!overlayId) {
      setMediaStatus("Lien OBS individuel indisponible pour le moment : réessaie dans un instant.");
      return;
    }
    announceOverlayServer();
    copyText(makeOverlayLink(roomCode, overlayId), ownOverlayButton, isLocalHostName(window.location.hostname) ? "Lien individuel copié (il ne change plus)" : "Lien fixe copié (localhost) : lance le lanceur chez toi");
  });
  menu.append(ownOverlayButton);
  nameButton.addEventListener("click", () => {
    const isOpen = details.classList.toggle("hidden");
    row.classList.toggle("open", !isOpen);
    nameButton.setAttribute("aria-expanded", String(!isOpen));
  });
  row.append(nameButton);

  if (audio) {
    // T14 : icônes à la place des mots « Couper » / « Réactiver » (état dans aria-pressed et le titre).
    const muteButton = document.createElement("button");
    muteButton.type = "button";
    muteButton.className = "participant-mute";
    setUiIcon(muteButton, "volume");
    muteButton.title = `Couper l'audio de ${name || "ce participant"}`;
    muteButton.setAttribute("aria-label", `Couper l'audio de ${name || "ce participant"}`);
    muteButton.setAttribute("aria-pressed", "false");
    muteButton.addEventListener("click", () => {
      const muted = toggleAudioMute(`peer:${peerId}`, audio);
      setUiIcon(muteButton, muted ? "volumeOff" : "volume");
      const label = muted ? `Réactiver l'audio de ${name || "ce participant"}` : `Couper l'audio de ${name || "ce participant"}`;
      muteButton.title = label;
      muteButton.setAttribute("aria-label", label);
      muteButton.setAttribute("aria-pressed", String(muted));
    });
    // T14 : icône de murmure à côté du participant (ouvre le murmure dans le chat).
    const whisperButton = document.createElement("button");
    whisperButton.type = "button";
    whisperButton.className = "participant-whisper-btn";
    setUiIcon(whisperButton, "whisper");
    whisperButton.title = `Murmurer à ${displayName(name || "ce participant")}`;
    whisperButton.setAttribute("aria-label", `Murmurer à ${displayName(name || "ce participant")}`);
    whisperButton.addEventListener("click", () => startWhisperTo(peerId));
    // T30 : œil à côté du pseudo pour afficher ou masquer son partage (visible seulement s'il partage).
    const shareEye = document.createElement("button");
    shareEye.type = "button";
    shareEye.className = "participant-share-eye hidden";
    setUiIcon(shareEye, "eye");
    shareEye.title = `Afficher ou masquer le partage de ${displayName(name || "ce participant")}`;
    shareEye.setAttribute("aria-label", shareEye.title);
    shareEye.setAttribute("aria-pressed", "true");
    shareEye.addEventListener("click", () => {
      const preferences = getScenePreferences(peerId);
      preferences.share = !preferences.share;
      applyPeerScenePreferences(peerId);
    });

    // Session 21 : flèche pour remonter son partage au premier plan (visible seulement s'il partage).
    const shareFront = document.createElement("button");
    shareFront.type = "button";
    shareFront.className = "participant-share-front hidden";
    setUiIcon(shareFront, "arrowUp");
    shareFront.title = `Remonter le partage de ${displayName(name || "ce participant")} au premier plan`;
    shareFront.setAttribute("aria-label", shareFront.title);
    shareFront.addEventListener("click", () => bringPeerShareToFront(peerId));

    // Caméra active chez ce participant : bouton pour la masquer / la réafficher (visible seulement si la fonction est activée).
    const camEye = document.createElement("button");
    camEye.type = "button";
    camEye.className = "participant-cam-eye hidden";
    setUiIcon(camEye, "camera");
    camEye.setAttribute("aria-pressed", "true");
    camEye.addEventListener("click", () => setRemoteCameraHidden(peerId, !hiddenRemoteCameras.has(peerId)));

    const volumeRow = document.createElement("div");
    volumeRow.className = "participant-volume-row";
    const volume = document.createElement("input");
    volume.type = "range";
    volume.min = "0";
    volume.max = String(VOLUME_SLIDER_MAX_PERCENT);
    volume.step = "1";
    bindVolumeSnap(volume);
    volume.value = String(Math.min(VOLUME_SLIDER_MAX_PERCENT, Math.round(audio.volume * 100)));
    volume.setAttribute("aria-label", `Volume de ${name || "ce participant"}`);
    volume.title = `Volume de ${name || "ce participant"}`;
    const volumeNumber = document.createElement("input");
    volumeNumber.type = "number";
    volumeNumber.min = "0";
    volumeNumber.max = String(VOLUME_MAX_PERCENT);
    volumeNumber.step = "1";
    volumeNumber.value = volume.value;
    volumeNumber.inputMode = "numeric";
    volumeNumber.setAttribute("aria-label", `Volume personnalisé de ${name || "ce participant"} en pourcentage`);
    volumeNumber.title = `Valeur personnalisée (0 à ${VOLUME_MAX_PERCENT} %) : la barre s'arrête à ${VOLUME_SLIDER_MAX_PERCENT} %, tape la valeur pour aller au-delà`;
    const suffix = document.createElement("span");
    suffix.className = "volume-suffix";
    suffix.textContent = "%";
    const applyVolume = (rawValue) => {
      const requested = Number(rawValue);
      if (!Number.isFinite(requested)) return;
      const percentage = applyAudioVolume(`peer:${peerId}`, audio, requested);
      volume.value = String(percentage);
      volumeNumber.value = String(percentage);
    };
    volume.addEventListener("input", () => applyVolume(readVolumeSlider(volume)));
    volumeNumber.addEventListener("input", () => {
      if (volumeNumber.value === "") return;
      applyVolume(volumeNumber.value);
    });
    volumeNumber.addEventListener("change", () => {
      if (volumeNumber.value === "") applyVolume(volume.value);
    });
    volumeRow.append(volume, volumeNumber, suffix);
    // J1 : murmure possible uniquement vers un pair distant. T30 : l'option « Partage dans la scène »
    // du détail est remplacée par l'œil de la ligne.
    details.append(volumeRow, menu, audio);
    // Toutes les actions (œil partage, caméra, message, muet) sur UNE seule ligne, à côté du pseudo.
    const actions = document.createElement("div");
    actions.className = "participant-actions";
    // Session 18 : l'expulsion n'est plus dans la ligne d'actions : bouton dans les réglages du participant,
    // à côté de « Copier lien OBS individuel » (visible seulement pour le créateur de la salle).
    const kickButton = document.createElement("button");
    kickButton.type = "button";
    kickButton.className = "participant-kick-btn" + (isRoomCreator() ? "" : " hidden");
    kickButton.innerHTML = `${uiIconSvg("kick")} `;
    kickButton.append("Expulser");
    kickButton.title = `Expulser ${displayName(name || "ce participant")} de la salle (créateur de la salle)`;
    kickButton.setAttribute("aria-label", kickButton.title);
    kickButton.addEventListener("click", () => requestKick(peerId, displayName(name || "ce participant")));
    menu.classList.add("has-kick");
    menu.append(kickButton);
    actions.append(shareEye, camEye, whisperButton, muteButton);
    shareEye.after(shareFront); // flèche « Remonter » juste à droite de l'œil
    row.append(actions);
  } else {
    // Ma ligne : un simple bloc pour choisir MA couleur (les autres ne peuvent pas la changer).
    details.append(createProfileColorBlock());
    if (LEGACY_AVATAR_SETTINGS_UI && localAvatarSettings) details.append(localAvatarSettings);
    details.append(menu);
  }

  row.append(details);
  return row;
}

// Session 30 : ordre des avatars et des participants commun à tous (fourni par le serveur).
let avatarOrder = [];
function tileForPeer(id) {
  if (id === localPeerId) return document.getElementById("local-tile");
  const tiles = remoteTiles.get(id);
  return tiles && tiles[0] ? tiles[0] : null;
}
function applyAvatarOrder() {
  avatarOrder.forEach((id, index) => {
    const tile = tileForPeer(id);
    if (tile) tile.style.order = String(index);
    const row = participantRows.get(id);
    if (row) row.style.order = String(index);
  });
}
function peerIdFromElement(element) {
  if (!element || !element.closest) return "";
  const tile = element.closest(".avatar-tile");
  if (tile) {
    if (tile.id === "local-tile") return localPeerId;
    const match = /^tile-(.+)$/.exec(tile.id);
    return match ? match[1] : "";
  }
  const row = element.closest(".participant-row, .participant");
  if (row) for (const [id, candidate] of participantRows) if (candidate === row) return id;
  return "";
}

// V35.0 : glisser un avatar de la bande du bas vers OBS crée directement une source navigateur.
// OBS lit « text/uri-list » ; les paramètres layer-name / layer-width / layer-height lui donnent le nom et la taille.
function obsSourceLinkFor(peerId) {
  const peerOverlayId = overlayIdFor(peerId);
  // Sans identifiant OBS individuel, le lien suivrait toute la salle : on refuse plutôt que de créer la mauvaise source.
  if (!peerOverlayId) return "";
  const url = new URL(makeOverlayLink(roomCode, peerOverlayId));
  const name = peerId === localPeerId ? (displayName(peerName) || "Moi") : (getParticipantBaseName(peerId) || "Participant");
  const tile = tileForPeer(peerId);
  // La source OBS est créée à la résolution de l'avatar, pas à celle de la petite tuile : agrandie dans OBS, elle devenait floue.
  const picture = tile && tile.querySelector(".avatar-view");
  const natural = picture && picture.naturalWidth ? picture : null;
  const width = Math.min(1080, Math.max(720, natural ? Math.max(natural.naturalWidth, natural.naturalHeight) : 0));
  const height = Math.min(1080, Math.round(natural ? (width * natural.naturalHeight) / natural.naturalWidth : width));
  url.searchParams.set("layer-name", `${name} — WebRTC`);
  url.searchParams.set("layer-width", String(width));
  url.searchParams.set("layer-height", String(height));
  return url.toString();
}
function refreshObsDraggableTiles() {
  document.querySelectorAll(".avatar-tile").forEach((tile) => {
    const id = peerIdFromElement(tile);
    tile.draggable = Boolean(id && overlayIdFor(id) && (joinedRoomCode || roomCode));
  });
}
document.addEventListener("pointerdown", refreshObsDraggableTiles, true);
document.addEventListener("dragstart", (event) => {
  const tile = event.target && event.target.closest ? event.target.closest(".avatar-tile") : null;
  if (!tile) return;
  const id = peerIdFromElement(tile);
  if (!id) return;
  const link = obsSourceLinkFor(id);
  if (!link) return;
  try {
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/uri-list", link);
    event.dataTransfer.setData("text/plain", link);
    tile.classList.add("dragging-to-obs");
  } catch (error) { /* navigateur sans DataTransfer complet */ }
});
document.addEventListener("dragend", (event) => {
  const tile = event.target && event.target.closest ? event.target.closest(".avatar-tile") : null;
  if (tile) tile.classList.remove("dragging-to-obs");
});

// V36.21 : Amé glisse son avatar sur celui d'une autre personne pour prendre sa place (le glisser vers OBS reste actif).
function isAmeTileDrag(event) {
  const local = document.getElementById("local-tile");
  return Boolean(local && local.classList.contains("dragging-to-obs") && (peerName || "").normalize("NFC").trim().toLowerCase() === "amé"
    && event.target && event.target.closest && event.target.closest(".avatar-tile"));
}
document.addEventListener("dragstart", (event) => {
  if (isAmeTileDrag(event)) event.dataTransfer.effectAllowed = "copyMove";
});
document.addEventListener("dragover", (event) => {
  if (!isAmeTileDrag(event)) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = "move";
});
document.addEventListener("drop", (event) => {
  if (!isAmeTileDrag(event)) return;
  event.preventDefault();
  event.stopPropagation();
  const targetId = peerIdFromElement(event.target);
  if (targetId && targetId !== localPeerId) socket.emit("avatar-move", { targetId });
}, true);

function ensureLocalParticipantRow() {
  if (!localParticipantRow) {
    localParticipantRow = createParticipantRow(localPeerId, displayName(peerName || "Toi"));
  }
  if (localPeerId) participantRows.set(localPeerId, localParticipantRow);
  if (localParticipantRow.parentNode !== participantsList) {
    participantsList.appendChild(localParticipantRow);
  }
}

function applyParticipantName(peerId, rawName) {
  const name = typeof rawName === "string" ? clipPeerName(rawName.trim()) : "";
  if (!name) return false;
  if (peerId !== localPeerId) rememberPeerName(peerId, name);
  const row = participantRows.get(peerId);
  const nameLabel = row && row.querySelector(".participant-name");
  if (nameLabel) nameLabel.textContent = displayName(name);
  syncChatTargets();
  const videos = remoteVideos.get(peerId);
  const primaryVideo = videos && (videos.get("primary") || videos.get("camera"));
  const tile = primaryVideo && primaryVideo.closest(".video-tile");
  const videoLabel = tile && tile.querySelector(".video-label");
  if (videoLabel) videoLabel.textContent = displayName(name);
  refreshShareLabels(peerId);
  if (peerId === localPeerId) {
    peerName = name;
    nameInput.value = name;
    if (callNameInput) callNameInput.value = name;
    localLabel.textContent = displayName(name);
    refreshLocalDefaultAvatar();
    if (typeof document.querySelectorAll === "function") {
      document.querySelectorAll(".share-label[data-local-slot]").forEach((label) => {
        if (shareCustomNames.has(shareNameKey("local", Number(label.dataset.localSlot)))) return;
        label.textContent = `${name} ${Number(label.dataset.localSlot) + 1}`;
      });
    }
    saveName();
  }
  return true;
}

function renameParticipant() {
  if (!callNameInput) return;
  const trimmedName = callNameInput.value.trim();
  if (!trimmedName) {
    if (callNameStatus) callNameStatus.textContent = "Le pseudo ne peut pas être vide.";
    return;
  }
  const name = clipPeerName(trimmedName);
  callNameInput.value = name;
  if (callNameSaveBtn) callNameSaveBtn.disabled = true;
  socket.emit("rename-peer", { name }, (response) => {
    if (callNameSaveBtn) callNameSaveBtn.disabled = false;
    if (!response || !response.success) {
      if (callNameStatus) {
        callNameStatus.textContent = response && response.error
          ? response.error
          : "Impossible de modifier le pseudo.";
      }
      return;
    }
    applyParticipantName(localPeerId, response.name || name);
    if (callNameStatus) callNameStatus.textContent = "Pseudo modifié.";
  });
}

async function callPeer(peerId) {
  await iceConfigReady;
  const pc = createPeerConnection(peerId);
  try {
    await shareSetup.get(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit("signal", { to: peerId, data: { type: "sdp", sdp: pc.localDescription } });
  } catch (err) {
    console.error("Erreur creation offer:", err);
  }
}

function queueIceCandidate(peerId, candidate) {
  if (!candidate) return;
  const pending = pendingIceCandidates.get(peerId) || [];
  if (pending.length >= MAX_PENDING_ICE_CANDIDATES) pending.shift();
  pending.push(candidate);
  pendingIceCandidates.set(peerId, pending);
}

async function flushPendingIceCandidates(peerId, pc) {
  const pending = pendingIceCandidates.get(peerId);
  if (!pending || pending.length === 0) return;
  pendingIceCandidates.delete(peerId);
  for (const candidate of pending) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      console.error("Candidat ICE ignore:", err);
    }
  }
}

async function handleSignal(from, data) {
  let pc = peers.get(from);

  if (data.type === "peer-renamed") {
    applyParticipantName(from, data.name);
    return;
  }
  if (data.type === "share-ended") {
    removeRemoteShare(from, data.slot);
    return;
  }
  if (data.type === "share-started") {
    // Filet de sécurité : affiche la tuile dès l'annonce du partage, sans
    // attendre le premier échantillon vidéo (l'événement "unmute" fera le
    // reste si le média arrive plus tard).
    const transceiver = (shareTransceivers.get(from) || [])[data.slot];
    if (transceiver && transceiver.receiver.track) {
      transceiver.receiver.track.dispatchEvent(new Event("unmute"));
    }
    // Session 26 : après l'arrêt d'un partage, l'entrée audio du récepteur est supprimée ; à la relance la piste
    // reste « active » (pas de nouvel événement unmute) : le son ne revenait jamais. On la rattache ici, puis on
    // revérifie un peu plus tard (le premier paquet RTP peut arriver après l'annonce).
    reattachRemoteShareAudio(from, data.slot);
    setTimeout(() => reattachRemoteShareAudio(from, data.slot), 1500);
    setTimeout(() => reattachRemoteShareAudio(from, data.slot), 5000);
    return;
  }
  if (data.type === "avatar-profile") {
    remoteAvatarProfiles.set(from, {
      idle: isValidAvatarDataUrl(data.idle) ? data.idle : "",
      talking: isValidAvatarDataUrl(data.talking) ? data.talking : "",
      mutedImage: isValidAvatarDataUrl(data.mutedImage) ? data.mutedImage : "",
      deafenedImage: isValidAvatarDataUrl(data.deafenedImage) ? data.deafenedImage : "",
      bounce: data.bounce === true,
      dimIdle: data.dimIdle !== false,
      anim: avatarAnim.normalize(data.anim),
    });
    // Session 26 : un profil sans couleur valide n'efface plus la couleur déjà connue (contours gris).
    if (isHexColor(data.color)) { peerColors.set(from, data.color.toLowerCase()); fallbackPeerColors.delete(from); }
    if (data.colorDefined === true) peerColorDefined.add(from); else peerColorDefined.delete(from);
    applyPeerShareColors(from);
    remoteSpeakingStates.set(from, Boolean(data.speaking));
    setRemoteAudioState(from, data);
    setRemoteCameraState(from, Boolean(data.camera));
    updateRemoteAvatar(from);
    return;
  }
  if (data.type === "avatar-state") {
    setRemoteSpeaking(from, Boolean(data.speaking));
    return;
  }
  if (data.type === "audio-state") {
    setRemoteAudioState(from, data);
    return;
  }
  if (data.type === "camera-state") {
    setRemoteCameraState(from, Boolean(data.enabled));
    return;
  }
  if (data.type === "share-quality-request") {
    const slot = Number(data.slot);
    if (Number.isInteger(slot) && slot >= 0 && slot < MAX_SCREEN_SHARES) {
      await applyShareQualityForViewer(from, slot, data.quality);
    }
    return;
  }
  if (data.type === "share-fps-request") {
    const slot = Number(data.slot);
    if (Number.isInteger(slot) && slot >= 0 && slot < MAX_SCREEN_SHARES) {
      await applyShareFpsForViewer(from, slot, data.fps);
    }
    return;
  }

  if (data.type === "sdp") {
    let createdForOffer = false;
    if (!pc) {
      await iceConfigReady;
      pc = createPeerConnection(from, { answerer: data.sdp.type === "offer" });
      createdForOffer = true;
    }

    if (data.sdp.type === "offer") {
      if (!createdForOffer && pc.signalingState !== "stable") {
        // Offres croisées : le plus petit identifiant garde la sienne, l'autre
        // abandonne la sienne (rollback implicite) et répond.
        if (isRecoveryInitiator(from)) return;
      }
      await shareSetup.get(from);
      await pc.setRemoteDescription(new RTCSessionDescription(forceMonoMic(data.sdp)));
      if (createdForOffer) {
        await bindLocalMediaTransceivers(pc, from);
      }
      await flushPendingIceCandidates(from, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit("signal", { to: from, data: { type: "sdp", sdp: pc.localDescription } });
    } else if (data.sdp.type === "answer") {
      await pc.setRemoteDescription(new RTCSessionDescription(forceMonoMic(data.sdp)));
      await flushPendingIceCandidates(from, pc);
    }
  } else if (data.type === "ice") {
    if (!pc || !pc.remoteDescription) {
      queueIceCandidate(from, data.candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    } catch (err) {
      console.error("Erreur addIceCandidate:", err);
    }
  }
}

function normalizeShareFps(value) {
  const fps = String(value || "auto");
  return Object.prototype.hasOwnProperty.call(SHARE_FPS_VALUES, fps) ? fps : "auto";
}

function createShareFpsSelect(value, onChange, labelText) {
  const control = document.createElement("label");
  control.className = "share-fps-control";
  control.title = labelText;
  const select = document.createElement("select");
  select.className = "share-fps-select";
  select.setAttribute("aria-label", labelText);
  [
    ["auto", "Auto"],
    ["1", "1 FPS"],
    ["6", "6 FPS"],
    ["10", "10 FPS"],
    ["15", "15 FPS"],
    ["24", "24 FPS"],
    ["30", "30 FPS"],
    ["60", "60 FPS"],
  ].forEach(([optionValue, text]) => {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = text;
    select.appendChild(option);
  });
  select.value = normalizeShareFps(value);
  select.addEventListener("change", () => onChange(normalizeShareFps(select.value)));
  control.appendChild(select);
  return { control, select };
}

function normalizeShareQuality(value) {
  const quality = String(value || "auto");
  return Object.prototype.hasOwnProperty.call(SHARE_QUALITY_PRESETS, quality) ? quality : "auto";
}

function requestRemoteShareQuality(peerId, slot, quality) {
  const normalized = normalizeShareQuality(quality);
  remoteShareQualities.set(`${peerId}:${slot}`, normalized);
  socket.emit("signal", {
    to: peerId,
    data: { type: "share-quality-request", slot, quality: normalized },
  });
  return normalized;
}

function requestRemoteShareFps(peerId, slot, fps) {
  const normalized = normalizeShareFps(fps);
  remoteShareFps.set(`${peerId}:${slot}`, normalized);
  socket.emit("signal", {
    to: peerId,
    data: { type: "share-fps-request", slot, fps: normalized },
  });
  return normalized;
}

// Applique un réglage de réception à tous les partages distants affichés (tuiles de la grille).
function applyReceivedShareDefault(kind, value) {
  const isFps = kind === "fps";
  const normalized = isFps ? normalizeShareFps(value) : normalizeShareQuality(value);
  if (isFps) receivedShareFpsDefault = normalized;
  else receivedShareQualityDefault = normalized;
  try {
    localStorage.setItem(
      RECEIVED_SHARE_DEFAULTS_KEY,
      JSON.stringify({ quality: receivedShareQualityDefault, fps: receivedShareFpsDefault })
    );
  } catch (error) {
    console.error("Impossible d'enregistrer la qualité de réception:", error);
  }
  const children = videoGrid && videoGrid.children ? Array.from(videoGrid.children) : [];
  children.forEach((tile) => {
    if (!tile || typeof tile.querySelector !== "function") return;
    const label = tile.querySelector(".share-label");
    const peerId = label && label.dataset ? label.dataset.peerId : "";
    const slot = label && label.dataset ? Number(label.dataset.shareSlot) : NaN;
    if (!peerId || !Number.isInteger(slot) || slot < 0) return;
    const select = tile.querySelector(isFps ? ".share-fps-select" : ".share-quality-select");
    if (isFps) requestRemoteShareFps(peerId, slot, normalized);
    else requestRemoteShareQuality(peerId, slot, normalized);
    if (select) select.value = normalized;
  });
  return normalized;
}

function loadReceivedShareDefaults() {
  try {
    const saved = JSON.parse(localStorage.getItem(RECEIVED_SHARE_DEFAULTS_KEY) || "{}");
    receivedShareQualityDefault = normalizeShareQuality(saved.quality);
    receivedShareFpsDefault = normalizeShareFps(saved.fps);
  } catch (error) {
    receivedShareQualityDefault = "auto";
    receivedShareFpsDefault = "auto";
  }
  const qualityInput = document.getElementById("received-share-quality");
  const fpsInput = document.getElementById("received-share-fps");
  if (qualityInput) {
    qualityInput.value = receivedShareQualityDefault;
    qualityInput.addEventListener("change", () => {
      qualityInput.value = applyReceivedShareDefault("quality", qualityInput.value);
    });
  }
  if (fpsInput) {
    fpsInput.value = receivedShareFpsDefault;
    fpsInput.addEventListener("change", () => {
      fpsInput.value = applyReceivedShareDefault("fps", fpsInput.value);
    });
  }
}

function applyShareFpsForViewer(viewerId, slot, fps) {
  const normalized = normalizeShareFps(fps);
  const key = `${viewerId}:${slot}`;
  if (normalized === "auto") pendingShareFps.delete(key);
  else pendingShareFps.set(key, normalized);
  return applyShareQualityForViewer(
    viewerId,
    slot,
    pendingShareQualities.get(key) || "auto"
  );
}

async function applyShareQualityForViewer(viewerId, slot, quality) {
  const normalized = normalizeShareQuality(quality);
  const key = `${viewerId}:${slot}`;
  if (normalized === "auto") pendingShareQualities.delete(key);
  else pendingShareQualities.set(key, normalized);

  const sender = shareSenders.get(viewerId)?.[slot];
  if (!sender || typeof sender.getParameters !== "function" || !sender.track) return false;

  let parameters;
  try {
    parameters = sender.getParameters();
  } catch (error) {
    console.warn("Qualité de partage indisponible pour ce sender:", error);
    return false;
  }
  if (!parameters || !Array.isArray(parameters.encodings) || parameters.encodings.length === 0) {
    return false;
  }

  const preset = SHARE_QUALITY_PRESETS[normalized];
  const requestedFps = normalizeShareFps(pendingShareFps.get(key) || "auto");
  const maxFramerate = requestedFps === "auto"
    ? preset.maxFramerate
    : SHARE_FPS_VALUES[requestedFps];
  if (preset.maxHeight) {
    const settings = typeof sender.track.getSettings === "function"
      ? sender.track.getSettings()
      : {};
    const sourceHeight = Number(settings.height) || preset.maxHeight;
    const scale = Math.max(1, Math.min(8, sourceHeight / preset.maxHeight));
    parameters.encodings.forEach((encoding) => {
      encoding.scaleResolutionDownBy = scale;
      encoding.maxBitrate = preset.maxBitrate;
      if (maxFramerate) encoding.maxFramerate = maxFramerate;
      else delete encoding.maxFramerate;
    });
    parameters.degradationPreference = "maintain-resolution";
  } else {
    parameters.encodings.forEach((encoding) => {
      encoding.scaleResolutionDownBy = 1;
      delete encoding.maxBitrate;
      if (maxFramerate) encoding.maxFramerate = maxFramerate;
      else delete encoding.maxFramerate;
    });
    parameters.degradationPreference = "balanced";
  }

  if (performanceBitrateCap > 0) {
    parameters.encodings.forEach((encoding) => {
      encoding.maxBitrate = Math.min(encoding.maxBitrate || performanceBitrateCap, performanceBitrateCap);
    });
  }

  // Mode éco : ne fait que descendre sous le réglage de qualité, jamais au-dessus.
  const limits = ecoSendLimits();
  if (limits) {
    const trackSettings = typeof sender.track.getSettings === "function" ? sender.track.getSettings() : {};
    const trackHeight = Number(trackSettings.height) || 0;
    parameters.encodings.forEach((encoding) => {
      if (limits.maxBitrate) {
        encoding.maxBitrate = Math.min(encoding.maxBitrate || limits.maxBitrate, limits.maxBitrate);
      }
      if (limits.maxFps) {
        encoding.maxFramerate = Math.min(encoding.maxFramerate || limits.maxFps, limits.maxFps);
      }
      if (limits.maxHeight && trackHeight > limits.maxHeight) {
        encoding.scaleResolutionDownBy = Math.max(
          encoding.scaleResolutionDownBy || 1,
          Math.min(8, trackHeight / limits.maxHeight)
        );
      }
    });
  }

  try {
    await sender.setParameters(parameters);
    return true;
  } catch (error) {
    console.warn(`Impossible d'appliquer la qualité ${normalized}p pour ${viewerId}:`, error);
    return false;
  }
}

function reapplyPendingShareQualities() {
  const keys = new Set([...pendingShareQualities.keys(), ...pendingShareFps.keys()]);
  if (performanceBitrateCap > 0 || ecoShareDirty) {
    shareSenders.forEach((senders, viewerId) => {
      if (!Array.isArray(senders)) return;
      senders.forEach((_, slot) => keys.add(`${viewerId}:${slot}`));
    });
  }
  keys.forEach((key) => {
    const separator = key.lastIndexOf(":");
    if (separator < 0) return;
    const viewerId = key.slice(0, separator);
    const slot = Number(key.slice(separator + 1));
    if (!Number.isInteger(slot)) return;
    applyShareQualityForViewer(viewerId, slot, pendingShareQualities.get(key) || "auto")
      .catch(() => {});
  });
}

function clearRemoteShareQualities(peerId) {
  Array.from(remoteShareQualities.keys()).forEach((key) => {
    if (key.startsWith(`${peerId}:`)) remoteShareQualities.delete(key);
  });
  Array.from(remoteShareFps.keys()).forEach((key) => {
    if (key.startsWith(`${peerId}:`)) remoteShareFps.delete(key);
  });
}

function removeRemoteShare(peerId, slot) {
  remoteShareQualities.delete(`${peerId}:${slot}`);
  const videos = remoteVideos.get(peerId);
  const key = `share-${slot}`;
  const video = videos && videos.get(key);
  if (video) {
    videos.delete(key);
    video.srcObject = null;
  }
  const tile = video && video.closest(".video-tile");
  const tiles = remoteTiles.get(peerId);
  if (tile && tiles && tile !== tiles[0]) {
    forgetShareTile(tile);
    tile.remove();
    const tileIndex = tiles.indexOf(tile);
    if (tileIndex !== -1) tiles.splice(tileIndex, 1);
  }
  const peerAudios = remoteShareAudio.get(peerId);
  const shareAudio = peerAudios && peerAudios.get(slot);
  if (shareAudio) {
    teardownAudioBoost(`share:${peerId}:${slot}`);
    shareAudio.audio.srcObject = null;
    if (shareAudio.controls) shareAudio.controls.remove();
    peerAudios.delete(slot);
    if (peerAudios.size === 0) remoteShareAudio.delete(peerId);
  }
  applyPeerScenePreferences(peerId);
  reflowAutoShareTiles();
  updateShareStageState();
}

function getScreenTrackConstraints() {
  // Session 30 : mode « Auto » (défaut) : on demande de l'HD fluide (720p / 30 FPS) sans plafond bas ; le navigateur
  // réduit seul la définition et la fluidité si le débit manque (adaptation WebRTC).
  const autoResolution = screenResolutionInput.value === "auto";
  const autoFrameRate = screenFrameRateInput.value === "auto";
  const resolution = Number(screenResolutionInput.value);
  const dimensions = {
    140: { width: 248, height: 140 },
    240: { width: 426, height: 240 },
    360: { width: 640, height: 360 },
    540: { width: 960, height: 540 },
    720: { width: 1280, height: 720 },
    1080: { width: 1920, height: 1080 },
  }[resolution];

  const constraints = {};
  if (autoResolution || !dimensions) {
    constraints.width = { ideal: 1280, max: 1920 };
    constraints.height = { ideal: 720, max: 1080 };
  } else {
    constraints.width = { max: dimensions.width };
    constraints.height = { max: dimensions.height };
  }
  constraints.frameRate = autoFrameRate || !Number(screenFrameRateInput.value)
    ? { ideal: 30, max: 30 }
    : { max: Number(screenFrameRateInput.value) };
  return constraints;
}

function refreshScreenShareStatus(notice = "") {
  const resolution = screenResolutionInput.value === "auto" ? "auto" : `${Number(screenResolutionInput.value)}p`;
  const frameRate = screenFrameRateInput.value === "auto" ? "auto" : `${Number(screenFrameRateInput.value)} FPS`;
  const state = shareSources.size
    ? `${shareSources.size}/${currentShareLimit()} partages actifs. Limite demandée : ${resolution} / ${frameRate}.`
    : `Prochain partage : ${resolution === "auto" && frameRate === "auto" ? "qualité automatique (s'adapte au débit)" : `${resolution} / ${frameRate}`}.`;
  screenShareStatus.textContent = `${state} ${notice || screenShareNotice}`.trim();
  screenBtn.disabled = shareSources.size + pendingScreenShares >= currentShareLimit();
  screenBtn.title = shareSources.size + pendingScreenShares >= currentShareLimit()
    ? `Maximum ${currentShareLimit()} partage(s) simultané(s) avec ce preset`
    : "Partager un écran ou une fenêtre";
}

async function applyLocalShareFps(source, fps) {
  const normalized = normalizeShareFps(fps);
  if (!source) return false;
  localShareFps.set(source.slot, normalized);
  if (!source.track || typeof source.track.applyConstraints !== "function") return false;
  const baseFrameRate = Number(source.baseFrameRate)
    || Number(screenFrameRateInput.value)
    || 30;
  const constraints = normalized === "auto"
    ? { frameRate: { ideal: baseFrameRate } }
    : { frameRate: { max: SHARE_FPS_VALUES[normalized] } };
  try {
    await source.track.applyConstraints(constraints);
    return true;
  } catch (error) {
    console.warn(`Impossible d'appliquer ${normalized} FPS au partage ${source.slot + 1}:`, error);
    return false;
  }
}

function reapplyLocalShareFps() {
  shareSources.forEach((source) => {
    applyLocalShareFps(source, localShareFps.get(source.slot) || "auto").catch(() => {});
  });
}

async function applyScreenShareSettings() {
  const tracks = Array.from(shareSources.values(), (source) => source.track);
  if (!tracks.length) {
    refreshScreenShareStatus();
    return;
  }
  if (tracks.some((track) => typeof track.applyConstraints !== "function")) {
    refreshScreenShareStatus("Ce navigateur ne permet pas de modifier la capture en cours.");
    return;
  }

  screenResolutionInput.disabled = true;
  screenFrameRateInput.disabled = true;
  try {
    await Promise.all(tracks.map((track) => track.applyConstraints(getScreenTrackConstraints())));
    shareSources.forEach((source) => {
      const settings = typeof source.track.getSettings === "function"
        ? source.track.getSettings()
        : {};
      source.baseFrameRate = Number(settings.frameRate)
        || Number(screenFrameRateInput.value)
        || 30;
    });
    reapplyLocalShareFps();
    refreshScreenShareStatus();
  } catch (err) {
    console.error("Erreur de réglage du partage d'écran:", err);
    refreshScreenShareStatus(`Réglage impossible : ${err.message}`);
  } finally {
    screenResolutionInput.disabled = false;
    screenFrameRateInput.disabled = false;
  }
}

function screenCaptureSupported() {
  return Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function");
}

async function captureDisplayStream() {
  if (!screenCaptureSupported()) {
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    throw new Error(phone
      ? "Le partage d'écran n'existe pas dans les navigateurs de téléphone (Chrome et Firefox Android ne le proposent pas). Utilise un ordinateur, ou active la caméra pour montrer ce que tu vois."
      : "Ce navigateur ne propose pas le partage d'écran. Utilise Chrome, Edge ou Firefox à jour, et ouvre le site en HTTPS ou sur localhost.");
  }
  if (window.isSecureContext === false) {
    throw new Error("Le partage d'écran exige une adresse HTTPS (ou localhost). Ouvre le lien complet fourni par le lanceur.");
  }

  const base = getScreenTrackConstraints();
  const isFirefox = /firefox/i.test(navigator.userAgent);
  // V35.0 : Firefox refuse ou ignore plusieurs options de getDisplayMedia (audio système, cursor). On commence donc
  // par la demande la plus simple qu'il accepte, puis on tente les autres navigateurs. Chaque échec de type
  // « non supporté / contrainte » passe à l'essai suivant ; un refus de la personne (NotAllowedError) s'arrête net.
  // V35.41 : personne ne doit s'entendre en écho. « window » : une fenêtre partagée n'envoie que le son de son
  // application ; restrictOwnAudio : le son de l'appel est retiré du son système. Ignorés s'ils sont inconnus.
  const sound = { audio: { restrictOwnAudio: true }, windowAudio: "window" };
  const attempts = isFirefox
    ? [
        { video: base, audio: false },
        { video: true, audio: false },
      ]
    : [
        { video: { ...base, cursor: "always" }, ...sound },
        { video: base, ...sound },
        { video: base, audio: true },
        { video: base, audio: false },
        { video: true, audio: false },
      ];
  let lastError = null;
  for (const attempt of attempts) {
    try {
      return await navigator.mediaDevices.getDisplayMedia(attempt);
    } catch (error) {
      lastError = error;
      if (!error || error.name === "NotAllowedError" || error.name === "AbortError" || error.name === "SecurityError") throw error;
      console.warn("Capture d'écran : essai suivant après", error.name || error.message);
    }
  }
  throw lastError || new Error("Aucune capture d'écran disponible.");
}

async function startScreenShare() {
  if (shareSources.size + pendingScreenShares >= currentShareLimit()) {
    refreshScreenShareStatus(`La limite de ${currentShareLimit()} source(s) simultanées est atteinte.`);
    return;
  }

  pendingScreenShares += 1;
  refreshScreenShareStatus();
  let capturedStream = null;
  let source = null;
  let outputAudio = null;
  let senderCleanupFailed = false;
  try {
    const stream = await captureDisplayStream();
    capturedStream = stream;

    const screenTrack = stream.getVideoTracks()[0];
    const rawAudioTrack = stream.getAudioTracks()[0] || null;
    if (!screenTrack) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("Aucune piste vidéo disponible pour le partage.");
    }

    const usedSlots = new Set(Array.from(shareSources.values(), (source) => source.slot));
    const slot = Array.from({ length: MAX_SCREEN_SHARES }, (_, index) => index)
      .find((index) => !usedSlots.has(index));
    if (slot === undefined) {
      stream.getTracks().forEach((track) => track.stop());
      throw new Error("Aucune voie de partage disponible.");
    }

    // Chaque participant règle son propre volume de réception ; le niveau ENVOYÉ est stabilisé (voir createShareLevelStabilizer),
    // pour que monter le son de ma vidéo ne force personne à rebaisser son volume.
    let audioTrack = rawAudioTrack;
    if (rawAudioTrack && shareLevelStabilizerEnabled()) {
      outputAudio = createShareLevelStabilizer(rawAudioTrack);
      if (outputAudio) audioTrack = outputAudio.track;
    }

    const id = `share-${nextShareId++}`;
    const tile = document.createElement("div");
    tile.className = "local-share-tile";
    const preview = document.createElement("video");
    preview.autoplay = true;
    preview.muted = true;
    preview.playsInline = true;
    preview.srcObject = stream;
    const label = document.createElement("span");
    label.className = "share-label";
    label.textContent = shareCustomNames.get(shareNameKey("local", slot)) || `${peerName || "Moi"} ${slot + 1}`;
    label.dataset.localSlot = String(slot);
    const stopButton = document.createElement("button");
    stopButton.type = "button";
    stopButton.className = "btn btn-small btn-danger";
    stopButton.textContent = "Arrêter ce partage";
    stopButton.addEventListener("click", () => stopScreenShare(id));
    const visibilityButton = document.createElement("button");
    visibilityButton.type = "button";
    visibilityButton.className = "share-visibility-btn";
    visibilityButton.textContent = "Masquer";
    visibilityButton.title = "Masquer ton partage dans la scène (il continue d'être envoyé)";
    visibilityButton.addEventListener("click", () => setShareTileHidden(tile, true));
    // Une seule paire de menus sur mon retour : résolution + fluidité (l'envoi se règle dans Réglages).
    const localSettings = document.createElement("div");
    localSettings.className = "share-settings";
    localSettings.append(createReturnShareControls());
    makeShareLabelRenamable(
      label,
      () => shareNameKey("local", slot),
      () => `${peerName || "Moi"} ${slot + 1}`
    );
    tile.append(preview, label, visibilityButton, createShareFullscreenButton(tile), localSettings, stopButton);
    localShares.appendChild(tile);
    if (!ownShareVisible) tile.classList.add("share-user-hidden");

    const initialSettings = typeof screenTrack.getSettings === "function"
      ? screenTrack.getSettings()
      : {};
    source = {
      id,
      slot,
      stream,
      track: screenTrack,
      audioTrack,
      rawAudioTrack,
      outputAudio,
      tile,
      baseFrameRate: Number(initialSettings.frameRate) || Number(screenFrameRateInput.value) || 30,
    };
    shareSources.set(id, source);
    applyReturnPreview(source);
    applyShareColor(tile, profileColor);
    registerShareTile(tile, `local-${slot}`);
    await replaceSenderTracks(
      Array.from(shareSenders.values(), (senders) => senders[slot]),
      screenTrack,
      null
    );
    await replaceSenderTracks(
      Array.from(shareAudioSenders.values(), (senders) => senders[slot]),
      audioTrack,
      null
    );
    reapplyPendingShareQualities();
    await applyLocalShareFps(source, localShareFps.get(slot) || "auto");

    isScreenSharing = true;
    screenShareNotice = !audioTrack
      ? "Vidéo partagée, mais ce navigateur n'a fourni aucun audio système."
      : audioTrack
        ? "Audio système transmis pour ce partage."
        : "";
    updateControls();
    refreshScreenShareStatus();
    peers.forEach((_, peerId) => {
      socket.emit("signal", {
        to: peerId,
        data: { type: "share-started", slot },
      });
    });

    screenTrack.onended = () => {
      stopScreenShare(id);
    };
    if (rawAudioTrack) {
      rawAudioTrack.addEventListener("ended", () => {
        if (shareSources.get(id) !== source || source.audioTrack !== audioTrack) return;
        source.audioTrack = null;
        replaceSenderTracks(
          Array.from(shareAudioSenders.values(), (senders) => senders[slot]),
          null,
          audioTrack
        ).then(() => {
          screenShareNotice = "La piste audio système s'est arrêtée; la vidéo continue.";
          refreshScreenShareStatus();
        }).catch((error) => {
          console.error("Erreur d'arrêt de l'audio du partage:", error);
          refreshScreenShareStatus("La piste audio s'est arrêtée, mais un pair peut encore la recevoir.");
        });
      }, { once: true });
    }
  } catch (err) {
    if (source) {
      shareSources.delete(source.id);
      try {
        await replaceSenderTracks(
          Array.from(shareSenders.values(), (senders) => senders[source.slot]),
          null,
          source.track
        );
        await replaceSenderTracks(
          Array.from(shareAudioSenders.values(), (senders) => senders[source.slot]),
          null,
          source.audioTrack
        );
      } catch (cleanupError) {
        console.error("Erreur de nettoyage du partage incomplet:", cleanupError);
        senderCleanupFailed = true;
      }
      forgetShareTile(source.tile);
      source.tile.remove();
      reflowAutoShareTiles();
      updateShareStageState();
    }
    if (outputAudio) outputAudio.dispose();
    if (capturedStream) capturedStream.getTracks().forEach((track) => track.stop());
    console.error("Erreur partage ecran:", err);
    screenShareNotice = /^Le partage d'écran|^Ce navigateur|^Aucune capture/.test(err.message || "")
      ? err.message
      : `Partage d'écran impossible (${err.message}). Vérifie l'autorisation de capture du navigateur et réessaie.`;
    if (senderCleanupFailed) {
      screenShareNotice += " Une piste distante peut nécessiter un nouvel essai.";
    }
    refreshScreenShareStatus();
  } finally {
    pendingScreenShares -= 1;
    refreshScreenShareStatus();
  }
}

// Session 28 : stabilisateur de niveau du son de MON partage. Quand je monte le volume de la vidéo / de la musique que je partage,
// le son envoyé grimpait chez tout le monde, qui devait rebaisser son volume. Ici le niveau ENVOYÉ reste constant (gain automatique
// rapide à la hausse, lent à la baisse, figé pendant les silences) : le volume réglé par chaque spectateur reste donc le bon.
const SHARE_LEVEL_TARGET_RMS = 0.1; // environ -20 dBFS
function shareLevelStabilizerEnabled() {
  try {
    const t = JSON.parse(localStorage.getItem("webrtc-call-share-tools-v1") || "{}");
    return !(t && t.levelShare === false);
  } catch (error) { return true; }
}
function createShareLevelStabilizer(rawTrack) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass || !rawTrack || typeof MediaStream !== "function") return null;
  try {
    const ctx = new AudioContextClass();
    const source = ctx.createMediaStreamSource(new MediaStream([rawTrack]));
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const gain = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.003; limiter.release.value = 0.1;
    const destination = ctx.createMediaStreamDestination();
    source.connect(analyser);
    source.connect(gain).connect(limiter).connect(destination);
    const buffer = new Float32Array(analyser.fftSize);
    let level = 0;
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i += 1) sum += buffer[i] * buffer[i];
      const rms = Math.sqrt(sum / buffer.length);
      if (rms < 0.003) return; // silence : le gain est figé (on ne remonte pas le bruit de fond)
      level += (rms - level) * (rms > level ? 0.3 : 0.01); // monte vite, redescend lentement
      const wanted = Math.min(3, Math.max(0.15, SHARE_LEVEL_TARGET_RMS / Math.max(level, 0.001)));
      gain.gain.setTargetAtTime(wanted, ctx.currentTime, 0.25);
    }, 50);
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const track = destination.stream.getAudioTracks()[0];
    if (!track) { clearInterval(timer); ctx.close().catch(() => {}); return null; }
    return {
      track,
      dispose() {
        clearInterval(timer);
        try { track.stop(); } catch (error) { /* ignoré */ }
        ctx.close().catch(() => {});
      },
    };
  } catch (error) {
    console.error("Stabilisateur de volume indisponible, son envoyé tel quel :", error);
    return null;
  }
}

async function stopScreenShare(sourceId) {
  const source = shareSources.get(sourceId);
  if (!source) return;

  const senders = Array.from(shareSenders.values(), (peerSenders) => peerSenders[source.slot])
    .filter(Boolean);
  try {
    await replaceSenderTracks(senders, null, source.track);
    await replaceSenderTracks(
      Array.from(shareAudioSenders.values(), (peerSenders) => peerSenders[source.slot]).filter(Boolean),
      null,
      source.audioTrack
    );
  } catch (error) {
    console.error("Erreur d'arrêt du partage distant:", error);
    refreshScreenShareStatus("Une source distante n'a pas pu être arrêtée correctement.");
    return;
  }
  shareSources.delete(sourceId);
  forgetShareTile(source.tile);
  source.tile.remove();
  peers.forEach((_pc, peerId) => {
    socket.emit("signal", { to: peerId, data: { type: "share-ended", slot: source.slot } });
  });
  source.stream.getTracks().forEach((track) => track.stop());
  if (source.returnTrack) {
    try { source.returnTrack.stop(); } catch (error) { /* ignoré */ }
    source.returnTrack = null;
  }
  if (source.outputAudio) source.outputAudio.dispose();
  if (!shareSources.size) screenShareNotice = "";
  isScreenSharing = shareSources.size > 0;
  reflowAutoShareTiles();
  updateShareStageState();
  updateControls();
  refreshScreenShareStatus();
}

function toggleMic() {
  micEnabled = !micEnabled;
  syncMicTracks();
  if (!micEnabled) setLocalSpeaking(false);
  updateControls();
  broadcastAudioState();
}

async function toggleCam() {
  const cameraTrack = localStream && localStream.getVideoTracks()[0];
  if (!cameraTrack) {
    if (cameraDeviceSelect.value === "__off__") cameraDeviceSelect.value = "__default__";
    camBtn.disabled = true;
    setMediaStatus("Activation de la caméra…")
    await switchCameraDevice();
    camBtn.disabled = false;
    return;
  }

  camEnabled = !camEnabled;
  cameraTrack.enabled = camEnabled;
  publishCameraState(camEnabled);
  updateControls();
  sendAvatarProfile();
}

// Session 28 : quitter l'appel doit TOUJOURS ramener à l'accueil, même si un nettoyage échoue en route
// (sinon l'accueil restait bloqué et on ne pouvait plus créer de salle).
function leaveCall() {
  try {
    leaveCallCore();
  } catch (error) {
    console.error("Erreur pendant la sortie de l'appel (sortie forcée) :", error);
    try { socket.emit("leave-room"); } catch (e) { /* sans importance */ }
    try { if (localStream) { localStream.getTracks().forEach((t) => t.stop()); localStream = null; } } catch (e) { /* sans importance */ }
    joinedRoomCode = null;
    reconnectingToRoom = false;
    roomCode = null;
    localPeerId = "";
    try { callScreen.classList.add("hidden"); homeScreen.classList.remove("hidden"); } catch (e) { /* sans importance */ }
  }
  setJoinButtonsBusy(false);
  if (homeError) homeError.textContent = "";
}

function leaveCallCore() {
  ecoReset();
  peers.forEach((pc) => pc.close());
  peers.clear();
  peerStateChannels.clear();
  audioSenders.clear();
  videoSenders.clear();
  shareSenders.clear();
  shareTransceivers.clear();
  shareAudioSenders.clear();
  pendingIceCandidates.clear();
  document.querySelectorAll(".video-tile:not(#local-tile)").forEach((t) => t.remove());

  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  stopVoiceDetection();
  shareSources.forEach((source) => {
    source.stream.getTracks().forEach((track) => track.stop());
    source.tile.remove();
  });
  shareSources.clear();
  screenShareNotice = "";
  shareSetup.clear();
  shareLayouts.clear();
  shareSenders.clear();
  remoteVideos.clear();
  remoteTiles.clear();
  Array.from(boostedAudio.keys()).forEach(teardownAudioBoost);
  remoteAudio.clear();
  remoteShareAudio.clear();
  userVolumes.clear();
  peerKnownNames.clear();
  remoteShareQualities.clear();
  pendingShareQualities.clear();
  participantRows.clear();
  participantsList.replaceChildren();
  localParticipantRow = null;
  clearChat();
  remoteAvatarProfiles.clear();
  peerColors.clear();
  peerColorDefined.clear();
  fallbackPeerColors.clear();
  remoteSpeakingStates.clear();
  remoteCameraStates.clear();
  hiddenRemoteCameras.clear();
  sceneCameraTiles.forEach((tile) => {
    forgetShareTile(tile);
    tile.remove();
  });
  sceneCameraTiles.clear();
  localScenePreferences.clear();
  isScreenSharing = false;
  audioTrackCapabilities = null;
  activeAudioDeviceId = "";
  activeCameraDeviceId = "";
  audioSettingsNotice = "";
  setMediaStatus("")
  refreshAudioFilterControls();
  updateControls();
  refreshScreenShareStatus();
  updateShareStageState();

  socket.emit("leave-room");
  leaveToken = "";
  joinedRoomCode = null;
  reconnectingToRoom = false;
  peerDisconnectTimers.forEach((timer) => clearTimeout(timer));
  peerDisconnectTimers.clear();
  peerRecoveryAttempts.clear();
  peersToReannounce.clear();
  roomCode = null;
  localPeerId = "";
  if (roomEmoji) roomEmoji.textContent = "🔒";
  roomLabel.textContent = "Salle sécurisée";
  roomCustomName = "";
  roomCreatorId = "";
  roomLocked = false;
  clearRoomNameSuggestions();
  if (roomNameInput) roomNameInput.value = "";
  roomCodeRevealed = false;
  peerOverlayIds.clear();
  renderRoomCode();
  setRoomDetailsOpen(false);
  maskJoinCode();
  callScreen.classList.add("hidden");
  moveAvatarAnimSection(false);
  homeScreen.classList.remove("hidden");
}

// T3 : les réglages d'animation de l'avatar restent modifiables pendant l'appel
// (le même bloc, avec ses écouteurs, est déplacé dans le panneau « Avatar réactif » de l'appel).
function moveAvatarAnimSection(intoCall) {
  if (!avatarAnimSection || !callAvatarAnimSlot || !avatarAnimHomeAnchor) return;
  if (intoCall) callAvatarAnimSlot.appendChild(avatarAnimSection);
  else avatarAnimHomeAnchor.parentNode.insertBefore(avatarAnimSection, avatarAnimHomeAnchor);
}

function enterCall() {
  moveAvatarAnimSection(true);
  homeScreen.classList.add("hidden");
  callScreen.classList.remove("hidden");
  updateRoomIdentity();
  setRoomDetailsOpen(false);
  // Les paramètres de salle sont toujours repliés à l'arrivée dans l'appel.
  const roomSettingsSection = document.getElementById("room-settings-section");
  if (roomSettingsSection) roomSettingsSection.open = false;
  localLabel.textContent = displayName(peerName);
  refreshLocalDefaultAvatar();
  if (callNameInput) callNameInput.value = peerName;
  if (callNameStatus) callNameStatus.textContent = "";
  maskJoinCode();
  ensureLocalParticipantRow();
  clearRoomCodeFromAddress();
  updateInviteMode();
  updateParticipantCount();
  scrollChatToBottom();
  sendAvatarProfile();
}

async function copyText(text, button, successLabel) {
  const iconOnly = button.classList.contains("room-link-icon");
  const originalLabel = iconOnly ? button.getAttribute("aria-label") : button.textContent;
  const originalTitle = button.title;
  try {
    await navigator.clipboard.writeText(text);
    if (iconOnly) {
      button.classList.add("copied");
      button.title = successLabel;
      button.setAttribute("aria-label", successLabel);
    } else {
      button.textContent = successLabel;
    }
  } catch (err) {
    console.error("Erreur de copie:", err);
    if (iconOnly) {
      button.classList.add("copy-error");
      button.title = "Copie impossible";
      button.setAttribute("aria-label", "Copie impossible");
    } else {
      button.textContent = "Copie impossible";
    }
  }
  setTimeout(() => {
    if (iconOnly) {
      button.classList.remove("copied", "copy-error");
      button.title = originalTitle;
      button.setAttribute("aria-label", originalLabel);
    } else {
      button.textContent = originalLabel;
    }
  }, 2000);
}

// Session 28 : « Créer un appel » ne doit jamais rester muet. Sans réponse du serveur (tunnel coupé, socket en reconnexion),
// on le dit au bout de 12 s, on libère le micro et on annule l'inscription tardive (elle ne doit pas créer une salle fantôme).
const JOIN_ANSWER_TIMEOUT_MS = 12000;
let joinInFlight = false;

function setJoinButtonsBusy(busy) {
  joinInFlight = busy;
  [createBtn, joinBtn].forEach((button) => { if (button) button.disabled = busy; });
}

function releaseLocalMicAfterFailedJoin() {
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  stopVoiceDetection();
  activeAudioDeviceId = "";
  activeCameraDeviceId = "";
  audioTrackCapabilities = null;
  refreshAudioFilterControls();
}

function registerForRoom(code) {
  setJoinButtonsBusy(true);
  let answered = false;
  if (!socket.connected) {
    homeError.textContent = "Connexion au serveur en cours…";
    try { socket.connect(); } catch (error) { /* déjà en cours */ }
  }
  const answerTimer = setTimeout(() => {
    if (answered) return;
    answered = true;
    setJoinButtonsBusy(false);
    homeError.textContent = "Le serveur ne répond pas (connexion instable ou lien Cloudflare coupé). Réessaie dans quelques secondes ; si ça persiste, relance le lanceur.";
    releaseLocalMicAfterFailedJoin();
    roomCode = null;
    // Si la demande part quand même plus tard, elle est aussitôt annulée.
    try { socket.emit("leave-room"); } catch (error) { /* sans importance */ }
  }, JOIN_ANSWER_TIMEOUT_MS);
  socket.emit("join-room", { roomCode: code, peerName: peerName, clientId: getClientId(), obsId: getObsId() }, (response) => {
    if (answered) return;
    answered = true;
    clearTimeout(answerTimer);
    setJoinButtonsBusy(false);
    response = response && typeof response === "object" ? response : { success: false, error: "Réponse invalide du serveur." };
    if (response.success) {
      roomCode = code;
      joinedRoomCode = code;
      roomCustomName = typeof response.roomName === "string" ? response.roomName : "";
      localPeerId = response.peerId;
      adoptObsId(response.obsId);
      watchObsScript();
      leaveToken = typeof response.leaveToken === "string" ? response.leaveToken : "";
      roomCreatorId = typeof response.creatorId === "string" ? response.creatorId : "";
      roomLocked = response.locked === true;
      setRoomSounds(response.sounds);
      applySavedRoomSounds();
      rememberOverlayId(response.peerId, response.overlayId);
      renderChatHistory(response.messages || []);
      if (Array.isArray(response.order)) avatarOrder = response.order.slice();

      response.otherPeers.forEach((p) => {
        rememberOverlayId(p.id, p.overlayId);
        addRemoteVideo(p.id, p.name);
      });

      // Couleur de ce pseudo côté serveur : la mienne si elle est définie, sinon la couleur par défaut qui m'a été attribuée (fixe, unique).
      // Si j'ai une couleur définie ici, je la confie au serveur pour que les couleurs par défaut des autres s'en éloignent.
      if (ANONYMOUS_NAME.test(peerName) && isHexColor(response.savedColor)) {
        setProfileColor(response.savedColor, false, false, true);
      } else if (!profileColorAuto) {
        const who = (nameInput && nameInput.value.trim()) || peerName || "";
        if (who && response.savedColorDefined !== true) socket.emit("save-color", { name: who, color: profileColor });
      } else if (isHexColor(response.savedColor)) {
        setProfileColor(response.savedColor, true, false, response.savedColorDefined !== true);
      }
      updateParticipantCount();
      enterCall();
      applyAvatarOrder();
      // Session 14 : celui qui arrive envoie lui-même son avatar à chacun (avant, seuls les
      // présents envoyaient le leur : le modèle de l'arrivant restait vide chez les autres).
      response.otherPeers.forEach((p) => sendAvatarProfile(p.id));
      // Session 30 : un nouveau lien (autre adresse = autre stockage) ou un profil non retrouvé donne un avatar vide :
      // personne ne voit l'image « parle ». On le dit tout de suite au lieu de laisser croire que ça marche.
      Promise.resolve(avatarProfileReady).catch(() => {}).then(() => {
        try {
          if (joinedRoomCode === code && isBlankAvatarPreset(getActiveAvatarPreset())) {
            setMediaStatus("Aucun avatar chargé sur ce lien : les autres ne verront pas ton image « parle ». Réglages > Sauvegarde et réinitialisation > « Retrouver mon fichier », ou choisis un avatar.");
          }
        } catch (error) { /* sans importance */ }
      });
    } else {
      homeError.textContent = response.error || "Impossible de rejoindre.";
      if (localStream) {
        localStream.getTracks().forEach((t) => t.stop());
        localStream = null;
      }
      activeAudioDeviceId = "";
      activeCameraDeviceId = "";
      audioTrackCapabilities = null;
      refreshAudioFilterControls();
    }
  });
}

// Session 26 : le dernier avatar utilisé n'était pas toujours actif à la première connexion : on entrait dans la salle
// avant la fin du chargement des presets (IndexedDB), donc le profil envoyé aux autres était vide. On attend (4 s au plus).
async function waitForAvatarsLoaded() {
  await Promise.race([
    Promise.resolve(avatarProfileReady).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 4000)),
  ]);
}

// V35.44 : sans pseudo, un nom (donc une emote) et une couleur tirés au hasard à chaque entrée, jamais enregistrés.
let wasAnonymous = false;
function pickPeerName() {
  const typed = nameInput.value.trim();
  if (typed) {
    if (wasAnonymous) loadProfileColor(); // retour à ma couleur
    wasAnonymous = false;
    return typed;
  }
  wasAnonymous = true;
  return randomAnonymousName();
}

async function createRoom() {
  if (joinInFlight) return;
  peerName = pickPeerName();
  saveName();
  roomCode = generateRoomCode();
  setJoinButtonsBusy(true);
  if (!(await getLocalStream())) { setJoinButtonsBusy(false); return; }
  await waitForAvatarsLoaded();
  registerForRoom(roomCode);
}

async function joinRoom(code) {
  if (!code) {
    homeError.textContent = "Entre un code de salle.";
    return;
  }
  if (joinInFlight) return;
  setJoinButtonsBusy(true);
  await globalThis.profileApplying;
  peerName = pickPeerName();
  saveName();
  if (!(await getLocalStream())) { setJoinButtonsBusy(false); return; }
  await waitForAvatarsLoaded();
  registerForRoom(code);
}

createBtn.addEventListener("click", createRoom);
joinBtn.addEventListener("click", () => joinRoom(joinCodeInput.value.trim()));
if (joinCodeToggle) joinCodeToggle.addEventListener("click", toggleJoinCodeVisibility);

leaveBtn.addEventListener("click", leaveCall);
document.getElementById("rail-hangup-btn")?.addEventListener("click", leaveCall);
if (roomHangupBtn) roomHangupBtn.addEventListener("click", leaveCall); // Session 30 : raccrocher toujours visible à côté du nom de la salle
roomToggleBtn.addEventListener("click", toggleRoomDetails);
if (callNameSaveBtn) callNameSaveBtn.addEventListener("click", renameParticipant);
const chatWhisperCancel = document.getElementById("chat-whisper-cancel");
if (chatWhisperCancel) {
  chatWhisperCancel.addEventListener("click", () => {
    chatTarget.value = "";
    chatStatus.textContent = "";
    updateChatTargetStyle();
    chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
  });
}
chatTarget.addEventListener("change", () => {
  chatStatus.textContent = "";
  updateChatTargetStyle();
  chatInput.focus({ preventScroll: true }); // V34.8 : ne fait plus défiler le panneau (la saisie restait hors de vue)
});

chatInput.addEventListener("keydown", (event) => {
  // Session 30 : flèche haut dans un champ vide = modifier mon dernier message ; Échap annule la modification.
  if (event.key === "ArrowUp" && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey && !chatEditingId && !chatInput.value) {
    if (beginChatEditLast(chatInput)) event.preventDefault();
  } else if (event.key === "Escape" && chatEditingId) {
    event.preventDefault();
    cancelChatEdit();
    chatInput.value = "";
  }
});
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendChatMessage();
});
if (chatImageBtn && chatImageInput) {
  chatImageBtn.addEventListener("click", () => chatImageInput.click());
  chatImageInput.addEventListener("change", async () => {
    const file = chatImageInput.files && chatImageInput.files[0];
    await attachChatImage(file);
    chatImageInput.value = "";
  });
  // Session 30 : on peut déposer / coller un fichier n'importe où dans le chat (journal, saisie, fenêtre détachée),
  // y compris un fichier copié depuis l'Explorateur (Ctrl+C sur le fichier puis Ctrl+V dans la saisie).
  const chatDropTargets = [chatForm, chatLog, chatSection].filter(Boolean);
  const hasFiles = (event) => Array.from((event.dataTransfer && event.dataTransfer.types) || []).includes("Files");
  const setDropHighlight = (on) => chatSection.classList.toggle("chat-drop-active", on);
  chatDropTargets.forEach((target) => {
    target.addEventListener("dragover", (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDropHighlight(true);
    });
    target.addEventListener("dragleave", (event) => {
      if (!target.contains(event.relatedTarget)) setDropHighlight(false);
    });
    target.addEventListener("drop", async (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      setDropHighlight(false);
      // T13 : n'importe quel fichier peut être déposé (les images sont compressées, le reste est joint tel quel).
      const files = Array.from(event.dataTransfer.files || []);
      if (files.length > 1) chatStatus.textContent = `${files.length} fichiers déposés : le premier est joint, envoie-le puis dépose le suivant.`;
      await attachChatImage(files[0]);
    });
  });
  window.handleChatPaste = async (event) => {
    const clip = event.clipboardData;
    if (!clip) return false;
    let file = Array.from(clip.files || [])[0];
    if (!file) file = Array.from(clip.items || []).filter((item) => item.kind === "file").map((item) => item.getAsFile()).find(Boolean);
    if (!file) return false;
    event.preventDefault();
    await attachChatImage(file);
    return true;
  };
  chatInput.addEventListener("paste", (event) => { window.handleChatPaste(event); });
}
if (mediaStatusClose) {
  mediaStatusClose.addEventListener("click", () => setMediaStatus(""));
}
// Contrôles rapides du rail gauche : reprennent l'état (classes, titre, désactivé) des boutons d'origine.
function bindRailQuickControls() {
  document.querySelectorAll(".rail-ctrl[data-proxy]").forEach((railButton) => {
    const source = document.getElementById(railButton.dataset.proxy);
    if (!source) return;
    const mirror = () => {
      ["active", "danger", "deafened"].forEach((name) => railButton.classList.toggle(name, source.classList.contains(name)));
      railButton.title = source.title;
      railButton.setAttribute("aria-label", source.getAttribute("aria-label") || source.title);
      const pressed = source.getAttribute("aria-pressed");
      if (pressed !== null) railButton.setAttribute("aria-pressed", pressed);
      railButton.disabled = source.disabled;
    };
    railButton.addEventListener("click", () => source.click());
    new MutationObserver(mirror).observe(source, {
      attributes: true,
      attributeFilter: ["class", "title", "aria-label", "aria-pressed", "disabled"],
    });
    mirror();
  });
}
bindRailQuickControls();

micBtn.addEventListener("click", toggleMic);
deafenBtn.addEventListener("click", toggleDeafen);
if (sharesBtn) sharesBtn.addEventListener("click", toggleSharesMuted);
noiseGateEnabledInput.addEventListener("change", updateNoiseGateFromControls);
noiseGateThresholdInput.addEventListener("input", updateNoiseGateFromControls);
camBtn.addEventListener("click", toggleCam);
const roomLockButton = document.getElementById("room-lock-btn");
if (roomLockButton) roomLockButton.addEventListener("click", () => { if (isRoomCreator()) requestRoomLock(!roomLocked); });
const cameraFeatureInput = document.getElementById("camera-feature-enabled");
if (cameraFeatureInput) cameraFeatureInput.addEventListener("change", () => setCameraFeatureEnabled(cameraFeatureInput.checked));
screenBtn.addEventListener("click", startScreenShare);
["chat-journal-btn", "chat-journal-txt", "chat-journal-json"].forEach((id) => {
  const button = document.getElementById(id);
  if (!button) return;
  button.addEventListener("click", () => downloadChatJournal(id === "chat-journal-json" ? "json" : "txt"));
});
if (optimizeSharesBtn) optimizeSharesBtn.addEventListener("click", optimizeShareLayouts);
audioDeviceSelect.addEventListener("change", () => {
  saveDevicePreferences("audio");
  switchAudioDevice();
});
speakerDeviceSelect.addEventListener("change", () => {
  saveDevicePreferences("speaker");
  switchAudioOutputDevice();
});
cameraDeviceSelect.addEventListener("change", () => {
  saveDevicePreferences("camera");
  switchCameraDevice();
});
avatarIdleInput.addEventListener("change", () =>
  importAvatar(avatarIdleInput, "idle", avatarIdlePreview)
);
avatarTalkingInput.addEventListener("change", () =>
  importAvatar(avatarTalkingInput, "talking", avatarTalkingPreview)
);
callAvatarIdleInput.addEventListener("change", () =>
  importAvatar(callAvatarIdleInput, "idle", callAvatarIdlePreview, callAvatarStatus)
);
callAvatarTalkingInput.addEventListener("change", () =>
  importAvatar(callAvatarTalkingInput, "talking", callAvatarTalkingPreview, callAvatarStatus)
);
// Session 32 : une emote (bibliothèque du chat, lien ou ID) peut servir d'image d'avatar.
[["call-avatar-idle-emote", callAvatarIdleInput, "idle", callAvatarIdlePreview], ["call-avatar-talking-emote", callAvatarTalkingInput, "talking", callAvatarTalkingPreview]].forEach(([id, input, key, preview]) => {
  const button = document.getElementById(id);
  if (!button || !window.EmoteAvatar) return;
  button.addEventListener("click", () => window.EmoteAvatar.openPicker({
    title: key === "idle" ? "Emote pour l'avatar au repos" : "Emote pour l'avatar quand tu parles",
    onPick: (file) => importAvatar(input, key, preview, callAvatarStatus, file),
  }));
});
avatarBounceInput.addEventListener("change", saveAvatarPreferences);
avatarDimIdleInput.addEventListener("change", saveAvatarPreferences);
avatarAnimStyleSelect.addEventListener("change", saveAvatarAnimSettings);
avatarAnimSpringModeSelect.addEventListener("change", saveAvatarAnimSettings);
avatarAnimSpringOnSelect.addEventListener("change", saveAvatarAnimSettings);
avatarAnimTransModeSelect.addEventListener("change", saveAvatarAnimSettings);
Object.values(avatarAnimInputs).forEach((input) => input.addEventListener("input", saveAvatarAnimSettings));
avatarAnimTestBtn.addEventListener("click", startAvatarAnimPreview);
avatarRemoveBgTolerance.addEventListener("input", updateAvatarBackgroundControls);
avatarRemoveBgUndoBtn.addEventListener("click", undoAvatarBackgroundRemoval);
avatarAnimResetBtn.addEventListener("click", resetAvatarAnimSettings);
avatarPresetSelects.forEach((select) => {
  select.addEventListener("change", () => selectAvatarPreset(select.value));
});
avatarPresetNewButtons.forEach((button) => {
  button.addEventListener("click", createAvatarPreset);
});

// Fenêtre des presets (A5) et raccourcis clavier (A7).
const AVATAR_PRESET_CHANNEL = "webrtc-call-avatar-presets";
let avatarPresetsWindow = null;

function openAvatarPresetsWindow() {
  if (avatarPresetsWindow && !avatarPresetsWindow.closed) {
    avatarPresetsWindow.focus();
    return;
  }
  avatarPresetsWindow = window.open("avatar-presets.html", "webrtc-call-avatar-presets", "popup,width=1100,height=760");
  if (!avatarPresetsWindow) setMediaStatus("Le navigateur a bloqué la fenêtre. Autorise les fenêtres pop-up pour ce site.");
}

// Relit « animer » / « griser au repos » depuis le stockage local ; renvoie true si l'une a changé.
function syncAvatarPreferencesFromStorage() {
  let preferences = {};
  try {
    preferences = JSON.parse(localStorage.getItem(AVATAR_PREFERENCES_STORAGE_KEY) || "{}") || {};
  } catch {
    return false;
  }
  let changed = false;
  if (typeof preferences.bounce === "boolean" && preferences.bounce !== localAvatarProfile.bounce) {
    localAvatarProfile.bounce = preferences.bounce;
    avatarBounceInput.checked = preferences.bounce;
    changed = true;
  }
  if (typeof preferences.dimIdle === "boolean" && preferences.dimIdle !== localAvatarProfile.dimIdle) {
    localAvatarProfile.dimIdle = preferences.dimIdle;
    avatarDimIdleInput.checked = preferences.dimIdle;
    changed = true;
  }
  if (changed) updateLocalAvatar();
  return changed;
}

// Recharge la liste depuis IndexedDB quand la fenêtre des presets enregistre un changement.
async function reloadAvatarPresetsFromStore(options = {}) {
  const store = getAvatarStore();
  if (!store || !avatarStoreReady) return;
  try {
    let listed = await store.listPresets();
    if (options.adoptStored) listed = await pruneGhostAvatarPresets(store, listed);
    const stored = listed.map(normalizeAvatarPreset);
    if (!stored.length) return;
    const previousActive = getActiveAvatarPreset();
    avatarPresets = stored;
    // Session 27 : après le chargement d'une sauvegarde, on adopte le dernier avatar enregistré dedans.
    const wantedId = options.adoptStored ? pickLastAvatarId("") : activeAvatarPresetId;
    const active = avatarPresets.find((preset) => preset.id === wantedId) || avatarPresets.find((preset) => preset.id === activeAvatarPresetId) || avatarPresets[0];
    const changed = !previousActive || previousActive.id !== active.id || previousActive.idle !== active.idle ||
      previousActive.talking !== active.talking ||
      previousActive.mutedImage !== active.mutedImage ||
      previousActive.deafenedImage !== active.deafenedImage ||
      JSON.stringify(previousActive.anim) !== JSON.stringify(active.anim);
    const tempDropped = avatarTemp.isActive();
    applyLocalAvatarPreset(active);
    // Les cases « animer » / « griser au repos » se règlent aussi dans la fenêtre des presets
    // (localStorage) : on les relit, sinon les autres ne voyaient jamais ces changements.
    const preferencesChanged = syncAvatarPreferencesFromStorage();
    if (changed || preferencesChanged) sendAvatarProfile();
    // Un avatar temporaire vient d'être abandonné : les autres voient encore l'assemblage, on renvoie le vrai profil.
    else if (tempDropped) sendAvatarProfile();
  } catch (error) {
    console.error("Impossible de recharger les presets:", error);
  }
}

// Un profil de réglages vient d'être appliqué (chargé depuis le fichier ou importé) : il a écrit les presets, raccourcis
// compris, dans IndexedDB. Le rechargement de page est parfois sauté (garde-fou de 15 s, ou appel en cours) : sans cette
// relecture, la liste en mémoire restait périmée et les raccourcis ne répondaient plus jusqu'à l'ouverture d'une autre fenêtre.
window.addEventListener("wrtc-profile-applied", () => {
  avatarProfileReady.then(() => reloadAvatarPresetsFromStore({ adoptStored: true }));
});

if (typeof BroadcastChannel === "function") {
  const presetChannel = new BroadcastChannel(AVATAR_PRESET_CHANNEL);
  voiceLevelChannel = presetChannel;
  presetChannel.addEventListener("message", (event) => {
    if (event.data && event.data.type === "presets-changed") {
      // Retiré tout de suite de la mémoire : un enregistrement avant la relecture le recréait.
      if (event.data.deleted) avatarPresets = avatarPresets.filter((preset) => preset.id !== event.data.deleted);
      reloadAvatarPresetsFromStore();
    }
    // Détection de la voix pilotée depuis la fenêtre Reactive image.
    if (event.data && event.data.type === "voice-settings") {
      if (event.data.sensitivity !== undefined) applyVoiceSensitivity(event.data.sensitivity);
      if (event.data.release !== undefined) applyVoiceRelease(event.data.release);
    }
    if (event.data && event.data.type === "voice-listen") {
      voiceLevelListeners = event.data.on === false ? 0 : 1;
      voiceLevelLastSent = -1;
      if (voiceLevelListeners) {
        presetChannel.postMessage({ type: "voice-settings-state", sensitivity: voiceSensitivity, release: voiceReleaseMs });
      }
    }
    // « Définir actif » dans la fenêtre des presets : applique le preset dans l'appel.
    if (event.data && event.data.type === "select-preset" && event.data.id) {
      reloadAvatarPresetsFromStore().then(() => selectAvatarPreset(event.data.id));
    }
  });
}

// A6 : « Options du preset » (accueil) ouvre directement le panneau de l'avatar réactif, sans
// avoir à chercher le bloc replié : il s'affiche déjà sur le preset sélectionné plus haut.
const homeAvatarOptionsButton = document.getElementById("home-avatar-options-button");
const homeAvatarOptionsPanel = document.getElementById("home-avatar-options");
function openHomeAvatarOptions() {
  if (!homeAvatarOptionsPanel) return;
  homeAvatarOptionsPanel.open = true;
  if (typeof homeAvatarOptionsPanel.scrollIntoView === "function") {
    homeAvatarOptionsPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  const select = document.getElementById("avatar-preset-select");
  if (select && typeof select.focus === "function") select.focus({ preventScroll: true });
}
// Session 9 : le bouton ouvre directement la fenêtre « Paramètre Reactive image ».
if (homeAvatarOptionsButton) {
  homeAvatarOptionsButton.textContent = "Paramètre Reactive image";
  homeAvatarOptionsButton.addEventListener("click", openAvatarPresetsWindow);
}

document.querySelectorAll(".avatar-preset-window").forEach((button) => {
  button.addEventListener("click", openAvatarPresetsWindow);
});

avatarPresetRenameButtons.forEach((button) => {
  button.addEventListener("click", renameAvatarPreset);
});
avatarPresetDeleteButtons.forEach((button) => {
  button.addEventListener("click", () => {
    deleteAvatarPreset().catch((error) => console.error("Suppression du preset impossible:", error));
  });
});
voiceSensitivityInput.addEventListener("input", () => applyVoiceSensitivity(voiceSensitivityInput.value));
voiceReleaseInput.addEventListener("input", () => applyVoiceRelease(voiceReleaseInput.value));
if (navigator.mediaDevices && typeof navigator.mediaDevices.addEventListener === "function") {
  navigator.mediaDevices.addEventListener("devicechange", refreshInputDevices);
}
audioFilterControls.forEach(({ input }) => {
  input.addEventListener("change", saveAudioFilterPreferences);
  input.addEventListener("change", applyAudioFilterChanges);
});
screenResolutionInput.addEventListener("change", applyScreenShareSettings);
screenFrameRateInput.addEventListener("change", applyScreenShareSettings);
screenResolutionInput.addEventListener("change", markPerformancePresetCustom);
screenFrameRateInput.addEventListener("change", markPerformancePresetCustom);

copyLinkBtn.addEventListener("click", () => {
  copyText(makeRoomLink(), copyLinkBtn, "Lien copié");
});

copyCodeBtn.addEventListener("click", () => {
  copyText(roomCode, copyCodeBtn, "Code copié");
});

if (roomCodeRevealBtn) {
  roomCodeRevealBtn.addEventListener("click", () => {
    roomCodeRevealed = !roomCodeRevealed;
    renderRoomCode();
  });
}

copyOverlayLinkBtn.addEventListener("click", () => {
  announceOverlayServer();
  copyText(makeOverlayLink(), copyOverlayLinkBtn, isLocalHostName(window.location.hostname) ? "Lien OBS groupe copié (il ne change plus)" : "Lien fixe copié (localhost) : lance le lanceur chez toi");
});

nameInput.addEventListener("input", saveName);
["pointerup", "pointercancel"].forEach((name) => {
  document.addEventListener(name, () => { volumeSnapSlider = null; });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Shift") volumeSnapBypass = true;
  if (event.key === "Escape" && maximizedShareTile) restoreShareTile(maximizedShareTile);
});
document.addEventListener("keyup", (event) => {
  if (event.key === "Shift") volumeSnapBypass = false;
});
window.addEventListener("blur", () => { volumeSnapBypass = false; });
deviceAutoSwitchInput.addEventListener("change", () => {
  autoDeviceSwitchEnabled = deviceAutoSwitchInput.checked;
  storeDeviceBehaviorPreference(DEVICE_AUTO_SWITCH_STORAGE_KEY, autoDeviceSwitchEnabled);
  if (autoDeviceSwitchEnabled) refreshInputDevices();
});
deviceSystemNotifyInput.addEventListener("change", () => {
  setSystemDeviceNotifications(deviceSystemNotifyInput.checked);
});
document.getElementById("local-anim-speech-off").addEventListener("change", (event) => setLocalAnimOff("speech", event.target.checked));
document.getElementById("local-anim-idle-off").addEventListener("change", (event) => setLocalAnimOff("idle", event.target.checked));
speakingOutlineInput.addEventListener("change", () =>
  setSpeakingOutlineVisible(speakingOutlineInput.checked)
);
socket.on("connect", () => announceOverlayNames());
if (socket.connected) announceOverlayNames();
showPseudonymsInput.addEventListener("change", () =>
  setPseudonymsVisible(showPseudonymsInput.checked)
);
presenceSoundsInput.addEventListener("change", savePresenceSoundSettings);
presenceSoundVolumeInput.addEventListener("input", savePresenceSoundSettings);
presenceSoundVolumeInput.addEventListener("change", () => {
  savePresenceSoundSettings();
  playPresenceSound("join");
});
avatarStripInput.addEventListener("change", () => setAvatarStripVisible(avatarStripInput.checked));
avatarStripWindowButtons.forEach((button) => button.addEventListener("click", openAvatarStripWindow));
ecoModeInput.addEventListener("change", () => { setEcoProfile(ecoModeInput.checked).catch((error) => console.warn("Mode éco :", error)); });
performancePresetInput.addEventListener("change", () =>
  applyPerformancePreset(performancePresetInput.value)
);
ownShareInput.addEventListener("change", () => setOwnShareVisible(ownShareInput.checked));
if (showSharesInput) showSharesInput.addEventListener("change", () => setSharesVisible(showSharesInput.checked));
if (roomNameSaveBtn) roomNameSaveBtn.addEventListener("click", submitRoomName);
if (roomNameInput) {
  roomNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") { event.preventDefault(); submitRoomName(); }
  });
  roomNameInput.addEventListener("blur", () => { if (roomCode) updateRoomIdentity(); });
}
railToggleBtn.addEventListener("click", toggleRail);

const buildInfoTargets = document.querySelectorAll("[data-build-info]");

async function loadBuildInfo() {
  if (buildInfoTargets.length === 0) return;
  try {
    const response = await fetch("/api/version", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const info = await response.json();
    const dirty = info.dirty ? " · modifications locales" : "";
    const label = `Version ${info.label || info.version} · ${info.branch}@${info.commit}${dirty}`;
    buildInfoTargets.forEach((target) => {
      target.textContent = label;
      target.classList.remove("warning");
      target.title = `Dossier servi : ${info.directory}\nDémarré : ${new Date(info.startedAt).toLocaleString("fr-FR")}`;
    });
    console.info(`[WebRTC Call] ${label} — ${info.directory}`);
  } catch (error) {
    buildInfoTargets.forEach((target) => {
      target.textContent = "Version du serveur non vérifiée — vérifie que tu es sur la bonne copie.";
      target.classList.add("warning");
      target.title = String(error);
    });
    console.warn("[WebRTC Call] Impossible de vérifier la version servie:", error);
  }
}

function rejoinRoom() {
  if (!joinedRoomCode || reconnectingToRoom || !socket.connected) return;
  reconnectingToRoom = true;
  const code = joinedRoomCode;
  socket.emit("join-room", { roomCode: code, peerName: peerName, clientId: getClientId(), obsId: getObsId() }, (response) => {
    reconnectingToRoom = false;
    if (joinedRoomCode !== code) return;
    if (!response || !response.success) {
      setMediaStatus(
        `Impossible de rejoindre à nouveau la salle : ${(response && response.error) || "serveur indisponible"}`
      );
      return;
    }
    const previousLocalPeerId = localPeerId;
    localPeerId = response.peerId;
    adoptObsId(response.obsId);
    watchObsScript();
    leaveToken = typeof response.leaveToken === "string" ? response.leaveToken : leaveToken;
    roomCreatorId = typeof response.creatorId === "string" ? response.creatorId : "";
    roomLocked = response.locked === true;
    setRoomSounds(response.sounds);
    applySavedRoomSounds();
    if (typeof response.roomName === "string") { roomCustomName = response.roomName; }
    updateRoomIdentity();
    rememberOverlayId(response.peerId, response.overlayId);
    renderChatHistory(response.messages || []);
    if (response.resumed === true && response.peerId === previousLocalPeerId) {
      // Session 26 : le serveur m'a rendu ma place (même identifiant) : personne ne m'a vu partir et les connexions
      // P2P n'ont pas dépendu de la signalisation. On les GARDE (l'audio et les partages ne se coupent pas) et on
      // ne rattrape que la différence : départs pendant l'absence, nouveaux arrivants (ils m'appelleront).
      const listed = new Set(response.otherPeers.map((p) => p.id));
      new Set([...peers.keys(), ...remoteVideos.keys()]).forEach((id) => { if (!listed.has(id)) removePeer(id); });
      response.otherPeers.forEach((p) => {
        rememberOverlayId(p.id, p.overlayId);
        if (!remoteVideos.has(p.id)) addRemoteVideo(p.id, p.name);
        sendAvatarProfile(p.id);
      });
      logConnectionEvent("reprise sans coupure", `${response.otherPeers.length} pair(s) conservé(s)`);
    } else {
      // Les identifiants ont changé côté serveur : on repart d'une liste propre.
      new Set([...peers.keys(), ...remoteVideos.keys()]).forEach((id) => removePeer(id));
      response.otherPeers.forEach((p) => {
        rememberOverlayId(p.id, p.overlayId);
        addRemoteVideo(p.id, p.name);
        peersToReannounce.add(p.id);
        sendAvatarProfile(p.id);
      });
    }
    if (shareSources.size > 0) socket.emit("screen-share-start");
    updateParticipantCount();
    setMediaStatus("Reconnecté à la salle.");
    avatarProfileReady.then(() => { if (joinedRoomCode === code) sendAvatarProfile(); });
  });
}

socket.on("connect", () => {
  console.log("Connecte au serveur de signalisation");
  lastPublishedShortcuts = "";
  publishGlobalShortcuts();
  if (joinedRoomCode) rejoinRoom();
});

// Session 25 : journal des coupures du serveur de signalisation (cause + heure), consultable dans la console
// (« connectionDiag() ») et copiable pour le dépannage : « ping timeout » / « transport close » = réseau de ce poste.
const connectionDiagLog = [];
function logConnectionEvent(type, detail) {
  connectionDiagLog.push({ at: new Date().toLocaleTimeString("fr-FR"), type, detail: String(detail || ""), online: navigator.onLine, hidden: document.hidden });
  if (connectionDiagLog.length > 50) connectionDiagLog.shift();
}
window.connectionDiag = () => { console.table(connectionDiagLog); return connectionDiagLog.slice(); };
socket.on("connect_error", (error) => logConnectionEvent("connect_error", error && error.message));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && joinedRoomCode && !socket.connected) { logConnectionEvent("retour au premier plan", "reconnexion forcée"); socket.connect(); }
});

socket.on("disconnect", (reason) => {
  logConnectionEvent("disconnect", reason);
  console.warn(`[WebRTC Call] Signalisation coupée : ${reason}`);
  if (!joinedRoomCode) return;
  setMediaStatus(reason === "ping timeout" || reason === "transport close" || reason === "transport error"
    ? `Connexion au serveur perdue (${reason}) — reconnexion en cours…`
    : "Connexion au serveur perdue — reconnexion en cours…");
  // Le serveur a coupé volontairement : Socket.io ne retente pas tout seul.
  if (reason === "io server disconnect") socket.connect();
});

window.addEventListener("online", () => {
  if (joinedRoomCode && !socket.connected) socket.connect();
});

socket.on("room-renamed", ({ name, by } = {}) => {
  roomCustomName = typeof name === "string" ? name : "";
  updateRoomIdentity();
  const shown = roomCustomName || getRoomDisplayName(roomCode).name;
  appendSystemChatMessage(`${typeof by === "string" && by ? by : "Un participant"} a renommé la salle : ${shown}`);
});

socket.on("room-owner", ({ id } = {}) => {
  const wasCreator = isRoomCreator();
  roomCreatorId = typeof id === "string" ? id : "";
  if (wasCreator && !isRoomCreator()) clearRoomNameSuggestions();
  updateRoomNameControls();
  updateRoomSoundControls();
  if (isRoomCreator() && !wasCreator) appendSystemChatMessage("Tu es maintenant le créateur de la salle : tu peux la renommer.");
});

socket.on("room-locked", ({ locked, by } = {}) => {
  setRoomLocked(locked === true, true, typeof by === "string" ? by : "");
});

socket.on("kicked", ({ by } = {}) => {
  if (!joinedRoomCode) return;
  leaveCall();
  homeError.textContent = `${typeof by === "string" && by ? by : "Le créateur"} t'a expulsé de la salle. Tu ne pourras pas revenir avant 10 minutes.`;
});

socket.on("room-name-suggestion", (suggestion) => {
  if (!isRoomCreator()) return;
  showRoomNameSuggestion(suggestion || {});
});

socket.on("room-name-suggestion-result", ({ accepted, name } = {}) => {
  appendSystemChatMessage(accepted
    ? `Le créateur a accepté ton nom de salle : ${name}`
    : `Le créateur a refusé ton nom de salle : ${name}`);
});

socket.on("peer-joined", async ({ id, name, overlayId }) => {
  rememberOverlayId(id, overlayId);
  addRemoteVideo(id, name);
  appendSystemChatMessage(`${name || "Quelqu'un"} a rejoint la salle`);
  playPresenceSound("join");
  updateParticipantCount();
  sendAvatarProfile(id);
  await callPeer(id);
});

socket.on("peer-left", ({ id }) => {
  const wasPresent = participantRows.has(id);
  const leavingName = wasPresent ? getParticipantBaseName(id) : "";
  removePeer(id);
  if (wasPresent) {
    appendSystemChatMessage(`${leavingName} a quitté la salle`);
    playPresenceSound("leave");
  }
});

// Session 30 : fermer l'onglet / la fenêtre = départ immédiat. Sans cela le serveur gardait la personne 25 s en « coupure
// réseau » (sursis de reconnexion) et les autres la voyaient encore dans la salle, les avatars et le PiP.
// V35.0 : sur téléphone, Socket.io est parfois coupé avant l'émission ; sendBeacon envoie un jeton par HTTP.
function sendLeaveBeacon() {
  const token = leaveToken;
  const code = joinedRoomCode || roomCode || "";
  if (!token) return false;
  leaveToken = ""; // une seule balise par entrée en salle
  const url = `/api/leave?token=${encodeURIComponent(token)}&room=${encodeURIComponent(code)}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return true;
  } catch (error) { /* on essaie fetch keepalive */ }
  try { fetch(url, { method: "POST", keepalive: true }).catch(() => {}); } catch (error) { /* page en fermeture */ }
  return false;
}
window.addEventListener("pagehide", (event) => {
  if (event && event.persisted) return;
  sendLeaveBeacon();
  try { if (joinedRoomCode || roomCode) socket.emit("leave-room"); } catch (error) { /* page en fermeture */ }
});
// V35.16 : confirmation avant de fermer l'onglet en salle (le départ réel est signalé par « pagehide »).
window.addEventListener("beforeunload", (event) => {
  if (!joinedRoomCode) return;
  event.preventDefault();
  event.returnValue = "";
});

socket.on("peer-renamed", ({ id, name }) => {
  applyParticipantName(id, name);
});

socket.on("chat-message", (message) => {
  appendChatMessage(message);
});

socket.on("chat-edited", applyChatEdit);
socket.on("avatar-order", ({ order } = {}) => {
  if (!Array.isArray(order)) return;
  avatarOrder = order.filter((id) => typeof id === "string");
  applyAvatarOrder();
  refreshObsDraggableTiles();
});

socket.on("whisper", handleIncomingWhisper);

socket.on("signal", ({ from, data }) => {
  handleSignal(from, data).catch((err) => {
    console.error("Erreur de signalisation:", err);
  });
});

fetch("/api/files/config", { cache: "no-store" })
  .then((response) => (response.ok ? response.json() : null))
  .then((config) => { if (config && Number(config.maxBytes) > 0) transferMaxBytes = Math.min(Number(config.maxBytes), /^(localhost$|127\.|10\.|192\.168\.)/.test(location.hostname) ? Infinity : 100 * 1024 * 1024); })
  .catch(() => {});
loadBuildInfo();
refreshAudioFilterControls();
loadVoiceSensitivity();
loadVoiceRelease();
avatarProfileReady = loadAvatarProfile().catch((error) => console.error("Chargement des avatars :", error));
avatarProfileReady.then(() => { if (joinedRoomCode) sendAvatarProfile(); });
loadName();
loadDevicePreferences();
loadAudioFilterPreferences();
loadDeviceBehaviorPreferences();
loadLayoutPreferences();
loadRailSectionPreferences();
bindRailSectionPreferences();
loadSettingsSectionPreferences();
bindSettingsSectionPreferences();
loadPseudonymPreference();
loadLocalAnimOff();
loadSpeakingOutlinePreference();
loadProfileColor();
loadCameraFeaturePreference();
loadShareBordersPreference();
bindProfileColorControls();
loadPresenceSoundSettings();
loadAvatarStripPreference();
loadEcoModePreference();
loadOwnSharePreference();
loadNoiseGateSettings();
loadPerformancePreset();
loadReceivedShareDefaults();
loadReturnShareSettings();
loadSharesVisiblePreference();
try { localStorage.removeItem("webrtc-call-obs-outline-v2"); } catch (error) { /* ignoré */ }
try { localStorage.removeItem("webrtc-call-limiter-v1"); localStorage.removeItem("webrtc-call-eco-snapshot-v1"); } catch (error) { /* ignoré */ }
bindProfileControls();
bindRailResizer();
bindAvatarPanelResizer();
updateInviteMode();
refreshScreenShareStatus();

// Raccourcis de presets (A7) et d'actions : une seule fonction, utilisée par le clavier ET par les raccourcis
// globaux Windows (le lanceur prévient la page même quand OBS est au premier plan).
function runShortcutCombo(combo) {
  const shortcuts = window.AvatarShortcuts;
  if (!shortcuts || !combo) return false;
  // Session 25 : raccourcis d'actions de l'appel (menu des raccourcis), prioritaires sur ceux des avatars.
  if (window.ShortcutsMenu && window.ShortcutsMenu.dispatch(combo)) return true;
  // Portée des raccourcis : raccourcis de dossier toujours actifs ; avec un dossier actif seuls ses avatars répondent,
  // sans dossier actif seuls les avatars hors dossier répondent.
  const folders = window.AvatarFolders;
  const hit = folders ? folders.resolve(readAvatarFolderState(), avatarPresets, combo) : null;
  if (hit && hit.type === "folder") {
    const wasActive = readAvatarFolderState().activeFolderId === hit.folder.id;
    setActiveAvatarFolder(wasActive ? "" : hit.folder.id);
    setMediaStatus(wasActive ? `Dossier d'avatars désactivé : ${hit.folder.name}` : `Dossier d'avatars actif : ${hit.folder.name} (${combo})`);
    return true;
  }
  const preset = hit ? hit.preset : (folders ? null : shortcuts.findPresetByCombo(avatarPresets, combo));
  if (!preset) {
    // Raccourci temporaire : toujours actif (même avec un dossier actif), après les raccourcis principaux.
    const tempHit = window.AvatarTemp
      ? window.AvatarTemp.findByCombo(window.AvatarTemp.read(localStorage), combo, avatarPresets.map((candidate) => candidate.id))
      : null;
    if (tempHit) {
      triggerTempAvatar(tempHit.presetId, tempHit.entry, combo);
      return true;
    }
    return false;
  }
  if (preset.id === activeAvatarPresetId) {
    // Pendant un avatar temporaire, le raccourci de l'avatar de base ramène tout de suite à lui.
    if (avatarTemp.cancel()) return true;
    setMediaStatus(`Preset d'avatars déjà actif : ${preset.name}`);
    return true;
  }
  selectAvatarPreset(preset.id);
  setMediaStatus(`Preset d'avatars : ${preset.name} (${combo})`);
  return true;
}
window.runShortcutCombo = runShortcutCombo;

document.addEventListener("keydown", (event) => {
  const shortcuts = window.AvatarShortcuts;
  if (!shortcuts || event.repeat || shortcuts.isTypingTarget(event.target, event)) return;
  const combo = shortcuts.comboFromEvent(event);
  if (!combo) return;
  if (runShortcutCombo(combo)) event.preventDefault();
});

// Combinaisons publiées au serveur pour le lanceur : au moins un modificateur (une touche seule ne peut pas être
// enregistrée globalement sans bloquer tout le clavier Windows).
function isGlobalShortcutCombo(combo) {
  return /^(?:Ctrl|Alt|Shift|Meta)\+/.test(String(combo || ""));
}
function currentGlobalShortcutCombos() {
  const set = new Set();
  const add = (combo) => { if (combo && isGlobalShortcutCombo(combo)) set.add(String(combo)); };
  if (window.ShortcutsMenu) Object.values(window.ShortcutsMenu.readActions(localStorage)).forEach(add);
  avatarPresets.forEach((preset) => add(preset && preset.shortcut));
  (readAvatarFolderState().folders || []).forEach((folder) => add(folder && folder.shortcut));
  if (window.AvatarTemp) Object.values(window.AvatarTemp.read(localStorage)).forEach((entry) => add(entry && entry.combo));
  return [...set].slice(0, 120);
}
let lastPublishedShortcuts = "";
function publishGlobalShortcuts() {
  if (!socket || !socket.connected) return;
  const combos = currentGlobalShortcutCombos();
  const signature = combos.join("|");
  if (signature === lastPublishedShortcuts) return;
  lastPublishedShortcuts = signature;
  socket.emit("global-shortcuts", { combos });
}
socket.on("global-shortcut", ({ combo } = {}) => {
  if (!combo) return;
  const handled = runShortcutCombo(String(combo));
  if (handled) setMediaStatus(`Raccourci global : ${combo}`);
});
window.addEventListener("storage", publishGlobalShortcuts);
setInterval(publishGlobalShortcuts, 5000);

// Session 25 : menu des raccourcis clavier (actions de l'appel + presets + dossiers + avatars temporaires).
if (window.ShortcutsMenu) {
  const clickIfVisible = (id) => { const button = document.getElementById(id); if (button && !button.classList.contains("hidden")) button.click(); };
  window.ShortcutsMenu.init({
    storage: localStorage,
    actions: [
      { id: "mic", label: "Couper / réactiver le micro", run: () => toggleMic() },
      { id: "deafen", label: "Couper / réactiver les voix (casque)", run: () => toggleDeafen() },
      { id: "shares-mute", label: "Couper / réactiver le son des partages", run: () => toggleSharesMuted() },
      { id: "camera", label: "Activer / couper la caméra", run: () => clickIfVisible("cam-btn") },
      { id: "pseudonyms", label: "Afficher / masquer les pseudos", run: () => setPseudonymsVisible(!showPseudonymsInput.checked) },
      { id: "speaking-outline", label: "Afficher / masquer le contour de parole", run: () => setSpeakingOutlineVisible(!speakingOutlineInput.checked) },
      { id: "anim-speech-off", label: "Couper / rétablir chez moi les animations de parole", run: () => setLocalAnimOff("speech", !localAnimOff.speech) },
      { id: "anim-idle-off", label: "Couper / rétablir chez moi les animations d'inactivité", run: () => setLocalAnimOff("idle", !localAnimOff.idle) },
      { id: "shortcuts-menu", label: "Ouvrir ce menu des raccourcis", run: () => window.ShortcutsMenu.open() },
    ],
    getPresets: () => avatarPresets,
    getFolders: () => readAvatarFolderState().folders || [],
    getTemps: () => (window.AvatarTemp ? window.AvatarTemp.read(localStorage) : {}),
    setPresetShortcut: async (id, combo) => {
      const preset = avatarPresets.find((candidate) => candidate.id === id);
      if (!preset) return;
      preset.shortcut = combo;
      if (avatarStoreReady) {
        try { await getAvatarStore().savePreset(preset); } catch (error) { console.error("Impossible d'enregistrer le raccourci du preset:", error); }
      }
      renderAvatarPresetOptions();
    },
    setTempShortcut: async (id, combo) => {
      if (!window.AvatarTemp) return;
      const map = window.AvatarTemp.read(localStorage);
      if (!map[id]) return;
      if (combo) map[id].combo = combo; else delete map[id];
      window.AvatarTemp.write(localStorage, map);
    },
    notify: (message) => setMediaStatus(message),
  });
  publishGlobalShortcuts();
}

// Session 32 : accès minimal pour mobile.js (barre téléphone, micro en arrière-plan, Media Session).
window.CallBackground = {
  inCall: () => Boolean(joinedRoomCode),
  roomName: () => (typeof roomCustomName === "string" && roomCustomName) || (roomCode ? getRoomDisplayName(roomCode).name : "Appel"),
  micTrack: () => (localStream && localStream.getAudioTracks()[0]) || null,
  state: () => ({ micEnabled, deafened, sharesMuted }),
  toggleMic: () => toggleMic(),
  toggleDeafen: () => toggleDeafen(),
  toggleSharesMuted: () => toggleSharesMuted(),
  hangup: () => leaveCall(),
  resumeAudioContexts: () => {
    try { if (audioBoostContext && audioBoostContext.state === "suspended") audioBoostContext.resume().catch(() => {}); } catch (error) { /* sans importance */ }
    try { if (speakingContext && speakingContext.state === "suspended") speakingContext.resume().catch(() => {}); } catch (error) { /* sans importance */ }
  },
  // Micro coupé par le système pendant l'arrière-plan : on le redemande au retour.
  recoverMic: async () => {
    const track = localStream && localStream.getAudioTracks()[0];
    if (!joinedRoomCode || !localStream) return false;
    if (track && track.readyState === "live" && !track.muted) return false;
    await switchAudioDevice({ persist: false });
    return true;
  },
};

// V35.0 : mode scène (fond vert pour OBS) et retrait du fond vert des partages.
const SCENE_SETTINGS_KEY = "webrtc-call-scene-green-v1";
const sceneSettings = (() => {
  try {
    const saved = JSON.parse(localStorage.getItem(SCENE_SETTINGS_KEY) || "{}");
    return {
      enabled: saved.enabled === true,
      mode: saved.mode === true,
      color: /^#[0-9a-f]{6}$/i.test(String(saved.color || "")) ? String(saved.color).toLowerCase() : "#00b140",
      threshold: Number.isFinite(Number(saved.threshold)) ? Math.max(0, Math.min(100, Number(saved.threshold))) : 42,
      smoothness: Number.isFinite(Number(saved.smoothness)) ? Math.max(0, Math.min(100, Number(saved.smoothness))) : 18,
    };
  } catch (error) {
    return { enabled: false, mode: false, color: "#00b140", threshold: 42, smoothness: 18 };
  }
})();
// Mode scène : choisi au lancement (?scene=1), plus dans le site.
sceneSettings.mode = /[?&]scene=1(&|$)/.test(window.location.search || "");
const sceneGreenEnabledInput = document.getElementById("scene-green-enabled");
const sceneGreenColorInput = document.getElementById("scene-green-color");
const sceneModeInput = document.getElementById("scene-mode");
const chromaThresholdInput = document.getElementById("chroma-threshold");
const chromaSmoothnessInput = document.getElementById("chroma-smoothness");
const chromaRenderers = new Map();

function chromaOptions() {
  return { key: sceneSettings.color, threshold: sceneSettings.threshold, smoothness: sceneSettings.smoothness };
}
function saveSceneSettings() {
  try { localStorage.setItem(SCENE_SETTINGS_KEY, JSON.stringify(sceneSettings)); } catch (error) { /* stockage indisponible */ }
}
function applySceneSettings() {
  document.body.classList.toggle("scene-green", sceneSettings.enabled);
  document.body.classList.toggle("scene-mode", sceneSettings.mode);
  document.documentElement.style.setProperty("--scene-green", sceneSettings.color);
  if (sceneGreenEnabledInput) sceneGreenEnabledInput.checked = sceneSettings.enabled;
  if (sceneGreenColorInput) sceneGreenColorInput.value = sceneSettings.color;
  if (sceneModeInput) sceneModeInput.checked = sceneSettings.mode;
  if (chromaThresholdInput) chromaThresholdInput.value = String(sceneSettings.threshold);
  if (chromaSmoothnessInput) chromaSmoothnessInput.value = String(sceneSettings.smoothness);
  const thresholdValue = document.getElementById("chroma-threshold-value");
  if (thresholdValue) thresholdValue.textContent = String(sceneSettings.threshold);
  const smoothnessValue = document.getElementById("chroma-smoothness-value");
  if (smoothnessValue) smoothnessValue.textContent = String(sceneSettings.smoothness);
}
function syncChromaCanvasTransform(tile) {
  const canvas = tile && tile.querySelector(".chroma-canvas");
  if (!canvas) return;
  const video = getShareTileVideo(tile);
  canvas.style.transformOrigin = "0 0";
  canvas.style.transform = (video && video.style.transform) || "";
}

function toggleChromaKey(tile) {
  if (!tile) return;
  const button = tile.querySelector(".chroma-toggle-btn");
  const existing = chromaRenderers.get(tile);
  if (existing) {
    existing.renderer.stop();
    existing.canvas.remove();
    chromaRenderers.delete(tile);
    tile.classList.remove("chroma-on");
    if (button) { button.setAttribute("aria-pressed", "false"); button.textContent = "Fond vert"; }
    return;
  }
  const video = tile.querySelector("video");
  if (!video || !window.ChromaKey) {
    setMediaStatus("Retrait du fond vert indisponible sur ce partage.");
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.className = "chroma-canvas";
  canvas.setAttribute("aria-hidden", "true");
  tile.append(canvas);
  syncChromaCanvasTransform(tile);
  try {
    const renderer = window.ChromaKey.createRenderer(video, canvas, chromaOptions);
    renderer.start();
    chromaRenderers.set(tile, { canvas, renderer });
    tile.classList.add("chroma-on");
    if (button) { button.setAttribute("aria-pressed", "true"); button.textContent = "Fond vert : oui"; }
  } catch (error) {
    canvas.remove();
    console.error("Retrait du fond vert impossible:", error);
    setMediaStatus("Retrait du fond vert impossible dans ce navigateur.");
  }
}
(function initSceneSettings() {
  applySceneSettings();
  if (sceneGreenEnabledInput) sceneGreenEnabledInput.addEventListener("change", () => {
    sceneSettings.enabled = sceneGreenEnabledInput.checked;
    applySceneSettings();
    saveSceneSettings();
  });
  if (sceneGreenColorInput) sceneGreenColorInput.addEventListener("input", () => {
    sceneSettings.color = /^#[0-9a-f]{6}$/i.test(sceneGreenColorInput.value) ? sceneGreenColorInput.value.toLowerCase() : "#00b140";
    applySceneSettings();
    saveSceneSettings();
  });
  if (sceneModeInput) sceneModeInput.addEventListener("change", () => {
    sceneSettings.mode = sceneModeInput.checked;
    applySceneSettings();
    saveSceneSettings();
  });
  if (chromaThresholdInput) chromaThresholdInput.addEventListener("input", () => {
    sceneSettings.threshold = Math.max(0, Math.min(100, Number(chromaThresholdInput.value) || 0));
    applySceneSettings();
    saveSceneSettings();
  });
  if (chromaSmoothnessInput) chromaSmoothnessInput.addEventListener("input", () => {
    sceneSettings.smoothness = Math.max(0, Math.min(100, Number(chromaSmoothnessInput.value) || 0));
    applySceneSettings();
    saveSceneSettings();
  });
  // Le rail (et donc la case à cocher) est masqué en mode scène : Échap doit toujours permettre d'en sortir.
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !sceneSettings.mode) return;
    sceneSettings.mode = false;
    applySceneSettings();
    saveSceneSettings();
    setMediaStatus("Mode scène quitté.");
  });
})();

// V34.10 : réglages OBS du panneau « Raccourcis et OBS » : zone de dépose d'avatar et disposition du groupe.
(function initObsPanel() {
  const status = document.getElementById("obs-drop-status");
  const zone = document.getElementById("obs-drop-zone");
  const layout = document.getElementById("obs-layout");
  if (layout) {
    layout.value = obsLayoutPreference();
    layout.addEventListener("change", () => {
      try { localStorage.setItem(OBS_LAYOUT_STORAGE_KEY, layout.value === "wrap" ? "wrap" : "row"); } catch (error) { /* stockage indisponible */ }
      if (status) status.textContent = layout.value === "wrap"
        ? "Groupe OBS : retour à la ligne automatique (re-copie « Copier OBS groupe »)."
        : "Groupe OBS : tous sur une seule ligne (re-copie « Copier OBS groupe » si ton lien en a besoin).";
    });
  }
  if (zone && window.ObsAvatarDrop) {
    window.ObsAvatarDrop.bindZone(zone, {
      getTarget: () => ({ base: overlayBaseOrigin(), key: getObsId() }),
      setStatus: (text) => { if (status) status.textContent = text; },
    });
  }
})();

// V34.11 : sons de la salle imposés par son créateur (arrivée, départ, notification de message).
let roomSounds = RoomSounds.emptySounds();
const ROOM_SOUND_LABELS = { join: "Arrivée d'un participant", leave: "Départ d'un participant", notify: "Nouveau message" };
function setRoomSounds(value) { roomSounds = RoomSounds.sanitize(value); updateRoomSoundControls(); }
// V34.14 : mes sons de salle sont gardés dans IndexedDB (jamais dans localStorage) et portés par le profil dans un champ dédié.
// Quand je suis créateur d'une salle dont un son est encore d'origine, je lui réapplique mon choix (une fois par entrée, jamais par-dessus un son déjà posé).
function persistRoomSound(kind, data) {
  if (!window.RoomSoundsStore) return Promise.resolve(false);
  return window.RoomSoundsStore.set(kind, data).then(() => {
    const sync = window.ProfileSync && window.ProfileSync.sync;
    if (sync && typeof sync.soundsChanged === "function") sync.soundsChanged(kind, !data);
    return true;
  }).catch((error) => { console.error("Son de salle non gardé dans le profil:", error); return false; });
}
function applySavedRoomSounds() {
  if (!isRoomCreator() || !window.RoomSoundsStore) return;
  window.RoomSoundsStore.readAll().then((saved) => {
    RoomSounds.KINDS.forEach((kind) => {
      if (saved[kind] && !roomSounds[kind]) socket.emit("room-sound-set", { kind, data: saved[kind] }, () => {});
    });
  }).catch(() => {});
}
function playRoomSound(kind, volumePercent) {
  const data = roomSounds[kind];
  if (!data || !(volumePercent > 0)) return false;
  try {
    const audio = new Audio(data);
    audio.volume = Math.min(1, Math.max(0, volumePercent / 100));
    audio.play().catch(() => {});
    return true;
  } catch (error) { return false; }
}
function updateRoomSoundControls() {
  const rows = document.getElementById("room-sounds-rows");
  if (!rows) return;
  const creator = isRoomCreator();
  if (!rows.children.length) {
    RoomSounds.KINDS.forEach((kind) => {
      const row = document.createElement("div");
      row.className = "room-sound-row";
      row.dataset.kind = kind;
      const label = document.createElement("span");
      label.textContent = ROOM_SOUND_LABELS[kind];
      const state = document.createElement("em");
      state.className = "room-sound-state";
      const choose = document.createElement("button"); choose.type = "button"; choose.className = "btn btn-small"; choose.textContent = "Choisir…"; choose.dataset.act = "choose";
      const test = document.createElement("button"); test.type = "button"; test.className = "btn btn-small"; test.textContent = "Tester"; test.dataset.act = "test";
      const reset = document.createElement("button"); reset.type = "button"; reset.className = "btn btn-small"; reset.textContent = "Son d'origine"; reset.dataset.act = "reset";
      row.append(label, state, choose, test, reset);
      rows.append(row);
    });
  }
  rows.querySelectorAll(".room-sound-row").forEach((row) => {
    const kind = row.dataset.kind;
    const custom = Boolean(roomSounds[kind]);
    row.querySelector(".room-sound-state").textContent = custom ? "personnalisé" : "d'origine";
    row.querySelector('[data-act="choose"]').disabled = !creator;
    row.querySelector('[data-act="reset"]').disabled = !creator || !custom;
    row.querySelector('[data-act="test"]').disabled = !custom;
  });
}
(function initRoomSounds() {
  const rows = document.getElementById("room-sounds-rows");
  const fileInput = document.getElementById("room-sound-file");
  const status = document.getElementById("room-sounds-status");
  if (!rows || !fileInput) return;
  let pendingKind = "";
  const say = (text) => { if (status) status.textContent = text; };
  const send = (kind, data) => new Promise((resolve) => {
    socket.emit("room-sound-set", { kind, data }, (response) => resolve(response || { success: false, error: "Pas de réponse du serveur." }));
  });
  rows.addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-act]");
    if (!button) return;
    const kind = button.closest(".room-sound-row").dataset.kind;
    if (button.dataset.act === "choose") { pendingKind = kind; fileInput.value = ""; fileInput.click(); }
    else if (button.dataset.act === "test") { const volume = kind === "notify" ? 60 : Math.max(presenceSoundSettings.volume, 30); say(playRoomSound(kind, volume) ? "Lecture du son de la salle." : "Aucun son personnalisé."); }
    else if (button.dataset.act === "reset") { const result = await send(kind, ""); if (!result.success) { say(result.error); return; } const kept = await persistRoomSound(kind, ""); say(kept ? "Son d'origine rétabli pour toute la salle (et dans ton profil)." : "Son d'origine rétabli pour toute la salle."); }
  });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file || !pendingKind) return;
    if (file.size > 295000) { say("Fichier trop lourd : 290 Ko au plus."); return; }
    const reader = new FileReader();
    reader.onerror = () => say("Lecture impossible.");
    reader.onload = async () => {
      const data = String(reader.result);
      if (!RoomSounds.isValid(data)) { say("Format non accepté (MP3, OGG, WAV, WebM, AAC ou FLAC)."); return; }
      const result = await send(pendingKind, data);
      if (!result.success) { say(result.error); return; }
      const kept = await persistRoomSound(pendingKind, data);
      say(kept ? "Son changé pour toute la salle (gardé dans ton profil)." : "Son changé pour toute la salle, mais non gardé dans ton profil.");
    };
    reader.readAsDataURL(file);
  });
  socket.on("room-sounds", ({ sounds, by, kind } = {}) => {
    setRoomSounds(sounds);
    if (kind && by && !isRoomCreator()) appendSystemChatMessage(`${by} a changé le son « ${ROOM_SOUND_LABELS[kind] || kind} » de la salle.`);
  });
  updateRoomSoundControls();
})();

// V35.17 : profil chargé pendant un appel, on applique pseudo et périphériques sans recharger la page.
window.addEventListener("wrtc-profile-applied", async () => {
  const call = document.getElementById("call-screen");
  if (!call || call.classList.contains("hidden")) return;
  try {
    loadName();
    loadDevicePreferences();
    if (callNameInput && nameInput.value.trim()) { callNameInput.value = nameInput.value; renameParticipant(); }
    loadProfileColor();
    if (!profileColorAuto) setProfileColor(profileColor);
    devicePreferencesRestored = false;
    await refreshInputDevices();
    await switchAudioDevice({ persist: false });
    await switchAudioOutputDevice();
    if (localStream && localStream.getVideoTracks().length) await switchCameraDevice();
  } catch (error) {
    console.error("Profil chargé : pseudo ou périphériques non appliqués :", error);
    setMediaStatus("Profil chargé, mais un périphérique n'a pas pu être appliqué.");
  }
});

// V35.19 : mode scène désactivé dans le lanceur = absent pour tous les participants de ce serveur.
fetch("/api/version").then((r) => r.json()).then((info) => {
  if (info.sceneAllowed !== false) return;
  sceneSettings.enabled = false;
  sceneSettings.mode = false;
  applySceneSettings();
  document.body.classList.add("scene-off");
}).catch((error) => console.error("Réglage du mode scène illisible :", error));

// V35.20 : sans micro mémorisé, on choisit à la première entrée en salle celui qui capte du son.
let autoMicDone = false;
if (typeof MutationObserver === "function") new MutationObserver(async () => {
  if (autoMicDone || callScreen.classList.contains("hidden") || !localStream || devicePreferences.audio) return;
  autoMicDone = true;
  let best = { id: "", level: 0.005 };
  const ctx = new AudioContext();
  try {
    await ctx.resume();
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && !["default", "communications"].includes(d.deviceId));
    for (const device of devices) {
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: device.deviceId } } }); } catch (error) { continue; }
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      for (let i = 0; i < 16; i += 1) {
        await new Promise((done) => setTimeout(done, 100));
        analyser.getFloatTimeDomainData(data);
        const level = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
        if (level > best.level) best = { id: device.deviceId, level };
      }
      stream.getTracks().forEach((track) => track.stop());
    }
    if (best.id) { audioDeviceSelect.value = best.id; await switchAudioDevice(); }
  } catch (error) { console.error("Détection du micro actif impossible :", error); }
  finally { ctx.close(); }
}).observe(callScreen, { attributes: true, attributeFilter: ["class"] });
