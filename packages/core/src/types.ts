export type BlurRenderMode = 'blur' | 'curtain';

export interface BlurSettings {
  enabled: boolean;
  blurAmount: number; // 0 - 80 px
  brightness: number; // 0 - 100 %
  shortcutKey: string; // 'b', 'Alt+B', etc.
  muteOnBlur: boolean;
  pauseOnBlur: boolean;
  hideSubtitlesOnBlur: boolean;
  autoBlurOnTabSwitch: boolean;
  showNativeButton: boolean;
  renderMode: BlurRenderMode; // 'blur' = instant CSS filter, 'curtain' = zero-GPU opaque cover
}

export type PresetName = 'light' | 'standard' | 'blackout';

export interface PresetConfig {
  name: PresetName;
  label: string;
  description: string;
  settings: Partial<BlurSettings>;
}

export const DEFAULT_SETTINGS: BlurSettings = {
  enabled: true,
  blurAmount: 32,
  brightness: 55,
  shortcutKey: 'b',
  muteOnBlur: false,
  pauseOnBlur: false,
  hideSubtitlesOnBlur: true,
  autoBlurOnTabSwitch: false,
  showNativeButton: true,
  renderMode: 'blur',
};

export const PRESETS: Record<PresetName, PresetConfig> = {
  light: {
    name: 'light',
    label: 'Light Haze',
    description: 'Subtle privacy veil preserving colors and context',
    settings: {
      blurAmount: 14,
      brightness: 70,
      hideSubtitlesOnBlur: false,
      muteOnBlur: false,
      pauseOnBlur: false,
      renderMode: 'blur',
    },
  },
  standard: {
    name: 'standard',
    label: 'Balanced Veil',
    description: 'Fast visual blur with instant caption hiding',
    settings: {
      blurAmount: 32,
      brightness: 55,
      hideSubtitlesOnBlur: true,
      muteOnBlur: false,
      pauseOnBlur: false,
      renderMode: 'blur',
    },
  },
  blackout: {
    name: 'blackout',
    label: 'Total Blackout',
    description: 'Zero-lag matte curtain with mute and pause',
    settings: {
      blurAmount: 64,
      brightness: 0,
      hideSubtitlesOnBlur: true,
      muteOnBlur: true,
      pauseOnBlur: true,
      renderMode: 'curtain',
    },
  },
};
