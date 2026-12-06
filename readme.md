<div align="center">

# CharcuterieShelf

### Android client for self-hosted Audiobookshelf servers with local/remote switching, Pocket Casts-style podcast controls, Material You themes, and SHA-256 + Shizuku in-app updates.

[![Buy Me a Coffee](https://img.shields.io/badge/Support-Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/themagicsalami)
[![Download Release APK](https://img.shields.io/badge/Download_APK-v0.14.21--beta-success?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cavant/CharcuterieShelf/releases/latest/download/CharcuterieShelf.apk)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=for-the-badge)](https://www.gnu.org/licenses/gpl-3.0)
[![Platform: Android](https://img.shields.io/badge/Platform-Android-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cavant/CharcuterieShelf)
[![Author: TheMagicSalami](https://img.shields.io/badge/Author-TheMagicSalami-red?style=for-the-badge)](https://github.com/cavant)

<br/>

<img alt="CharcuterieShelf Demo Screens" src="screenshots/DeviceDemoScreens.png" width="100%" />

</div>

---

## Join the Google Play Closed Test

Google Play requires personal developer accounts to keep 14–20 opted-in testers active for 14 consecutive days before unlocking production releases.

1. Email your Google Play account address to **[support@themagicsalami.net](mailto:support@themagicsalami.net)** (subject: `CharcuterieShelf Tester`) or open a **[Closed Testing Request Issue](https://github.com/cavant/CharcuterieShelf/issues/new?template=tester_request.yml)**.
2. Grab direct test APKs anytime from the **[Web Tester Portal](https://cavant.github.io/CharcuterieShelf/)**.
3. Once added to the tester group, opt in on the web: **[Join Closed Testing](https://play.google.com/apps/testing/com.CharcuterieShelf)**
4. Install from Google Play: **[CharcuterieShelf on Google Play](https://play.google.com/store/apps/details?id=com.CharcuterieShelf)**
5. Keep the app installed for 14 days while using it normally.

---

## About

**CharcuterieShelf** is an open-source fork of [Audiobookshelf](https://github.com/advplyr/audiobookshelf-app) maintained by **TheMagicSalami** ([cavant](https://github.com/cavant)).

It uses the independent Android package ID `com.CharcuterieShelf` so you can install it side-by-side with the official app. The focus is on everyday listening quality-of-life improvements: automatic LAN/WAN switching on one server profile, Pocket Casts-inspired podcast management, device-only podcast downloads with synced progress, offline ad removal, Material You + 14 built-in themes, in-app editing parity with the web client, and verified in-app updates (including Shizuku support for devices with Android Work Profiles).

---

## Features

### Podcast Episode Ad Removal (Offline + Optional BYO AI)
- **3-tier detection**: Detects sponsor breaks offline from embedded chapter markers and show-notes timestamps, accepts manual `MM:SS - MM:SS` cut ranges, and supports optional user-configured self-hosted (e.g., Podly) or OpenAI-compatible endpoints without forwarding Audiobookshelf server tokens.
- **Auto-skip or lossless file splicing**: Skip ad ranges non-destructively during playback, or strip them directly from downloaded **MP3** (lossless MPEG frame slicer) and **M4A/MP4/AAC** (`MediaExtractor` + `MediaMuxer`) files with automatic duration, chapter, and progress remapping.

### Native Voice Boost, 5-Band Equalizer, Smart Storage, Smart Rewind & Episode Inbox
- **Voice Boost (`LoudnessEnhancer`) & 5-Band Equalizer**: Per-podcast loudness boost (`+6 dB`) plus native Android 5-band Equalizer presets (`Flat`, `Voice Clarity`, `Bass Boost`, `Treble Boost`, `Late Night`) rebound cleanly across audio session changes.
- **Smart Rewind on Resume & 1-Tap Undo Seek**: Automatically rewinds 5–30 seconds after pauses longer than 1 minute, tracks seek history per item, and shows a 1-tap Undo Seek pill in the fullscreen player.
- **Castro-Style Episode Inbox & Persistent Up Next Queue**: Triage new episodes (**Play Next**, **Queue Last**, **Archive**) from the Episode Inbox modal alongside a per-account reorderable `Up Next` queue.
- **OPML 2.0 Export & Secret-Free Settings Backup**: Export subscribed podcasts as OPML 2.0 and back up/restore themes, updater, and playback settings as portable JSON (tokens and passwords are never exported).
- **Smart Storage caps**: Live downloaded-storage counter and 1-tap or automatic cleanup by per-show episode cap or global storage cap while protecting the active playback session.
- **Hybrid podcast progress sync & background poller**: Cold-start safe `local_stream_` persistence, closed-session HTTP `404` fallback recovery, cross-device RSS bookmark snapshots (`cs_rss_v1:`), timestamp-based progress merging, and Android `WorkManager` periodic episode polling with `/api/podcasts/feed` fallback.

### Hardened In-App Updater (SHA-256 + Shizuku) & Upstream Sync CI
- **Stable / Beta channels**: Switch between Stable and Beta releases in **Settings → App Updates**, check GitHub Pages manifests (`latest.json` / `latest-beta.json`) with GitHub Releases API fallback, and read release notes before updating.
- **Verified downloads**: Enforces an HTTPS host/redirect allowlist and verifies the APK SHA-256 digest before installing.
- **Shizuku installer option**: Enable **Install Updates via Shizuku** in Settings or the update modal to install updates via `pm install -r -S` over stdin—useful on phones where an Android Work Profile blocks standard sideloading.
- **Automated upstream sync**: Daily GitHub Actions workflow tracks `advplyr/audiobookshelf-app` via `refs/upstream-tags/*`, runs the full QA suite, opens sync PRs, and publishes signed releases with `SHA256SUMS.txt`.

### Resilient Download Manager & Queue Recovery
- **Dedicated `/downloading` queue**: Shows cover thumbnails, live percentages, downloaded vs. total MB, and per-file breakdowns for multi-file audiobooks.
- **Exponential backoff retry**: Retries failed downloads automatically (1s, 2s, 4s, 8s, 16s, capped at 30s; max 5 retries) and posts a notification if retries exhaust.
- **Per-item and batch controls**: Individual Retry/Cancel controls plus 1-tap **Retry All Failed**, **Clear Failed**, and **Cancel All**.

### Local-First Server Switching (LAN / VPN / WAN)
- Store both your **LAN Address** (`http://192.168.1.x:13378`) and **Remote Address** (`https://audio.example.com`) under one server profile.
- Probes LAN first (1500 ms timeout; 800 ms for private IPs over VPN) and falls back to the remote URL automatically when away from home, re-checking when returning to the app or switching networks.

<div align="center">
  <img alt="Smart Local and Remote Server Switcher" src="screenshots/01_server_connect.png" width="360px" />
</div>

### 3-Way Section Switcher: Home | Audiobooks | Podcasts
- Switch directly between **Home**, **Audiobooks**, and **Podcasts** from the bar beneath the top appbar.
- **Combined Home**: Shows Continue Listening, Recently Added, and local downloads across both books and podcasts, remembers your last section across restarts, and guards against cross-section loading flashes.
- If your server has no podcast library yet, an inline modal lets you create one directly from the app.

### Pocket Casts-Inspired Podcatcher & OPML Import
- **OPML import**: Import Pocket Casts `.opml`/`.xml` files or pasted XML with live feed preview, search, and bulk selection.
- **Per-user podcast siloing**: Each user keeps their own subscription list per server so shared servers stay clean.
- **Device-only downloads**: Episodes download to device storage or stream directly from RSS enclosures (`autoDownloadEpisodes: false` on the server) while playback progress syncs to the server.
- **New episode automation**: Auto-download new episodes to the device, post Android notifications, and auto-queue to Up Next (next or last) with global and per-show overrides.
- **Favorites grid & sorting**: 3-column drag-to-reorder podcast favorites grid with unplayed badges, downloaded-first episode sorting, flexible sort orders (date, duration, title, season/episode), filter chips, and inline show-notes browsing.
- **Playback controls**: ExoPlayer Trim Silence, per-show intro/outro skip, per-show playback speed, end-of-episode sleep timer, auto-delete played downloads, and 1-tap manual download deletion.

<div align="center">
  <img alt="Bookshelf Library" src="screenshots/02_bookshelf.png" width="360px" style="margin-right: 16px;" />
  <img alt="Book Details Page" src="screenshots/03_book_details.png" width="360px" />
</div>

<div align="center">
  <img alt="Pocket Casts Settings Modal" src="screenshots/07_pocketcasts_settings.png" width="360px" />
</div>

### Material You & 14 Built-In Themes
- **Android 12+ Material You (Monet)**: Extracts wallpaper accents dynamically (`material-you` and `material-you-amoled` pitch black `#000000`).
- **12 curated palettes**: `dracula`, `tokyo-night`, `gruvbox`, `rose-pine`, `black`, `nord`, `catppuccin`, `forest`, `sepia`, `slate`, `dark`, and `light`—all checked for WCAG AA button contrast (`>= 4.5:1`).
- **Custom accent picker**: Override any theme's accent color live in Settings.

<div align="center">
  <img alt="Theme Selector" src="screenshots/08_theme_picker.png" width="360px" />
</div>

### In-App Metadata, Chapters, Match & Cover Editing
- **Chapter editor**: Shift timestamps, adjust start times with `+/- 1s` controls, set chapters from audio tracks, or fetch chapters by ASIN.
- **Provider match**: Search Google Books, Audible, and OpenLibrary with field-by-field merge checkboxes.
- **Cover art manager**: Upload from device gallery/camera, paste a URL, or search providers for high-resolution covers.

<div align="center">
  <img alt="In-App Chapter Editor" src="screenshots/04_edit_chapters.png" width="300px" style="margin-right: 12px;" />
  <img alt="In-App Match Provider" src="screenshots/05_edit_match.png" width="300px" style="margin-right: 12px;" />
  <img alt="In-App Cover Manager" src="screenshots/06_edit_cover.png" width="300px" />
</div>

### Material 3 Home Screen Widget & Android Auto
- **Home screen widget**: Rounded Material 3 card with Glide cover art and 48 dp Rewind, Play/Pause, and Fast-Forward controls.
- **Android Auto**: Built-in `MediaBrowserServiceCompat` support inherited from upstream and hardened with `setSessionActivity(null)` isolation and null/FileProvider guards.

---

## Privacy Policy

1. **No telemetry or analytics**: CharcuterieShelf does not collect, log, or transmit personal data, usage metrics, or device identifiers.
2. **Direct server connection**: Network traffic goes directly between your device and your self-hosted Audiobookshelf server (plus GitHub/GitHub Pages only when checking for app updates, and any optional ad-detection endpoint you explicitly configure).
3. **Local-only storage**: Credentials, playback progress, and offline media stay on your device (`android:allowBackup="false"`).
4. **No ads or trackers**: Zero advertising SDKs or third-party tracking libraries.

---

## Support Development

CharcuterieShelf is free and open source under GPL-3.0. If you find it useful, you can support ongoing maintenance here:

<div align="center">

[![Buy Me a Coffee](https://img.shields.io/badge/Buy_Me_a_Coffee-Support_TheMagicSalami-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/themagicsalami)

**[https://buymeacoffee.com/themagicsalami](https://buymeacoffee.com/themagicsalami)**

</div>

---

## Building From Source

### Prerequisites
- [Node.js](https://nodejs.org/) 20+ (Node 24 supported)
- [Git](https://git-scm.com/)
- [Java JDK 21](https://adoptium.net/)
- [Android SDK](https://developer.android.com/studio) (API 36)

### Build & Sync
```bash
git clone https://github.com/cavant/CharcuterieShelf.git
cd CharcuterieShelf
npm install
npm run generate
npx cap sync
```

### Android APK & AAB Builds (Windows PowerShell)
```powershell
$env:JAVA_HOME = "C:\Java\jdk-21"
cd android

# Debug APK
.\gradlew.bat assembleDebug

# Signed Release APK (applicationId: com.CharcuterieShelf, targetSdkVersion: 36)
.\gradlew.bat assembleRelease

# Signed Release AAB (Google Play)
.\gradlew.bat bundleRelease
```

### QA & Verification Harness
```powershell
npm run test:qa              # Run all 28 automated verification suites
npm run test:full            # Full QA + Nuxt generate + Android Gradle debug compile
npm test                     # Frontend unit & regression tests
npm run test:i18n            # i18n syntax & ASCII sort check (42 locales)
npm run test:branding        # Package ID, custom URL scheme, and native manifests
npm run test:github          # GitHub Actions workflows and issue templates
npm run test:build           # Static Nuxt bundle check
npm run test:android         # Gradle wrapper, JDK 21, and Android SDK check
npm run test:android:compile # Native Android Gradle debug compilation
```

See [docs/ROADMAP.md](docs/ROADMAP.md) for the competitive feature roadmap and upstream Android bug triage list, and [docs/wiki/index.md](docs/wiki/index.md) for architecture notes.

---

## Credits & License

- **[Audiobookshelf](https://github.com/advplyr/audiobookshelf)** & **[audiobookshelf-app](https://github.com/advplyr/audiobookshelf-app)** by **advplyr** and contributors (GPL-3.0).
- **[Pocket Casts Android](https://github.com/Automattic/pocket-casts-android)** by **Automattic** (GPL-3.0) for podcatcher UX inspiration.
- **[Shizuku](https://github.com/RikkaApps/Shizuku)** by **RikkaApps** (Apache 2.0) for optional Work Profile-safe in-app updates.
- **[Nuxt.js](https://nuxtjs.org/)**, **[Vue.js](https://vuejs.org/)**, **[Capacitor](https://capacitorjs.com/)**, and **[ExoPlayer / Media3](https://github.com/androidx/media)**.

Licensed under the **GNU General Public License v3.0** (GPL-3.0). See [LICENSE](LICENSE).
