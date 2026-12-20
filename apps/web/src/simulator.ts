interface SceneConfig {
  id: 'harbor' | 'cafe';
  label: string;
  title: string;
  episode: string;
  src: string;
  durationSec: number;
  startSec: number;
  captions: string[];
}

const SCENES: Record<'harbor' | 'cafe', SceneConfig> = {
  harbor: {
    id: 'harbor',
    label: 'Harbor',
    title: 'Harbor Watch',
    episode: 'S2 · E4  The Lighthouse Signal',
    src: './scenes/harbor.webp',
    durationSec: 54 * 60 + 12,
    startSec: 38 * 60 + 42,
    captions: [
      'That boat left the north pier before the fog rolled in.',
      'Keep your headlights off until the beacon sweeps past.',
      'If we wait ten more minutes, the tide cuts us off.',
    ],
  },
  cafe: {
    id: 'cafe',
    label: 'Cafe',
    title: 'Rain on Rue Montorgueil',
    episode: 'Film · 1h 48m',
    src: './scenes/cafe.webp',
    durationSec: 108 * 60,
    startSec: 26 * 60 + 18,
    captions: [
      'Two espressos, no rush. The train is delayed an hour.',
      'You always look out at the street when you are deciding.',
      'Tell me if you actually want to stay in Paris this winter.',
    ],
  },
};

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(rem)}` : `${m}:${pad(rem)}`;
}

export function initSimulator(): void {
  const player = document.getElementById('sim-player');
  const sceneImgBase = document.getElementById('sim-scene-img') as HTMLImageElement | null;
  const sceneImgCompare = document.getElementById('sim-scene-compare') as HTMLImageElement | null;
  const splitLine = document.getElementById('sim-split-line');
  const compareBtn = document.getElementById('sim-compare-btn');
  const rightBadge = document.getElementById('sim-compare-right-label');

  const titleEl = document.getElementById('sim-title');
  const episodeEl = document.getElementById('sim-episode');
  const subtitleText = document.getElementById('sim-subtitle-text');
  const timeCurrent = document.getElementById('sim-time-current');
  const timeTotal = document.getElementById('sim-time-total');
  const progressFill = document.getElementById('sim-progress-fill');

  const eyeBtn = document.getElementById('sim-native-btn');
  const eyeLabel = document.getElementById('sim-btn-label');
  const playBtn = document.getElementById('sim-play-btn');
  const playIcon = document.getElementById('sim-icon-play');
  const pauseIcon = document.getElementById('sim-icon-pause');

  const blurSlider = document.getElementById('sim-blur-slider') as HTMLInputElement | null;
  const blurVal = document.getElementById('sim-blur-val');
  const dimSlider = document.getElementById('sim-dim-slider') as HTMLInputElement | null;
  const dimVal = document.getElementById('sim-dim-val');
  const slidersWrap = document.getElementById('sim-sliders-wrap');
  const subtitleToggle = document.getElementById('sim-subtitles-toggle') as HTMLInputElement | null;
  const muteToggle = document.getElementById('sim-mute-toggle') as HTMLInputElement | null;
  const muteIndicator = document.getElementById('sim-mute-indicator');

  const presetButtons = document.querySelectorAll<HTMLButtonElement>('.preset-pill');
  const modeButtons = document.querySelectorAll<HTMLButtonElement>('.mode-tab');
  const sceneButtons = document.querySelectorAll<HTMLButtonElement>('.scene-tab');

  if (!player || !eyeBtn) return;

  // Preload both stills so switching scenes is instantaneous
  Object.values(SCENES).forEach((s) => {
    const img = new Image();
    img.src = s.src;
  });

  let activeScene: SceneConfig = SCENES.harbor;
  let elapsedSec = activeScene.startSec;
  let captionIdx = 0;
  let isBlurred = false;
  let isCompare = true; // Lead with the visual draggable split reveal right on load!
  let isPlaying = true;
  let renderMode: 'blur' | 'curtain' = 'blur';
  let blurAmount = 32;
  let brightness = 55;
  let hideSubtitles = true;
  let muteOnBlur = false;
  let splitPct = 50;
  let isDraggingSplit = false;

  function applySplit(pct: number) {
    splitPct = Math.max(4, Math.min(96, pct));
    player?.style.setProperty('--split-pos', `${splitPct.toFixed(1)}%`);
  }

  function applyFilterVars() {
    const ratio = (brightness / 100).toFixed(2);
    const filterValue =
      blurAmount > 0
        ? `blur(${blurAmount}px) brightness(${ratio})`
        : brightness < 100
          ? `brightness(${ratio})`
          : 'none';
    document.documentElement.style.setProperty('--sim-blur-amount', `${blurAmount}px`);
    document.documentElement.style.setProperty('--sim-dim-brightness', ratio);
    document.documentElement.style.setProperty('--sim-video-filter', filterValue);

    if (blurVal) blurVal.textContent = `${blurAmount}px`;
    if (dimVal) dimVal.textContent = `${brightness}%`;
    if (blurSlider) blurSlider.value = String(blurAmount);
    if (dimSlider) dimSlider.value = String(brightness);
  }

  function updateVisuals() {
    if (!player || !eyeBtn) return;

    const isCurtain = renderMode === 'curtain';
    player.classList.toggle('is-blurred', isBlurred);
    player.classList.toggle('is-compare', isCompare);
    player.classList.toggle('is-curtain', isCurtain && (isBlurred || isCompare));
    player.classList.toggle('hide-subtitles', hideSubtitles);
    player.classList.toggle('is-paused', !isPlaying);

    if (compareBtn) {
      compareBtn.dataset.active = isCompare ? 'true' : 'false';
      compareBtn.setAttribute('aria-pressed', isCompare ? 'true' : 'false');
    }

    if (rightBadge) {
      rightBadge.textContent = isCurtain ? 'Curtain' : 'Blurred';
    }

    const eyeOn = isBlurred && !isCompare;
    eyeBtn.classList.toggle('active', eyeOn);
    eyeBtn.setAttribute('aria-pressed', eyeOn ? 'true' : 'false');
    eyeBtn.title = eyeOn ? 'Show video (B)' : 'Blur video (B)';
    eyeBtn.setAttribute('aria-label', eyeOn ? 'Show video (B)' : 'Blur video (B)');

    if (eyeLabel) {
      eyeLabel.textContent = eyeOn ? 'Show' : 'Blur';
    }

    if (playIcon && pauseIcon) {
      playIcon.classList.toggle('hidden', isPlaying);
      pauseIcon.classList.toggle('hidden', !isPlaying);
    }

    if (muteIndicator) {
      muteIndicator.classList.toggle('hidden', !(eyeOn && muteOnBlur));
    }

    if (slidersWrap) {
      slidersWrap.classList.toggle('opacity-45', isCurtain);
    }
    if (blurSlider) blurSlider.disabled = isCurtain;
    if (dimSlider) dimSlider.disabled = isCurtain;

    modeButtons.forEach((b) => {
      b.dataset.active = b.dataset.mode === renderMode ? 'true' : 'false';
    });
  }

  function updateClock() {
    if (timeCurrent) timeCurrent.textContent = formatTime(elapsedSec);
    if (timeTotal) timeTotal.textContent = formatTime(activeScene.durationSec);
    if (progressFill) {
      const pct = Math.min(100, (elapsedSec / activeScene.durationSec) * 100);
      progressFill.style.width = `${pct.toFixed(2)}%`;
    }
    if (subtitleText) {
      subtitleText.textContent = activeScene.captions[captionIdx % activeScene.captions.length];
    }
  }

  function toggleBlur() {
    if (isCompare) {
      isCompare = false;
      isBlurred = true;
    } else {
      isBlurred = !isBlurred;
    }
    updateVisuals();
  }

  function togglePlay() {
    isPlaying = !isPlaying;
    updateVisuals();
  }

  function setPresetActive(presetId: string | null) {
    presetButtons.forEach((b) => {
      b.dataset.active = b.dataset.preset === presetId ? 'true' : 'false';
    });
  }

  // Draggable Clear <-> Blur split divider
  const updateSplitFromClientX = (clientX: number) => {
    const rect = player.getBoundingClientRect();
    if (!rect.width) return;
    applySplit(((clientX - rect.left) / rect.width) * 100);
  };

  if (splitLine) {
    splitLine.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      isDraggingSplit = true;
      splitLine.setPointerCapture(e.pointerId);
      updateSplitFromClientX(e.clientX);
    });

    splitLine.addEventListener('pointermove', (e) => {
      if (!isDraggingSplit) return;
      updateSplitFromClientX(e.clientX);
    });

    const endDrag = (e: PointerEvent) => {
      if (!isDraggingSplit) return;
      isDraggingSplit = false;
      try {
        splitLine.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
    };

    splitLine.addEventListener('pointerup', endDrag);
    splitLine.addEventListener('pointercancel', endDrag);
  }

  // Allow clicking anywhere on the upper frame during Compare mode to snap divider
  player.addEventListener('pointerdown', (e) => {
    if (!isCompare) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button') || target?.closest('#sim-split-line')) return;
    isDraggingSplit = true;
    player.setPointerCapture(e.pointerId);
    updateSplitFromClientX(e.clientX);
  });

  player.addEventListener('pointermove', (e) => {
    if (!isDraggingSplit || !isCompare) return;
    updateSplitFromClientX(e.clientX);
  });

  player.addEventListener('pointerup', (e) => {
    if (!isDraggingSplit) return;
    isDraggingSplit = false;
    try {
      player.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if not captured by player
    }
  });

  compareBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    isCompare = !isCompare;
    if (isCompare) {
      isBlurred = false;
      applySplit(50);
    }
    updateVisuals();
    compareBtn.blur();
  });

  // Eye button releases focus so Spacebar stays mapped to Play/Pause
  eyeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    toggleBlur();
    eyeBtn.blur();
  });

  playBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    togglePlay();
    playBtn.blur();
  });

  // Keyboard shortcuts: B (toggle blur, layout-independent, no repeat spam) & Space (play/pause)
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.isComposing) return;
    const activeEl = document.activeElement;
    if (
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        (activeEl as HTMLElement).isContentEditable)
    ) {
      return;
    }

    const isB =
      (e.key.toLowerCase() === 'b' || e.code === 'KeyB') &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey &&
      !e.shiftKey;

    if (isB) {
      e.preventDefault();
      toggleBlur();
      return;
    }

    if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const tag = activeEl?.tagName;
      if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return;
      const rect = player.getBoundingClientRect();
      const inView = rect.top < window.innerHeight * 0.9 && rect.bottom > window.innerHeight * 0.1;
      if (inView) {
        e.preventDefault();
        togglePlay();
      }
    }
  });

  // Sliders
  blurSlider?.addEventListener('input', () => {
    blurAmount = Number(blurSlider.value);
    setPresetActive(null);
    applyFilterVars();
    if (!isCompare && !isBlurred) {
      isBlurred = true;
      updateVisuals();
    }
  });

  dimSlider?.addEventListener('input', () => {
    brightness = Number(dimSlider.value);
    setPresetActive(null);
    applyFilterVars();
    if (!isCompare && !isBlurred) {
      isBlurred = true;
      updateVisuals();
    }
  });

  subtitleToggle?.addEventListener('change', () => {
    hideSubtitles = subtitleToggle.checked;
    setPresetActive(null);
    updateVisuals();
  });

  muteToggle?.addEventListener('change', () => {
    muteOnBlur = muteToggle.checked;
    updateVisuals();
  });

  // Render mode switcher
  modeButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      renderMode = btn.dataset.mode === 'curtain' ? 'curtain' : 'blur';
      setPresetActive(null);
      if (!isCompare && !isBlurred) isBlurred = true;
      updateVisuals();
    });
  });

  // Presets
  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.dataset.preset;
      setPresetActive(preset || null);

      if (preset === 'light') {
        blurAmount = 14;
        brightness = 70;
        hideSubtitles = false;
        muteOnBlur = false;
        renderMode = 'blur';
      } else if (preset === 'standard') {
        blurAmount = 32;
        brightness = 55;
        hideSubtitles = true;
        muteOnBlur = false;
        renderMode = 'blur';
      } else if (preset === 'blackout') {
        blurAmount = 64;
        brightness = 0;
        hideSubtitles = true;
        muteOnBlur = true;
        renderMode = 'curtain';
      }

      if (subtitleToggle) subtitleToggle.checked = hideSubtitles;
      if (muteToggle) muteToggle.checked = muteOnBlur;
      applyFilterVars();
      if (!isCompare) isBlurred = true;
      updateVisuals();
    });
  });

  // Scene switcher
  sceneButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.scene === 'cafe' ? 'cafe' : 'harbor';
      activeScene = SCENES[key];
      elapsedSec = activeScene.startSec;
      captionIdx = 0;

      sceneButtons.forEach((s) => {
        s.dataset.active = s.dataset.scene === key ? 'true' : 'false';
      });

      if (sceneImgBase) sceneImgBase.src = activeScene.src;
      if (sceneImgCompare) sceneImgCompare.src = activeScene.src;
      if (titleEl) titleEl.textContent = activeScene.title;
      if (episodeEl) episodeEl.textContent = activeScene.episode;
      updateClock();
    });
  });

  // Playback clock & captions ticker
  window.setInterval(() => {
    if (!isPlaying) return;
    elapsedSec += 1;
    if (elapsedSec % 4 === 0) {
      captionIdx = (captionIdx + 1) % activeScene.captions.length;
    }
    if (elapsedSec >= activeScene.durationSec) {
      elapsedSec = activeScene.startSec;
    }
    updateClock();
  }, 1000);

  applySplit(50);
  applyFilterVars();
  updateClock();
  updateVisuals();
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', initSimulator);
}
