import { DOM_IDS, DOM_CLASSES } from './selectors';
import type { BlurSettings } from './types';

export const ICONS = {
  eyeOpen: `<svg class="${DOM_CLASSES.eyeOpen}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
  eyeOff: `<svg class="${DOM_CLASSES.eyeOff}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="pointer-events:none"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`,
} as const;

/**
 * Computes the CSS custom property values for a given settings snapshot.
 * When blurAmount is 0, emits `none` on the blur function to skip expensive GPU filter passes.
 */
export function computeStyleVars(settings: BlurSettings): Record<string, string> {
  const clampedBlur = Math.max(0, Math.min(80, Math.round(settings.blurAmount)));
  const clampedBrightness = Math.max(0, Math.min(100, Math.round(settings.brightness)));
  const brightnessRatio = (clampedBrightness / 100).toFixed(2);
  const videoFilter =
    clampedBlur > 0
      ? `blur(${clampedBlur}px) brightness(${brightnessRatio})`
      : clampedBrightness < 100
        ? `brightness(${brightnessRatio})`
        : 'none';

  return {
    '--nf-blur-amount': `${clampedBlur}px`,
    '--nf-dim-brightness': brightnessRatio,
    '--nf-video-filter': videoFilter,
  };
}

/**
 * Returns the static stylesheet text plus initial CSS variable defaults.
 * Crucially, we NEVER animate `filter: blur(...)` on `<video>` — animating Gaussian blur
 * radius across every frame stalls hardware-decoded / Widevine video frames and causes CC lag.
 */
export function generateStyles(settings: BlurSettings): string {
  const vars = computeStyleVars(settings);

  return `
    :root {
      --nf-blur-amount: ${vars['--nf-blur-amount']};
      --nf-dim-brightness: ${vars['--nf-dim-brightness']};
      --nf-video-filter: ${vars['--nf-video-filter']};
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

/**
 * Injects the stylesheet once, then updates only CSS custom properties on `:root`
 * so slider drags and settings updates never force full stylesheet reparsing on Netflix.
 */
export function injectOrUpdateStyles(settings: BlurSettings, doc: Document = document): HTMLStyleElement {
  let styleEl = doc.getElementById(DOM_IDS.style) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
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

/**
 * Removes custom CSS variables left on `:root` during teardown.
 */
export function removeStyleVars(doc: Document = document): void {
  const rootStyle = doc.documentElement?.style;
  if (!rootStyle) return;
  rootStyle.removeProperty('--nf-blur-amount');
  rootStyle.removeProperty('--nf-dim-brightness');
  rootStyle.removeProperty('--nf-video-filter');
}
