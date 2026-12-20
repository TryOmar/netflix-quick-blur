<div align="center">

<a href="https://tryomar.github.io/netflix-quick-blur/">
  <img src="assets/cover.png" alt="Quick Blur for Netflix: one key to hide the screen" width="100%" />
</a>

<br />

# Quick Blur for Netflix

*Blur the scene, hide subtitles, or drop a solid dark cover with one keystroke.*

[![Website](https://img.shields.io/badge/Live_Demo-tryomar.github.io-D91E2A?style=for-the-badge)](https://tryomar.github.io/netflix-quick-blur/)
[![Userscript](https://img.shields.io/badge/Tampermonkey-1--Click_Install-F59E0B?style=for-the-badge&logo=tampermonkey&logoColor=white)](https://tryomar.github.io/netflix-quick-blur/downloads/netflix-quick-blur.user.js)
[![Discord](https://img.shields.io/badge/Discord-Community-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/W6Q5bJ4rGz)
[![Version](https://img.shields.io/badge/Version-1.1.0-10B981?style=for-the-badge)](https://github.com/TryOmar/netflix-quick-blur/releases)
[![License](https://img.shields.io/badge/License-MIT-3B82F6?style=for-the-badge)](LICENSE)

</div>

---

## Why people use it

Someone walks into the room while you are watching Netflix. Press **`B`** (or click the eye button next to fullscreen) to instantly blur the picture, hide subtitles, mute audio, or drop a solid dark curtain.

- **One key or one click:** Press `B`, click the eye button inside Netflix's player bar, or use the **Blur video now** button in the extension popup.
- **Spacebar stays yours:** Clicking the eye button releases focus right away so Spacebar always pauses and plays your show.
- **Zero lag and synced captions (v1.1):** Switches in a single frame with no animated blur lag and no background DOM churn during subtitle ticks.
- **Solid Curtain mode:** Total Blackout hides the video with pure CSS instead of running a blur filter, ideal for 4K displays and older laptops.
- **Works on any keyboard layout:** Pressing the physical `B` key works even when your keyboard is switched to Arabic or another non-Latin layout.
- **100% private and local:** No account, no ads, no analytics, and zero network requests.

---

## Install

### Option 1: Browser Extension (Chrome, Edge, Brave)
1. Download the latest `netflix-quick-blur-chrome-v1.1.0.zip` from [GitHub Releases](https://github.com/TryOmar/netflix-quick-blur/releases).
2. Unzip it to a folder you will keep.
3. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the unzipped folder.

*(Chrome Web Store listing coming soon.)*

### Option 2: Userscript (Firefox, Chrome, Edge, Brave, Arc)
With Tampermonkey or Violentmonkey installed, click the link below for a 1-click install with automatic updates:

**[Install `netflix-quick-blur.user.js`](https://tryomar.github.io/netflix-quick-blur/downloads/netflix-quick-blur.user.js)**

---

## Presets & Controls

| Preset | Blur | Brightness | Subtitles | Audio & Video | Mode |
| --- | --- | --- | --- | --- | --- |
| **Light Haze** | `14px` | `70%` | Visible | Keep playing | Blur & Dim |
| **Balanced Veil** *(default)* | `32px` | `55%` | Hidden | Keep playing | Blur & Dim |
| **Total Blackout** | `64px` | `0%` | Hidden | Mute + Pause | Solid Curtain |

You can also fine-tune blur strength, brightness, auto-blur on tab switch, and your custom shortcut key from the extension popup.

---

## What's new in v1.1.0

- Eliminated the MutationObserver feedback loop that re-rendered the eye button on every subtitle tick and caused frame lag.
- Removed animated CSS filter transitions on `<video>` so toggling blur and hiding captions happens in one frame without drifting subtitle timing.
- Added pure-CSS **Solid Curtain** mode (zero extra DOM nodes injected into Netflix's React tree).
- Added a live **Blur video now / Show video** toggle in the extension popup.
- Ignored held-key repeats, coalesced rapid pause/play calls, fixed repeated auto-blur overwriting saved mute/pause state, and added layout-independent shortcut matching.
- Redesigned the [interactive website](https://tryomar.github.io/netflix-quick-blur/) with a draggable Clear / Blurred split preview and real movie scenes.
- Added 10 `jsdom` regression tests alongside unit tests (`22/22` passing).

---

## Monorepo Structure

| Path | Description |
| --- | --- |
| [`packages/core/`](packages/core) | Shared engine, selectors, styles, observer, and unit + DOM tests |
| [`packages/ui/`](packages/ui) | Shared design tokens and SVG icons |
| [`apps/extension/`](apps/extension) | Manifest V3 browser extension (WXT, React 18, Tailwind CSS) |
| [`apps/userscript/`](apps/userscript) | Standalone Tampermonkey userscript bundled with esbuild |
| [`apps/web/`](apps/web) | Interactive landing page, privacy policy, and status page (GitHub Pages) |
| [`apps/discord/`](apps/discord) | Discord server provisioning scripts and embeds |
| [`assets/`](assets) | Repository cover banner |

---

## Local Development

Managed with **pnpm** and **Turborepo**:

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm build
```

---

## Open Source, Community & Support

- **Free & open source:** Quick Blur has no ads, no account, and no paid tier.
- **Contribute:** Have an idea or bug fix? Reach out on [Discord](https://discord.gg/W6Q5bJ4rGz) first to align before opening a large pull request.
- **Broken button after a Netflix update?** Check the [Status & Changelog](https://tryomar.github.io/netflix-quick-blur/status.html) or report it in Discord.
- **Support development:** Tips help keep updates coming whenever Netflix changes its player.
  - [Buy Me a Coffee](https://buymeacoffee.com/tryomar)
  - [GitHub Sponsors](https://github.com/sponsors/TryOmar)
  - [PayPal](https://paypal.me/OmarAbbas905)
  - *Supporter wall badges, name colors, and the Discord Supporter role are added manually after donating.*

---

## Disclaimer & License

*Quick Blur for Netflix is an independent open-source project and is not affiliated with, endorsed by, or sponsored by Netflix, Inc.*

Licensed under the [MIT License](LICENSE).
