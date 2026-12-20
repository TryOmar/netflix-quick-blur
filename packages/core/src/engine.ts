import { DEFAULT_SETTINGS, type BlurSettings } from './types';
import { DOM_CLASSES, DOM_IDS, SELECTORS, findFirstElement } from './selectors';
import { injectOrUpdateStyles, removeStyleVars } from './styles';
import {
  injectIntoControlBar,
  updateButtonVisuals,
} from './nativeButton';
import { createPlayerObserver, type ObserverController } from './observer';
import type { StorageAdapter } from './storage';

export const STORAGE_KEY_SETTINGS = 'netflix_quick_blur_settings';

/** Delay before calling video.pause()/play() so rapid B taps never stall MSE/Widevine. */
const MEDIA_ACTION_COALESCE_MS = 80;

export interface EngineOptions {
  storage: StorageAdapter;
  isTestEnvironment?: boolean;
}

export class NetflixBlurEngine {
  private settings: BlurSettings = { ...DEFAULT_SETTINGS };
  private storage: StorageAdapter;
  private isTestEnv: boolean;
  private isBlurred = false;
  private hasCapturedMediaState = false;
  private wasMutedBeforeBlur = false;
  private wasPausedBeforeBlur = false;
  private mediaActionTimer: ReturnType<typeof setTimeout> | null = null;
  private observerController: ObserverController | null = null;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private windowBlurHandler: (() => void) | null = null;
  private visibilityChangeHandler: (() => void) | null = null;
  private popstateHandler: (() => void) | null = null;
  private unsubscribeStorage: (() => void) | null = null;

  constructor(options: EngineOptions) {
    this.storage = options.storage;
    this.isTestEnv = options.isTestEnvironment ?? false;
  }

  public async init(): Promise<void> {
    // Load persisted settings merged safely with defaults for forward-compatible schema updates
    const saved = await this.storage.get<Partial<BlurSettings>>(
      STORAGE_KEY_SETTINGS,
      DEFAULT_SETTINGS
    );
    this.settings = { ...DEFAULT_SETTINGS, ...saved };

    // Inject static stylesheet + CSS variables once
    if (typeof document !== 'undefined') {
      injectOrUpdateStyles(this.settings);
    }

    // Bind hotkeys and window events
    this.bindEvents();

    // Start filtered, throttled DOM observer for native button injection
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      this.observerController = createPlayerObserver(
        () => {
          this.handleDOMChange();
        },
        {
          // Skip all work on browse/search pages unless we still have something to clean up
          isActive: () =>
            this.isWatchRoute() ||
            this.isBlurred ||
            document.getElementById(DOM_IDS.wrap) !== null,
        }
      );
    }

