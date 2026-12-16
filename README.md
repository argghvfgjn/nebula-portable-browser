# Nebula Portable Browser (Artifact Build / Japanese + Custom New Tab)

Minimal overlay, surgical patcher, and GitHub Actions workflow to build a Windows x64 portable ZIP of **Nebula Browser** using upstream `mozilla-firefox/firefox` Artifact Builds (`--enable-artifact-builds`).

## Features

- **Multi-locale (`ja` + `en-US`) built-in**: Packaged via `./mach package-multi-locale --locales en-US ja`, starts in Japanese UI by default (`intl.locale.requested = "ja"`), and exposes the App Language switcher in `about:preferences#languages` (`intl.multilingual.enabled = true`, `intl.multilingual.liveReload = true`).
- **New Tab Top-Right Clock & Weather**:
  - Real-time `HH:MM` clock + Open-Meteo weather chip (`NebulaWeatherProvider.sys.mjs` abstracted for future JMA JSON or other APIs).
  - Privileged parent-process Feed (`NebulaWeatherFeed.sys.mjs`) with 30-minute cache, manual Japanese/English city search, and automatic location detection (Tokyo fallback).
  - Frosted-glass translucent weather popover with 24-hour hourly strip, 7-day forecast with temperature range bars, atmospheric pressure (hPa + trend), humidity/dew point, wind, and UV/visibility.
- **Unified Top-Right Settings Menu**:
  - Replaces scattered floating customize buttons with a single top-right gear button.
  - Toggle Clock & Weather, Top Sites, Search Bar, Top-Left Nebula Logo (hidden by default; replaces Nightly logo/wordmark), Widgets master toggle, individual built-in widgets (World Clock, Pomodoro Timer, Task Lists, Wallpapers), and independent switches for **Japanese RSS News** (NHK / Yahoo! / ITmedia / GIGAZINE + custom RSS/Atom URLs via `NebulaRssFeed.sys.mjs`) and **Firefox Recommended Stories**.
- **Configurable New Tab Page (`AboutNewTab.newTabURL`)**:
  - Choose between `Nebula 標準ホーム`, `Google`, `Yahoo! JAPAN`, `空白ページ`, and `任意のカスタム URL` from both `about:preferences#home` and the New Tab top-right settings menu, while always being able to return to Nebula Default Home.

## Files

- `.github/workflows/build.yml` — GitHub Actions workflow (`windows-latest`, multi-locale Artifact build)
- `mozconfig` — Minimal Firefox Artifact Build configuration
- `scripts/apply-branding.ps1` — Overrides `browser/branding/unofficial/` display names
- `scripts/apply-nebula-patches.py` — Applies `overlay/` and surgical patches to upstream Firefox and `ja` l10n
- `scripts/make-portable-zip.ps1` — Packages `mach package` output + `launch-portable.bat` into `NebulaBrowser-portable-win64.zip`
- `overlay/` — Nebula branding SVGs, privileged New Tab Feeds, Weather provider abstraction, React UI components, and SCSS styles
