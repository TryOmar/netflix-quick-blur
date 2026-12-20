import { useState, useEffect, useCallback } from 'react';
import {
  DEFAULT_SETTINGS,
  PRESETS,
  type BlurSettings,
  type PresetName,
  type BlurRenderMode,
  STORAGE_KEY_SETTINGS,
} from '@netflix-blur/core';
import { ChromeStorageAdapter } from '../../src/adapters/chromeStorage';
import { MESSAGE_STATE, MESSAGE_TOGGLE, type BlurStateResponse } from '../../src/messages';

const storage = new ChromeStorageAdapter();

const PRESET_SHORT_META: Record<PresetName, string> = {
  light: '14px · 70%',
  standard: '32px · 55%',
  blackout: 'Curtain · Mute',
};

export default function App() {
  const [settings, setSettings] = useState<BlurSettings>(DEFAULT_SETTINGS);
  const [isNetflixActive, setIsNetflixActive] = useState<boolean>(false);
  const [isWatchPage, setIsWatchPage] = useState<boolean>(false);
  const [liveBlurred, setLiveBlurred] = useState<boolean>(false);
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [isRecordingKey, setIsRecordingKey] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<PresetName | null>('standard');

  const resolveActivePreset = useCallback((s: BlurSettings): PresetName | null => {
    for (const [name, config] of Object.entries(PRESETS) as [PresetName, typeof PRESETS.light][]) {
      const match = Object.entries(config.settings).every(
        ([key, val]) => (s as unknown as Record<string, unknown>)[key] === val
      );
      if (match) return name;
    }
    return null;
  }, []);

  useEffect(() => {
    storage.get<Partial<BlurSettings>>(STORAGE_KEY_SETTINGS, DEFAULT_SETTINGS).then((saved) => {
      const merged: BlurSettings = { ...DEFAULT_SETTINGS, ...saved };
      setSettings(merged);
      setActivePreset(resolveActivePreset(merged));
    });

    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        const url = tab?.url || '';
        setIsNetflixActive(url.includes('netflix.com'));
        const onWatch = /netflix\.com\/watch/.test(url);
        setIsWatchPage(onWatch);
        if (tab?.id !== undefined) {
          setActiveTabId(tab.id);
          if (onWatch) {
            chrome.tabs.sendMessage(tab.id, { type: MESSAGE_STATE }, (res?: BlurStateResponse) => {
              if (chrome.runtime.lastError) return;
              if (res) setLiveBlurred(Boolean(res.blurred));
            });
          }
        }
      });
    }
  }, [resolveActivePreset]);

  const applyPartial = useCallback(
    (patch: Partial<BlurSettings>) => {
      setSettings((prev) => {
        const updated: BlurSettings = { ...prev, ...patch };
        setActivePreset(resolveActivePreset(updated));
        storage.set(STORAGE_KEY_SETTINGS, updated).catch(console.error);
        return updated;
      });
    },
    [resolveActivePreset]
  );

  const updateSetting = useCallback(
    <K extends keyof BlurSettings>(key: K, value: BlurSettings[K]) => {
      applyPartial({ [key]: value } as Partial<BlurSettings>);
    },
    [applyPartial]
  );

  const applyPreset = useCallback(
    (presetName: PresetName) => {
      applyPartial(PRESETS[presetName].settings);
    },
    [applyPartial]
  );

  useEffect(() => {
    if (!isRecordingKey) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setIsRecordingKey(false);
        return;
      }

      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
        return;
      }

      const parts: string[] = [];
      if (e.ctrlKey) parts.push('Ctrl');
      if (e.altKey) parts.push('Alt');
      if (e.shiftKey) parts.push('Shift');
      if (e.metaKey) parts.push('Cmd');

      // Prefer physical letter name so non-Latin layouts record cleanly (e.g. KeyB -> B)
      const letterMatch = /^Key([A-Z])$/.exec(e.code);
      const keyName = letterMatch ? letterMatch[1] : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      parts.push(keyName);

      updateSetting('shortcutKey', parts.join('+'));
      setIsRecordingKey(false);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isRecordingKey, updateSetting]);

  const toggleLiveBlur = useCallback(() => {
    if (activeTabId === null) return;
    chrome.tabs.sendMessage(activeTabId, { type: MESSAGE_TOGGLE }, (res?: BlurStateResponse) => {
      if (chrome.runtime.lastError) return;
      if (res) setLiveBlurred(Boolean(res.blurred));
    });
  }, [activeTabId]);

  const isCurtain = settings.renderMode === 'curtain';

  return (
    <div className="w-[360px] bg-[#0a0a0c] text-[#f3f3f5] p-4 flex flex-col justify-between font-sans text-xs select-none">
      <div>
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <img
              src="/icon/48.png"
              alt="Quick Blur"
              className="w-8 h-8 rounded-lg border border-white/10"
            />
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[13px] tracking-tight text-white">
                  Quick Blur
                </span>
                <span className="text-[10px] text-[#9b9ba6] tabular-nums">v1.1</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isNetflixActive ? 'bg-emerald-400' : 'bg-zinc-600'
                  }`}
                />
                <span className="text-[11px] text-[#9b9ba6]">
                  {isNetflixActive ? 'Connected to Netflix' : 'Open Netflix to use'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => updateSetting('enabled', !settings.enabled)}
            aria-pressed={settings.enabled}
            className={`px-3 py-1.5 rounded-md text-[11px] font-semibold transition-colors border ${
              settings.enabled
                ? 'bg-[#d91e2a] text-white border-[#d91e2a] hover:bg-[#be1823]'
                : 'bg-[#1b1b21] text-[#9b9ba6] border-white/10 hover:text-white'
            }`}
          >
            {settings.enabled ? 'On' : 'Paused'}
          </button>
        </div>

        {/* Live toggle for the current Netflix tab */}
        {isWatchPage && (
          <button
            type="button"
            onClick={toggleLiveBlur}
            className={`mt-3.5 w-full py-2.5 rounded-lg text-[13px] font-semibold transition-colors border ${
              liveBlurred
                ? 'bg-[#d91e2a] border-[#d91e2a] text-white hover:bg-[#be1823]'
                : 'bg-[#1f1f27] border-white/15 text-white hover:border-white/30'
            }`}
          >
            {liveBlurred ? 'Show video' : 'Blur video now'}
          </button>
        )}

        {/* Presets */}
        <div className="mt-4">
          <div className="text-[11px] font-medium text-[#9b9ba6] mb-2">Presets</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['light', 'standard', 'blackout'] as PresetName[]).map((pName) => {
              const preset = PRESETS[pName];
              const isSelected = activePreset === pName;
              return (
                <button
                  key={pName}
                  type="button"
                  onClick={() => applyPreset(pName)}
                  className={`p-2.5 rounded-lg text-left transition-colors border ${
                    isSelected
                      ? 'bg-[#d91e2a]/15 border-[#d91e2a] text-white'
                      : 'bg-[#131317] border-white/[0.08] text-[#9b9ba6] hover:text-white hover:border-white/20'
                  }`}
                >
                  <div className="font-semibold text-[11px] text-white truncate">
                    {preset.label.split(' ')[0]}
                  </div>
                  <div className="text-[10px] text-[#9b9ba6] mt-0.5 tabular-nums">
                    {PRESET_SHORT_META[pName]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cover Style Toggle */}
        <div className="mt-3.5 bg-[#131317] p-1 rounded-lg border border-white/[0.08] grid grid-cols-2 gap-1">
          {(
            [
              { id: 'blur', label: 'Blur & Dim' },
              { id: 'curtain', label: 'Solid Curtain' },
            ] as { id: BlurRenderMode; label: string }[]
          ).map((mode) => {
            const active = settings.renderMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => updateSetting('renderMode', mode.id)}
                className={`py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1f1f27] text-white border border-white/10'
                    : 'text-[#9b9ba6] hover:text-white border border-transparent'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Sliders */}
        <div
          className={`mt-3 space-y-3 bg-[#131317] p-3 rounded-lg border border-white/[0.08] transition-opacity ${
            isCurtain ? 'opacity-45' : 'opacity-100'
          }`}
        >
          <div>
            <div className="flex justify-between items-center text-[11px] mb-1.5">
              <span className="text-[#d4d4dc]">Blur strength</span>
              <span className="text-white font-medium tabular-nums">{settings.blurAmount}px</span>
            </div>
            <input
              type="range"
              min="0"
              max="80"
              disabled={isCurtain}
              value={settings.blurAmount}
              onChange={(e) => updateSetting('blurAmount', Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between items-center text-[11px] mb-1.5">
              <span className="text-[#d4d4dc]">Brightness</span>
              <span className="text-white font-medium tabular-nums">{settings.brightness}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              disabled={isCurtain}
              value={settings.brightness}
              onChange={(e) => updateSetting('brightness', Number(e.target.value))}
              className="w-full"
            />
          </div>

          {isCurtain && (
            <p className="text-[10px] text-[#9b9ba6] leading-snug">
              Solid Curtain covers the screen instantly with zero blur work, ideal for 4K or older laptops.
            </p>
          )}
        </div>

        {/* Behaviors */}
        <div className="mt-4 space-y-0.5 text-[12px]">
          <div className="text-[11px] font-medium text-[#9b9ba6] mb-1.5">Behavior</div>

          {(
            [
              { key: 'hideSubtitlesOnBlur', label: 'Hide subtitles when blurred' },
              { key: 'muteOnBlur', label: 'Mute audio when blurred' },
              { key: 'pauseOnBlur', label: 'Pause video when blurred' },
              { key: 'autoBlurOnTabSwitch', label: 'Auto-blur when leaving tab' },
              { key: 'showNativeButton', label: 'Show eye button in player bar' },
            ] as { key: keyof BlurSettings; label: string }[]
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between cursor-pointer py-1.5 px-2 rounded-md hover:bg-white/[0.04]"
            >
              <span className="text-[#e2e2e8]">{item.label}</span>
              <input
                type="checkbox"
                checked={Boolean(settings[item.key])}
                onChange={(e) => updateSetting(item.key, e.target.checked)}
                className="accent-[#d91e2a] w-3.5 h-3.5 cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Shortcut */}
        <div className="mt-3 bg-[#131317] px-3 py-2.5 rounded-lg border border-white/[0.08] flex items-center justify-between">
          <div>
            <span className="text-[#e2e2e8] font-medium block text-[12px]">Shortcut key</span>
            <span className="text-[10px] text-[#9b9ba6]">Works on any keyboard layout</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsRecordingKey((v) => !v)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors tabular-nums ${
                isRecordingKey
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500'
                  : 'bg-[#1f1f27] text-white border-white/15 hover:border-white/30'
              }`}
            >
              {isRecordingKey ? 'Press key...' : settings.shortcutKey.toUpperCase()}
            </button>

            {settings.shortcutKey.toLowerCase() !== 'b' && (
              <button
                type="button"
                onClick={() => updateSetting('shortcutKey', 'b')}
                className="text-[10px] text-[#9b9ba6] hover:text-white px-1"
                title="Reset to B"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Footer Links */}
      <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-[#9b9ba6]">
        <a
          href="https://tryomar.github.io/netflix-quick-blur/"
          target="_blank"
          rel="noreferrer"
          className="hover:text-white transition-colors"
        >
          Website
        </a>
        <a
          href="https://tryomar.github.io/netflix-quick-blur/privacy.html"
          target="_blank"
          rel="noreferrer"
          className="hover:text-white transition-colors"
        >
          Privacy
        </a>
        <a
          href="https://discord.gg/W6Q5bJ4rGz"
          target="_blank"
          rel="noreferrer"
          className="hover:text-white transition-colors"
        >
          Discord
        </a>
        <a
          href="https://github.com/TryOmar/netflix-quick-blur"
          target="_blank"
          rel="noreferrer"
          className="hover:text-white transition-colors"
        >
          GitHub
        </a>
        <a
          href="https://buymeacoffee.com/tryomar"
          target="_blank"
          rel="noreferrer"
          className="hover:text-white transition-colors"
        >
          Support
        </a>
      </div>
    </div>
  );
}