    // Subscribe to external storage updates if supported
    if (this.storage.subscribe) {
      this.unsubscribeStorage = this.storage.subscribe((key, newValue) => {
        if (key === STORAGE_KEY_SETTINGS && newValue && typeof newValue === 'object') {
          this.applySettingsUpdate(newValue as Partial<BlurSettings>);
        }
      });
    }
  }

  public getSettings(): BlurSettings {
    return { ...this.settings };
  }

  public getIsBlurred(): boolean {
    return this.isBlurred;
  }

  public async updateSettings(newSettings: Partial<BlurSettings>): Promise<void> {
    this.applySettingsUpdate(newSettings);
    await this.storage.set(STORAGE_KEY_SETTINGS, this.settings);
  }

  private applySettingsUpdate(newSettings: Partial<BlurSettings>): void {
    this.settings = { ...this.settings, ...newSettings };

    // If master toggle switched off while blurred, cleanly disengage
    if (!this.settings.enabled && this.isBlurred) {
      this.setBlur(false);
    }

    if (typeof document !== 'undefined') {
      injectOrUpdateStyles(this.settings);

      if (this.isBlurred) {
        this.syncBodyClasses();
      }

      // Update native button visibility
      const wrap = document.getElementById(DOM_IDS.wrap);
      if (wrap) {
        wrap.classList.toggle('nf-hidden', !this.settings.showNativeButton);
      }

      updateButtonVisuals(this.isBlurred, this.settings.shortcutKey);
    }
  }

  private syncBodyClasses(): void {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle(DOM_CLASSES.activeBody, this.isBlurred);
    document.body.classList.toggle(
      DOM_CLASSES.curtainBody,
      this.isBlurred && this.settings.renderMode === 'curtain'
    );
    document.body.classList.toggle(
      'nf-hide-subtitles',
      this.isBlurred && this.settings.hideSubtitlesOnBlur
    );
  }

  public toggleBlur(): void {
    this.setBlur(!this.isBlurred);
  }

  public setBlur(state: boolean): void {
    if (!this.settings.enabled && state) {
      return;
    }

    // Idempotency guard: prevents repeated auto-blur events from overwriting
    // wasMutedBeforeBlur / wasPausedBeforeBlur with already-muted/paused state.
    if (this.isBlurred === state) {
      return;
    }

    this.isBlurred = state;

    if (typeof document !== 'undefined') {
      this.syncBodyClasses();
      updateButtonVisuals(this.isBlurred, this.settings.shortcutKey);
    }

    const video =
      typeof document !== 'undefined'
        ? findFirstElement<HTMLVideoElement>(SELECTORS.video)
        : null;

    if (!video) return;

    // Capture original audio/playback state only once when entering blur
    if (this.isBlurred && !this.hasCapturedMediaState) {
      this.wasMutedBeforeBlur = video.muted;
      this.wasPausedBeforeBlur = video.paused;
      this.hasCapturedMediaState = true;
    }

    // Mute can apply synchronously without interrupting the video decoder
    if (this.settings.muteOnBlur) {
      video.muted = this.isBlurred ? true : this.wasMutedBeforeBlur;
    }

    // Coalesce pause/play slightly so rapid B-key taps never thrash Netflix's MSE/DRM clock
    if (this.mediaActionTimer !== null) {
      clearTimeout(this.mediaActionTimer);
      this.mediaActionTimer = null;
    }

    if (this.settings.pauseOnBlur) {
      const targetBlurred = this.isBlurred;
      const shouldRestorePaused = this.wasPausedBeforeBlur;

      this.mediaActionTimer = setTimeout(() => {
        this.mediaActionTimer = null;
        const activeVideo =
          typeof document !== 'undefined'
            ? findFirstElement<HTMLVideoElement>(SELECTORS.video)
            : null;
        if (!activeVideo) return;

        if (targetBlurred) {
          if (!activeVideo.paused) {
            activeVideo.pause();
          }
        } else if (!shouldRestorePaused && activeVideo.paused) {
          activeVideo.play().catch(() => {
            // Ignore browser autoplay restrictions if triggered
          });
        }
      }, MEDIA_ACTION_COALESCE_MS);
    }

    if (!this.isBlurred) {
      this.hasCapturedMediaState = false;
    }
  }

  private isWatchRoute(): boolean {
    if (this.isTestEnv) return true;
    if (typeof window === 'undefined') return false;
    return window.location.pathname.startsWith('/watch');
  }

  private handleDOMChange(): void {
    if (!this.isWatchRoute()) {
      if (this.isBlurred) {
        this.setBlur(false);
      }
      return;
    }

    if (!this.settings.showNativeButton) {
      const existing = document.getElementById(DOM_IDS.wrap);
      if (existing) existing.classList.add('nf-hidden');
      return;
    }

    injectIntoControlBar(this.isBlurred, this.settings.shortcutKey, {
      onToggle: () => this.toggleBlur(),
    });
  }

  private matchesShortcut(e: KeyboardEvent): boolean {
    const target = this.settings.shortcutKey.trim().toLowerCase();
    if (!target) return false;

    const parts = target.split('+').map((p) => p.trim());
    const mainKey = parts[parts.length - 1];
    const requiresAlt = parts.includes('alt');
    const requiresCtrl = parts.includes('ctrl') || parts.includes('control');
    const requiresShift = parts.includes('shift');
    const requiresMeta = parts.includes('meta') || parts.includes('cmd');

    if (e.altKey !== requiresAlt) return false;
    if (e.ctrlKey !== requiresCtrl) return false;
    if (e.shiftKey !== requiresShift) return false;
    if (e.metaKey !== requiresMeta) return false;

    // Primary match by logical key
    if (e.key.toLowerCase() === mainKey) return true;

    // Layout-independent fallback for single ASCII letters (e.g., Arabic/Cyrillic keyboards)
    if (mainKey.length === 1 && mainKey >= 'a' && mainKey <= 'z') {
      return e.code === `Key${mainKey.toUpperCase()}`;
    }

    return false;
  }

  private bindEvents(): void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;

    this.keydownHandler = (e: KeyboardEvent) => {
      // Ignore auto-repeat events when a key is held down (prevents player stutter & CC drift)
      if (e.repeat || e.isComposing) return;
      if (!this.isWatchRoute()) return;

      // Do not trigger hotkeys when typing inside search or input fields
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

      if (this.matchesShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        this.toggleBlur();
      }
    };
    document.addEventListener('keydown', this.keydownHandler, true);

    this.windowBlurHandler = () => {
      if (this.settings.autoBlurOnTabSwitch && this.isWatchRoute()) {
        this.setBlur(true);
      }
    };
    window.addEventListener('blur', this.windowBlurHandler);

    this.visibilityChangeHandler = () => {
      if (document.hidden && this.settings.autoBlurOnTabSwitch && this.isWatchRoute()) {
        this.setBlur(true);
      }
    };
    document.addEventListener('visibilitychange', this.visibilityChangeHandler);

    this.popstateHandler = () => {
      this.handleDOMChange();
    };
    window.addEventListener('popstate', this.popstateHandler);
  }

  public destroy(): void {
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

    if (typeof document !== 'undefined') {
      if (this.keydownHandler) {
        document.removeEventListener('keydown', this.keydownHandler, true);
        this.keydownHandler = null;
      }

      if (this.windowBlurHandler) {
        window.removeEventListener('blur', this.windowBlurHandler);
        this.windowBlurHandler = null;
      }

      if (this.visibilityChangeHandler) {
        document.removeEventListener('visibilitychange', this.visibilityChangeHandler);
        this.visibilityChangeHandler = null;
      }

      if (this.popstateHandler) {
        window.removeEventListener('popstate', this.popstateHandler);
        this.popstateHandler = null;
      }

      document.body.classList.remove(
        DOM_CLASSES.activeBody,
        DOM_CLASSES.curtainBody,
        'nf-hide-subtitles'
      );
      const wrap = document.getElementById(DOM_IDS.wrap);
      if (wrap) wrap.remove();
      const styleEl = document.getElementById(DOM_IDS.style);
      if (styleEl) styleEl.remove();
      removeStyleVars();
    }
  }
}
