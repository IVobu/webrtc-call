const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

class ClassList {
  constructor() {
    this.values = new Set();
  }
  add(value) { this.values.add(value); }
  remove(value) { this.values.delete(value); }
  contains(value) { return this.values.has(value); }
  toggle(value, force) {
    const enabled = force === undefined ? !this.values.has(value) : force;
    if (enabled) this.add(value);
    else this.remove(value);
    return enabled;
  }
}

class Element {
  constructor(id = "") {
    this.id = id;
    this._value = "";
    this.checked = true;
    this.disabled = false;
    this.files = [];
    this.children = [];
    this.classList = new ClassList();
    this.listeners = {};
    this.attributes = {};
    this.dataset = {};
    this.style = { values: {}, setProperty(name, value) { this.values[name] = value; }, removeProperty(name) { delete this.values[name]; }, getPropertyValue(name) { return this.values[name] || ""; } };
    this.textContent = "";
    this.srcObject = null;
    this.parentNode = null;
  }
  // Comme un <input type="range"> : la valeur est ramenée dans [min, max] quand ils sont connus.
  get value() { return this._value; }
  set value(next) {
    if (this.type === "range") {
      const number = Number(next);
      const max = this.max !== undefined && this.max !== "" ? Number(this.max) : Infinity;
      const min = this.min !== undefined && this.min !== "" ? Number(this.min) : -Infinity;
      if (Number.isFinite(number)) next = String(Math.min(max, Math.max(min, number)));
    }
    this._value = next;
  }
  querySelectorAll() { return []; } // V34.11 : le client parcourt les lignes de « Sons de la salle »
  set className(value) {
    this.classList.values = new Set(value.split(/\s+/).filter(Boolean));
  }
  get className() { return [...this.classList.values].join(" "); }
  addEventListener(name, callback) {
    (this.listeners[name] ||= []).push(callback);
  }
  removeEventListener(name, callback) {
    this.listeners[name] = (this.listeners[name] || []).filter((item) => item !== callback);
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  focus() { this.focused = true; }
  // Comme le vrai DOM : une chaîne passée à append() devient un nœud texte.
  append(...nodes) {
    nodes.forEach((node) => {
      if (typeof node === "string") {
        const text = new Element();
        text.textContent = node;
        text.isText = true;
        node = text;
      }
      this.appendChild(node);
    });
  }
  appendChild(node) {
    node.parentNode = this;
    this.children.push(node);
    return node;
  }
  // Insertions relatives (le client les utilise pour placer les boutons des lignes de participants).
  after(...nodes) {
    const parent = this.parentNode;
    if (!parent) return;
    let index = parent.children.indexOf(this) + 1;
    nodes.forEach((node) => { node.parentNode = parent; parent.children.splice(index, 0, node); index += 1; });
  }
  before(...nodes) {
    const parent = this.parentNode;
    if (!parent) return;
    let index = parent.children.indexOf(this);
    nodes.forEach((node) => { node.parentNode = parent; parent.children.splice(index, 0, node); index += 1; });
  }
  prepend(...nodes) {
    nodes.forEach((node) => { node.parentNode = this; });
    this.children.unshift(...nodes);
  }
  insertBefore(node, reference) {
    node.parentNode = this;
    const index = reference ? this.children.indexOf(reference) : -1;
    if (index < 0) this.children.push(node); else this.children.splice(index, 0, node);
    return node;
  }
  contains(node) {
    for (let current = node; current; current = current.parentNode) if (current === this) return true;
    return false;
  }
  replaceChildren(...nodes) {
    this.children = [];
    this.append(...nodes);
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) {
    delete this.attributes[name];
    if (name === "src") this.src = "";
  }
  remove() {
    if (this.parentNode) {
      this.parentNode.children = this.parentNode.children.filter((node) => node !== this);
    }
    this.parentNode = null;
  }
  querySelector(selector) {
    const descendants = [];
    const visit = (element) => element.children.forEach((child) => {
      descendants.push(child);
      visit(child);
    });
    visit(this);
    return descendants.find((element) => selector.startsWith(".")
      ? element.classList.contains(selector.slice(1))
      : element.tagName === selector.toUpperCase()) || null;
  }
  closest(selector) {
    for (let element = this; element; element = element.parentNode) {
      if (element.classList.contains(selector.slice(1))) return element;
    }
    return null;
  }
}

class MediaTrack {
  constructor(kind, id) {
    this.kind = kind;
    this.id = id;
    this.enabled = true;
    this.readyState = "live";
    this.listeners = {};
    this.stopped = false;
  }
  getSettings() { return { deviceId: this.id, width: 960, height: 540, frameRate: 15 }; }
  getCapabilities() {
    return { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  }
  applyConstraints() { return Promise.resolve(); }
  addEventListener(name, callback) {
    (this.listeners[name] ||= []).push(callback);
  }
  stop() {
    this.stopped = true;
    this.readyState = "ended";
  }
}

class MediaStreamMock {
  constructor(tracks = []) {
    this.id = `stream-${MediaStreamMock.nextId++}`;
    this.tracks = [...tracks];
  }
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter((track) => track.kind === "audio"); }
  getVideoTracks() { return this.tracks.filter((track) => track.kind === "video"); }
  addTrack(track) {
    if (!this.tracks.includes(track)) this.tracks.push(track);
  }
  removeTrack(track) { this.tracks = this.tracks.filter((item) => item !== track); }
}
MediaStreamMock.nextId = 1;

class Sender {
  constructor(track = null) {
    this.track = track;
    this.parameters = { encodings: [{}], degradationPreference: "balanced" };
    this.setParametersCalls = 0;
  }
  async replaceTrack(track) { this.track = track; }
  getParameters() { return JSON.parse(JSON.stringify(this.parameters)); }
  async setParameters(parameters) {
    this.parameters = JSON.parse(JSON.stringify(parameters));
    this.setParametersCalls += 1;
  }
}

class PeerConnectionMock {
  constructor() {
    this.transceivers = [];
    this.senders = [];
    this.connectionState = "new";
    this.signalingState = "stable";
    this.closed = false;
    this.iceRestarts = 0;
  }
  restartIce() { this.iceRestarts += 1; }
  createDataChannel(label, options) {
    if (!PeerConnectionMock.dataChannels) throw new Error("data channels unsupported");
    const channel = {
      label,
      options,
      readyState: "open",
      sent: [],
      send(payload) { this.sent.push(payload); },
      onmessage: null,
      onclose: null,
    };
    (this.dataChannels ||= []).push(channel);
    return channel;
  }
  addTrack(track) {
    const sender = new Sender(track);
    this.senders.push(sender);
    return sender;
  }
  addTransceiver(kind) {
    const sender = new Sender();
    const transceiver = { sender, receiver: { track: new MediaTrack(kind, "remote") } };
    this.transceivers.push(transceiver);
    this.senders.push(sender);
    return transceiver;
  }
  getTransceivers() { return this.transceivers; }
  close() { this.closed = true; }
  async createOffer(options) { return { type: "offer", iceRestart: Boolean(options && options.iceRestart) }; }
  async createAnswer() { return { type: "answer" }; }
  async setLocalDescription(description) { this.localDescription = description; }
  async setRemoteDescription() {}
  async addIceCandidate() {}
}

function createClient(options = {}) {
  const elements = new Map();
  const openedWindows = [];
  let blockPopups = false;
  const callLayout = new Element("call-layout");
  callLayout.className = "call-layout";
  const documentListeners = {};
  const document = {
    documentElement: new Element("html"),
    body: new Element("body"),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element(id));
      return elements.get(id);
    },
    createElement(tag) {
      const element = new Element(tag);
      element.tagName = tag;
      return element;
    },
    querySelector(selector) {
      return selector === ".call-layout" ? callLayout : null;
    },
    querySelectorAll(selector) {
      const selectors = String(selector).split(",").map((item) => item.trim()).filter(Boolean);
      const matches = (element) => selectors.some((item) => item.startsWith(".")
        ? item.slice(1).split(".").every((name) => element.classList.contains(name))
        : element.tagName === item.toUpperCase());
      const found = [];
      const seen = new Set();
      const visit = (element) => {
        (element.children || []).forEach((child) => {
          if (!seen.has(child)) {
            seen.add(child);
            if (matches(child)) found.push(child);
          }
          visit(child);
        });
      };
      elements.forEach((element) => visit(element));
      return found;
    },
    addEventListener(name, callback) {
      (documentListeners[name] ||= []).push(callback);
    },
    removeEventListener(name, callback) {
      documentListeners[name] = (documentListeners[name] || []).filter((item) => item !== callback);
    },
  };
  document.getElementById("camera-device-select").value = "__default__";
  document.getElementById("screen-resolution").value = "540";
  document.getElementById("screen-frame-rate").value = "15";

  const mediaCalls = [];
  let displayCalls = 0;
  let displayAudioAvailable = false;
  const displayRequests = [];
  let nextMediaError = null;
  let nextPromptResult = null;
  let confirmResult = true;
  const defaultDevices = [
    { kind: "audioinput", deviceId: "mic-a", label: "Private Microphone" },
    { kind: "audioinput", deviceId: "mic-b", label: "Second Microphone" },
    { kind: "videoinput", deviceId: "cam-a", label: "Private Camera" },
    { kind: "videoinput", deviceId: "cam-b", label: "Second Camera" },
  ];
  let deviceList = defaultDevices.slice();
  let deviceChangeListener = null;
  const notifications = [];
  const mediaDevices = {
    getSupportedConstraints() {
      return { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    },
    addEventListener(name, callback) {
      if (name === "devicechange") deviceChangeListener = callback;
    },
    async enumerateDevices() {
      return deviceList.map((device) => ({ ...device }));
    },
    async getUserMedia(constraints) {
      mediaCalls.push(constraints);
      if (nextMediaError) {
        const error = nextMediaError;
        nextMediaError = null;
        throw error;
      }
      // Comme un vrai navigateur : un deviceId exact disparu fait échouer la demande,
      // ce qui déclenche le repli sur le périphérique par défaut.
      const audioExact = constraints.audio && constraints.audio.deviceId && constraints.audio.deviceId.exact;
      const videoExact = constraints.video && constraints.video.deviceId && constraints.video.deviceId.exact;
      const exact = audioExact || videoExact;
      const kind = audioExact ? "audioinput" : "videoinput";
      if (exact && !deviceList.some((device) => device.kind === kind && device.deviceId === exact)) {
        const error = new Error("Requested device not found");
        error.name = "OverconstrainedError";
        throw error;
      }
      if (constraints.audio) {
        const id = constraints.audio.deviceId?.exact || "mic-a";
        return new MediaStreamMock([new MediaTrack("audio", id)]);
      }
      if (constraints.video) {
        const id = constraints.video.deviceId?.exact || "cam-a";
        return new MediaStreamMock([new MediaTrack("video", id)]);
      }
      throw new Error("Unexpected getUserMedia constraints");
    },
    async getDisplayMedia(constraints) {
      displayCalls += 1;
      displayRequests.push(constraints);
      const tracks = [new MediaTrack("video", `share-${displayCalls}`)];
      if (constraints.audio && displayAudioAvailable) {
        tracks.push(new MediaTrack("audio", `share-audio-${displayCalls}`));
      }
      return new MediaStreamMock(tracks);
    },
  };

  const emitted = [];
  const socketListeners = new Map();
  let joinResponse = { success: true, peerId: "new-self", otherPeers: [], messages: [] };
  const socket = {
    connected: true,
    connect() { socket.connected = true; },
    on(name, callback) { socketListeners.set(name, callback); },
    emit(name, payload, callback) {
      emitted.push({ name, payload });
      if (name === "join-room" && typeof callback === "function") {
        callback(joinResponse);
      }
      if (name === "rename-peer" && typeof callback === "function") {
        callback({ success: true, name: payload.name });
      }
      if ((name === "whisper" || name === "chat-message") && typeof callback === "function") {
        callback({ success: true });
      }
    },
  };
  const savedValues = new Map(options.storage || []);
  class FileReaderMock {
    constructor() {
      this.listeners = {};
      this.onload = null;
    }
    addEventListener(name, callback) {
      (this.listeners[name] ||= []).push(callback);
    }
    readAsDataURL(file) {
      this.result = `data:${file.type};base64,R0lGODlh`;
      (this.listeners.load || []).forEach((callback) => callback());
      if (this.onload) this.onload();
    }
  }
  let voiceSampleValue = 128;
  let voiceTick = null;
  const timeouts = new Map();
  let timeoutId = 0;
  class AudioContextMock {
    constructor() {
      this.state = "running";
      this.destination = {};
      this.gainNodes = [];
    }
    createAnalyser() {
      return {
        fftSize: 256,
        connect() {},
        disconnect() {},
        getByteTimeDomainData(samples) { samples.fill(voiceSampleValue); },
        getFloatTimeDomainData(samples) { samples.fill(0.05); },
      };
    }
    createDynamicsCompressor() {
      return {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 0 },
        attack: { value: 0 },
        release: { value: 0 },
        connect(target) { return target; },
        disconnect() {},
      };
    }
    createMediaStreamSource() {
      const source = { connectedTo: null, disconnect() {} };
      source.connect = (target) => { source.connectedTo = target; return target; };
      this.sourceNodes = this.sourceNodes || [];
      this.sourceNodes.push(source);
      return source;
    }
    createMediaStreamDestination() {
      this.destinations = this.destinations || [];
      const track = new MediaTrack("audio", `processed-${this.destinations.length + 1}`);
      const destination = { stream: new MediaStreamMock([track]) };
      this.destinations.push(destination);
      return destination;
    }
    createGain() {
      const gain = {
        gain: {
          value: 1,
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
          setTargetAtTime() {},
        },
        connect(target) { this.connectedTo = target; return target; },
        disconnect() {},
      };
      this.gainNodes.push(gain);
      return gain;
    }
    createOscillator() {
      this.oscillators = this.oscillators || [];
      const oscillator = {
        type: "sine",
        frequency: { value: 0 },
        started: false,
        connect(target) { return target; },
        start() { this.started = true; },
        stop() {},
      };
      this.oscillators.push(oscillator);
      return oscillator;
    }
    get currentTime() { return 0; }
    resume() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
  }

  const context = {
    console: { error() {}, log() {}, warn() {}, info() {} },
    // Le client interroge /api/version et /api/files/config au chargement : pas de serveur ici, les erreurs sont déjà rattrapées.
    fetch: () => Promise.reject(new Error("fetch indisponible dans le test")),
    document,
    navigator: { mediaDevices },
    Notification: class {
      static permission = "granted";
      static async requestPermission() { return "granted"; }
      constructor(title, options) { notifications.push({ title, ...options }); }
    },
    window: {
      isSecureContext: true,
      location: {
        origin: "https://test.invalid",
        pathname: "/",
        search: "",
        hash: "",
      },
      history: {
        lastReplacement: null,
        replaceState(_state, _title, url) { this.lastReplacement = url; },
      },
      innerWidth: 1280,
      addEventListener(name, callback) { (this.listeners ||= {})[name] = callback; },
      AudioContext: AudioContextMock,
      prompt() { return nextPromptResult; },
      confirm() { return confirmResult; },
      open(url, name, features) {
        if (blockPopups) return null;
        const popup = { url, name, features, closed: false, focused: 0, focus() { this.focused += 1; } };
        openedWindows.push(popup);
        return popup;
      },
    },
    io: () => socket,
    elements,
    emitted,
    mediaCalls,
    getDisplayCalls: () => displayCalls,
    setNextMediaError: (error) => { nextMediaError = error; },
    RTCPeerConnection: PeerConnectionMock,
    RTCSessionDescription: class {},
    RTCIceCandidate: class {},
    MediaStream: MediaStreamMock,
    FileReader: FileReaderMock,
    localStorage: {
      getItem(key) { return savedValues.get(key) || null; },
      setItem(key, value) { savedValues.set(key, value); },
    },
    sessionStorage: (() => {
      const store = new Map();
      return {
        getItem(key) { return store.has(key) ? store.get(key) : null; },
        setItem(key, value) { store.set(key, String(value)); },
      };
    })(),
    Promise,
    Map,
    Set,
    Uint8Array,
    Math,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Error,
    URL,
    URLSearchParams,
    setInterval: (callback) => {
      voiceTick = callback;
      return 1;
    },
    clearInterval() {},
    setTimeout: (callback) => {
      const id = ++timeoutId;
      timeouts.set(id, callback);
      return id;
    },
    clearTimeout: (id) => { timeouts.delete(id); },
  };
  context.window.FileReader = FileReaderMock;
  context.window.URL = URL;
  vm.runInNewContext(fs.readFileSync("public/avatar-anim.js", "utf8"), context);
  vm.runInNewContext(fs.readFileSync("public/room-sounds.js", "utf8"), context);
  const avatarStoreSource = fs.readFileSync("public/avatar-store.js", "utf8");
  vm.runInNewContext(avatarStoreSource, context);
  const source = fs.readFileSync("public/client.js", "utf8");
  vm.runInNewContext(`${source}
    globalThis.testApi = {
      getLocalStream, createPeerConnection, addRemoteVideo, switchAudioDevice,
      switchCameraDevice, switchAudioOutputDevice, refreshInputDevices, startScreenShare,
      applyVoiceRelease, getVoiceReleaseTicks, snapVolumePercent, VOICE_TICK_MS: () => VOICE_TICK_MS,
      peerStateChannels, setRemoteSpeaking, stopScreenShare, handleSignal,
      importAvatar, isValidAvatarDataUrl, localStream: () => localStream,
      audioSenders, videoSenders, shareSenders, shareSources, remoteVideos,
      shareAudioSenders, remoteShareAudio, screenShareNotice: () => screenShareNotice,
      remoteShareFps, localShareFps, pendingShareFps, requestRemoteShareFps,
      returnShareFps: () => returnShareFps, returnShareQuality: () => returnShareQuality,
      applyShareFpsForViewer, sceneCameraTiles, localScenePreferences,
      applyPeerScenePreferences,
      remoteAvatarProfiles, localAvatarProfile, peers, setLocalSpeaking,
      avatarPresets: () => avatarPresets, activeAvatarPresetId: () => activeAvatarPresetId,
      selectAvatarPreset, createAvatarPreset, renameAvatarPreset, deleteAvatarPreset,
      normalizeAvatarPreset,
      AvatarStore: window.AvatarStore,
      saveAvatarPreferences, loadAvatarProfile, getRoomCodeFromHash,
      makeRoomLink, makeOverlayLink, clearRoomCodeFromAddress, saveName,
      loadName, NAME_STORAGE_KEY, remoteAudio, participantRows, createParticipantRow,
      loadLayoutPreferences, saveLayoutPreferences, applyLayoutPreferences,
      setPseudonymsVisible, layoutPreferences: () => layoutPreferences,
      toggleRail, updateInviteMode, remoteShareQualities,
      requestRemoteShareQuality, applyShareQualityForViewer, callLayout,
      getRoomDisplayName, setRoomDetailsOpen, computeAutoShareLayouts,
      moveSharePriority, getOrderedShareTiles, optimizeShareLayouts, sharePriorities,
      appendChatMessage, createChatMessageElement, isValidChatImageDataUrl,
      getVoiceThresholds, applyVoiceSensitivity, voiceSensitivity: () => voiceSensitivity,
      applyAudioVolume, teardownAudioBoost, VOLUME_MAX_PERCENT: () => VOLUME_MAX_PERCENT,
      boostedAudio: () => boostedAudio, audioBoostContext: () => audioBoostContext,
      setMediaStatus, localSpeaking: () => localSpeaking, mediaStatusTimer: () => mediaStatusTimer,
      devicePreferences: () => devicePreferences,
      MEDIA_STATUS_TRANSIENT_MS: () => MEDIA_STATUS_TRANSIENT_MS,
      JOIN_CODE_REVEAL_MS: () => JOIN_CODE_REVEAL_MS,
      renameParticipant, applyParticipantName,
      splitChatLinks, setChatTextContent, getDefaultAvatar, formatShareLabel,
      getParticipantBaseName, playPresenceSound, savePresenceSoundSettings,
      presenceSoundSettings: () => presenceSoundSettings,
      syncChatTargets, startWhisperTo, handleIncomingWhisper, sendChatMessage,
      renderChatHistory, clearChat, setPendingChatImage: (value) => { pendingChatImage = value; },
      openAvatarStripWindow, setRoomCodeForTest: (code) => { roomCode = code; },
      setAvatarStripVisible, setEcoMode, setEcoProfile, ecoSendLimits, applyEcoSendLimits,
      ecoEnforceReceive, ecoReset, ECO_TIER: () => ECO_TIER, ECO_FPS: () => ECO_FPS,
      handleShareTileWheel, handleShareTileDoubleClick,
      toggleShareTileMaximized, restoreShareTile, shareTileZoom, setRailWidth,
      layoutPreferences: () => layoutPreferences, shareLayouts, registerShareTile,
      loadPresenceSoundSettings, loadAvatarStripPreference, loadEcoModePreference,
      setShareTileHidden, setOwnShareVisible,
      setDeafened, toggleDeafen, isDeafened: () => deafened, renderStateBadges, setRemoteAudioState,
      remoteAudioStates, applyDeafenToMedia, toggleAudioMute, preDeafenMuted,
      loadNoiseGateSettings, updateNoiseGateFromControls, noiseGateState: () => noiseGate,
      setMicGateClosed, isMicGateClosed: () => micGateClosed, syncMicTracks,
      toggleShareFullscreen, createShareFullscreenButton, handlePeerStateMessage, remoteAudio,
      setEcoMode, requestRemoteShareQuality, remoteShareQualities,
      applyPerformancePreset, PERFORMANCE_PRESETS, performanceBitrateCap: () => performanceBitrateCap,
      performancePresetName: () => performancePresetName, reapplyPendingShareQualities,
      markPerformancePresetCustom, getShareTiles, ownShareVisible: () => ownShareVisible,
      setLocalIdentity: (id, name, code) => { localPeerId = id; peerName = name; roomCode = code; },
      rejoinRoom, handlePeerConnectionState, recoverPeer, rebuildPeerConnection,
      removePeer, getClientId, peerRecoveryAttempts, peersToReannounce,
      PEER_DISCONNECT_GRACE_MS: () => PEER_DISCONNECT_GRACE_MS,
      PEER_MAX_RECOVERY_ATTEMPTS: () => PEER_MAX_RECOVERY_ATTEMPTS,
      setJoinedRoom: (code) => { joinedRoomCode = code; },
      joinedRoomCode: () => joinedRoomCode,
      localPeerId: () => localPeerId,
      mediaStatusText: () => mediaStatusText.textContent
    };`, context);
  return Object.assign(context.testApi, {
    timeouts,
    dispatchSocket: (name, payload) => {
      const listener = socketListeners.get(name);
      if (listener) listener(payload);
    },
    runTimeout: (id) => {
      const callback = timeouts.get(id);
      if (callback) {
        timeouts.delete(id);
        callback();
      }
    },
    emitted,
    mediaCalls,
    openedWindows,
    setBlockPopups: (value) => { blockPopups = value; },
    setJoinResponse: (value) => { joinResponse = value; },
    setSocketConnected: (value) => { socket.connected = value; },
    windowListeners: () => context.window.listeners || {},
    getDisplayCalls: () => displayCalls,
    displayRequests,
    setDisplayAudioAvailable: (available) => { displayAudioAvailable = available; },
    setNextMediaError: (error) => { nextMediaError = error; },
    setNextPrompt: (value) => { nextPromptResult = value; },
    setConfirmResponse: (value) => { confirmResult = value; },
    setHash: (hash) => { context.window.location.hash = hash; },
    defaultDevices,
    notifications,
    setDevices: (devices) => { deviceList = devices; },
    documentListeners: () => documentListeners,
    triggerDeviceChange: () => (deviceChangeListener ? deviceChangeListener() : Promise.resolve()),
    setHidden: (hidden) => { document.hidden = hidden; },
    setSearch: (search) => { context.window.location.search = search; },
    setVoiceSample: (value) => { voiceSampleValue = value; },
    runVoiceTick: () => { if (voiceTick) voiceTick(); },
    history: context.window.history,
    savedValues,
    elements,
  });
}

