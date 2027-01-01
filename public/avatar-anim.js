(function (global) {
  "use strict";

  // Réglages d'animation d'un avatar (lots A1, A2, A3).
  // Partagé entre l'appel (client.js) et l'overlay OBS (overlay.js).
  const STYLES = ["bounce", "pulse", "sway", "wiggle", "shake", "shakeh", "shakev", "random", "none"];
  const SPRING_MODES = ["zoom", "up", "both", "shakeh", "shakev"];
  const SPRING_ON = ["both", "in", "out"];
  const TRANS_MODES = ["jump", "settle", "instant"]; // changement de mouvement : saut vers le haut fondu dans le suivant | retour doux au neutre | immédiat
  const DEFAULTS = Object.freeze({
    style: "bounce",     // bounce | pulse | sway | wiggle | shake | shakeh (droite-gauche) | shakev (haut-bas) | random | none
    amplitude: 5,        // 1 à 20
    speed: 420,          // durée d'un aller simple en ms, 150 à 1500
    randomness: 35,      // % de variation aléatoire, 0 à 100
    spring: 10,          // % d'effet ressort à la transition, 0 à 100 (défaut session 30 : 10 %)
    springMs: 320,       // durée du ressort, 100 à 1000
    springMode: "up",    // zoom | up | both | shakeh | shakev : forme du ressort à la transition
    springOn: "in",      // both | in | out : transition concernée (in = repos -> parle, out = parle -> repos)
    dimOpacity: 68,      // opacité au repos en %, 20 à 100
    dimGray: 80,         // désaturation au repos en %, 0 à 100
    fadeIn: 180,         // durée de la transition vers « parle » en ms, 0 à 1500
    fadeOut: 180,        // durée de la transition vers « repos » en ms, 0 à 1500
    // Passage d'un mouvement à un autre (ex. repos « aléatoire » -> parole « pulsation »).
    transMode: "jump",   // jump | settle | instant
    transMs: 360,        // durée de la transition, 0 à 1000
    transLift: 14,       // hauteur du saut en px, 2 à 40
    // Animation au repos (mêmes styles que la parole ; « none » = aucune, comportement historique).
    idleStyle: "none",
    idleAmplitude: 3,    // 1 à 20
    idleSpeed: 1200,     // durée d'un aller simple en ms, 150 à 3000
    idleRandomness: 35,  // % de variation aléatoire, 0 à 100
  });

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.max(min, Math.min(max, Math.round(number)));
  }

  function normalize(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    return {
      style: STYLES.includes(source.style) ? source.style : DEFAULTS.style,
      amplitude: clampNumber(source.amplitude, 1, 20, DEFAULTS.amplitude),
      speed: clampNumber(source.speed, 150, 1500, DEFAULTS.speed),
      randomness: clampNumber(source.randomness, 0, 100, DEFAULTS.randomness),
      spring: clampNumber(source.spring, 0, 100, DEFAULTS.spring),
      springMs: clampNumber(source.springMs, 100, 1000, DEFAULTS.springMs),
      springMode: SPRING_MODES.includes(source.springMode) ? source.springMode : DEFAULTS.springMode,
      springOn: SPRING_ON.includes(source.springOn) ? source.springOn : DEFAULTS.springOn,
      dimOpacity: clampNumber(source.dimOpacity, 20, 100, DEFAULTS.dimOpacity),
      dimGray: clampNumber(source.dimGray, 0, 100, DEFAULTS.dimGray),
      fadeIn: clampNumber(source.fadeIn, 0, 1500, DEFAULTS.fadeIn),
      fadeOut: clampNumber(source.fadeOut, 0, 1500, DEFAULTS.fadeOut),
      transMode: TRANS_MODES.includes(source.transMode) ? source.transMode : DEFAULTS.transMode,
      transMs: clampNumber(source.transMs, 0, 1000, DEFAULTS.transMs),
      transLift: clampNumber(source.transLift, 2, 40, DEFAULTS.transLift),
      idleStyle: STYLES.includes(source.idleStyle) ? source.idleStyle : DEFAULTS.idleStyle,
      idleAmplitude: clampNumber(source.idleAmplitude, 1, 20, DEFAULTS.idleAmplitude),
      idleSpeed: clampNumber(source.idleSpeed, 150, 3000, DEFAULTS.idleSpeed),
      idleRandomness: clampNumber(source.idleRandomness, 0, 100, DEFAULTS.idleRandomness),
    };
  }

  function jitteredSpeed(anim) {
    if (anim.style !== "random" || !anim.randomness) return anim.speed;
    const spread = anim.randomness / 100;
    const factor = 1 + (Math.random() * 2 - 1) * spread * 0.8;
    return Math.max(120, Math.round(anim.speed * factor));
  }

  // Réglages réellement utilisés selon l'état : au repos avec une animation de repos, on substitue
  // style / amplitude / durée / variation par ceux du repos ; sinon ceux de la parole.
  function effectiveAnim(anim, speaking) {
    if (speaking || anim.idleStyle === "none") return anim;
    return Object.assign({}, anim, {
      style: anim.idleStyle,
      amplitude: anim.idleAmplitude,
      speed: anim.idleSpeed,
      randomness: anim.idleRandomness,
    });
  }

  function setVars(element, anim, speaking) {
    if (!element || !element.style || typeof element.style.setProperty !== "function") return;
    const style = element.style;
    style.setProperty("--av-amp", `${anim.amplitude}px`);
    style.setProperty("--av-amp-n", String(anim.amplitude));
    style.setProperty("--av-speed", `${jitteredSpeed(anim)}ms`);
    style.setProperty("--av-dim-opacity", String(anim.dimOpacity / 100));
    style.setProperty("--av-dim-gray", String(anim.dimGray / 100));
    style.setProperty("--av-fade", `${speaking ? anim.fadeIn : anim.fadeOut}ms`);
    style.setProperty("--av-spring-ms", `${anim.springMs}ms`);
    style.setProperty("--av-trans-ms", `${anim.transMs}ms`);
    style.setProperty("--av-trans-lift", `${anim.transLift}px`);
    style.setProperty("--av-spring-scale", String(1 + anim.spring / 400));
    style.setProperty("--av-spring-lift", `${Math.round(2 + anim.spring * 0.18)}px`);
  }

  // Arrêt / changement de style adouci : on fige la pose actuelle puis on la ramène doucement à la position
  // neutre (au lieu d'un saut brutal quand l'animation CSS est retirée). Sans effet hors navigateur.
  function settle(element, ms) {
    if (!element || !element.style || typeof global.getComputedStyle !== "function" || element.__avSettling) return;
    let current = "none";
    try { current = global.getComputedStyle(element).transform; } catch (error) { return; }
    if (!current || current === "none") return;
    const duration = Math.max(60, Math.min(220, Number(ms) || 160));
    element.__avSettling = true;
    const style = element.style;
    style.animation = "none";
    style.transition = "none";
    style.transform = current;
    if (typeof element.offsetWidth === "number") void element.offsetWidth;
    style.transition = `transform ${duration}ms cubic-bezier(0.37, 0, 0.63, 1), opacity var(--av-fade, 180ms) ease, filter var(--av-fade, 180ms) ease`;
    style.transform = "none";
    setTimeout(() => {
      element.__avSettling = false;
      style.removeProperty("animation");
      style.removeProperty("transition");
      style.removeProperty("transform");
    }, duration + 20);
  }

  // Session 30 : changement de mouvement sans délai. Le nouveau mouvement démarre aussitôt ; un saut vers le haut
  // (propriété « translate », composée avec la boucle) retombe lentement DANS le nouveau mouvement au lieu de
  // revenir brutalement au neutre.
  function playJump(element, ms) {
    if (!element.classList) return;
    element.classList.remove("avatar-trans-jump");
    if (typeof element.offsetWidth === "number") void element.offsetWidth;
    element.classList.add("avatar-trans-jump");
    clearTimeout(element.__avJumpTimer);
    element.__avJumpTimer = setTimeout(() => element.classList.remove("avatar-trans-jump"), ms + 60);
  }

  // Applique l'état à un ou plusieurs éléments (image + repli).
  //   options.animate : false quand l'option « animer » est coupée
  //   options.dim     : false quand « griser au repos » est coupé
  //   options.muteSpeech / options.muteIdle : désactivation LOCALE (réglage du spectateur) des animations
  //                     de parole / d'inactivité ; l'avatar reste affiché, seul le mouvement est coupé.
  function apply(elements, speaking, rawAnim, options) {
    const anim = normalize(rawAnim);
    const animate = !options || options.animate !== false;
    const dim = !options || options.dim !== false;
    const list = Array.isArray(elements) ? elements : [elements];
    const muteSpeech = Boolean(options && options.muteSpeech);
    const muteIdle = Boolean(options && options.muteIdle);
    const idleActive = !speaking && anim.idleStyle !== "none" && !muteIdle;
    const eff = effectiveAnim(anim, speaking);
    list.forEach((element) => {
      if (!element || !element.classList) return;
      setVars(element, eff, speaking);
      element.__avEff = eff;
      const wasSpeaking = element.dataset ? element.dataset.avSpeaking === "1" : null;
      // Parole : animée si l'option « animer » est active ; repos : animé si un style de repos est choisi.
      const active = Boolean((speaking && animate && !muteSpeech) || idleActive);
      const wasActive = element.classList.contains("avatar-bounce");
      const wasStyle = STYLES.find((name) => element.classList.contains(`avatar-anim-${name}`)) || "";
      const switching = wasActive && active && wasStyle !== eff.style;
      if (wasActive && !active) settle(element, speaking ? anim.fadeIn : anim.fadeOut);
      else if (switching && anim.transMode === "settle") settle(element, anim.transMs);
      else if (switching && anim.transMode === "jump" && anim.transMs > 0) playJump(element, anim.transMs);
      // « instant » : le nouveau mouvement démarre tout de suite, sans retour au neutre (pas de délai).
      element.classList.toggle("avatar-bounce", active);
      STYLES.forEach((name) => element.classList.toggle(`avatar-anim-${name}`, active && eff.style === name));
      element.classList.toggle("avatar-idle-dim", Boolean(!speaking && dim));
      // Ressort : rejoue une impulsion unique à chaque changement d'état.
      const directionOk = anim.springOn === "both" || (anim.springOn === "in" && speaking) || (anim.springOn === "out" && !speaking);
      const springOn = anim.spring > 0 && directionOk && wasSpeaking !== null && wasSpeaking !== Boolean(speaking);
      if (element.dataset) element.dataset.avSpeaking = speaking ? "1" : "0";
      SPRING_MODES.forEach((mode) => element.classList.toggle(`avatar-spring-${mode}`, mode === anim.springMode));
      if (anim.spring > 0 && !(muteSpeech && muteIdle)) {
        if (springOn) {
          element.classList.remove("avatar-spring");
          if (typeof element.offsetWidth === "number") void element.offsetWidth; // relance l'animation
          element.classList.add("avatar-spring");
          // L'impulsion est jouée une fois : on retire la classe à la fin pour qu'elle ne rejoue pas au prochain changement de style.
          clearTimeout(element.__avSpringTimer);
          element.__avSpringTimer = setTimeout(() => element.classList.remove("avatar-spring"), anim.springMs + 60);
        }
      } else {
        element.classList.remove("avatar-spring");
      }
      // Variation aléatoire : nouvelle durée à chaque itération du style « aléatoire ».
      if (typeof element.addEventListener === "function" && !element.__avRandomBound) {
        element.__avRandomBound = true;
        element.addEventListener("animationiteration", () => {
          if (element.classList.contains("avatar-anim-random") && element.style && element.__avEff) {
            element.style.setProperty("--av-speed", `${jitteredSpeed(element.__avEff)}ms`);
          }
        });
      }
    });
    return anim;
  }

  // L5 : choix de l'image selon l'état. Priorité : sourd > muet > parle > repos.
  // `deafenedImage` / `mutedImage` sont facultatives : sans image dédiée, on retombe sur
  // l'ancien comportement (parle / repos).
  function pickImage(profile, state) {
    const p = profile || {};
    const s = state || {};
    if (s.deafened && p.deafenedImage) return p.deafenedImage;
    if ((s.muted || s.deafened) && p.mutedImage) return p.mutedImage;
    const speaking = Boolean(s.speaking);
    return speaking ? p.talking || p.idle || "" : p.idle || p.talking || "";
  }

  const api = { STYLES, SPRING_MODES, SPRING_ON, TRANS_MODES, DEFAULTS, normalize, apply, jitteredSpeed, effectiveAnim, pickImage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.AvatarAnim = api;
})(typeof window !== "undefined" ? window : globalThis);
