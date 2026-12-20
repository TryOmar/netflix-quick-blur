// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  DOM_IDS,
  MemoryStorageAdapter,
  NetflixBlurEngine,
  createPlayerObserver,
  generateStyles,
} from '../src';

/** Minimal replica of Netflix's watch page: controls row with a fullscreen button, video, subtitles. */
function mountFakeNetflixPlayer(): { video: HTMLVideoElement; subtitles: HTMLElement } {
  document.body.innerHTML = `
    <div class="watch-video">
      <div class="watch-video--player-view">
        <video></video>
        <div class="player-timedtext"><span>Hello there</span></div>
        <div data-uia="controls-standard">
          <div class="controls-row">
            <button class="button-nfControls" aria-label="Volume"></button>
            <div class="fs-wrapper">
              <button data-uia="control-fullscreen-enter" class="button-nfControls">
                <div role="presentation" class="icon-box"></div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>`;
  const video = document.querySelector('video') as HTMLVideoElement;
  const subtitles = document.querySelector('.player-timedtext') as HTMLElement;

  // jsdom does not implement media playback, so model just what the engine touches
  let paused = false;
  Object.defineProperty(video, 'paused', { get: () => paused, configurable: true });
  video.pause = vi.fn(() => {
    paused = true;
  });
  video.play = vi.fn(() => {
    paused = false;
    return Promise.resolve();
  });
  return { video, subtitles };
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

describe('DOM behavior (jsdom)', () => {
  let storage: MemoryStorageAdapter;
  let engine: NetflixBlurEngine;

  beforeEach(async () => {
    document.head.innerHTML = '';
    storage = new MemoryStorageAdapter();
    engine = new NetflixBlurEngine({ storage, isTestEnvironment: true });
  });

  afterEach(() => {
    engine.destroy();
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('injects the eye button once and never rewrites its children on toggle', async () => {
    mountFakeNetflixPlayer();
    await engine.init();
    await nextFrame();

    const btn = document.getElementById(DOM_IDS.btn);
    expect(btn).not.toBeNull();
    expect(document.querySelectorAll(`#${DOM_IDS.btn}`).length).toBe(1);

    // Watch the button subtree: toggling must only flip attributes, never add or remove nodes
    let childListMutations = 0;
    const spy = new MutationObserver((records) => {
      childListMutations += records.filter((r) => r.type === 'childList').length;
    });
    spy.observe(btn as HTMLElement, { childList: true, subtree: true });

    for (let i = 0; i < 20; i++) engine.toggleBlur();
    await nextFrame();
    await nextFrame();
    spy.disconnect();

    expect(childListMutations).toBe(0);
    expect(document.querySelectorAll(`#${DOM_IDS.btn}`).length).toBe(1);
  });

  it('still injects the button when the fullscreen button is the only control in its row', async () => {
    mountFakeNetflixPlayer();
    document.querySelector('.controls-row .button-nfControls[aria-label="Volume"]')?.remove();
    await engine.init();
    await nextFrame();
    expect(document.getElementById(DOM_IDS.btn)).not.toBeNull();
  });

  it('applies body classes instantly and uses no injected overlay element in curtain mode', async () => {
    mountFakeNetflixPlayer();
    await engine.init();
    await engine.updateSettings({ renderMode: 'curtain', hideSubtitlesOnBlur: true });

    engine.setBlur(true);
    expect(document.body.classList.contains('nf-quick-blur')).toBe(true);
    expect(document.body.classList.contains('nf-quick-blur-curtain')).toBe(true);
    expect(document.body.classList.contains('nf-hide-subtitles')).toBe(true);
    expect(document.getElementById('nf-privacy-curtain')).toBeNull();

    engine.setBlur(false);
    expect(document.body.classList.contains('nf-quick-blur')).toBe(false);
    expect(document.body.classList.contains('nf-quick-blur-curtain')).toBe(false);
  });

  it('never animates filters on the video element', () => {
    const css = generateStyles(DEFAULT_SETTINGS);
    expect(css).not.toMatch(/video\s*\{[^}]*transition:\s*filter/);
    expect(css).toContain('opacity: 0 !important');
  });

  it('updates CSS variables in place without rewriting the stylesheet', async () => {
    mountFakeNetflixPlayer();
    await engine.init();
    const styleEl = document.getElementById(DOM_IDS.style) as HTMLStyleElement;
    const before = styleEl.textContent;

    await engine.updateSettings({ blurAmount: 70, brightness: 20 });

    expect(styleEl.textContent).toBe(before);
    expect(document.documentElement.style.getPropertyValue('--nf-blur-amount')).toBe('70px');
    expect(document.documentElement.style.getPropertyValue('--nf-video-filter')).toBe(
      'blur(70px) brightness(0.20)'
    );
  });

  it('captures original mute and pause state once, even if auto-blur fires repeatedly', async () => {
    vi.useFakeTimers();
    const { video } = mountFakeNetflixPlayer();
    video.muted = false;
    await engine.init();
    await engine.updateSettings({ muteOnBlur: true, pauseOnBlur: true });

    engine.setBlur(true);
    engine.setBlur(true); // repeated auto-blur events (window blur + visibilitychange)
    engine.setBlur(true);
    vi.advanceTimersByTime(200);
    expect(video.muted).toBe(true);
    expect(video.pause).toHaveBeenCalledTimes(1);

    engine.setBlur(false);
    vi.advanceTimersByTime(200);
    // Originally unmuted and playing, so both must be restored
    expect(video.muted).toBe(false);
    expect(video.play).toHaveBeenCalledTimes(1);
  });

  it('skips pause and play entirely when the user taps B rapidly and ends unblurred', async () => {
    vi.useFakeTimers();
    const { video } = mountFakeNetflixPlayer();
    await engine.init();
    await engine.updateSettings({ pauseOnBlur: true });

    for (let i = 0; i < 6; i++) {
      engine.toggleBlur();
      vi.advanceTimersByTime(10);
    }
    vi.advanceTimersByTime(300);

    expect(engine.getIsBlurred()).toBe(false);
    expect(video.pause).not.toHaveBeenCalled();
    expect(video.play).not.toHaveBeenCalled();
  });

  it('ignores held-key repeats and matches the physical key on non-Latin layouts', async () => {
    mountFakeNetflixPlayer();
    await engine.init();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', repeat: true }));
    expect(engine.getIsBlurred()).toBe(false);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB' }));
    expect(engine.getIsBlurred()).toBe(true);

    // Arabic layout: logical key is a different character, physical key is still KeyB
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'لا', code: 'KeyB' }));
    expect(engine.getIsBlurred()).toBe(false);
  });
});

describe('createPlayerObserver', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('does not re-run for subtitle text churn', async () => {
    const { subtitles } = mountFakeNetflixPlayer();
    const onMount = vi.fn();
    const ctl = createPlayerObserver(onMount, { throttleMs: 0 });
    await nextFrame();
    // Pretend the button is mounted so non-urgent mutations are throttled rather than immediate
    const btn = document.createElement('button');
    btn.id = DOM_IDS.btn;
    document.body.appendChild(btn);
    await nextFrame();
    onMount.mockClear();

    for (let i = 0; i < 25; i++) {
      const span = document.createElement('span');
      span.textContent = `cue ${i}`;
      subtitles.replaceChildren(span);
    }
    await nextFrame();
    await nextFrame();

    expect(onMount).not.toHaveBeenCalled();
    ctl.disconnect();
  });

  it('honors isActive so browse pages cost nothing', async () => {
    const onMount = vi.fn();
    const ctl = createPlayerObserver(onMount, { isActive: () => false });
    await nextFrame();
    onMount.mockClear();

    document.body.appendChild(document.createElement('div'));
    await nextFrame();
    await nextFrame();

    expect(onMount).not.toHaveBeenCalled();
    ctl.disconnect();
  });
});
