// ==UserScript==
// @name         Netflix Quick Blur
// @namespace    https://github.com/TryOmar/netflix-quick-blur
// @version      1.1.0
// @description  Instant native-feeling privacy, blur & dimming controls for Netflix.
// @author       TryOmar
// @match        https://www.netflix.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-idle
// @homepageURL  https://tryomar.github.io/netflix-quick-blur/
// @supportURL   https://github.com/TryOmar/netflix-quick-blur/issues
// @updateURL    https://tryomar.github.io/netflix-quick-blur/downloads/netflix-quick-blur.user.js
// @downloadURL  https://tryomar.github.io/netflix-quick-blur/downloads/netflix-quick-blur.user.js
// @license      MIT
// ==/UserScript==


"use strict";
(() => {
  // ../../packages/core/dist/index.mjs
  var DEFAULT_SETTINGS = {
    enabled: true,
    blurAmount: 32,
    brightness: 55,
    shortcutKey: "b",
    muteOnBlur: false,
    pauseOnBlur: false,
    hideSubtitlesOnBlur: true,
    autoBlurOnTabSwitch: false,
    showNativeButton: true,
    renderMode: "blur"
  };
  var PRESETS = {
    light: {
      name: "light",
      label: "Light Haze",
      description: "Subtle privacy veil preserving colors and context",
      settings: {
        blurAmount: 14,
        brightness: 70,
        hideSubtitlesOnBlur: false,
        muteOnBlur: false,
        pauseOnBlur: false,
        renderMode: "blur"
      }
    },
    standard: {
      name: "standard",
      label: "Balanced Veil",
      description: "Fast visual blur with instant caption hiding",
      settings: {
        blurAmount: 32,
        brightness: 55,
        hideSubtitlesOnBlur: true,
        muteOnBlur: false,
        pauseOnBlur: false,
        renderMode: "blur"
      }
    },
    blackout: {
      name: "blackout",
      label: "Total Blackout",
      description: "Zero-lag matte curtain with mute and pause",
      settings: {
        blurAmount: 64,
        brightness: 0,
        hideSubtitlesOnBlur: true,
        muteOnBlur: true,
        pauseOnBlur: true,
        renderMode: "curtain"
      }
    }
  };
  var SELECTORS = {
    controlsStandard: [
      '[data-uia="controls-standard"]',
      ".watch-video--bottom-controls-container",
      ".watch-video--controls-container"
    ],
    fullscreenButton: [
      'button[data-uia="control-fullscreen-enter"]',
      'button[data-uia="control-fullscreen-exit"]',
      '.button-nfControls[aria-label*="Full screen" i]',
      '.button-nfControls[aria-label*="Fullscreen" i]'
    ],
    video: [
      ".watch-video video",
      "video"
    ],
    subtitles: [
      ".player-timedtext",
      ".player-timedtext-text-container",
      '[data-uia="player-timedtext"]'
    ]
  };
  var DOM_IDS = {
    wrap: "nf-native-blur-wrap",
    btn: "nf-native-blur-btn",
    style: "nf-quick-blur-styles"
  };
  var DOM_CLASSES = {
    activeBody: "nf-quick-blur",
    curtainBody: "nf-quick-blur-curtain",
    activeBtn: "active",
    iconBox: "nf-blur-icon-box",
    eyeOpen: "nf-eye-open",
    eyeOff: "nf-eye-off"
  };
  function findFirstElement(selectorList, root = document) {
    for (const selector of selectorList) {
      const el = root.querySelector(selector);
      if (el) return el;
    }
    return null;
  }
  var ICONS = {
    eyeOpen: `<svg class="${DOM_CLASSES.eyeOpen}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
    eyeOff: `<svg class="${DOM_CLASSES.eyeOff}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`
  };
  function computeStyleVars(settings) {
    const clampedBlur = Math.max(0, Math.min(80, Math.round(settings.blurAmount)));
    const clampedBrightness = Math.max(0, Math.min(100, Math.round(settings.brightness)));
    const brightnessRatio = (clampedBrightness / 100).toFixed(2);
    const videoFilter = clampedBlur > 0 ? `blur(${clampedBlur}px) brightness(${brightnessRatio})` : clampedBrightness < 100 ? `brightness(${brightnessRatio})` : "none";
    return {
      "--nf-blur-amount": `${clampedBlur}px`,
      "--nf-dim-brightness": brightnessRatio,
      "--nf-video-filter": videoFilter
    };
  }
  function generateStyles(settings) {
    const vars = computeStyleVars(settings);
    return `
    :root {
      --nf-blur-amount: ${vars["--nf-blur-amount"]};
      --nf-dim-brightness: ${vars["--nf-dim-brightness"]};
      --nf-video-filter: ${vars["--nf-video-filter"]};
    }

    body.${DOM_CLASSES.activeBody}:not(.${DOM_CLASSES.curtainBody}) video {
      filter: var(--nf-video-filter, blur(32px) brightness(0.35)) !important;
      transition: none !important;
    }

    /*
     * Curtain mode is pure CSS: no injected DOM node inside Netflix's React tree.
     * The video is simply not painted, so there is no filter work at all.
     */
    body.${DOM_CLASSES.activeBody}.${DOM_CLASSES.curtainBody} video {
      opacity: 0 !important;
      filter: none !important;
      transition: none !important;
    }

    body.${DOM_CLASSES.activeBody}.${DOM_CLASSES.curtainBody},
    body.${DOM_CLASSES.activeBody}.${DOM_CLASSES.curtainBody} .watch-video,
    body.${DOM_CLASSES.activeBody}.${DOM_CLASSES.curtainBody} .watch-video--player-view {
      background-color: #0a0a0c !important;
    }

    /* Hide subtitles instantly without CSS transition lag or stale ghost cues */
    body.${DOM_CLASSES.activeBody}.nf-hide-subtitles .player-timedtext,
    body.${DOM_CLASSES.activeBody}.nf-hide-subtitles .player-timedtext-text-container,
    body.${DOM_CLASSES.activeBody}.nf-hide-subtitles [data-uia="player-timedtext"] {
      opacity: 0 !important;
      visibility: hidden !important;
      pointer-events: none !important;
      transition: none !important;
    }

    #${DOM_IDS.wrap} {
      display: flex;
      align-items: center;
      justify-content: center;
      margin-right: clamp(0.75rem, 1.8vw, 2rem);
      user-select: none;
    }

    #${DOM_IDS.wrap}.nf-hidden {
      display: none !important;
    }

    #${DOM_IDS.btn} {
      background: transparent;
      border: none;
      color: #ffffff;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      transition: transform 0.15s ease, color 0.15s ease;
    }

    #${DOM_IDS.btn}:hover {
      transform: scale(1.12);
    }

    #${DOM_IDS.btn} .${DOM_CLASSES.eyeOff} {
      display: none;
    }

    #${DOM_IDS.btn}.${DOM_CLASSES.activeBtn} {
      color: #e50914 !important;
    }

    #${DOM_IDS.btn}.${DOM_CLASSES.activeBtn} .${DOM_CLASSES.eyeOpen} {
      display: none;
    }

    #${DOM_IDS.btn}.${DOM_CLASSES.activeBtn} .${DOM_CLASSES.eyeOff} {
      display: block;
    }
  `;
  }
  function injectOrUpdateStyles(settings, doc = document) {
    let styleEl = doc.getElementById(DOM_IDS.style);
    if (!styleEl) {
      styleEl = doc.createElement("style");
      styleEl.id = DOM_IDS.style;
      styleEl.textContent = generateStyles(settings);
      (doc.head || doc.documentElement).appendChild(styleEl);
    }
    const rootStyle = doc.documentElement?.style;
    if (rootStyle) {
      const vars = computeStyleVars(settings);
      for (const [prop, value] of Object.entries(vars)) {
        if (rootStyle.getPropertyValue(prop) !== value) {
          rootStyle.setProperty(prop, value);
        }
      }
    }
    return styleEl;
  }
  function removeStyleVars(doc = document) {
    const rootStyle = doc.documentElement?.style;
    if (!rootStyle) return;
    rootStyle.removeProperty("--nf-blur-amount");
    rootStyle.removeProperty("--nf-dim-brightness");
    rootStyle.removeProperty("--nf-video-filter");
  }
  function updateButtonVisuals(isBlurred, shortcutKey, btn = typeof document !== "undefined" ? document.getElementById(DOM_IDS.btn) : null) {
    if (!btn) return;
    const blurredFlag = isBlurred ? "1" : "0";
    const normalizedKey = shortcutKey.trim().toUpperCase();
    if (btn.dataset.nfBlurred === blurredFlag && btn.dataset.nfShortcut === normalizedKey) {
      return;
    }
    btn.dataset.nfBlurred = blurredFlag;
    btn.dataset.nfShortcut = normalizedKey;
    btn.classList.toggle(DOM_CLASSES.activeBtn, isBlurred);
    btn.setAttribute("aria-pressed", isBlurred ? "true" : "false");
    const keyDisplay = normalizedKey ? ` (${normalizedKey})` : "";
    const label = isBlurred ? `Unblur Video${keyDisplay}` : `Blur Video${keyDisplay}`;
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }
  function createNativeButton(fsWrapper, fsBtn, isBlurred, shortcutKey, handlers) {
    const wrap = document.createElement("div");
    wrap.id = DOM_IDS.wrap;
    if (fsWrapper?.className) {
      wrap.className = fsWrapper.className;
    }
    const btn = document.createElement("button");
    btn.id = DOM_IDS.btn;
    btn.type = "button";
    btn.setAttribute("data-uia", "control-blur-toggle");
    if (fsBtn?.className) {
      btn.className = fsBtn.className;
    }
    const iconBox = document.createElement("div");
    iconBox.setAttribute("role", "presentation");
    const fsIconBox = fsBtn?.firstElementChild;
    iconBox.className = fsIconBox?.className ? `${fsIconBox.className} ${DOM_CLASSES.iconBox}` : DOM_CLASSES.iconBox;
    iconBox.innerHTML = `${ICONS.eyeOpen}${ICONS.eyeOff}`;
    btn.appendChild(iconBox);
    ["mousedown", "mouseup", "dblclick"].forEach((evt) => {
      btn.addEventListener(evt, (e) => e.stopPropagation());
    });
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      handlers.onToggle();
      btn.blur();
    });
    updateButtonVisuals(isBlurred, shortcutKey, btn);
    wrap.appendChild(btn);
    return wrap;
  }
  function injectIntoControlBar(isBlurred, shortcutKey, handlers, doc = document) {
    const existing = doc.getElementById(DOM_IDS.wrap);
    if (existing && existing.isConnected) {
      if (existing.classList.contains("nf-hidden")) {
        existing.classList.remove("nf-hidden");
      }
      updateButtonVisuals(isBlurred, shortcutKey, doc.getElementById(DOM_IDS.btn));
      return true;
    }
    const controlsStandard = findFirstElement(SELECTORS.controlsStandard, doc);
    if (!controlsStandard) return false;
    const fsBtn = findFirstElement(SELECTORS.fullscreenButton, controlsStandard);
    if (!fsBtn) return false;
    let fsWrapper = fsBtn;
    while (fsWrapper.parentElement && fsWrapper.parentElement !== controlsStandard && fsWrapper.parentElement.children.length === 1) {
      fsWrapper = fsWrapper.parentElement;
    }
    const rightControlsRow = fsWrapper.parentElement;
    if (!rightControlsRow) return false;
    const wrap = createNativeButton(fsWrapper, fsBtn, isBlurred, shortcutKey, handlers);
    rightControlsRow.insertBefore(wrap, fsWrapper);
    return true;
  }
  var IGNORED_ANCESTOR_SELECTORS = [
    `#${DOM_IDS.wrap}`,
    ".player-timedtext",
    '[data-uia="player-timedtext"]',
    ".watch-video--scrubber-container",
    '[data-uia="timeline"]'
  ];
  function isIgnoredNode(node) {
    if (!node) return false;
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || typeof el.closest !== "function") return false;
    for (const selector of IGNORED_ANCESTOR_SELECTORS) {
      if (el.closest(selector)) return true;
    }
    return false;
  }
  function hasRelevantMutation(mutations) {
    for (const m of mutations) {
      if (m.type !== "childList") continue;
      if (m.addedNodes.length === 0 && m.removedNodes.length === 0) continue;
      if (isIgnoredNode(m.target)) continue;
      let hasElementChange = false;
      for (let i = 0; i < m.addedNodes.length; i++) {
        if (m.addedNodes[i].nodeType === 1 && !isIgnoredNode(m.addedNodes[i])) {
          hasElementChange = true;
          break;
        }
      }
      if (!hasElementChange) {
        for (let i = 0; i < m.removedNodes.length; i++) {
          if (m.removedNodes[i].nodeType === 1 && !isIgnoredNode(m.removedNodes[i])) {
            hasElementChange = true;
            break;
          }
        }
      }
      if (hasElementChange) return true;
    }
    return false;
  }
  function createPlayerObserver(onMount, options = {}) {
    const target = options.target ?? document.body;
    const throttleMs = options.throttleMs ?? 200;
    let rafId = null;
    let timerId = null;
    let lastRunAt = 0;
    let disposed = false;
    const execute = () => {
      if (disposed) return;
      lastRunAt = Date.now();
      rafId = null;
      onMount();
    };
    const runScheduled = (immediate = false) => {
      if (disposed) return;
      const btn = typeof document !== "undefined" ? document.getElementById(DOM_IDS.btn) : null;
      const needsMount = !btn || !btn.isConnected;
      if (immediate || needsMount) {
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
        if (rafId === null) {
          rafId = requestAnimationFrame(execute);
        }
        return;
      }
      const elapsed = Date.now() - lastRunAt;
      if (elapsed >= throttleMs) {
        if (rafId === null) {
          rafId = requestAnimationFrame(execute);
        }
        return;
      }
      if (timerId === null) {
        timerId = setTimeout(() => {
          timerId = null;
          if (!disposed && rafId === null) {
            rafId = requestAnimationFrame(execute);
          }
        }, throttleMs - elapsed);
      }
    };
    const observer = new MutationObserver((mutations) => {
      if (options.isActive && !options.isActive()) return;
      if (!hasRelevantMutation(mutations)) return;
      runScheduled(false);
    });
    observer.observe(target, {
      childList: true,
      subtree: true
    });
    runScheduled(true);
    return {
      disconnect: () => {
        disposed = true;
        observer.disconnect();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (timerId !== null) {
          clearTimeout(timerId);
          timerId = null;
        }
      },
      trigger: () => runScheduled(true)
    };
  }
  var STORAGE_KEY_SETTINGS = "netflix_quick_blur_settings";
  var MEDIA_ACTION_COALESCE_MS = 80;
  var NetflixBlurEngine = class {
    settings = { ...DEFAULT_SETTINGS };
    storage;
    isTestEnv;
    isBlurred = false;
    hasCapturedMediaState = false;
    wasMutedBeforeBlur = false;
    wasPausedBeforeBlur = false;
    mediaActionTimer = null;
    observerController = null;
    keydownHandler = null;
    windowBlurHandler = null;
    visibilityChangeHandler = null;
    popstateHandler = null;
    unsubscribeStorage = null;
    constructor(options) {
      this.storage = options.storage;
      this.isTestEnv = options.isTestEnvironment ?? false;
    }
    async init() {
      const saved = await this.storage.get(
        STORAGE_KEY_SETTINGS,
        DEFAULT_SETTINGS
      );
      this.settings = { ...DEFAULT_SETTINGS, ...saved };
      if (typeof document !== "undefined") {
        injectOrUpdateStyles(this.settings);
      }
      this.bindEvents();
      if (typeof document !== "undefined" && typeof window !== "undefined") {
        this.observerController = createPlayerObserver(
          () => {
            this.handleDOMChange();
          },
          {
            // Skip all work on browse/search pages unless we still have something to clean up
            isActive: () => this.isWatchRoute() || this.isBlurred || document.getElementById(DOM_IDS.wrap) !== null
          }
        );
      }
      if (this.storage.subscribe) {
        this.unsubscribeStorage = this.storage.subscribe((key, newValue) => {
          if (key === STORAGE_KEY_SETTINGS && newValue && typeof newValue === "object") {
            this.applySettingsUpdate(newValue);
          }
        });
      }
    }
    getSettings() {
      return { ...this.settings };
    }
    getIsBlurred() {
      return this.isBlurred;
    }
    async updateSettings(newSettings) {
      this.applySettingsUpdate(newSettings);
      await this.storage.set(STORAGE_KEY_SETTINGS, this.settings);
    }
    applySettingsUpdate(newSettings) {
      this.settings = { ...this.settings, ...newSettings };
      if (!this.settings.enabled && this.isBlurred) {
        this.setBlur(false);
      }
      if (typeof document !== "undefined") {
        injectOrUpdateStyles(this.settings);
        if (this.isBlurred) {
          this.syncBodyClasses();
        }
        const wrap = document.getElementById(DOM_IDS.wrap);
        if (wrap) {
          wrap.classList.toggle("nf-hidden", !this.settings.showNativeButton);
        }
        updateButtonVisuals(this.isBlurred, this.settings.shortcutKey);
      }
    }
    syncBodyClasses() {
      if (typeof document === "undefined") return;
      document.body.classList.toggle(DOM_CLASSES.activeBody, this.isBlurred);
      document.body.classList.toggle(
        DOM_CLASSES.curtainBody,
        this.isBlurred && this.settings.renderMode === "curtain"
      );
      document.body.classList.toggle(
        "nf-hide-subtitles",
        this.isBlurred && this.settings.hideSubtitlesOnBlur
      );
    }
    toggleBlur() {
      this.setBlur(!this.isBlurred);
    }
    setBlur(state) {
      if (!this.settings.enabled && state) {
        return;
      }
      if (this.isBlurred === state) {
        return;
      }
      this.isBlurred = state;
      if (typeof document !== "undefined") {
        this.syncBodyClasses();
        updateButtonVisuals(this.isBlurred, this.settings.shortcutKey);
      }
      const video = typeof document !== "undefined" ? findFirstElement(SELECTORS.video) : null;
      if (!video) return;
      if (this.isBlurred && !this.hasCapturedMediaState) {
        this.wasMutedBeforeBlur = video.muted;
        this.wasPausedBeforeBlur = video.paused;
        this.hasCapturedMediaState = true;
      }
      if (this.settings.muteOnBlur) {
        video.muted = this.isBlurred ? true : this.wasMutedBeforeBlur;
      }
      if (this.mediaActionTimer !== null) {
        clearTimeout(this.mediaActionTimer);
        this.mediaActionTimer = null;
      }
      if (this.settings.pauseOnBlur) {
        const targetBlurred = this.isBlurred;
        const shouldRestorePaused = this.wasPausedBeforeBlur;
        this.mediaActionTimer = setTimeout(() => {
          this.mediaActionTimer = null;
          const activeVideo = typeof document !== "undefined" ? findFirstElement(SELECTORS.video) : null;
          if (!activeVideo) return;
          if (targetBlurred) {
            if (!activeVideo.paused) {
              activeVideo.pause();
            }
          } else if (!shouldRestorePaused && activeVideo.paused) {
            activeVideo.play().catch(() => {
            });
          }
        }, MEDIA_ACTION_COALESCE_MS);
      }
      if (!this.isBlurred) {
        this.hasCapturedMediaState = false;
      }
    }
    isWatchRoute() {
      if (this.isTestEnv) return true;
      if (typeof window === "undefined") return false;
      return window.location.pathname.startsWith("/watch");
    }
    handleDOMChange() {
      if (!this.isWatchRoute()) {
        if (this.isBlurred) {
          this.setBlur(false);
        }
        return;
      }
      if (!this.settings.showNativeButton) {
        const existing = document.getElementById(DOM_IDS.wrap);
        if (existing) existing.classList.add("nf-hidden");
        return;
      }
      injectIntoControlBar(this.isBlurred, this.settings.shortcutKey, {
        onToggle: () => this.toggleBlur()
      });
    }
    matchesShortcut(e) {
      const target = this.settings.shortcutKey.trim().toLowerCase();
      if (!target) return false;
      const parts = target.split("+").map((p) => p.trim());
      const mainKey = parts[parts.length - 1];
      const requiresAlt = parts.includes("alt");
      const requiresCtrl = parts.includes("ctrl") || parts.includes("control");
      const requiresShift = parts.includes("shift");
      const requiresMeta = parts.includes("meta") || parts.includes("cmd");
      if (e.altKey !== requiresAlt) return false;
      if (e.ctrlKey !== requiresCtrl) return false;
      if (e.shiftKey !== requiresShift) return false;
      if (e.metaKey !== requiresMeta) return false;
      if (e.key.toLowerCase() === mainKey) return true;
      if (mainKey.length === 1 && mainKey >= "a" && mainKey <= "z") {
        return e.code === `Key${mainKey.toUpperCase()}`;
      }
      return false;
    }
    bindEvents() {
      if (typeof document === "undefined" || typeof window === "undefined") return;
      this.keydownHandler = (e) => {
        if (e.repeat || e.isComposing) return;
        if (!this.isWatchRoute()) return;
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA" || activeEl.tagName === "SELECT" || activeEl.isContentEditable)) {
          return;
        }
        if (this.matchesShortcut(e)) {
          e.preventDefault();
          e.stopPropagation();
          this.toggleBlur();
        }
      };
      document.addEventListener("keydown", this.keydownHandler, true);
      this.windowBlurHandler = () => {
        if (this.settings.autoBlurOnTabSwitch && this.isWatchRoute()) {
          this.setBlur(true);
        }
      };
      window.addEventListener("blur", this.windowBlurHandler);
      this.visibilityChangeHandler = () => {
        if (document.hidden && this.settings.autoBlurOnTabSwitch && this.isWatchRoute()) {
          this.setBlur(true);
        }
      };
      document.addEventListener("visibilitychange", this.visibilityChangeHandler);
      this.popstateHandler = () => {
        this.handleDOMChange();
      };
      window.addEventListener("popstate", this.popstateHandler);
    }
    destroy() {
      if (this.mediaActionTimer !== null) {
        clearTimeout(this.mediaActionTimer);
        this.mediaActionTimer = null;
      }
      if (this.observerController) {
        this.observerController.disconnect();
        this.observerController = null;
      }
      if (this.unsubscribeStorage) {
        this.unsubscribeStorage();
        this.unsubscribeStorage = null;
      }
      if (typeof document !== "undefined") {
        if (this.keydownHandler) {
          document.removeEventListener("keydown", this.keydownHandler, true);
          this.keydownHandler = null;
        }
        if (this.windowBlurHandler) {
          window.removeEventListener("blur", this.windowBlurHandler);
          this.windowBlurHandler = null;
        }
        if (this.visibilityChangeHandler) {
          document.removeEventListener("visibilitychange", this.visibilityChangeHandler);
          this.visibilityChangeHandler = null;
        }
        if (this.popstateHandler) {
          window.removeEventListener("popstate", this.popstateHandler);
          this.popstateHandler = null;
        }
        document.body.classList.remove(
          DOM_CLASSES.activeBody,
          DOM_CLASSES.curtainBody,
          "nf-hide-subtitles"
        );
        const wrap = document.getElementById(DOM_IDS.wrap);
        if (wrap) wrap.remove();
        const styleEl = document.getElementById(DOM_IDS.style);
        if (styleEl) styleEl.remove();
        removeStyleVars();
      }
    }
  };

  // src/gmStorage.ts
  var GMStorageAdapter = class {
    hasGM() {
      return typeof GM_getValue === "function" && typeof GM_setValue === "function";
    }
    async get(key, defaultValue) {
      try {
        if (this.hasGM()) {
          const raw = GM_getValue(key, defaultValue);
          if (typeof raw === "string") {
            try {
              return JSON.parse(raw);
            } catch {
              return raw;
            }
          }
          return raw;
        }
        if (typeof window !== "undefined" && window.localStorage) {
          const raw = window.localStorage.getItem(key);
          if (raw !== null) {
            return JSON.parse(raw);
          }
        }
      } catch {
      }
      return defaultValue;
    }
    async set(key, value) {
      try {
        const serialized = JSON.stringify(value);
        if (this.hasGM()) {
          GM_setValue(key, serialized);
          return;
        }
        if (typeof window !== "undefined" && window.localStorage) {
          window.localStorage.setItem(key, serialized);
        }
      } catch {
      }
    }
  };

  // src/index.ts
  (async function initUserscript() {
    const storage = new GMStorageAdapter();
    const engine = new NetflixBlurEngine({ storage });
    await engine.init();
    if (typeof GM_registerMenuCommand === "function") {
      GM_registerMenuCommand("Toggle Blur (B)", () => {
        engine.toggleBlur();
      });
      GM_registerMenuCommand("Preset: Light Haze", async () => {
        await engine.updateSettings(PRESETS.light.settings);
      });
      GM_registerMenuCommand("Preset: Balanced Veil", async () => {
        await engine.updateSettings(PRESETS.standard.settings);
      });
      GM_registerMenuCommand("Preset: Total Blackout (Curtain)", async () => {
        await engine.updateSettings(PRESETS.blackout.settings);
      });
      GM_registerMenuCommand("Switch Mode: Blur / Solid Curtain", async () => {
        const current = engine.getSettings();
        await engine.updateSettings({
          renderMode: current.renderMode === "curtain" ? "blur" : "curtain"
        });
      });
      GM_registerMenuCommand("Toggle Mute on Blur", async () => {
        const current = engine.getSettings();
        await engine.updateSettings({ muteOnBlur: !current.muteOnBlur });
      });
      GM_registerMenuCommand("Toggle Hide Subtitles", async () => {
        const current = engine.getSettings();
        await engine.updateSettings({ hideSubtitlesOnBlur: !current.hideSubtitlesOnBlur });
      });
    }
  })();
})();