function createOverlay(hash) {
  const elements = new Map();
  const document = {
    body: new Element("body"),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, new Element(id));
      return elements.get(id);
    },
    createElement(tag) {
      const element = new Element(tag);
      element.tagName = tag.toUpperCase();
      return element;
    },
  };
  const context = {
    document,
    window: { location: { hash } },
    URLSearchParams,
    Map,
    Set,
    String,
    Boolean,
    RegExp,
    // avatar-anim.js programme des minuteurs (rebond, ressort) : des faux suffisent, rien ne doit tourner réellement.
    setTimeout: () => 0,
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    io: () => ({ on() {}, emit() {} }),
  };
  vm.runInNewContext(fs.readFileSync("public/avatar-anim.js", "utf8"), context);
  const source = fs.readFileSync("public/overlay.js", "utf8");
  vm.runInNewContext(`${source}
    globalThis.overlayTestApi = { updatePeer, peers, peerFilter, isValidPeerFilter, isValidRoomCode };`,
  context);
  return Object.assign(context.overlayTestApi, {
    elements,
    documentBodyHasWindowMode: () => document.body.classList.contains("overlay-window-mode"),
  });
}

async function run() {
  const app = createClient();
  const markup = fs.readFileSync("public/index.html", "utf8");
  const clientSource = fs.readFileSync("public/client.js", "utf8");
  const avatarStoreSource = fs.readFileSync("public/avatar-store.js", "utf8");
  const serverSource = fs.readFileSync("server.js", "utf8");
  const styles = fs.readFileSync("public/style.css", "utf8");
  assert(markup.indexOf("call-rail") < markup.indexOf("class=\"call-main\""));
  assert(markup.indexOf("room-section") < markup.indexOf("participants-section"));
  assert(markup.indexOf("participants-section") < markup.indexOf("chat-section"));
  // Les identifiants complets évitent de confondre « settings-section » avec « room-settings-section ».
  assert(markup.indexOf('id="chat-section"') < markup.indexOf('id="settings-section"'));
  assert.equal((markup.match(/data-rail-section=/g) || []).length, 7,
    "room, room-settings, participants, call-options, chat, reactive and settings should all be collapsible");
  assert(markup.indexOf("id=\"share-stage\"") < markup.indexOf("id=\"video-grid\""));
  assert(markup.indexOf("id=\"video-grid\"") < markup.indexOf("id=\"avatar-strip\""));
  assert(markup.indexOf("id=\"video-grid\"") < markup.indexOf("id=\"local-tile\""));
  assert.match(styles, /\.screen-share-panel\s*\{[^}]*grid-row:\s*1/s);
  assert.match(styles, /\.avatar-panel\s*\{[^}]*grid-row:\s*2/s);
  assert.doesNotMatch(markup, /class="call-topbar"/);
  assert.match(markup, /class="rail-section rail-room"[\s\S]*?id="room-emoji"[\s\S]*?id="room-label"[\s\S]*?id="copy-link-btn" class="room-link-icon"[\s\S]*?id="room-details"[^>]*class="room-details hidden"[\s\S]*?id="copy-code-btn"[\s\S]*?id="copy-overlay-link-btn"[\s\S]*?id="leave-btn"[\s\S]*?<\/details>/);
  // V34.9 : le pseudo se change dans « Participants », plus dans « Salle ».
  assert.match(markup, /id="participants-section"[\s\S]*?id="call-name-input"[^>]*maxlength="20"[\s\S]*?id="call-name-save-btn"[\s\S]*?id="participants-list"/);
  assert.doesNotMatch(markup, /id="room-details"[\s\S]*?id="call-name-input"[\s\S]*?id="copy-code-btn"/);
  assert.match(styles, /\.room-rename-row\s*\{/);
  assert.match(serverSource, /socket\.on\("rename-peer"/);
  assert.match(serverSource, /socket\.to\(currentRoom\)\.emit\("peer-renamed"/);
  assert.match(clientSource, /data\.type === "peer-renamed"/);
  assert.match(styles, /\.leave-quiet\s*\{/);
  assert.match(markup, /id="leave-btn"[^>]*class="leave-quiet"[^>]*aria-label="Quitter l'appel"/);
  assert.doesNotMatch(markup, /<h2>Partages d'écran<\/h2>|<h2>Participants et avatars<\/h2>/);
  assert.match(styles, /#call-screen\s*\{[^}]*padding:\s*0/s);
  assert.match(styles, /\.call-layout\s*\{[^}]*gap:\s*0/s);
  assert.match(styles, /\.call-rail\s*\{[^}]*border-right:\s*1px solid/s);
  assert.match(styles, /\.call-rail\s*\{[^}]*overflow-x:\s*hidden/s);
  assert.match(styles, /\.screen-share-panel\s*\{[^}]*border:\s*0/s);
  assert.match(styles, /\.avatar-panel\s*\{[^}]*border-top:\s*1px solid/s);
  assert.match(styles, /\.room-summary\s*\{/);
  assert.match(styles, /\.room-link-icon\s*\{/);
  assert.match(styles, /\.room-details\s*\{/);
  assert.doesNotMatch(markup, /class="call-header"/);
  assert.doesNotMatch(markup, /participants-resizer|settings-resizer|participants-dock-btn|settings-dock-btn|room-menu/);
  assert.match(markup, /id="rail-toggle-btn"/);
  assert.match(markup, /id="invite-notice"/);
  assert.match(markup, /<input type="password" id="join-code-input"[^>]*autocomplete="off"/);
  assert.match(markup, /id="join-code-toggle"[^>]*aria-pressed="false"/);
  assert.match(styles, /\.code-reveal\s*\{/);
  assert.match(markup, /id="media-status"[^>]*class="call-toast"/);
  assert.match(markup, /id="media-status-text"/);
  assert.match(markup, /id="media-status-close"[^>]*aria-label="Fermer le message"/);
  assert.match(styles, /\.invite-mode #create-btn/);
  assert.match(markup, /<option value="140">140p/);
  assert.match(markup, /<option value="6">6 FPS/);
  assert.match(markup, /id="mic-btn"[^>]*aria-label="Couper le micro"[^>]*>[\s\S]*?<svg/);
  assert.match(markup, /id="cam-btn"[^>]*aria-label="Activer la caméra"[^>]*>[\s\S]*?<svg/);
  assert.match(markup, /id="screen-btn"[^>]*aria-label="Partager un écran ou une fenêtre"[^>]*>[\s\S]*?<svg/);
  assert.match(markup, /id="voice-sensitivity"[^>]*type="range"[^>]*min="0"[^>]*max="100"[^>]*value="50"/);
  assert.match(markup, /id="voice-sensitivity-value"/);
  assert.match(markup, /id="voice-meter"[^>]*role="meter"/);
  assert.doesNotMatch(markup, /privacy-mode|Masquer les noms/);
  assert.match(markup, /id="show-pseudonyms"[^>]*checked/);
  assert.match(markup, /<details id="local-avatar-settings" class="settings-panel call-avatar-settings"[^>]*>[\s\S]*?id="call-avatar-idle-input"[^>]*accept="image\/png,image\/jpeg,image\/gif,image\/webp"[\s\S]*?id="call-avatar-talking-input"[^>]*accept="image\/png,image\/jpeg,image\/gif,image\/webp"[\s\S]*?id="call-avatar-idle-preview"[\s\S]*?id="call-avatar-talking-preview"[\s\S]*?id="call-avatar-status"[\s\S]*?<\/details>/);
  assert.match(markup, /avatar-preset-select[\s\S]*?avatar-preset-new[\s\S]*?avatar-preset-rename[\s\S]*?avatar-preset-delete/);
  assert.match(markup, /avatar-preset-hint[^>]*>[^<]*1000 × 1000/);
  assert.doesNotMatch(markup, /sans limite de taille de fichier/, "verbose avatar help text should be gone");
  assert.match(markup, /<script src="avatar-store\.js"><\/script>\s*<script src="profile-sync\.js"><\/script>\s*<script src="client\.js"><\/script>/);
  assert.match(avatarStoreSource, /MAX_SIDE = 2000/);
  assert.match(avatarStoreSource, /MAX_PROXY_DATA_URL = 3_500_000/);
  assert.match(avatarStoreSource, /file\.stream\(\)\.pipeTo\(writable\)/);
  assert.match(avatarStoreSource, /navigator\.storage\.getDirectory/);
  assert.match(avatarStoreSource, /indexedDB\.open/);
  assert.match(clientSource, /MAX_AVATAR_DATA_URL = 3_500_000/);
  assert.doesNotMatch(clientSource, /MAX_AVATAR_FILE_BYTES/);
  assert.match(styles, /\.avatar-presets\s*\{/);
  const settingsMarkup = markup.slice(
    markup.indexOf('id="settings-section"'),
    markup.indexOf("</aside>")
  );
  assert.doesNotMatch(settingsMarkup, /call-avatar-idle-input/,
    "avatar settings should no longer live in the call settings section");
  assert(markup.indexOf('id="local-avatar-settings"') > markup.indexOf("</aside>"),
    "avatar settings should be mounted from outside the rail");
  assert.match(clientSource, /if \(LEGACY_AVATAR_SETTINGS_UI && localAvatarSettings\) details\.append\(localAvatarSettings\)/);
  assert.match(styles, /\.participant-overlay-menu/);
  assert.match(styles, /\.participant-details/);
  assert.match(styles, /\.participant-volume-row/);
  assert.match(styles, /\.share-quality-control/);
  assert.match(styles, /\.share-fps-control/);
  assert.match(styles, /\.share-settings\s*\{[^}]*top:\s*32px/s);
  assert.match(markup, /id="optimize-shares-btn"/);
  assert.match(styles, /\.share-optimize-btn\s*\{/);
  assert.doesNotMatch(styles, /\.share-priority-controls\s*\{/, "les contrôles de priorité P1/P2 ont été retirés (le nom les remplace)");
  assert.match(styles, /\.ctrl-btn svg/);
  assert.match(styles, /\.avatar-strip \.video-label\s*\{[^}]*display:\s*block/s);
  assert.match(styles, /\.avatar-strip \.video-label\s*\{[^}]*bottom:\s*0/s);
  assert.match(styles, /\.avatar-strip\s*\{[^}]*justify-content:\s*safe center/s);
  assert.match(styles, /\.avatar-strip \.avatar-tile\s*\{[^}]*flex:\s*1 1 150px/s);
  assert.match(styles, /\.avatar-strip \.video-controls\s*\{[^}]*opacity:\s*0/s);
  assert.match(styles, /\.avatar-strip \.avatar-tile:hover \.video-controls,[\s\S]*?opacity:\s*1/s);
  assert.match(styles, /\.participant-camera-btn\s*\{/);
  assert.match(styles, /\.participant-scene-controls\s*\{/);
  assert.match(styles, /\.scene-hidden\s*\{[^}]*display:\s*none/s);
  const settingsAccordions = markup.match(/<details[^>]*data-settings-section[^>]*>/g) || [];
  assert.equal(settingsAccordions.length, 13, "settings should expose thirteen collapsible sub-panels (affichage, PiP, raccourcis et OBS, sons, chat, périphériques, caméra, filtres du micro, qualité de mon partage, mon retour, qualité reçue, mode scène et fond vert, profil ; limiteurs retirés)");
  assert.equal(settingsAccordions.some((tag) => /data-settings-section="limiters"/.test(tag)), false, "les limiteurs ont été supprimés");
  assert.equal(settingsAccordions.some((tag) => /\bopen\b/.test(tag)), false,
    "settings sub-panels should start closed");
  assert.equal((markup.match(/class="settings-chevron"/g) || []).length, 13);
  assert.match(clientSource, /webrtc-call-settings-sections-v1/);
  assert.doesNotMatch(markup, /screen-share-audio|Audio du partage d'écran activé par défaut/,
    "share audio should not have a separate settings checkbox");
  assert.doesNotMatch(markup, /screen-audio-option/);
  assert.match(clientSource, /getDisplayMedia\(attempt\)/);
  assert.match(clientSource, /audio:\s*true/);
  assert.match(clientSource, /audio:\s*false/, "les essais sans audio couvrent Firefox et les navigateurs restrictifs");
  assert.match(styles, /\.share-audio-controls/);
  assert.match(styles, /\.share-audio-controls\s*\{[^}]*flex-direction:\s*column/s);
  assert.match(styles, /\.share-audio-controls input\[type="range"\]\s*\{[^}]*writing-mode:\s*vertical-lr/s);
  assert.match(styles, /\.share-tile\.selected \.share-audio-controls/);
  assert.match(styles, /\.pseudos-hidden \.video-label, \.pseudos-hidden \.share-label/); // V36.10 : tous les noms masqués
  assert.doesNotMatch(styles, /\.pseudos-hidden[^}]*participant-name/);
  assert.match(styles, /#call-screen\s*\{[^}]*height:\s*100vh/s);
  assert.match(styles, /grid-template-areas:\s*"rail main"/);
  assert.match(styles, /\.rail-collapsed \.rail-section/);
  assert.match(styles, /\.rail-section\s*\{/);
  assert.match(styles, /\.rail-section > summary\s*\{/);
  assert.match(markup, /id="chat-section"[\s\S]*?id="chat-log"[\s\S]*?id="chat-input"[^>]*maxlength="500"[\s\S]*?id="chat-send-btn"/);
  assert.match(markup, /id="chat-image-btn"[\s\S]*?id="chat-image-input"[^>]*type="file"/);
  assert.match(styles, /\.chat-log\s*\{/);
  assert.match(styles, /\.chat-message\.own/);
  assert.match(styles, /\.chat-image\s*\{/);
  assert.match(styles, /\.chat-lightbox\s*\{/);
  assert.match(clientSource, /function sendChatMessage/);
  assert.match(clientSource, /function prepareChatImageFile/);
  assert.match(clientSource, /socket\.on\("chat-message"/);
  assert.match(clientSource, /renderChatHistory\(response\.messages \|\| \[\]\)/);
  assert.match(serverSource, /socket\.on\("chat-message"/);
  assert.match(serverSource, /room\.messages/);
  assert.match(serverSource, /MAX_CHAT_MESSAGE_LENGTH/);
  assert.match(serverSource, /maxHttpBufferSize:\s*16 \* 1024 \* 1024/);
  assert.match(serverSource, /MAX_ROOM_IMAGE_BYTES/);
  assert.match(styles, /\.share-stage\s*\{[^}]*position:\s*relative/s);
  assert.match(styles, /\.share-tile,\s*\.local-share-tile\s*\{[^}]*position:\s*absolute/s);
  assert.match(styles, /\.share-resize-handle\s*\{[^}]*cursor:\s*nwse-resize/s);
  assert.doesNotMatch(styles, /\.share-drag-handle\s*\{/);
  assert.match(clientSource, /function bindShareTilePointerControls/);
  assert.match(clientSource, /const shareLayouts = new Map\(\)/);
  assert.deepEqual(
    JSON.parse(JSON.stringify(app.computeAutoShareLayouts([{}], { width: 1000 }))),
    [{ x: 0, y: 0, w: 1, h: 1, manual: false }],
    "a single share should fill the whole stage without a window frame"
  );
  assert.match(styles, /@media\s*\(max-width:\s*650px\)/);

  app.setHash("#room=abc123");
  assert.equal(app.getRoomCodeFromHash(), "abc123", "shared URL fragment should prefill a valid code");
  assert.equal(app.updateInviteMode(), true, "a shared link should enter invite mode");
  assert.equal(app.elements.get("home-screen").classList.contains("invite-mode"), true);
  assert.equal(app.elements.get("join-code-input").value, "abc123");
  assert.equal(app.elements.get("invite-notice").classList.contains("hidden"), false);
  assert.equal(app.elements.get("join-btn").textContent, "Rejoindre l'appel");
  assert.equal(app.elements.get("join-code-input").type, "password",
    "the invitation code should stay masked on the home screen");
  const joinCodeToggle = app.elements.get("join-code-toggle");
  const timersBeforeReveal = app.timeouts.size;
  joinCodeToggle.listeners.click[0]();
  assert.equal(app.elements.get("join-code-input").type, "text",
    "the eye button should reveal the code");
  assert.equal(joinCodeToggle.getAttribute("aria-pressed"), "true");
  assert.equal(app.timeouts.size, timersBeforeReveal + 1,
    "revealing the code should schedule an automatic mask");
  assert.equal(app.JOIN_CODE_REVEAL_MS(), 3000);
  app.runTimeout([...app.timeouts.keys()].pop());
  assert.equal(app.elements.get("join-code-input").type, "password",
    "the code should mask itself after three seconds");
  assert.equal(joinCodeToggle.getAttribute("aria-pressed"), "false");
  joinCodeToggle.listeners.click[0]();
  joinCodeToggle.listeners.click[0]();
  assert.equal(app.elements.get("join-code-input").type, "password",
    "a second click should mask the code immediately");
  app.setHash("#room=hash999");
  app.setSearch("?room=query9");
  assert.equal(app.getRoomCodeFromHash(), "query9",
    "the query parameter should take priority over the fragment");
  app.updateInviteMode();
  assert.equal(app.elements.get("join-code-input").value, "query9");
  assert.equal(app.elements.get("join-code-input").type, "password",
    "a query invitation should also prefill a masked field");
  app.setHash("");
  app.setSearch("");
  app.updateInviteMode();
  assert.equal(app.elements.get("home-screen").classList.contains("invite-mode"), false,
    "leaving an invite link should restore the create-call option");
  assert.equal(app.elements.get("invite-notice").classList.contains("hidden"), true);
  app.setHash("#room=%3Cscript%3E");
  assert.equal(app.getRoomCodeFromHash(), "", "invalid room fragments should be rejected");
  const roomIdentity = app.getRoomDisplayName("abc123");
  assert.equal(typeof roomIdentity.emoji, "string");
  assert(roomIdentity.emoji.length > 0);
  assert.equal(typeof roomIdentity.name, "string");
  assert(roomIdentity.name.length > 0);
  assert.doesNotMatch(roomIdentity.name, /abc123/, "the room code should stay hidden in the compact room name");
  assert.deepEqual(app.getRoomDisplayName("abc123"), roomIdentity, "the friendly room name should be stable");
  app.setRoomDetailsOpen(true);
  assert.equal(app.elements.get("room-details").classList.contains("hidden"), false);
  assert.equal(app.elements.get("room-toggle-btn").getAttribute("aria-expanded"), "true");
  app.setRoomDetailsOpen(false);
  assert.equal(app.elements.get("room-details").classList.contains("hidden"), true);
  assert.equal(app.elements.get("room-toggle-btn").getAttribute("aria-expanded"), "false");
  assert.equal(app.makeRoomLink("abc123"), "https://test.invalid/#room=abc123");
  assert.equal(app.makeOverlayLink("abc123"), "http://localhost:3000/overlay.html#room=abc123");
  assert.equal(
    app.makeOverlayLink("abc123", "", "window"),
    "https://test.invalid/overlay.html#room=abc123&view=window",
    "K2 window link carries view=window"
  );
  assert.equal(
    app.makeOverlayLink("abc123", "", "nope"),
    "http://localhost:3000/overlay.html#room=abc123",
    "only the known window view is added to the link"
  );
  assert.equal(
    app.makeOverlayLink("abc123", "peer_test-123"),
    "http://localhost:3000/overlay.html#room=abc123&peer=peer_test-123"
  );
  const filteredOverlay = createOverlay("#room=abc123&peer=peer_test-123");
  assert.equal(filteredOverlay.isValidPeerFilter, true);
  assert.equal(filteredOverlay.updatePeer({
    id: "other_peer",
    name: "Other",
    avatar: {},
    speaking: false,
  }), false, "individual OBS overlay should ignore other participants");
  assert.equal(filteredOverlay.peers.size, 0);
  assert.equal(filteredOverlay.updatePeer({
    id: "peer_test-123",
    name: "Selected",
    avatar: {},
    speaking: true,
  }), true);
  assert.equal(filteredOverlay.peers.size, 1);
  const groupOverlay = createOverlay("#room=abc123");
  groupOverlay.updatePeer({ id: "first", name: "First", avatar: {}, speaking: false });
  groupOverlay.updatePeer({ id: "second", name: "Second", avatar: {}, speaking: true });
  assert.equal(groupOverlay.peers.size, 2, "group OBS overlay should display all participants");
  // K2 : la même page, en mode fenêtre, reste distincte de la source OBS transparente.
  assert.equal(groupOverlay.documentBodyHasWindowMode(), false, "OBS overlay must stay transparent");
  const stripWindow = createOverlay("#room=abc123&view=window");
  assert.equal(stripWindow.documentBodyHasWindowMode(), true, "view=window selects the detached strip look");
  stripWindow.updatePeer({ id: "talker", name: "Talker", avatar: {}, speaking: true });
  stripWindow.updatePeer({ id: "quiet", name: "Quiet", avatar: {}, speaking: false });
  assert.equal(stripWindow.peers.get("talker").classList.contains("is-speaking"), true);
  assert.equal(stripWindow.peers.get("quiet").classList.contains("is-speaking"), false);
  stripWindow.updatePeer({ id: "talker", name: "Talker", avatar: {}, speaking: false });
  assert.equal(stripWindow.peers.get("talker").classList.contains("is-speaking"), false,
    "the speaking outline must clear when the participant stops talking");
  const invalidWindowView = createOverlay("#room=abc123&view=<script>");
  assert.equal(invalidWindowView.documentBodyHasWindowMode(), false, "unknown view values are ignored");
  const invalidOverlay = createOverlay("#room=abc123&peer=%3Cscript%3E");
  assert.equal(invalidOverlay.isValidPeerFilter, false, "invalid participant filters should not fall back to group view");
  app.setHash("#room=abc123");
  app.clearRoomCodeFromAddress();
  assert.equal(app.history.lastReplacement, "/", "successful join should strip the code fragment");
  app.elements.get("name-input").value = "Nobu";
  app.saveName();
  app.elements.get("name-input").value = "";
  app.loadName();
  assert.equal(app.elements.get("name-input").value, "Nobu", "pseudo should persist locally");
  assert.equal(app.savedValues.has(app.NAME_STORAGE_KEY), true);
  assert.equal(app.layoutPreferences().railWidth, 240, "default rail width should be applied");
  assert.equal(app.callLayout.style.values["--rail-width"], "240px");
  app.toggleRail();
  assert.equal(app.layoutPreferences().railCollapsed, true);
  assert.equal(app.callLayout.classList.contains("rail-collapsed"), true);
  assert.equal(app.callLayout.style.values["--rail-width"], "44px");
  assert.equal(JSON.parse(app.savedValues.get("webrtc-call-layout-v1")).railCollapsed, true);
  app.toggleRail();
  assert.equal(app.callLayout.classList.contains("rail-collapsed"), false);
  assert.equal(app.callLayout.style.values["--rail-width"], "240px");
  const visibleNameRow = app.createParticipantRow("visible-peer", "Alice");
  app.setPseudonymsVisible(false);
  assert.equal(app.elements.get("call-screen").classList.contains("pseudos-hidden"), true);
  assert.equal(app.elements.get("show-pseudonyms").checked, false);
  assert.equal(app.savedValues.get("webrtc-call-show-pseudonyms-v1"), "false");
  assert.equal(
    visibleNameRow.querySelector(".participant-name").textContent,
    "Alice",
    "hiding video-area pseudonyms must leave participant sidebar names intact"
  );
  app.setPseudonymsVisible(true);
  assert.equal(app.elements.get("call-screen").classList.contains("pseudos-hidden"), false);

  const boostRow = app.createParticipantRow("boost-peer", "Bob", {
    volume: 1,
    muted: false,
    srcObject: { id: "boost-stream" },
    play: () => Promise.resolve(),
  });
  const boostRowChildren = boostRow.children.flatMap((child) => child.children || []);
  const boostVolumeRow = boostRowChildren.find((child) =>
    child.classList && child.classList.contains("participant-volume-row"));
  const boostSlider = boostVolumeRow.children[0];
  const boostNumber = boostVolumeRow.children[1];
  assert.equal(boostSlider.max, "200", "participant volume slider should reach 200%");
  assert.equal(boostNumber.max, "300", "participant volume input should reach 300% (manual entry)");
  boostSlider.value = "150";
  boostSlider.listeners.input[0]();
  assert.equal(boostNumber.value, "150", "typing 150 should apply to the number input");
  assert.equal(app.boostedAudio().has("peer:boost-peer"), true, "150% should engage the Web Audio boost");
  assert.equal(app.audioBoostContext().gainNodes[0].gain.value, 1.5, "the boost gain should match the percentage");
  // Le bouton muet est dans le conteneur « participant-actions » de la ligne.
  const boostMute = boostRowChildren.find((child) => child.className === "participant-mute");
  boostMute.listeners.click[0]();
  assert.equal(app.audioBoostContext().gainNodes[0].gain.value, 0, "muting a boosted peer should silence its gain");
  assert.equal(app.boostedAudio().get("peer:boost-peer").audio.muted, true);
  boostMute.listeners.click[0]();
  assert.equal(app.audioBoostContext().gainNodes[0].gain.value, 1.5, "unmuting should restore the boosted gain");
  boostSlider.value = "80";
  boostSlider.listeners.input[0]();
  assert.equal(app.boostedAudio().has("peer:boost-peer"), false, "back under 100% should tear down the boost");
  assert.equal(boostVolumeRow.children[2].textContent, "%");
  boostNumber.value = "250";
  boostNumber.listeners.input[0]();
  // Sous 100 % le boost est démonté ; 250 % en recrée un : on lit donc le dernier nœud de gain, pas le premier.
  const boostGains = app.audioBoostContext().gainNodes;
  assert.equal(boostGains[boostGains.length - 1].gain.value, 2.5, "typing 250 should boost beyond the slider");
  assert.equal(boostSlider.value, "200", "the slider stays physically capped at 200%");
  boostNumber.value = "999";
  boostNumber.listeners.input[0]();
  assert.equal(boostNumber.value, "300", "values above 300 should clamp to the maximum");

  app.setLocalIdentity("local-peer", "Nobu", "abc123");
  assert.equal(await app.getLocalStream(), true, "microphone-only startup should succeed");
  assert.equal(app.mediaCalls.length, 1, "camera must not be requested during startup");
  assert.equal(app.localStream().getVideoTracks().length, 0);
  await Promise.resolve();
  await Promise.resolve();
  app.setVoiceSample(210);
  app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), true,
    `a single voice tick above the threshold should light the speaking border immediately (localSpeaking=${app.localSpeaking()})`);
  app.setVoiceSample(128);
  assert.equal(app.VOICE_TICK_MS(), 40, "the voice level should be measured every 40 ms");
  assert.equal(app.getVoiceReleaseTicks(), 9, "the default 360 ms release is nine 40 ms ticks");
  for (let tick = 0; tick < 8; tick += 1) app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), true,
    "speaking should stay on for a short release");
  app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), false,
    "speaking should release after the configured delay");
  app.applyVoiceRelease(100);
  assert.equal(app.getVoiceReleaseTicks(), 3, "a 100 ms release should need three quiet ticks");
  assert.equal(app.savedValues.get("webrtc-call-voice-release-v1"), "100");
  assert.equal(app.elements.get("voice-release-value").textContent, "100 ms");
  app.setVoiceSample(210);
  app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), true);
  app.setVoiceSample(128);
  app.runVoiceTick();
  app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), true);
  app.runVoiceTick();
  assert.equal(app.elements.get("local-tile").classList.contains("speaking"), false,
    "a shorter release setting should switch the outline off sooner");
  app.applyVoiceRelease(5000);
  assert.equal(app.getVoiceReleaseTicks(), 25, "the release delay should be capped at one second");
  app.applyVoiceRelease(360);
  assert.equal(createClient({ storage: new Map([["webrtc-call-voice-release-v1", "600"]]) })
    .getVoiceReleaseTicks(), 15, "a saved release delay should be restored");
  assert.match(clientSource, /aboveThreshold >= 1/, "voice attack should use a single tick");
  assert.equal(app.localStream().getAudioTracks().length, 1);
  const localAvatar = app.elements.get("local-avatar");
  const localFallback = app.elements.get("local-avatar-fallback");
  assert.equal(app.voiceSensitivity(), 50, "voice sensitivity should default to 50");
  const leastSensitive = app.getVoiceThresholds(0);
  const mostSensitive = app.getVoiceThresholds(100);
  assert.ok(Math.abs(leastSensitive.high - 0.08) < 1e-9, "low sensitivity should raise the speaking threshold");
  assert.ok(Math.abs(mostSensitive.high - 0.015) < 1e-9, "high sensitivity should lower the speaking threshold");
  assert.ok(leastSensitive.low < leastSensitive.high, "the release threshold should be lower than the attack threshold");
  const middleThresholds = app.getVoiceThresholds(50);
  const hysteresisSample = (middleThresholds.high + middleThresholds.low) / 2;
  assert.ok(hysteresisSample < middleThresholds.high && hysteresisSample > middleThresholds.low,
    "levels inside the hysteresis band must not flip the speaking state");
  app.applyVoiceSensitivity(75);
  assert.equal(app.voiceSensitivity(), 75);
  assert.equal(app.elements.get("voice-sensitivity-value").textContent, "75");
  assert.equal(app.savedValues.get("webrtc-call-voice-sensitivity-v1"), "75");
  app.applyVoiceSensitivity(50);
  const chatImageUrl = "data:image/png;base64,iVBORw0KGgo=";
  assert.equal(app.isValidChatImageDataUrl(chatImageUrl), true);
  assert.equal(app.isValidChatImageDataUrl("data:image/svg+xml;base64,PHN2Zz4="), false,
    "chat images should reject non-raster data URLs");
  assert.equal(app.isValidChatImageDataUrl("data:image/png;base64,<script>"), false,
    "chat images should reject invalid base64");
  app.appendChatMessage({
    from: "peer",
    name: "Alice",
    text: "<img src=x onerror=alert(1)>",
    image: chatImageUrl,
    timestamp: Date.now(),
  }, { silent: true });
  const imageMessage = [...app.elements.get("chat-log").children].pop();
  const chatImage = imageMessage.children.find((child) => child.classList.contains("chat-image"));
  const chatText = imageMessage.children.find((child) => child.classList.contains("chat-text"));
  assert.equal(chatImage.src, chatImageUrl, "chat images should render from their data URL");
  assert.equal(chatText.textContent, "<img src=x onerror=alert(1)>",
    "chat text must stay escaped instead of injecting HTML");
  assert.equal(app.localAvatarProfile.bounce, true, "bounce should default on (session 30 : l'avatar réagit quand on parle)");
  assert.equal(app.localAvatarProfile.dimIdle, true, "idle dim should default on");
  assert.equal(localAvatar.classList.contains("avatar-idle-dim"), true);
  app.setLocalSpeaking(true);
  assert.equal(localAvatar.classList.contains("avatar-bounce"), true, "le rebond s'applique par défaut quand on parle");
  assert.equal(localAvatar.classList.contains("avatar-idle-dim"), false);
  assert.equal(
    app.emitted.some(({ name }) => name === "overlay-state-update"),
    true,
    "voice state should be published to the read-only overlay channel"
  );
  app.setLocalSpeaking(false);
  assert.equal(localAvatar.classList.contains("avatar-bounce"), false);
  assert.equal(localAvatar.classList.contains("avatar-idle-dim"), true);
  app.elements.get("avatar-bounce").checked = true;
  app.saveAvatarPreferences();
  app.setLocalSpeaking(true);
  assert.equal(localAvatar.classList.contains("avatar-bounce"), true, "bounce should apply when enabled");
  app.setLocalSpeaking(false);
  app.elements.get("avatar-bounce").checked = false;
  app.elements.get("avatar-dim-idle").checked = false;
  app.saveAvatarPreferences();
  app.setLocalSpeaking(true);
  assert.equal(localAvatar.classList.contains("avatar-bounce"), false);
  assert.equal(localFallback.classList.contains("avatar-bounce"), false);
  app.setLocalSpeaking(false);
  assert.equal(localAvatar.classList.contains("avatar-idle-dim"), false);
  app.addRemoteVideo("peer", "Alice");
  const localRow = app.elements.get("participants-list").children[0];
  assert.equal(localRow.querySelector(".participant-camera-btn"), null,
    "camera toggle moved out of the participant profile (session 13)");
  assert(app.elements.get("cam-btn"), "camera toggle lives in the call controls");
  assert(app.elements.get("rail-cam-btn"), "the settings rail proxies the camera toggle");
  assert.match(clientSource, /camBtn\.classList\.toggle\("hidden", !cameraFeatureEnabled\)/);
  const localNameRow = app.participantRows.get("local-peer");
  const callNameInput = app.elements.get("call-name-input");
  const callNameSave = app.elements.get("call-name-save-btn");
  const renameEmitsBefore = app.emitted.filter(({ name }) => name === "rename-peer").length;
  callNameInput.value = "   ";
  callNameSave.listeners.click[0]();
  assert.match(app.elements.get("call-name-status").textContent, /ne peut pas être vide/);
  assert.equal(app.emitted.filter(({ name }) => name === "rename-peer").length,
    renameEmitsBefore, "an empty pseudo should not be sent to the room");
  callNameInput.value = "  A very long participant name  ";
  callNameSave.listeners.click[0]();
  assert.equal(
    app.emitted.filter(({ name }) => name === "rename-peer").pop().payload.name,
    "A very long particip",
    "the live pseudo should be trimmed and capped to 20 characters"
  );
  assert.equal(localNameRow.querySelector(".participant-name").textContent,
    "A very long particip");
  assert.equal(app.elements.get("local-label").textContent, "A very long particip");
  assert.equal(app.savedValues.get(app.NAME_STORAGE_KEY), "A very long particip",
    "the renamed pseudo should persist for the next session");
  app.dispatchSocket("peer-renamed", { id: "peer", name: "Alice renamed" });
  assert.equal(app.participantRows.get("peer").querySelector(".participant-name").textContent,
    "Alice renamed", "a room rename should update the participant sidebar");
  assert.equal(
    app.remoteVideos.get("peer").get("primary").closest(".video-tile")
      .querySelector(".video-label").textContent,
    "Alice renamed",
    "a room rename should update the avatar/video label"
  );
  const peerParticipantRow = app.participantRows.get("peer");
  const participantDetails = peerParticipantRow.children.find((child) =>
    child.classList.contains("participant-details")
  );
  const participantMenu = participantDetails.children.find((child) =>
    child.classList.contains("participant-overlay-menu")
  );
  const participantNameButton = peerParticipantRow.children.find((child) =>
    child.classList.contains("participant-name-button")
  );
  participantNameButton.listeners.click[0]();
  assert.equal(participantDetails.classList.contains("hidden"), false, "clicking a participant name should open its detail panel");
  assert.equal(peerParticipantRow.classList.contains("open"), true);
  participantNameButton.listeners.click[0]();
  assert.equal(participantDetails.classList.contains("hidden"), true);
  assert.equal(participantMenu.children[0].textContent, "Copier lien OBS individuel");
  assert.equal(participantMenu.children.length, 2, "the group link must not be repeated under each participant");
  assert.equal(participantMenu.children[1].classList.contains("participant-kick-btn"), true);
  assert.equal(participantMenu.children[1].classList.contains("hidden"), true,
    "the kick button is only shown to the room creator (session 18)");
  app.createPeerConnection("peer");
  app.saveAvatarPreferences();
  assert.equal(app.emitted.some(({ payload }) =>
    payload.data && payload.data.type === "avatar-profile" &&
    payload.data.bounce === false && payload.data.dimIdle === false
  ), true, "effect preferences should be shared to peers");
  const oldMic = app.localStream().getAudioTracks()[0];
  app.elements.get("audio-device-select").value = "mic-b";
  await app.switchAudioDevice();
  assert.equal(app.audioSenders.get("peer").track.id, "mic-b");
  assert.equal(oldMic.stopped, true, "replaced microphone track should be stopped");
  assert.equal(
    JSON.parse(app.savedValues.get("webrtc-call-devices-v1")).audio,
    "mic-b",
    "a successful microphone change should be persisted"
  );
  const reloaded = createClient({ storage: app.savedValues });
  assert.equal(await reloaded.getLocalStream(), true, "a reloaded client should start with saved devices");
  assert.equal(reloaded.mediaCalls[0].audio.deviceId.exact, "mic-b",
    "the saved microphone should be requested on the next session");
  const missingStorage = new Map(app.savedValues);
  missingStorage.set("webrtc-call-devices-v1", JSON.stringify({
    audio: "missing-mic",
    speaker: "missing-speaker",
    camera: "missing-camera"
  }));
  const fallbackClient = createClient({ storage: missingStorage });
  assert.equal(await fallbackClient.getLocalStream(), true,
    "a missing saved device should not break startup");
  assert.equal(fallbackClient.mediaCalls[0].audio.deviceId.exact, "missing-mic",
    "the saved microphone is tried first");
  assert.equal(fallbackClient.mediaCalls.at(-1).audio.deviceId, undefined,
    "a missing saved microphone should fall back to the browser default");
  app.elements.get("audio-device-select").value = "mic-a";
  app.setNextMediaError(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
  await app.switchAudioDevice();
  assert.equal(app.audioSenders.get("peer").track.id, "mic-b");
  assert.equal(app.localStream().getAudioTracks()[0].id, "mic-b");
  assert.equal(app.elements.get("audio-device-select").value, "mic-b");
  assert.equal(
    JSON.parse(app.savedValues.get("webrtc-call-devices-v1")).audio,
    "mic-b",
    "a failed microphone change should keep the previous persisted choice"
  );
  assert.match(app.elements.get("media-status-text").textContent, /Microphone inchangé/i,
    "a failed device switch should surface a clear error");
  app.setMediaStatus("");
  assert.equal(app.mediaStatusTimer(), 0);
  const timersBeforeStatus = app.timeouts.size;
  app.setMediaStatus("Caméra inchangée : permission refusée");
  assert.equal(app.elements.get("media-status-close").hidden, true,
    "transient status messages should disappear on their own");
  assert.equal(app.timeouts.size, timersBeforeStatus + 1,
    "transient status messages should schedule an auto-clear timer");
  assert.equal(app.MEDIA_STATUS_TRANSIENT_MS(), 5000);
  app.runTimeout([...app.timeouts.keys()].pop());
  assert.equal(app.elements.get("media-status-text").textContent, "",
    "the transient status should clear itself after the delay");
  app.setMediaStatus("Le microphone a été débranché.");
  assert.equal(app.elements.get("media-status-close").hidden, false,
    "persistent device errors should expose a close button");
  assert.equal(app.timeouts.size, timersBeforeStatus,
    "persistent device errors should not schedule an auto-clear timer");
  app.elements.get("media-status-close").listeners.click[0]();
  assert.equal(app.elements.get("media-status-text").textContent, "");

  app.elements.get("camera-device-select").value = "cam-b";
  await app.switchCameraDevice();
  assert.equal(app.videoSenders.get("peer").track.id, "cam-b");
  assert.equal(
    JSON.parse(app.savedValues.get("webrtc-call-devices-v1")).camera,
    "cam-b",
    "a successful camera change should be persisted"
  );
  app.elements.get("camera-device-select").value = "__off__";
  await app.switchCameraDevice();
  assert.equal(app.videoSenders.get("peer").track, null, "camera disable should clear its sender");
  assert.equal(
    JSON.parse(app.savedValues.get("webrtc-call-devices-v1")).camera,
    "__default__",
    "camera-off should not be persisted as a device choice"
  );

  // --- V1 : contour bleu activable localement
  const outlineInput = app.elements.get("show-speaking-outline");
  outlineInput.checked = false;
  outlineInput.listeners.change[0]();
  assert.equal(app.elements.get("call-screen").classList.contains("speaking-outline-hidden"), true,
    "disabling the outline should hide it locally");
  assert.equal(app.savedValues.get("webrtc-call-speaking-outline-v1"), "false");
  outlineInput.checked = true;
  outlineInput.listeners.change[0]();
  assert.equal(app.elements.get("call-screen").classList.contains("speaking-outline-hidden"), false);
  assert.equal(app.savedValues.get("webrtc-call-speaking-outline-v1"), "true");
  const outlineOff = createClient({ storage: new Map([["webrtc-call-speaking-outline-v1", "false"]]) });
  assert.equal(outlineOff.elements.get("call-screen").classList.contains("speaking-outline-hidden"), true,
    "a saved preference should hide the outline at startup");
  assert.equal(outlineOff.elements.get("show-speaking-outline").checked, false);
  assert.match(styles, /\.speaking-outline-hidden\s+\.video-tile\.speaking\s*\{[^}]*outline:\s*none/s);
  assert.match(markup, /id="show-speaking-outline"/);

  // --- D1 / D2 : périphérique débranché puis rebranché
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  const dev = createClient();
  assert.equal(await dev.getLocalStream(), true);
  dev.createPeerConnection("peer");
  dev.elements.get("audio-device-select").value = "mic-b";
  await dev.switchAudioDevice();
  assert.equal(dev.devicePreferences().audio, "mic-b");
  assert.equal(dev.devicePreferences().audioLabel, "Second Microphone",
    "the preferred device label should be remembered to survive deviceId changes");

  dev.setDevices(dev.defaultDevices.filter((device) => device.deviceId !== "mic-b"));
  dev.localStream().getAudioTracks()[0].listeners.ended[0]();
  await flush();
  assert.match(dev.elements.get("media-status-text").textContent,
    /Micro déconnecté : Second Microphone\. Bascule sur le micro par défaut\./,
    "an unplugged microphone should be named in the notification");
  assert.equal(dev.elements.get("media-status-close").hidden, false,
    "the unplug notification should stay until it is closed");
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-a", "the call should fall back to the default microphone");
  assert.equal(dev.audioSenders.get("peer").track.id, "mic-a", "peers should receive the fallback microphone");
  assert.equal(JSON.parse(dev.savedValues.get("webrtc-call-devices-v1")).audio, "mic-b",
    "the fallback must not overwrite the remembered headset");

  dev.setDevices(dev.defaultDevices);
  await dev.triggerDeviceChange();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-b", "a re-plugged microphone should become active again");
  assert.equal(dev.audioSenders.get("peer").track.id, "mic-b", "replaceTrack should carry the new microphone to peers");
  assert.match(dev.elements.get("media-status-text").textContent, /Micro basculé sur : Second Microphone/);
  assert.equal(dev.elements.get("media-status-close").hidden, true, "the switch notice should fade on its own");

  const autoSwitchInput = dev.elements.get("device-auto-switch");
  autoSwitchInput.checked = false;
  autoSwitchInput.listeners.change[0]();
  assert.equal(dev.savedValues.get("webrtc-call-device-auto-switch-v1"), "false");
  dev.setDevices(dev.defaultDevices.filter((device) => device.deviceId !== "mic-b"));
  await dev.triggerDeviceChange();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-a",
    "a devicechange alone should also detect the lost active microphone");
  dev.setDevices(dev.defaultDevices);
  await dev.triggerDeviceChange();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-a",
    "with automatic switching disabled the re-plugged microphone must not be selected");
  autoSwitchInput.checked = true;
  autoSwitchInput.listeners.change[0]();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-b",
    "re-enabling the option should pick up the preferred microphone");

  // Même chose avec un libellé identique mais un deviceId différent après rebranchement.
  dev.setDevices([
    { kind: "audioinput", deviceId: "mic-a", label: "Private Microphone" },
    { kind: "audioinput", deviceId: "mic-b2", label: "Second Microphone" },
  ]);
  dev.localStream().getAudioTracks()[0].listeners.ended[0]();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-a");
  dev.setDevices(dev.defaultDevices);
  await dev.triggerDeviceChange();
  await flush();
  assert.equal(dev.localStream().getAudioTracks()[0].id, "mic-b");

  // Haut-parleur : débranché puis rebranché
  const speakers = [
    { kind: "audiooutput", deviceId: "spk-a", label: "Speakers" },
    { kind: "audiooutput", deviceId: "spk-b", label: "Speaker B" },
  ];
  dev.setDevices([...dev.defaultDevices, ...speakers]);
  await dev.refreshInputDevices();
  dev.elements.get("speaker-select").value = "spk-b";
  await dev.switchAudioOutputDevice();
  dev.setDevices([...dev.defaultDevices, speakers[0]]);
  await dev.triggerDeviceChange();
  await flush();
  assert.match(dev.elements.get("media-status-text").textContent,
    /Haut-parleur déconnecté : Speaker B\. Bascule sur le haut-parleur par défaut\./);
  assert.equal(JSON.parse(dev.savedValues.get("webrtc-call-devices-v1")).speaker, "spk-b");
  dev.setDevices([...dev.defaultDevices, ...speakers]);
  await dev.triggerDeviceChange();
  await flush();
  assert.match(dev.elements.get("media-status-text").textContent, /Haut-parleur basculé sur : Speaker B/);
  assert.equal(dev.elements.get("speaker-select").value, "spk-b");

  // Notification système uniquement si activée et onglet en arrière-plan
  assert.equal(dev.notifications.length, 0, "no system notification while the tab is visible");
  const notifyInput = dev.elements.get("device-system-notify");
  notifyInput.checked = true;
  await notifyInput.listeners.change[0]();
  await flush();
  assert.equal(dev.savedValues.get("webrtc-call-device-system-notify-v1"), "true");
  dev.setHidden(true);
  dev.setDevices([...dev.defaultDevices, ...speakers].filter((device) => device.deviceId !== "mic-b"));
  dev.localStream().getAudioTracks()[0].listeners.ended[0]();
  await flush();
  assert.equal(dev.notifications.length, 1, "a hidden tab should receive a system notification");
  assert.match(dev.notifications[0].body, /Micro déconnecté/);

  // --- V2 : état de parole via DataChannel, repli sur la signalisation
  PeerConnectionMock.dataChannels = true;
  const dc = createClient();
  dc.setLocalIdentity("dc-self", "Nobu", "abc123");
  dc.createPeerConnection("p");
  dc.addRemoteVideo("p", "Alice");
  const stateChannel = dc.peers.get("p").dataChannels[0];
  assert.deepEqual({ ...stateChannel.options }, { negotiated: true, id: 1 },
    "the state channel should be negotiated so neither side waits for ondatachannel");
  const signalCount = () => dc.emitted.filter(({ name, payload }) =>
    name === "signal" && payload.data && payload.data.type === "avatar-state").length;
  dc.setLocalSpeaking(true);
  assert.deepEqual(stateChannel.sent.map((message) => JSON.parse(message)),
    [{ type: "avatar-state", speaking: true }]);
  assert.equal(signalCount(), 0, "an open channel should carry the speaking state without the server");
  stateChannel.readyState = "closed";
  dc.setLocalSpeaking(false);
  assert.equal(stateChannel.sent.length, 1);
  assert.equal(signalCount(), 1, "a closed channel should fall back to the signaling server");
  const dcTile = dc.remoteVideos.get("p").get("primary").closest(".video-tile");
  stateChannel.onmessage({ data: JSON.stringify({ type: "avatar-state", speaking: true }) });
  assert.equal(dcTile.classList.contains("speaking"), true, "a state message should light the remote tile");
  stateChannel.onmessage({ data: "not json" });
  stateChannel.onmessage({ data: JSON.stringify({ type: "avatar-state", speaking: "yes" }) });
  stateChannel.onmessage({ data: JSON.stringify({ type: "other", speaking: false }) });
  assert.equal(dcTile.classList.contains("speaking"), true, "malformed or foreign messages must be ignored");
  stateChannel.onmessage({ data: JSON.stringify({ type: "avatar-state", speaking: false }) });
  assert.equal(dcTile.classList.contains("speaking"), false);
  dc.removePeer("p");
  assert.equal(dc.peerStateChannels.has("p"), false, "leaving peers should drop their state channel");
  PeerConnectionMock.dataChannels = false;

  // --- S2 : magnétisme du volume
  assert.equal(app.snapVolumePercent(48), 50);
  assert.equal(app.snapVolumePercent(52), 50);
  assert.equal(app.snapVolumePercent(98), 100);
  assert.equal(app.snapVolumePercent(149), 150);
  assert.equal(app.snapVolumePercent(199), 200);
  assert.equal(app.snapVolumePercent(0), 0);
  assert.equal(app.snapVolumePercent(120), 120, "values far from a round number stay free");
  assert.equal(app.snapVolumePercent(125), 125);
  const snapRow = app.createParticipantRow("snap-peer", "Snap", {
    volume: 1,
    muted: false,
    srcObject: { id: "snap-stream" },
    play: () => Promise.resolve(),
  });
  const snapVolumeRow = snapRow.children.flatMap((child) => child.children || []).find((child) =>
    child.classList && child.classList.contains("participant-volume-row"));
  const snapSlider = snapVolumeRow.children[0];
  const snapNumber = snapVolumeRow.children[1];
  snapSlider.value = "47";
  snapSlider.listeners.input[0]();
  assert.equal(snapSlider.value, "47", "keyboard or programmatic changes must not be snapped");
  snapSlider.listeners.pointerdown[0]();
  snapSlider.value = "48";
  snapSlider.listeners.input[0]();
  assert.equal(snapSlider.value, "50", "dragging should magnetise to the nearest round value");
  assert.equal(snapNumber.value, "50");
  app.documentListeners().keydown.forEach((listener) => listener({ key: "Shift" }));
  snapSlider.value = "48";
  snapSlider.listeners.input[0]();
  assert.equal(snapSlider.value, "48", "holding Shift should allow fine adjustment");
  app.documentListeners().keyup.forEach((listener) => listener({ key: "Shift" }));
  app.documentListeners().pointerup.forEach((listener) => listener({}));
  snapSlider.value = "48";
  snapSlider.listeners.input[0]();
  assert.equal(snapSlider.value, "48", "releasing the pointer should stop the magnet");
  snapNumber.value = "73";
  snapNumber.listeners.input[0]();
  assert.equal(snapSlider.value, "73", "the numeric field stays free");

  // --- A6 : preset visible avant de rejoindre
  const homeQuickIndex = markup.indexOf('id="home-avatar-preset-grid"');
  assert.ok(homeQuickIndex > 0, "the home screen should expose the preset grid");
  assert.ok(homeQuickIndex < markup.indexOf('<summary>Avatar réactif'),
    "the preset grid should be visible without opening the avatar panel");
  assert.match(markup, /id="home-avatar-preset-grid"[^>]*data-recent-only="true"/);
  assert.match(markup, /id="home-avatar-preset-select"[^>]*hidden/,
    "the old select stays hidden (legacy fallback)");
  assert.match(markup, /id="voice-release"/);
  // A6 (fin) : un bouton de l'accueil ouvre directement le panneau des options du preset.
  assert.match(markup, /id="home-avatar-options-button"[^>]*>Paramètre Reactive image</);
  assert.match(markup, /<details class="settings-panel legacy-avatar-ui" id="home-avatar-options" hidden>/);
  assert.match(clientSource, /function openHomeAvatarOptions\(\)[\s\S]*homeAvatarOptionsPanel\.open = true/,
    "the button should open the avatar panel");
  assert.match(styles, /\.home-avatar-quick-row\s*\{[^}]*display:\s*flex/s);

  await app.startScreenShare();
  assert.equal(app.shareSources.size, 1);
  // --- S1 : deux poignées de redimensionnement (bas-droit et haut-gauche)
  const firstShareTile = [...app.shareSources.values()][0].tile;
  const resizeCorners = firstShareTile.children
    .filter((child) => child.classList.contains("share-resize-handle"))
    .map((child) => child.dataset.corner)
    .sort();
  assert.deepEqual(resizeCorners, ["br", "tl"], "each share tile should expose two corner resize handles");
  assert.match(styles, /\.share-resize-handle-tl\s*\{[^}]*top:\s*2px[^}]*left:\s*2px/s);
  assert.match(clientSource, /fromTopLeft \? startLeft \+ rect\.width - width : startLeft/,
    "resizing from the top-left corner should keep the bottom-right corner fixed");
  assert.equal(app.getDisplayCalls(), 1);
  assert.equal(app.displayRequests[0].audio.restrictOwnAudio, true, "screen audio capture should be requested by default");
  app.setDisplayAudioAvailable(true);
  await app.startScreenShare();
  assert.equal(app.getDisplayCalls(), 2);
  assert.equal(app.displayRequests[1].audio.restrictOwnAudio, true, "audio should be requested for each selected capture");
  assert.equal(app.shareSources.size, 2, "two independent sources should be active");
  await app.startScreenShare();
  assert.equal(app.getDisplayCalls(), 2, "the simultaneous share limit must prevent a third capture");
  const sources = [...app.shareSources.values()];
  const orderedShares = app.getOrderedShareTiles();
  assert.equal(orderedShares.length, 2, "both active shares should participate in priority ordering");
  const lowerPriorityShare = orderedShares[1];
  app.moveSharePriority(lowerPriorityShare, -1);
  assert.equal(app.getOrderedShareTiles()[0], lowerPriorityShare,
    "priority controls should reorder shares");
  const localFpsSelect = sources[1].tile.querySelector(".share-return-fps");
  assert.notEqual(localFpsSelect, null, "local shares expose the return-preview FPS selector (session 13)");
  localFpsSelect.value = "15";
  localFpsSelect.listeners.change[0]();
  assert.equal(app.returnShareFps(), "15",
    "the return-preview FPS applies to my own preview only");
  assert.equal(app.localShareFps.get(sources[1].slot), "auto",
    "the preview setting must not change the FPS sent to other participants");
  assert.notEqual(
    app.shareSenders.get("peer")[sources[0].slot].track,
    app.shareSenders.get("peer")[sources[1].slot].track
  );
  assert.equal(
    app.shareAudioSenders.get("peer")[sources[1].slot].track,
    sources[1].audioTrack,
    "display audio must use the matching per-share audio transceiver"
  );
  assert.equal(sources[1].rawAudioTrack.id, "share-audio-2",
    "the captured system audio is kept as the raw input of the output gain");
  assert.match(sources[1].audioTrack.id, /^processed-/,
    "N4: the sent share audio goes through a Web Audio gain, not the raw capture");
  await app.stopScreenShare(sources[0].id);
  assert.equal(app.shareSources.size, 1);
  assert.equal(app.shareSenders.get("peer")[sources[0].slot].track, null);
  assert.equal(app.shareSenders.get("peer")[sources[1].slot].track, sources[1].track);
  assert.equal(app.shareAudioSenders.get("peer")[sources[0].slot].track, null);
  assert.equal(app.shareAudioSenders.get("peer")[sources[1].slot].track, sources[1].audioTrack);
  assert(
    app.emitted.some(({ name, payload }) =>
      name === "signal" && payload.data.type === "share-ended" &&
      payload.data.slot === sources[0].slot
    ),
    "stopping one source should signal only its slot"
  );

  app.createPeerConnection("late-peer");
  await Promise.resolve();
  assert.equal(
    app.shareSenders.get("late-peer")[sources[1].slot].track,
    sources[1].track,
    "new peers should receive sources already being shared"
  );
  assert.equal(
    app.shareAudioSenders.get("late-peer")[sources[1].slot].track,
    sources[1].audioTrack,
    "late peers should receive the active display audio track on its dedicated transceiver"
  );

  app.handleSignal("peer", {
    type: "avatar-profile",
    idle: "data:image/gif;base64,R0lGODlh",
    talking: "",
    bounce: true,
    speaking: true,
    camera: false,
  });
  assert.equal(app.remoteAvatarProfiles.get("peer").idle, "data:image/gif;base64,R0lGODlh");
  const peerAudio = app.remoteAudio.get("peer");
  const participantRow = app.participantRows.get("peer");
  const muteButton = participantRow.querySelector(".participant-mute");
  muteButton.listeners.click[0]();
  assert.equal(peerAudio.muted, true, "participant mute should affect only that remote audio element");
  muteButton.listeners.click[0]();
  assert.equal(peerAudio.muted, false);
  const volumeRow = participantDetails.children.find((child) =>
    child.classList.contains("participant-volume-row")
  );
  const volumeSlider = volumeRow.children.find((child) => child.type === "range");
  assert.equal(volumeSlider.min, "0");
  assert.equal(volumeSlider.max, "200");
  volumeSlider.value = "35";
  volumeSlider.listeners.input[0]();
  assert.equal(peerAudio.volume, 0.35, "participant volume should be independently adjustable");
  const volumeNumber = volumeRow.children.find((child) => child.type === "number");
  volumeNumber.value = "73";
  volumeNumber.listeners.input[0]();
  assert.equal(peerAudio.volume, 0.73, "participant volume should accept a custom percentage");
  assert.equal(volumeSlider.value, "73", "the slider should follow the custom value");
  const remoteAudioTrack = new MediaTrack("audio", "remote-audio");
  app.peers.get("peer").ontrack({
    track: remoteAudioTrack,
    streams: [new MediaStreamMock([remoteAudioTrack])],
    transceiver: { sender: app.audioSenders.get("peer") },
  });
  assert.equal(peerAudio.srcObject.getAudioTracks()[0], remoteAudioTrack);
  const peerTile = app.remoteVideos.get("peer").get("primary").closest(".video-tile");
  assert.equal(peerTile.querySelector(".video-label").textContent, "Alice renamed",
    "the participant name should be shown under the avatar");
  assert.equal(peerTile.classList.contains("speaking"), true, "speaking state should mark the peer tile");
  assert.equal(peerTile.querySelector(".avatar-view").classList.contains("avatar-bounce"), true);
  assert.equal(
    peerTile.querySelector(".avatar-view").src,
    "data:image/gif;base64,R0lGODlh",
    "remote avatar profile should be displayed on the peer tile"
  );
  const cameraFeatureInput = app.elements.get("camera-feature-enabled");
  cameraFeatureInput.checked = true;
  cameraFeatureInput.listeners.change[0]();
  app.handleSignal("peer", { type: "camera-state", enabled: true });
  const remoteCamera = new MediaTrack("video", "remote-camera");
  app.peers.get("peer").ontrack({
    track: remoteCamera,
    streams: [new MediaStreamMock([remoteCamera])],
    transceiver: { sender: app.videoSenders.get("peer") },
  });
  assert.equal(app.remoteVideos.get("peer").get("camera").classList.contains("hidden"), true);
  assert.equal(participantRow.querySelector(".scene-camera-input"), null,
    "the camera must no longer be offered in the scene");
  assert.equal(app.sceneCameraTiles.has("peer"), true, "the camera is shown like a share");
  assert.equal(peerTile.querySelector(".avatar-view").classList.contains("hidden"), false,
    "the avatar stays on the profile tile");
  app.handleSignal("peer", { type: "camera-state", enabled: false });
  assert.equal(app.remoteVideos.get("peer").get("camera").classList.contains("hidden"), true);
  assert.equal(peerTile.querySelector(".avatar-view").classList.contains("hidden"), false);
  assert.equal(app.sceneCameraTiles.has("peer"), false, "camera off removes its window");
  app.handleSignal("peer", { type: "avatar-state", speaking: false });
  assert.equal(peerTile.querySelector(".avatar-view").classList.contains("avatar-bounce"), false);
  assert.equal(peerTile.querySelector(".avatar-view").classList.contains("avatar-idle-dim"), true);
  assert.equal(app.remoteVideos.get("peer").has(`share-${sources[1].slot}`), false);
  const remoteShareAudioTrack = new MediaTrack("audio", "remote-share-audio");
  app.peers.get("peer").ontrack({
    track: remoteShareAudioTrack,
    streams: [],
    transceiver: { sender: app.shareAudioSenders.get("peer")[sources[1].slot] },
  });
  const remoteShareAudio = app.remoteShareAudio.get("peer").get(sources[1].slot);
  assert.equal(remoteShareAudio.audio.srcObject.getAudioTracks()[0], remoteShareAudioTrack);
  assert.equal(remoteShareAudio.controls, null, "audio arriving first should wait for its matching share tile");
  const shareVideoTrack = new MediaTrack("video", "remote-share");
  const shareSender = app.shareSenders.get("peer")[sources[1].slot];
  app.peers.get("peer").ontrack({
    track: shareVideoTrack,
    streams: [],
    transceiver: { sender: shareSender },
  });
  assert.equal(app.remoteVideos.get("peer").has(`share-${sources[1].slot}`), true);
  const remoteShareStageTile = app.remoteVideos.get("peer").get(`share-${sources[1].slot}`).closest(".share-tile");
  const sceneEye = participantRow.querySelector(".participant-share-eye");
  assert.equal(sceneEye.classList.contains("hidden"), false,
    "the share eye should appear when a share exists");
  sceneEye.listeners.click[0]();
  assert.equal(remoteShareStageTile.classList.contains("scene-hidden"), true,
    "hiding a share should remove it from the stage layout");
  assert.equal(remoteShareAudio.audio.srcObject.getAudioTracks()[0], remoteShareAudioTrack,
    "hiding the share tile must not stop its audio");
  sceneEye.listeners.click[0]();
  assert.equal(remoteShareStageTile.classList.contains("scene-hidden"), false,
    "showing a share should restore its tile");
  assert.equal(
    remoteShareAudio.controls.closest(".share-tile"),
    remoteShareStageTile,
    "the share volume control should be rendered inside its matching video tile"
  );
  assert.equal(remoteShareAudio.controls.dataset.peerId, "peer");
  assert.equal(remoteShareAudio.controls.dataset.shareSlot, String(sources[1].slot));
  const remoteShareTileForVolume = remoteShareAudio.controls.closest(".share-tile");
  remoteShareTileForVolume.listeners.click[0]({});
  assert.equal(remoteShareTileForVolume.classList.contains("selected"), true,
    "selecting a share tile should expose its own audio controls");
  const qualitySelect = remoteShareTileForVolume.querySelector(".share-quality-select");
  assert.notEqual(qualitySelect, null, "remote shares should expose a received-quality selector");
  assert.equal(qualitySelect.value, "auto");
  qualitySelect.value = "360";
  qualitySelect.listeners.change[0]();
  assert.equal(app.remoteShareQualities.get(`peer:${sources[1].slot}`), "360");
  assert(
    app.emitted.some(({ name, payload }) =>
      name === "signal" &&
      payload.data.type === "share-quality-request" &&
      payload.data.slot === sources[1].slot &&
      payload.data.quality === "360"
    ),
    "choosing a lower received quality should signal the share sender"
  );
  await app.handleSignal("peer", {
    type: "share-quality-request",
    slot: sources[1].slot,
    quality: "360",
  });
  assert.equal(shareSender.parameters.encodings[0].scaleResolutionDownBy, 1.5,
    "360p from a 540p source should scale down by 1.5");
  assert.equal(shareSender.parameters.encodings[0].maxBitrate, 600000);
  assert.equal(shareSender.parameters.encodings[0].maxFramerate, 20);
  assert.equal(shareSender.parameters.degradationPreference, "maintain-resolution");
  await app.handleSignal("peer", {
    type: "share-quality-request",
    slot: sources[1].slot,
    quality: "auto",
  });
  assert.equal(shareSender.parameters.encodings[0].scaleResolutionDownBy, 1);
  assert.equal(shareSender.parameters.encodings[0].maxBitrate, undefined);
  assert.equal(shareSender.parameters.degradationPreference, "balanced");
  const fpsSelect = remoteShareTileForVolume.querySelector(".share-fps-select");
  assert.notEqual(fpsSelect, null, "remote shares should expose a received FPS selector");
  assert.equal(fpsSelect.value, "auto");
  fpsSelect.value = "15";
  fpsSelect.listeners.change[0]();
  assert.equal(app.remoteShareFps.get(`peer:${sources[1].slot}`), "15");
  assert(
    app.emitted.some(({ name, payload }) =>
      name === "signal" &&
      payload.data.type === "share-fps-request" &&
      payload.data.slot === sources[1].slot &&
      payload.data.fps === "15"
    ),
    "choosing a lower received FPS should signal the share sender"
  );
  await app.handleSignal("peer", {
    type: "share-fps-request",
    slot: sources[1].slot,
    fps: "15",
  });
  assert.equal(shareSender.parameters.encodings[0].maxFramerate, 15,
    "a viewer FPS request should only change that viewer's sender");
  await app.handleSignal("peer", {
    type: "share-fps-request",
    slot: sources[1].slot,
    fps: "auto",
  });
  assert.equal(shareSender.parameters.encodings[0].maxFramerate, undefined);
  const shareVolume = remoteShareAudio.controls.children.find((child) => child.type === "range");
  assert.equal(shareVolume.min, "0");
  assert.equal(shareVolume.max, "200", "share volume slider is capped at 200 (manual entry goes to 300)");
  const microphoneVolume = app.remoteAudio.get("peer").volume;
  shareVolume.value = "40";
  shareVolume.listeners.input[0]();
  assert.equal(remoteShareAudio.audio.volume, 0.4, "share volume should be independently adjustable");
  assert.equal(app.remoteAudio.get("peer").volume, microphoneVolume,
    "changing share volume must not change participant microphone volume");
  assert.equal(
    remoteShareAudio.controls.children.find((child) => child.classList.contains("share-audio-volume-value")).textContent,
    "40%"
  );
  const shareMute = remoteShareAudio.controls.children.find((child) => child.type === "button");
  shareMute.listeners.click[0]();
  assert.equal(remoteShareAudio.audio.muted, true, "share mute should affect only this share audio");
  assert.equal(app.remoteAudio.get("peer").muted, false, "share mute must not alter participant microphone audio");
  const otherShareTrack = new MediaTrack("video", "other-remote-share");
  app.peers.get("peer").ontrack({
    track: otherShareTrack,
    streams: [],
    transceiver: { sender: app.shareSenders.get("peer")[0] },
  });
  const otherShareAudioTrack = new MediaTrack("audio", "other-remote-share-audio");
  app.peers.get("peer").ontrack({
    track: otherShareAudioTrack,
    streams: [],
    transceiver: { sender: app.shareAudioSenders.get("peer")[0] },
  });
  const otherRemoteShareAudio = app.remoteShareAudio.get("peer").get(0);
  const otherShareTileForVolume = otherRemoteShareAudio.controls.closest(".share-tile");
  otherShareTileForVolume.listeners.click[0]({});
  assert.equal(otherShareTileForVolume.classList.contains("selected"), true);
  assert.equal(remoteShareTileForVolume.classList.contains("selected"), false,
    "selecting another share should select only that source tile");
  const otherShareVolume = otherRemoteShareAudio.controls.children.find((child) => child.type === "range");
  otherShareVolume.value = "80";
  otherShareVolume.listeners.input[0]();
  assert.equal(otherRemoteShareAudio.audio.volume, 0.8);
  assert.equal(remoteShareAudio.audio.volume, 0.4, "changing one share volume must not change another share");
  assert.equal(app.elements.get("video-grid").children.length, 2);
  const localShareVisibility = sources[1].tile.children[2];
  localShareVisibility.listeners.click[0]();
  assert.equal(sources[1].tile.classList.contains("share-user-hidden"), true,
    "hiding a local share removes its tile from the scene entirely (H4)");
  assert.equal(app.elements.get("hidden-shares-tray").children.length >= 1, true,
    "a chip must allow showing the hidden share again");
  app.elements.get("hidden-shares-tray").children[0].listeners.click[0]();
  assert.equal(sources[1].tile.classList.contains("share-user-hidden"), false,
    "the chip must restore the share");
  localShareVisibility.listeners.click[0]();
  sources[1].tile.classList.remove("share-user-hidden");
  app.setShareTileHidden(sources[1].tile, false);
  const remoteShareTile = app.remoteVideos.get("peer").get(`share-${sources[1].slot}`).closest(".share-tile");
  const remoteShareVisibility = remoteShareTile.children.find((child) =>
    child.className === "share-visibility-btn"
  );
  remoteShareVisibility.listeners.click[0]();
  assert.equal(
    remoteShareTile.classList.contains("share-user-hidden"),
    true,
    "hiding a displayed share hides the whole tile without stopping its received track"
  );
  assert.equal(
    app.remoteVideos.get("peer").get(`share-${sources[1].slot}`).srcObject.getVideoTracks()[0],
    shareVideoTrack,
    "a locally hidden share should continue receiving the remote source"
  );
  app.handleSignal("peer", { type: "share-ended", slot: sources[1].slot });
  assert.equal(app.remoteVideos.get("peer").has(`share-${sources[1].slot}`), false);
  assert.equal(app.elements.get("video-grid").children.length, 1);
  assert.equal(app.remoteShareAudio.get("peer").has(sources[1].slot), false, "ending a share should remove its associated remote audio");
  app.handleSignal("peer", { type: "share-ended", slot: 0 });
  assert.equal(app.elements.get("video-grid").children.length, 0);

  await app.stopScreenShare(sources[1].id);
  app.setDisplayAudioAvailable(false);
  await app.startScreenShare();
  assert.equal(app.shareSources.size, 1, "video capture should continue when requested system audio is unavailable");
  assert.equal(app.shareSources.values().next().value.audioTrack, null);
  assert.match(app.screenShareNotice(), /aucun audio système/);
  assert.equal(app.shareSources.values().next().value.outputAudio, null,
    "N4: no output gain is created when there is no system audio");
  assert.equal(app.shareSources.values().next().value.tile.querySelector(".share-out-volume-control"), null,
    "N4: no outgoing volume control without audio");
  await app.stopScreenShare(app.shareSources.values().next().value.id);

  // N4 (retiré, voir session13.test.js) : plus de curseur « Envoi » ; seul le niveau envoyé est stabilisé automatiquement.
  app.setDisplayAudioAvailable(true);
  await app.startScreenShare();
  const n4Source = app.shareSources.values().next().value;
  assert.equal(n4Source.tile.querySelector(".share-out-volume-control"), null, "N4 retiré : aucun curseur de volume sortant sur la tuile");
  assert.equal(app.shareAudioSenders.get("peer")[n4Source.slot].track, n4Source.audioTrack);
  await app.stopScreenShare(n4Source.id);
  app.setDisplayAudioAvailable(false);
  await app.startScreenShare();
  assert.equal(app.isValidAvatarDataUrl("data:image/svg+xml;base64,AAAA"), false);
  assert.equal(app.isValidAvatarDataUrl("https://example.com/avatar.gif"), false);

  const pngHeader = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
    0, 0, 0x04, 0xb0, 0, 0, 0x03, 0x20,
  ]);
  assert.equal(app.AvatarStore.detectImageType(pngHeader), "image/png");
  assert.deepEqual(
    { ...app.AvatarStore.parseImageDimensions(pngHeader, "image/png") },
    { width: 1200, height: 800 }
  );
  await app.AvatarStore.validateFile({
    type: "image/png",
    size: 2 * 1024 * 1024 * 1024,
    arrayBuffer: async () => pngHeader.buffer,
  });
  await assert.rejects(
    app.AvatarStore.validateFile({
      type: "image/png",
      size: 50,
      arrayBuffer: async () => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer,
    }),
    /invalide|correspond/
  );
  const gifProxy = await app.AvatarStore.generateProxy({
    type: "image/gif",
    size: 50,
    arrayBuffer: async () => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer,
  });
  assert.equal(gifProxy.preservedAnimation, true, "small GIF proxies should stay animated");
  assert.equal(gifProxy.dataUrl, "data:image/gif;base64,R0lGODlh");

  app.savedValues.set("webrtc-call-avatar-v1", JSON.stringify({
    idle: "data:image/gif;base64,R0lGODlh",
    talking: "",
  }));
  await app.loadAvatarProfile();
  assert.equal(app.avatarPresets().length, 1);
  assert.equal(app.avatarPresets()[0].idle, "data:image/gif;base64,R0lGODlh",
    "legacy avatars should migrate into the first preset");
  assert.equal(app.activeAvatarPresetId(), app.avatarPresets()[0].id);

  app.createAvatarPreset();
  assert.equal(app.avatarPresets().length, 2, "creating a preset should add it to the list");
  assert.equal(app.activeAvatarPresetId(), app.avatarPresets()[1].id,
    "a new preset should immediately become active");
  assert.equal(app.avatarPresets()[1].name, "Avatar 2");
  assert.equal(app.localAvatarProfile.idle, "", "a fresh preset starts without avatars");
  assert.equal(
    JSON.parse(app.savedValues.get("webrtc-call-avatar-v1")).presets.length, 2,
    "the preset list should persist through the localStorage fallback"
  );
  app.setNextPrompt("Fugi XL");
  app.renameAvatarPreset();
  assert.equal(app.avatarPresets()[1].name, "Fugi XL",
    "renaming should update the active preset name");
  app.selectAvatarPreset(app.avatarPresets()[0].id);
  assert.equal(app.activeAvatarPresetId(), app.avatarPresets()[0].id);
  assert.equal(app.localAvatarProfile.idle, "data:image/gif;base64,R0lGODlh",
    "switching presets should restore their avatar profile");
  assert(
    app.emitted.some(({ name, payload }) =>
      name === "signal" && payload.data.type === "avatar-profile" &&
      payload.data.idle === "data:image/gif;base64,R0lGODlh"
    ),
    "switching presets should notify peers"
  );
  await app.deleteAvatarPreset();
  assert.equal(app.avatarPresets().length, 1, "deleting should remove the active preset");
  assert.equal(app.avatarPresets()[0].name, "Fugi XL",
    "deletion should keep the remaining preset");
  assert.equal(app.activeAvatarPresetId(), app.avatarPresets()[0].id,
    "deletion should fall back to the first remaining preset");
  await app.deleteAvatarPreset();
  assert.equal(app.avatarPresets().length, 1, "the last preset cannot be deleted");

  const input = app.elements.get("avatar-idle-input");
  input.files = [{
    type: "image/gif",
    size: 50,
    arrayBuffer: async () => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer,
  }];
  await app.importAvatar(input, "idle", app.elements.get("avatar-idle-preview"));
  assert.equal(
    app.localAvatarProfile.idle,
    "data:image/gif;base64,R0lGODlh",
    app.elements.get("avatar-status").textContent
  );
  assert.equal(
    app.elements.get("call-avatar-idle-preview").src,
    "data:image/gif;base64,R0lGODlh",
    "home avatar imports should update the in-call settings preview"
  );
  const callTalkingInput = app.elements.get("call-avatar-talking-input");
  callTalkingInput.files = [{
    type: "image/gif",
    size: 50,
    arrayBuffer: async () => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer,
  }];
  await callTalkingInput.listeners.change[0]();
  assert.equal(app.localAvatarProfile.talking, "data:image/gif;base64,R0lGODlh");
  assert.equal(app.elements.get("avatar-talking-preview").src, "data:image/gif;base64,R0lGODlh");
  assert.match(app.elements.get("call-avatar-status").textContent, /chargé/);
  assert.equal(JSON.parse(app.savedValues.get("webrtc-call-avatar-v1")).talking, "data:image/gif;base64,R0lGODlh");
  assert(
    app.emitted.some(({ name, payload }) =>
      name === "signal" && payload.data.type === "avatar-profile" &&
      payload.data.talking === "data:image/gif;base64,R0lGODlh"
    ),
    "avatar imports in call settings should propagate to peers"
  );
  app.loadAvatarProfile();
  assert.equal(
    app.elements.get("call-avatar-talking-preview").src,
    "data:image/gif;base64,R0lGODlh",
    "saved avatar imports should return to the settings preview after reload"
  );
  assert.equal(
    app.isValidAvatarDataUrl("data:image/gif;base64,R0lGODlh"),
    true,
    "safe raster/GIF data URLs should be accepted"
  );
  input.files = [{
    type: "image/png",
    size: 50,
    arrayBuffer: async () => Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer,
  }];
  await app.importAvatar(input, "idle", app.elements.get("avatar-idle-preview"));
  assert.match(app.elements.get("avatar-status").textContent, /invalide/);
  assert.equal(
    app.localAvatarProfile.idle,
    "data:image/gif;base64,R0lGODlh",
    "a mismatched file type must not replace the saved avatar"
  );
  input.files = [{ type: "image/svg+xml", size: 50 }];
  await app.importAvatar(input, "idle", app.elements.get("avatar-idle-preview"));
  assert.match(app.elements.get("avatar-status").textContent, /SVG/);

  // --- R1 / R2 : reconnexion à la salle et reprise des connexions pair à pair
  assert.match(serverSource, /clientId/, "the server should accept a stable clientId");
  assert.match(serverSource, /candidate\.clientId === stableId/, "the server should resume the place of the same client");
  assert.match(serverSource, /pingInterval:\s*20000/, "dead connections should be detected by the Socket.IO heartbeat");
  {
    const net = createClient();
    net.setLocalIdentity("aaa-self", "Moi", "room42");
    net.setJoinedRoom("room42");
    assert.equal(net.getClientId(), net.getClientId(), "the client id must be stable during a session");

    // Coupure du serveur de signalisation : message visible, pas de départ.
    net.dispatchSocket("disconnect", "transport close");
    assert.match(net.mediaStatusText(), /reconnexion/i);

    // Reconnexion : le client se réinscrit avec son identifiant stable.
    net.addRemoteVideo("old-peer", "Ancien");
    net.setJoinResponse({
      success: true, peerId: "new-self",
      otherPeers: [{ id: "bob-1", name: "Bob" }], messages: [],
    });
    net.emitted.length = 0;
    net.dispatchSocket("connect");
    const rejoin = net.emitted.find(({ name }) => name === "join-room");
    assert(rejoin, "a reconnected socket must re-emit join-room");
    assert.equal(rejoin.payload.roomCode, "room42");
    assert.equal(rejoin.payload.clientId, net.getClientId());
    assert.equal(net.localPeerId(), "new-self");
    assert(!net.remoteVideos.has("old-peer"), "stale peers must be dropped after a re-join");
    assert(net.remoteVideos.has("bob-1"), "peers returned by the server must be restored");
    assert(
      net.emitted.some(({ name, payload }) =>
        name === "signal" && payload.to === "bob-1" && payload.data.type === "avatar-profile"),
      "the avatar profile must be re-sent to restored peers"
    );

    // Pas de salle active : une première connexion ne déclenche rien.
    const idle = createClient();
    idle.emitted.length = 0;
    idle.dispatchSocket("connect");
    assert(!idle.emitted.some(({ name }) => name === "join-room"));

    // « disconnected » est transitoire : on attend avant d'agir.
    const p2p = createClient();
    p2p.setLocalIdentity("aaa-self", "Moi", "room42");
    p2p.setJoinedRoom("room42");
    p2p.addRemoteVideo("zzz-peer", "Zed");
    const pc = p2p.createPeerConnection("zzz-peer");
    pc.connectionState = "disconnected";
    const before = new Set(p2p.timeouts.keys());
    pc.onconnectionstatechange();
    assert(p2p.peers.has("zzz-peer"), "a transient disconnected state must not remove the peer");
    const graceId = [...p2p.timeouts.keys()].find((id) => !before.has(id));
    assert(graceId, "a grace timer should be scheduled");

    // Toujours déconnecté après le délai : redémarrage ICE (initiateur = plus petit id).
    p2p.emitted.length = 0;
    p2p.runTimeout(graceId);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(pc.iceRestarts, 1, "ICE should be restarted first");
    assert(
      p2p.emitted.some(({ name, payload }) =>
        name === "signal" && payload.to === "zzz-peer" && payload.data.sdp && payload.data.sdp.iceRestart),
      "an ICE-restart offer must be sent"
    );
    assert(p2p.peers.get("zzz-peer") === pc, "ICE restart must keep the same connection");

    // Si le redémarrage ICE échoue : reconstruction sans perdre la ligne participant.
    pc.connectionState = "failed";
    pc.onconnectionstatechange();
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    const rebuilt = p2p.peers.get("zzz-peer");
    assert(rebuilt && rebuilt !== pc, "a failed connection must be rebuilt");
    assert(pc.closed, "the old connection must be closed");
    assert(p2p.remoteVideos.has("zzz-peer") && p2p.participantRows.has("zzz-peer"),
      "the participant row must survive a connection rebuild");
    assert(p2p.peersToReannounce.has("zzz-peer"), "shares must be re-announced after recovery");

    // Retour à « connected » : compteur de tentatives remis à zéro.
    rebuilt.connectionState = "connected";
    rebuilt.onconnectionstatechange();
    assert(!p2p.peerRecoveryAttempts.has("zzz-peer"));

    // Trop d'échecs : ré-inscription complète à la salle.
    p2p.emitted.length = 0;
    p2p.peerRecoveryAttempts.set("zzz-peer", p2p.PEER_MAX_RECOVERY_ATTEMPTS());
    rebuilt.connectionState = "failed";
    rebuilt.onconnectionstatechange();
    await new Promise((resolve) => setImmediate(resolve));
    assert(p2p.emitted.some(({ name }) => name === "join-room"),
      "repeated failures must trigger a full room re-join");
  }


  // --- Ajouts roadmap : G1, G3, G4, G11, I1, I3, H1, H2, K1 (partiel) ---
  {
    const features = createClient();
    const doc = fs.readFileSync("public/client.js", "utf8");
    const html = fs.readFileSync("public/index.html", "utf8");
    const css = fs.readFileSync("public/style.css", "utf8");

    // G3 : liens http/https cliquables, ponctuation finale exclue, javascript: ignoré.
    const parts = features.splitChatLinks("Regarde https://example.com/a?b=1, puis (http://x.org).");
    const links = parts.filter((part) => part.href);
    assert.equal(links.length, 2);
    assert.equal(links[0].value, "https://example.com/a?b=1");
    assert.equal(links[1].value, "http://x.org");
    assert(!features.splitChatLinks("javascript:alert(1) ftp://x.org").some((part) => part.href),
      "non-http protocols must never become links");
    const plain = new Element("p");
    features.setChatTextContent(plain, "<b>texte</b> sans lien");
    assert.equal(plain.textContent, "<b>texte</b> sans lien", "plain text stays textContent (no HTML parsing)");
    const linked = new Element("p");
    features.setChatTextContent(linked, "voir https://example.com <img src=x onerror=1>");
    const anchor = linked.children.find((child) => child.tagName === "a");
    assert(anchor, "a link element must be created");
    assert.equal(anchor.rel, "noopener noreferrer");
    assert.equal(anchor.target, "_blank");
    assert(linked.children.every((child) => child.tagName === "a" || child.tagName === "span"),
      "chat text must only ever produce a/span nodes");
    assert(!/innerHTML/.test(doc.slice(doc.indexOf("function setChatTextContent"), doc.indexOf("function getParticipantBaseName"))),
      "chat linkification must not use innerHTML");

    // G4 : partages nommés d'après le participant, mis à jour au renommage.
    features.setLocalIdentity("me", "Nobu", "ROOM");
    const row = new Element("row");
    const nameNode = new Element("name");
    nameNode.textContent = "Alice";
    row.querySelector = (selector) => (selector === ".participant-name" ? nameNode : null);
    features.participantRows.set("alice", row);
    assert.equal(features.getParticipantBaseName("alice"), "Alice");
    assert.equal(features.formatShareLabel("alice", 1), "Alice 2");
    nameNode.textContent = "Toi (Toi)";
    assert.equal(features.getParticipantBaseName("alice"), "Toi");
    assert.equal(features.getParticipantBaseName("inconnu"), "Participant");

    // I3 : avatar par défaut déterministe.
    const first = features.getDefaultAvatar("Alice");
    const second = features.getDefaultAvatar("Alice");
    assert.deepEqual(first, second);
    assert(first.emoji && first.hue >= 0 && first.hue < 360);
    assert.notDeepEqual(features.getDefaultAvatar("Alice"), features.getDefaultAvatar("Bob-un-autre-pseudo"));

    // G1 : sons générés, réglages persistants, désactivables.
    assert.equal(features.playPresenceSound("join"), true, "join sound plays by default");
    assert.equal(features.playPresenceSound("leave"), true, "leave sound plays by default");
    features.elements.get("presence-sounds-enabled").checked = false;
    features.savePresenceSoundSettings();
    assert.equal(features.presenceSoundSettings().enabled, false);
    assert.equal(features.playPresenceSound("join"), false, "disabled sounds stay silent");
    features.elements.get("presence-sounds-enabled").checked = true;
    features.elements.get("presence-sound-volume").value = "0";
    features.savePresenceSoundSettings();
    assert.equal(features.playPresenceSound("join"), false, "volume 0 stays silent");
    features.elements.get("presence-sound-volume").value = "40";
    features.savePresenceSoundSettings();
    assert.equal(features.presenceSoundSettings().volume, 40);

    // K2 : fenêtre détachée de la bande d'avatars.
    features.setRoomCodeForTest(null);
    assert.equal(features.openAvatarStripWindow(), null, "no window without a joined room");
    assert.equal(features.openedWindows.length, 0);
    assert.match(features.mediaStatusText(), /Rejoins d'abord une salle/);
    features.setRoomCodeForTest("abc123");
    const stripPopup = features.openAvatarStripWindow();
    assert.equal(features.openedWindows.length, 1);
    assert.equal(stripPopup.url, "https://test.invalid/overlay.html#room=abc123&view=window");
    assert.equal(stripPopup.name, "webrtc-call-avatar-strip");
    assert.match(stripPopup.features, /popup/);
    features.openAvatarStripWindow();
    assert.equal(features.openedWindows.length, 1, "an open strip window is focused, not duplicated");
    assert.equal(stripPopup.focused, 1);
    stripPopup.closed = true;
    features.openAvatarStripWindow();
    assert.equal(features.openedWindows.length, 2, "a closed strip window can be reopened");
    features.openedWindows[1].closed = true;
    features.setBlockPopups(true);
    features.openAvatarStripWindow();
    assert.match(features.mediaStatusText(), /pop-up/, "a blocked pop-up is explained to the user");
    features.setBlockPopups(false);
    // La bande masquée dans la page principale n'empêche pas d'ouvrir la fenêtre.
    features.setAvatarStripVisible(false, false);
    features.openAvatarStripWindow();
    assert.equal(features.openedWindows.length, 3);
    features.setAvatarStripVisible(true, false);
    features.elements.get("avatar-strip-window-btn").listeners.click.forEach((fn) => fn());
    features.elements.get("open-avatar-strip-window-btn").listeners.click.forEach((fn) => fn());
    assert.equal(features.openedWindows.length, 3, "both buttons route to the same window (focused, not duplicated)");
    assert.match(html, /id="avatar-strip-window-btn"[\s\S]*?id="avatar-strip"/, "corner icon sits in the avatar panel");
    assert.match(html, /id="open-avatar-strip-window-btn"/);
    assert.match(css, /\.avatar-strip-window-btn\s*\{[^}]*opacity:\s*0/s);
    assert.match(css, /\.avatar-panel:hover \.avatar-strip-window-btn[\s\S]*?opacity:\s*1/);
    assert.match(fs.readFileSync("public/overlay.css", "utf8"), /\.overlay-window-mode\s*\{[^}]*background:\s*#0d1729/s,
      "the detached window is opaque while the OBS source stays transparent");

    // J1 : murmures (interface). Le routage serveur est couvert par tests/whisper-routing.test.js.
    {
      const j1 = createClient();
      j1.setLocalIdentity("me", "Nobu", "ROOM");
      const audioStub = () => ({ volume: 1, muted: false, srcObject: { id: "s" }, play: () => Promise.resolve(), children: [], classList: new ClassList() });
      const findByClass = (node, className) => {
        if (node.classList && node.classList.contains(className)) return node;
        for (const child of node.children || []) {
          const found = findByClass(child, className);
          if (found) return found;
        }
        return null;
      };
      const bobRow = j1.createParticipantRow("bob", "Bob", audioStub());
      const carolRow = j1.createParticipantRow("carol", "Carol", audioStub());
      const myRow = j1.createParticipantRow("me", "Nobu");
      j1.participantRows.set("me", myRow);
      j1.participantRows.set("bob", bobRow);
      j1.participantRows.set("carol", carolRow);
      j1.syncChatTargets();
      const target = j1.elements.get("chat-target");
      const optionValues = () => target.children.map((option) => option.value);
      assert.deepEqual([...optionValues()], ["", "bob", "carol"], "destinataires = les autres participants, jamais soi-même");
      assert.equal(target.value, "", "par défaut le message va à tout le monde");

      // Bouton « Murmurer à … » : présent pour un pair distant seulement.
      const whisperButton = findByClass(bobRow, "participant-whisper-btn");
      assert(whisperButton, "un pair distant a un bouton Murmurer");
      assert.match(whisperButton.title, /Murmurer à Bob/);
      assert.equal(findByClass(myRow, "participant-whisper-btn"), null, "pas de murmure vers soi-même");
      assert.equal(j1.startWhisperTo("me"), false);
      assert.equal(j1.startWhisperTo("inconnu"), false);
      whisperButton.listeners.click.forEach((fn) => fn());
      assert.equal(target.value, "bob", "le bouton sélectionne le destinataire");
      assert.equal(j1.elements.get("chat-section").open, true, "le bouton ouvre le chat");
      assert.match(j1.elements.get("chat-input").placeholder, /Murmurer à Bob/);

      // Envoi : événement « whisper » vers le bon identifiant, jamais « chat-message ».
      const emittedNames = () => j1.emitted.map((item) => item.name);
      j1.elements.get("chat-input").value = "psst";
      j1.sendChatMessage();
      const lastEmit = j1.emitted[j1.emitted.length - 1];
      assert.equal(lastEmit.name, "whisper");
      assert.deepEqual(JSON.parse(JSON.stringify(lastEmit.payload)), { to: "bob", text: "psst" });
      assert.equal(emittedNames().includes("chat-message"), false, "un murmure ne part jamais sur le chat de salle");
      assert.equal(j1.elements.get("chat-input").value, "", "le champ est vidé après envoi");
      assert.equal(target.value, "bob", "on reste en conversation privée jusqu'à changement explicite");

      // Une image n'est pas envoyée en murmure.
      const emitsBefore = j1.emitted.length;
      j1.setPendingChatImage("data:image/png;base64,R0lGODlh");
      j1.elements.get("chat-input").value = "regarde";
      j1.sendChatMessage();
      assert.equal(j1.emitted.length, emitsBefore, "image + murmure : rien n'est envoyé");
      assert.match(j1.elements.get("chat-status").textContent, /images et fichiers ne sont pas envoyés en murmure/);
      j1.setPendingChatImage("");

      // Retour au chat de salle : « chat-message ».
      target.value = "";
      j1.elements.get("chat-input").value = "salut tous";
      j1.sendChatMessage();
      assert.equal(j1.emitted[j1.emitted.length - 1].name, "chat-message");

      // Réception : teinte distincte, mention du destinataire, jamais d'image.
      const log = j1.elements.get("chat-log");
      j1.handleIncomingWhisper({
        id: "w1", from: "bob", to: "me", name: "Bob", toName: "Nobu", text: "secret", timestamp: 1, private: true,
        image: "data:image/png;base64,R0lGODlh",
      });
      j1.handleIncomingWhisper({
        id: "w2", from: "me", to: "bob", name: "Nobu", toName: "Bob", text: "d'accord", timestamp: 2, private: true,
      });
      assert.equal(log.children.length, 2);
      const [received, sentCopy] = log.children;
      assert(received.classList.contains("whisper") && sentCopy.classList.contains("whisper"));
      assert.equal(received.querySelector(".chat-author").textContent, "Bob → toi");
      assert.equal(sentCopy.querySelector(".chat-author").textContent, "Nobu → Bob",
        "mon propre murmure affiche mon pseudo, pas « Toi » (session 30)");
      assert(received.querySelector(".chat-whisper-tag"), "l'étiquette « Murmure » est visible");
      assert.equal(received.querySelector(".chat-image"), null, "un murmure n'affiche jamais d'image");
      j1.handleIncomingWhisper({ id: "x", from: "bob", name: "Bob", text: "pas privé", timestamp: 3 });
      j1.handleIncomingWhisper({ id: "y", private: true, text: "sans émetteur" });
      assert.equal(log.children.length, 2, "un message non privé ou mal formé est ignoré par le canal murmure");

      // Reconnexion : l'historique du serveur n'efface pas les murmures déjà reçus.
      j1.renderChatHistory([{ id: "h1", from: "bob", name: "Bob", text: "historique", timestamp: 0 }]);
      assert.equal(log.children.length, 3);
      assert.equal(log.children.filter((node) => node.classList.contains("whisper")).length, 2,
        "les murmures survivent au rechargement de l'historique");
      assert.equal(log.children[0].classList.contains("whisper"), false, "l'historique public passe d'abord");

      // Le destinataire part : retour automatique à « Tout le monde ».
      target.value = "bob";
      j1.removePeer("bob");
      assert.deepEqual([...optionValues()], ["", "carol"]);
      assert.equal(target.value, "", "un destinataire parti ne reste pas sélectionné");
      assert.equal(j1.elements.get("chat-status").textContent, "", "plus de message de statut : le départ est annoncé dans le fil");

      // Quitter l'appel remet tout à zéro.
      target.value = "carol";
      j1.clearChat();
      assert.equal(target.value, "");
      assert.equal(log.children.length, 0, "quitter la salle efface aussi les murmures");
    }

    const j1Markup = html;
    assert.match(j1Markup, /id="chat-target"[\s\S]*?<option value="">Tout le monde<\/option>[\s\S]*?id="chat-form"/);
    assert.match(css, /\.chat-message\.whisper\s*\{[^}]*border-style:\s*dashed/s);
    assert.match(fs.readFileSync("server.js", "utf8"), /socket\.on\("whisper"/);

    // G11 / K1 : classes d'affichage et d'économie.
    const screen = features.elements.get("call-screen");
    features.setAvatarStripVisible(false, false);
    assert(screen.classList.contains("avatar-strip-hidden"));
    features.setAvatarStripVisible(true, false);
    assert(!screen.classList.contains("avatar-strip-hidden"));
    features.setEcoMode(true, false);
    assert(screen.classList.contains("eco-mode"));
    features.setEcoMode(false, false);
    assert(!screen.classList.contains("eco-mode"));
    assert.match(css, /\.avatar-strip-hidden \.avatar-strip \.avatar-tile:not\(#local-tile\)\s*\{\s*display:\s*none/,
      "hiding the strip must keep the local tile (it holds the mic/camera buttons)");
    assert.match(css, /\.eco-mode \*[\s\S]*?animation:\s*none !important/);

    // I1 : rail redimensionnable, borné, persistant.
    features.setRailWidth(10);
    assert.equal(features.layoutPreferences().railWidth, 210);
    features.setRailWidth(9999);
    assert.equal(features.layoutPreferences().railWidth, 520);
    features.setRailWidth(333, true);
    assert.equal(features.layoutPreferences().railWidth, 333);
    assert.equal(features.callLayout.style.values["--rail-width"], "333px");
    assert.match(html, /id="rail-resizer"[^>]*role="separator"/);
    assert.match(css, /\.rail-resizer\s*\{[^}]*cursor:\s*col-resize/s);

    // H1 / H2 : zoom molette et double-clic sur une tuile de partage.
    const video = new Element("video");
    const tile = new Element("tile");
    tile.dataset.shareKey = "remote-test-0";
    tile.querySelector = (selector) => (selector.includes("video") ? video : null);
    tile.getBoundingClientRect = () => ({ left: 100, top: 50, width: 400, height: 300 });
    let prevented = 0;
    const wheel = (deltaY) => features.handleShareTileWheel(tile, {
      target: tile, deltaY, clientX: 300, clientY: 200, preventDefault: () => { prevented += 1; },
    });
    wheel(-100);
    wheel(-100);
    wheel(-100);
    const zoomed = features.shareTileZoom.get(tile);
    assert(zoomed.scale > 1.4 && zoomed.scale < 4, "wheel up zooms in");
    assert(zoomed.x <= 0 && zoomed.y <= 0, "zoomed content must stay covering the tile");
    assert.match(video.style.transform, /scale\(/);
    assert(tile.classList.contains("share-zoomed"));
    assert.equal(prevented, 3, "the wheel event must be consumed");
    for (let index = 0; index < 40; index += 1) wheel(-100);
    assert.equal(features.shareTileZoom.get(tile).scale, 4, "zoom is capped at 4x");
    for (let index = 0; index < 60; index += 1) wheel(100);
    assert.equal(features.shareTileZoom.get(tile).scale, 1, "zoom out never goes below 1x");
    wheel(-100);
    features.handleShareTileDoubleClick(tile, { target: tile });
    assert.equal(features.shareTileZoom.get(tile).scale, 1, "double-click on a zoomed tile resets the zoom");
    assert.equal(video.style.transform, "");

    features.shareLayouts.set("remote-test-0", { x: 0.1, y: 0.1, w: 0.4, h: 0.4, manual: true });
    features.handleShareTileDoubleClick(tile, { target: tile });
    assert(tile.classList.contains("share-maximized"), "double-click maximizes the tile");
    assert.deepEqual(
      { ...features.shareLayouts.get("remote-test-0") },
      { x: 0, y: 0, w: 1, h: 1, manual: true }
    );
    features.handleShareTileDoubleClick(tile, { target: tile });
    assert(!tile.classList.contains("share-maximized"), "second double-click restores the tile");
    assert.equal(features.shareLayouts.get("remote-test-0").w, 0.4, "the previous layout is restored");
    features.handleShareTileDoubleClick(tile, { target: tile });
    features.restoreShareTile(tile);
    assert(!tile.classList.contains("share-maximized"), "Escape path restores the tile");
    const button = new Element("button");
    button.closest = () => button;
    features.handleShareTileDoubleClick(tile, { target: button });
    assert(!tile.classList.contains("share-maximized"), "controls inside a tile do not trigger maximize");
    assert.match(doc, /tile\.addEventListener\("dblclick"/);
    assert.match(doc, /tile\.addEventListener\("wheel"/);
  }


  // --- Session 2 : H3 épinglage, H4/I2 masquage, PF-1/PF-2 presets de performance ---
  {
    const lot = createClient();
    const css = fs.readFileSync("public/style.css", "utf8");
    const html = fs.readFileSync("public/index.html", "utf8");
    const makeTile = (key) => {
      const tile = new Element("tile");
      tile.dataset.shareKey = key;
      tile.className = "video-tile share-tile";
      return tile;
    };

    // O6 : l'épinglage d'écran est retiré (plus de layout épinglé, plus de bouton).
    const a = makeTile("a");
    const b = makeTile("b");
    const c = makeTile("c");
    const clientSource = fs.readFileSync("public/client.js", "utf8");
    assert(!/toggleSharePin|computePinnedLayouts|share-pinned/.test(clientSource), "pin code removed");
    assert(!/share-pin-btn|share-pinned/.test(css), "pin styles removed");
    b.dataset.pinned = "true";
    const autoLayouts = lot.computeAutoShareLayouts([a, b, c], { width: 1200 });
    assert(autoLayouts.length >= 3, "layouts are still computed for every tile");
    assert.notEqual(autoLayouts[1].w, 0.72, "a stale pinned flag no longer changes the layout");
    assert.match(html, /id="hidden-shares-tray"/);
    assert.match(css, /\.share-user-hidden\s*\{\s*display:\s*none !important/);

    // H4 / I2 : masquage total et préférence « voir mon partage ».
    lot.setOwnShareVisible(false, false);
    assert.equal(lot.ownShareVisible(), false);
    lot.setOwnShareVisible(true, false);
    assert.equal(lot.ownShareVisible(), true);

    // PF-1 / PF-2 : le preset règle capture, débit max et mode éco.
    const screen = lot.elements.get("call-screen");
    lot.applyPerformancePreset("eco", { persist: false });
    assert.equal(lot.performancePresetName(), "eco");
    assert.equal(lot.performanceBitrateCap(), 600000);
    assert.equal(lot.elements.get("screen-resolution").value, "540");
    assert.equal(lot.elements.get("screen-frame-rate").value, "15");
    assert(screen.classList.contains("eco-mode"), "Économe enables the eco mode");
    lot.applyPerformancePreset("quality", { persist: false });
    assert.equal(lot.performanceBitrateCap(), 4000000);
    assert.equal(lot.elements.get("screen-resolution").value, "1080");
    assert(!screen.classList.contains("eco-mode"));
    lot.applyPerformancePreset("balanced", { persist: false });
    assert.equal(lot.elements.get("screen-frame-rate").value, "24");

    // Le débit max est réellement appliqué aux senders des spectateurs, y compris sans demande de qualité.
    const track = new MediaTrack("video", "perf-share");
    const sender = new Sender(track);
    lot.shareSenders.set("viewer", [sender]);
    lot.applyPerformancePreset("eco", { persist: false });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(sender.parameters.encodings[0].maxBitrate, 600000,
      "the preset bitrate cap must reach existing viewers' senders");
    // Une qualité 1080p demandée par un spectateur ne dépasse jamais le plafond du preset.
    await lot.applyShareQualityForViewer("viewer", 0, "1080");
    assert(sender.parameters.encodings[0].maxBitrate <= 600000, "viewer quality cannot exceed the cap");
    // Un nouveau pair reçoit le plafond via reapplyPendingShareQualities.
    const lateSender = new Sender(new MediaTrack("video", "late-share"));
    lot.shareSenders.set("late", [lateSender]);
    lot.reapplyPendingShareQualities();
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(lateSender.parameters.encodings[0].maxBitrate, 600000,
      "new peers must also be capped");
    // « Personnalisé » retire le plafond.
    lot.applyPerformancePreset("custom", { persist: false });
    assert.equal(lot.performanceBitrateCap(), 0);
    // Un changement manuel de résolution repasse en personnalisé.
    lot.applyPerformancePreset("balanced", { persist: false });
    lot.markPerformancePresetCustom();
    assert.equal(lot.performancePresetName(), "custom");
    // Session 7 : le sélecteur « Performance de mon partage » est retiré (doublon avec « Qualité de mon partage »).
    assert.doesNotMatch(html, /id="performance-preset"/);
  }

  // --- Session 4 : lots L à Q (Deafen, porte de bruit, plein écran, 1 FPS, réglages, styles) ---
  {
    const lot = createClient();
    const html = fs.readFileSync("public/index.html", "utf8");
    const css = fs.readFileSync("public/style.css", "utf8");
    const source = fs.readFileSync("public/client.js", "utf8");

    // N3 : 1 FPS disponible, Q1 : barre de défilement discrète, O5 : bouton dans un coin.
    assert.match(html, /<option value="1">1 FPS/);
    assert.match(source, /SHARE_FPS_VALUES = \{ auto: null, "1": 1,/);
    assert.match(css, /scrollbar-width:\s*thin/);
    assert.match(css, /::-webkit-scrollbar-thumb/);
    assert.match(css, /\.share-optimize-btn\s*\{[^}]*top:\s*8px/s);
    // Q6 : le volume d'un participant n'est plus à demi transparent.
    assert.match(css, /\.participant-volume-row\s*\{[^}]*opacity:\s*1/s);
    // L2 : aucun fond opaque derrière un avatar.
    assert.match(css, /\.avatar-strip \.avatar-tile\.speaking[\s\S]*?background:\s*transparent/);
    // M1 : réglages regroupés (les limiteurs réseau/CPU ont été retirés en session 13).
    ["display", "pip", "tools", "sounds", "chat-look", "devices", "camera", "mic-filters", "share-quality",
      "return-quality", "received-quality", "profile"].forEach((name) => {
      assert.match(html, new RegExp(`data-settings-section="${name}"`), `group ${name}`);
    });
    assert.doesNotMatch(html, /data-settings-section="limiters"/);
    // N5 / N1 / N2 / Q4 : libellés sans ambiguïté.
    assert.match(html, /Normalisation automatique de mon micro \(envoi\)/);
    assert.doesNotMatch(html, /Performance de mon partage/);
    assert.match(html, /Qualité de mon partage \(envoi\)/);
    assert.match(html, /Prévenir par notification système si un micro ou un casque est débranché/);

    // L5 : Deafen coupe tout le son reçu, mémorise le muet par utilisateur, et se diffuse.
    assert.match(html, /id="deafen-btn"/);
    const audio = new Element("audio");
    audio.muted = false;
    lot.remoteAudio.set("p1", audio);
    assert.equal(lot.isDeafened(), false);
    lot.setDeafened(true);
    assert.equal(lot.isDeafened(), true);
    assert.equal(audio.muted, true, "deafen mutes remote audio");
    assert(lot.elements.get("deafen-btn").classList.contains("danger"));
    assert.equal(lot.toggleAudioMute("p1", audio), true, "per-user mute during deafen is remembered");
    lot.setDeafened(false);
    assert.equal(audio.muted, true, "per-user mute restored after deafen");
    assert(!lot.elements.get("deafen-btn").classList.contains("danger"));
    lot.toggleAudioMute("p1", audio);
    assert.equal(audio.muted, false);
    lot.toggleDeafen();
    assert.equal(audio.muted, true);
    lot.toggleDeafen();
    assert.equal(audio.muted, false, "sound back exactly as before the deafen");

    // États mute / deafen reçus des autres et pastilles.
    lot.handlePeerStateMessage("p1", JSON.stringify({ type: "audio-state", muted: true, deafened: false }));
    assert.equal(lot.remoteAudioStates.get("p1").muted, true);
    const tile = new Element("tile");
    lot.renderStateBadges(tile, { muted: true });
    assert.match(tile.querySelector(".avatar-state-badges").children[0].children[0].textContent, /muet/);
    lot.renderStateBadges(tile, { deafened: true });
    assert.match(tile.querySelector(".avatar-state-badges").children[0].children[0].textContent, /sourd/);
    lot.renderStateBadges(tile, {});
    assert.equal(tile.querySelector(".avatar-state-badges"), null);

    // M3 : porte de bruit (réglages, bornes, réouverture à la désactivation).
    const gateEnabled = lot.elements.get("noise-gate-enabled");
    const gateThreshold = lot.elements.get("noise-gate-threshold");
    gateEnabled.checked = true;
    gateThreshold.value = "20";
    lot.updateNoiseGateFromControls();
    assert.deepEqual({ ...lot.noiseGateState() }, { enabled: true, threshold: 20 });
    gateThreshold.value = "999";
    lot.updateNoiseGateFromControls();
    assert.equal(lot.noiseGateState().threshold, 60, "threshold is bounded");
    lot.setMicGateClosed(true);
    assert.equal(lot.isMicGateClosed(), true);
    gateEnabled.checked = false;
    lot.updateNoiseGateFromControls();
    assert.equal(lot.isMicGateClosed(), false, "disabling the gate reopens the microphone");

    // O1 : plein écran d'un partage.
    const shareTile = new Element("share");
    let fullscreenCalls = 0;
    shareTile.requestFullscreen = () => { fullscreenCalls += 1; return Promise.resolve(); };
    assert.equal(lot.toggleShareFullscreen(shareTile), true);
    const button = lot.createShareFullscreenButton(shareTile);
    button.listeners.click[0]({ stopPropagation() {} });
    assert.equal(fullscreenCalls, 2);
    assert.match(css, /\.share-fullscreen-btn\s*\{/);
  }

  // --- Session 7 : réception globale, zoom au clic milieu, plein écran (icône + survol) ---
  {
    const html = fs.readFileSync("public/index.html", "utf8");
    const css = fs.readFileSync("public/style.css", "utf8");
    const source = fs.readFileSync("public/client.js", "utf8");

    // Qualité du partage des participants (réception), sous « Qualité de mon partage ».
    assert.match(html, /Qualité du partage des participants \(réception\)/);
    assert.match(html, /id="received-share-quality"[\s\S]*?value="1080"[\s\S]*?value="140"/);
    assert.match(html, /id="received-share-fps"[\s\S]*?value="6"[\s\S]*?value="60"/);
    assert.match(source, /function applyReceivedShareDefault\(kind, value\)/);
    assert.match(source, /requestRemoteShareQuality\(peerId, shareSlot, receivedShareQualityDefault\)/,
      "new remote shares inherit the global reception quality");
    assert.match(source, /requestRemoteShareFps\(peerId, shareSlot, receivedShareFpsDefault\)/);

    // Zoom : clic milieu = déplacer l'image ; clic gauche = toujours déplacer la fenêtre.
    const dragStart = source.slice(source.indexOf("const startDrag = (event) => {"));
    const dragBody = dragStart.slice(0, dragStart.indexOf("const onMove"));
    assert.match(dragBody, /event\.button === 1[\s\S]*?isShareTileZoomed\(tile\)[\s\S]*?startSharePan\(tile, event\)/);
    assert.doesNotMatch(dragBody.slice(dragBody.indexOf("if (event.button !== 0) return;")), /startSharePan/,
      "left click must never pan the image: it always moves the tile");

    // Plein écran : icône SVG et options de survol seulement si la souris bouge.
    const fsTile = new Element("share");
    const lot0 = createClient();
    const fsButton = lot0.createShareFullscreenButton(fsTile);
    assert.equal(fsButton.textContent === "Plein écran", false, "the fullscreen button is an icon, not a word");
    assert.match(source, /addEventListener\("fullscreenchange", handleFullscreenChangeForMouse\)/);
    assert.match(source, /classList\.add\("mouse-active"\)/);
    assert.match(css, /\.share-tile:fullscreen:not\(\.mouse-active\)[\s\S]*?opacity:\s*0/);
  }

  // --- Session 7b / 13 : mode éco autonome (les limiteurs réseau et CPU ont été supprimés) ---
  {
    const lot = createClient();
    const html = fs.readFileSync("public/index.html", "utf8");
    const source = fs.readFileSync("public/client.js", "utf8");
    const tick = () => new Promise((resolve) => setImmediate(resolve));
    const screen = lot.elements.get("call-screen");

    // Interface : le mode éco existe, les anciens limiteurs ont disparu.
    assert.match(html, /id="eco-mode"/);
    assert.doesNotMatch(html, /limiter-upload|limiter-download|limiter-cpu|limiter-status/);
    assert.doesNotMatch(html, /Limiteurs \(réseau et CPU\)/);
    assert.doesNotMatch(html, /<script src="limiter\.js"><\/script>/);
    assert.doesNotMatch(source, /limiterLib|limiterSendLimits|limiterActive|limiterSample|limiterCpu|limiterReset/,
      "les limiteurs réseau/CPU ne doivent plus exister dans le client");

    // Envoi : 140p / 1 i/s / 200 kb/s sur les partages ET la caméra.
    const sender = new Sender(new MediaTrack("video", "eco-share"));
    const cameraSender = new Sender(new MediaTrack("video", "eco-camera"));
    lot.shareSenders.set("v1", [sender]);
    lot.videoSenders.set("v1", cameraSender);
    await lot.setEcoProfile(true, false);
    await tick();
    assert.deepEqual({ ...lot.ecoSendLimits() }, { maxBitrate: 200000, maxHeight: 140, maxFps: 1 });
    assert.equal(lot.ECO_TIER(), "140");
    assert.equal(lot.ECO_FPS(), 1);
    assert(screen.classList.contains("eco-mode"));
    assert.equal(sender.parameters.encodings[0].maxBitrate, 200000, "the eco cap reaches the share sender");
    assert.equal(sender.parameters.encodings[0].maxFramerate, 1);
    assert(Math.abs(sender.parameters.encodings[0].scaleResolutionDownBy - 540 / 140) < 1e-9,
      "the 540p share is scaled down to the 140p floor");
    assert.equal(cameraSender.parameters.encodings[0].maxBitrate, 200000, "the eco cap also reaches the camera");
    assert.equal(cameraSender.parameters.encodings[0].maxFramerate, 1);

    // Une qualité choisie plus basse que le plancher éco reste respectée.
    await lot.applyShareQualityForViewer("v1", 0, "240");
    assert.equal(sender.parameters.encodings[0].maxBitrate, 200000, "the eco floor caps the viewer quality");
    assert.equal(sender.parameters.encodings[0].maxFramerate, 1);
    await lot.applyShareQualityForViewer("v1", 0, "auto");

    // Coupure du mode éco : les plafonds sont retirés du partage et de la caméra.
    await lot.setEcoProfile(false, false);
    await tick();
    await tick();
    assert.equal(lot.ecoSendLimits(), null);
    assert.equal(screen.classList.contains("eco-mode"), false);
    assert.equal(sender.parameters.encodings[0].maxBitrate, undefined, "cap removed from the share");
    assert.equal(sender.parameters.encodings[0].maxFramerate, undefined);
    assert.equal(sender.parameters.encodings[0].scaleResolutionDownBy, 1);
    assert.equal(cameraSender.parameters.encodings[0].maxBitrate, undefined, "cap removed from the camera");

    // --- Réception : plancher appliqué à chaque partage, sans écraser le choix de l'utilisateur ---
    const grid = lot.elements.get("video-grid");
    grid.children = [];
    const tile = new Element("tile");
    const label = new Element("label");
    label.className = "share-label";
    label.dataset.peerId = "v1";
    label.dataset.shareSlot = "0";
    const qualitySelect = new Element("select");
    qualitySelect.className = "share-quality-select";
    qualitySelect.value = "720";
    const fpsSelect = new Element("select");
    fpsSelect.className = "share-fps-select";
    fpsSelect.value = "15";
    tile.append(label, qualitySelect, fpsSelect);
    tile.parentNode = grid;
    grid.children.push(tile);
    lot.remoteShareQualities.set("v1:0", "720");
    lot.remoteShareFps.set("v1:0", "15");

    await lot.setEcoProfile(true, false);
    await tick();
    assert.equal(lot.remoteShareQualities.get("v1:0"), "140", "received shares are lowered to 140p");
    assert.equal(lot.remoteShareFps.get("v1:0"), "1", "received shares are lowered to 1 FPS");
    assert.equal(qualitySelect.value, "140", "the tile selector follows the eco floor");
    assert.equal(fpsSelect.value, "1");
    assert(
      lot.emitted.some(({ name, payload }) =>
        name === "signal" && payload.data.type === "share-quality-request" &&
        payload.data.slot === 0 && payload.data.quality === "140"),
      "a share-quality-request is sent to the sender"
    );
    assert(
      lot.emitted.some(({ name, payload }) =>
        name === "signal" && payload.data.type === "share-fps-request" &&
        payload.data.slot === 0 && payload.data.fps === "1"),
      "a share-fps-request is sent to the sender"
    );

    // Coupure du mode éco : le choix d'origine (720p / 15 FPS) est rétabli.
    await lot.setEcoProfile(false, false);
    await tick();
    assert.equal(lot.remoteShareQualities.get("v1:0"), "720", "the user's choice comes back");
    assert.equal(lot.remoteShareFps.get("v1:0"), "15");
    assert.equal(qualitySelect.value, "720");
    assert.equal(fpsSelect.value, "15");
    grid.children = [];
  }
  console.log("Media mocks passed: audio-only startup, device switching, concurrent share add/remove/cap, late-peer track setup, and avatar import/validation/signaling.");
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
