import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SETTINGS,
  PRESETS,
  MemoryStorageAdapter,
  computeStyleVars,
  generateStyles,
  NetflixBlurEngine,
  STORAGE_KEY_SETTINGS,
} from '../src';

describe('@netflix-blur/core tests', () => {
  let storage: MemoryStorageAdapter;

  beforeEach(() => {
    storage = new MemoryStorageAdapter();
  });

  describe('Presets & Settings', () => {
    it('should have sensible zero-lag defaults', () => {
      expect(DEFAULT_SETTINGS.enabled).toBe(true);
      expect(DEFAULT_SETTINGS.blurAmount).toBe(32);
      expect(DEFAULT_SETTINGS.brightness).toBe(55);
      expect(DEFAULT_SETTINGS.shortcutKey).toBe('b');
      expect(DEFAULT_SETTINGS.hideSubtitlesOnBlur).toBe(true);
      expect(DEFAULT_SETTINGS.muteOnBlur).toBe(false);
      expect(DEFAULT_SETTINGS.pauseOnBlur).toBe(false);
      expect(DEFAULT_SETTINGS.renderMode).toBe('blur');
    });

    it('should provide 3 distinct presets including zero-GPU blackout curtain', () => {
      expect(PRESETS.light.settings.blurAmount).toBe(14);
      expect(PRESETS.light.settings.brightness).toBe(70);
      expect(PRESETS.light.settings.renderMode).toBe('blur');

      expect(PRESETS.standard.settings.blurAmount).toBe(32);
      expect(PRESETS.standard.settings.brightness).toBe(55);
      expect(PRESETS.standard.settings.renderMode).toBe('blur');

      expect(PRESETS.blackout.settings.brightness).toBe(0);
      expect(PRESETS.blackout.settings.muteOnBlur).toBe(true);
      expect(PRESETS.blackout.settings.pauseOnBlur).toBe(true);
      expect(PRESETS.blackout.settings.renderMode).toBe('curtain');
    });
  });

  describe('MemoryStorageAdapter', () => {
    it('returns default value when key does not exist', async () => {
      const val = await storage.get('non_existent', 123);
      expect(val).toBe(123);
    });

    it('persists and retrieves values', async () => {
      await storage.set('theme', 'dark');
      const val = await storage.get('theme', 'light');
      expect(val).toBe('dark');
    });

    it('notifies subscribers on change', async () => {
      let notifiedKey = '';
      let notifiedVal = '';
      const unsubscribe = storage.subscribe((key, val) => {
        notifiedKey = key;
        notifiedVal = val as string;
      });

      await storage.set('alert', 'active');
      expect(notifiedKey).toBe('alert');
      expect(notifiedVal).toBe('active');

      unsubscribe();
      await storage.set('alert', 'inactive');
      expect(notifiedVal).toBe('active');
    });
  });

  describe('Style Generation', () => {
    it('computes CSS variables and disables animated filter transitions on video', () => {
      const css = generateStyles({
        ...DEFAULT_SETTINGS,
        blurAmount: 50,
        brightness: 20,
      });

      expect(css).toContain('--nf-blur-amount: 50px;');
      expect(css).toContain('--nf-dim-brightness: 0.20;');
      expect(css).toContain('--nf-video-filter: blur(50px) brightness(0.20);');
      expect(css).toContain('transition: none !important;');
      expect(css).toContain('nf-quick-blur');
      expect(css).toContain('nf-hide-subtitles');
      expect(css).not.toContain('transition: filter 0.12s');
    });

    it('omits blur() filter function when blurAmount is 0', () => {
      const vars = computeStyleVars({
        ...DEFAULT_SETTINGS,
        blurAmount: 0,
        brightness: 30,
      });
      expect(vars['--nf-video-filter']).toBe('brightness(0.30)');
    });
  });

  describe('NetflixBlurEngine State Engine', () => {
    it('initializes with default settings merged over partial stored state', async () => {
      await storage.set(STORAGE_KEY_SETTINGS, { blurAmount: 24 });
      const engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
      await engine.init();

      expect(engine.getSettings().blurAmount).toBe(24);
      expect(engine.getSettings().renderMode).toBe('blur');
      expect(engine.getIsBlurred()).toBe(false);
    });

    it('toggles blur state correctly and stays idempotent on repeated setBlur(true)', async () => {
      const engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
      await engine.init();

      engine.toggleBlur();
      expect(engine.getIsBlurred()).toBe(true);

      // Calling setBlur(true) while already blurred should be a safe no-op
      engine.setBlur(true);
      expect(engine.getIsBlurred()).toBe(true);

      engine.toggleBlur();
      expect(engine.getIsBlurred()).toBe(false);
    });

    it('refuses to blur when master switch is disabled', async () => {
      const engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
      await engine.init();

      await engine.updateSettings({ enabled: false });
      engine.setBlur(true);
      expect(engine.getIsBlurred()).toBe(false);
    });

    it('disengages blur when master switch is turned off while active', async () => {
      const engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
      await engine.init();

      engine.setBlur(true);
      expect(engine.getIsBlurred()).toBe(true);

      await engine.updateSettings({ enabled: false });
      expect(engine.getIsBlurred()).toBe(false);
    });

    it('updates and persists settings changes', async () => {
      const engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
      await engine.init();

      await engine.updateSettings({ blurAmount: 60, brightness: 10, renderMode: 'curtain' });
      expect(engine.getSettings().blurAmount).toBe(60);
      expect(engine.getSettings().brightness).toBe(10);
      expect(engine.getSettings().renderMode).toBe('curtain');

      const saved = await storage.get(STORAGE_KEY_SETTINGS, DEFAULT_SETTINGS);
      expect(saved.blurAmount).toBe(60);
      expect(saved.brightness).toBe(10);
      expect(saved.renderMode).toBe('curtain');
    });
  });
});
