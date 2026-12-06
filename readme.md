<div align="center">

# CharcuterieShelf

### Open-source Android client for self-hosted Audiobookshelf servers.

[![Download Release APK](https://img.shields.io/badge/Download_APK-v0.14.24--beta-success?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cavant/CharcuterieShelf/releases/latest/download/CharcuterieShelf.apk)
[![Tester Portal](https://img.shields.io/badge/Web_Portal-GitHub_Pages-1f6feb?style=for-the-badge&logo=githubpages&logoColor=white)](https://cavant.github.io/CharcuterieShelf/)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg?style=for-the-badge)](https://www.gnu.org/licenses/gpl-3.0)
[![Platform: Android](https://img.shields.io/badge/Platform-Android_8--16-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/cavant/CharcuterieShelf)
[![Buy Me a Coffee](https://img.shields.io/badge/Support-Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/themagicsalami)

<br/>

<img alt="CharcuterieShelf App Overview" src="screenshots/DeviceDemoScreens.png" width="100%" />

</div>

---

## About CharcuterieShelf

**CharcuterieShelf** is a community-maintained fork of [Audiobookshelf](https://github.com/advplyr/audiobookshelf-app) by **TheMagicSalami** ([cavant](https://github.com/cavant)). It installs under its own Android package ID (`com.CharcuterieShelf`) so you can run it side-by-side with the official app without signature conflicts.

The upstream Audiobookshelf app covers core streaming and offline playback. CharcuterieShelf builds on that foundation to add local/remote auto-switching, a full Pocket Casts-style podcatcher, offline podcast ad removal, native audio effects (Voice Boost, 5-band Equalizer, Mono Downmix), Material You + 14 built-in themes, web-client editing parity, and verified in-app updates with Shizuku support.

### What CharcuterieShelf Adds Over the Official App

| Area | Added in CharcuterieShelf |
| :--- | :--- |
| **Connection & Navigation** | Dual LAN/WAN server profiles with automatic local-first failover; 3-way `Home \| Audiobooks \| Podcasts` switcher; inline podcast library creation. |
| **Audiobooks & Playback** | Smart Rewind on Resume, 1-tap Undo Seek + position history, per-book playback speed, Auto-Download Next Book in Series, Character & Plot Notes per book, Dynamic Cover-Art player theming, and oversized Car Mode UI. |
| **Native Audio Pipeline** | ExoPlayer Trim Silence, per-show Voice Boost (`LoudnessEnhancer`), 5-band native Android Equalizer presets, and hardware-safe Mono Downmix for single-earbud listening. |
| **Podcatcher & Ad Removal** | Per-user podcast siloing, device-only downloads (`autoDownloadEpisodes: false`), Pocket Casts OPML 2.0 import & export, 3-column drag-to-reorder Favorites grid, Smart Filters & Folders, Castro-style Episode Inbox, persistent Up Next queue, `WorkManager` background polling, and 3-tier offline/BYO-AI ad removal with lossless MP3/M4A splicing. |
| **In-App Editing Parity** | Interactive chapter editor (including Audible ASIN fetch), multi-provider metadata match (Google Books, Audible, OpenLibrary), and cover art uploader/search. |
| **Theming & UI** | Android 12+ Material You (Monet) + AMOLED Monet, 12 curated palettes, live custom accent picker, and WCAG AA contrast checks (`>= 4.5:1`). |
| **Downloads & Reliability** | Dedicated `/downloading` queue with exponential backoff retries, Smart Storage caps + 1-tap cleanup, secret-free JSON settings backup/restore, Material 3 widget hardening, and early Android bug patches (`#1973`, `#1913`/`#2087`, `#2076`, `#2089`, `#2131`, `#2136`). |
| **Updates & Upstream Sync** | Verified SHA-256 in-app GitHub Releases updater with optional Work Profile-safe **Shizuku** installation, plus automated daily upstream sync CI. |

---

## Feature Tour

### 1. Local-First Server Switching & 3-Way Home Navigation

Store both a **LAN Address** (`http://192.168.1.x:13378`) and a **Remote Address** (`https://audio.example.com`) under one server profile. CharcuterieShelf probes your LAN address first (1500 ms on Wi-Fi, 800 ms for private IPs over VPN) and falls back to your remote URL automatically when you leave home, re-checking when returning to the app or changing networks.

Beneath the app bar, a 3-way switcher moves between **Home**, **Audiobooks**, and **Podcasts**. The combined **Home** view aggregates Continue Listening, Recently Added, and local downloads across both media types without cross-section loading flashes, remembers your last section across restarts, and lets you create a server podcast library inline if one does not exist yet.

<div align="center">
  <img alt="Dual LAN and Remote Server Connection Profile" src="screenshots/01_server_connect.png" width="360px" />
</div>

---

### 2. Audiobook Library, Playback Tools & Driving Mode

CharcuterieShelf extends audiobook listening with everyday quality-of-life controls inspired by Smart AudioBook Player, Prologue, Volume, and Buchable:

- **Smart Rewind on Resume:** Automatically rewinds 5–30 seconds proportionally when resuming after a pause longer than 1 minute.
- **1-Tap Undo Seek & Position History:** Records seek/chapter jumps per item and surfaces an instant **Undo Seek** pill in the fullscreen player if you accidentally scrub your spot.
- **Per-Book Speed & Series Auto-Download:** Remembers playback speed per audiobook and can automatically pre-download the next unread book in a series on Wi-Fi once the current book passes 85%.
- **Character & Plot Notes:** Keep per-book character lists and plot notes right from the book details screen—handy for long fantasy and sci-fi series.
- **Native Audio Effects:** 5-band Android Equalizer (`Flat`, `Voice Clarity`, `Bass Boost`, `Treble Boost`, `Late Night`) and a **Mono Downmix** toggle for single-earbud listening, alongside optional **Dynamic Cover-Art Player Theming**.
- **Dedicated Car Mode:** Oversized, high-contrast driving controls in **Side Drawer → Car Mode** for vehicles without Android Auto.

<div align="center">
  <img alt="Bookshelf Library View" src="screenshots/02_bookshelf.png" width="360px" style="margin-right: 16px;" />
  <img alt="Audiobook Details Screen" src="screenshots/03_book_details.png" width="360px" />
</div>

---

### 3. Pocket Casts-Style Podcatcher, Automation & Ad Removal

Designed for listeners who want a dedicated podcatcher backed by their own server without filling the server's disk with transient podcast audio:

- **Per-User Subscriptions & Device-Only Downloads:** Each user maintains a private subscription list per server. Episodes download strictly to device storage or stream directly from RSS enclosures (`autoDownloadEpisodes: false`), while listening progress syncs across devices (including hybrid RSS bookmark snapshots and cold-start safe `local_stream_` persistence).
- **OPML 2.0 Import & Export + Settings Backup:** Import subscriptions from Pocket Casts (`.opml`/`.xml` file or paste) with live feed preview, export your current subscriptions back to OPML 2.0, and back up/restore app settings as portable JSON (tokens and passwords are never exported).
- **Favorites Grid, Smart Filters & Episode Inbox:** Arrange top shows in a 3-column drag-to-reorder Favorites grid with unplayed badges and custom folders, filter episodes with Smart Filter chips (`Unplayed & Downloaded`, `Under 30 min`, `New This Week`, `In Progress`), and triage new episodes in a Castro-style **Episode Inbox** (**Play Next**, **Queue Last**, **Archive**).
- **Persistent Up Next Queue & Background Sync:** Reorderable per-account `Up Next` queue with auto-advance, backed by Android `WorkManager` periodic polling (`/api/podcasts/feed` fallback), auto-download, push notifications, and **Auto-Delete Played Episodes**.
- **Per-Show Audio Controls:** ExoPlayer Trim Silence, per-podcast Voice Boost (`LoudnessEnhancer` `+6 dB`), custom playback speed, intro/outro skipping, and End-of-Episode sleep timer.
- **3-Tier Podcast Ad Removal:** Detects sponsor breaks offline from chapter markers and show-notes timestamps, accepts manual `MM:SS - MM:SS` cut ranges, and supports optional user-configured self-hosted (e.g., Podly) or OpenAI-compatible endpoints without forwarding Audiobookshelf tokens. Skip ad breaks non-destructively during playback or strip them losslessly from downloaded **MP3** and **M4A/MP4/AAC** files with automatic duration, chapter, and progress remapping.

<div align="center">
  <img alt="Per-Podcast Playback, Skip, and Automation Settings" src="screenshots/07_pocketcasts_settings.png" width="360px" />
</div>

---

### 4. In-App Metadata, Chapters, Match & Cover Editing

Fix typos, adjust chapter boundaries, or swap artwork directly on your phone without opening the desktop web client:

- **Chapter Editor:** Shift timestamps in bulk, fine-tune with `+/- 1s` controls, populate from audio tracks, or fetch chapters by Audible ASIN.
- **Provider Match:** Search Google Books, Audible, and OpenLibrary with field-by-field merge checkboxes.
- **Cover Art Manager:** Upload from device gallery/camera, paste a URL, or search providers for higher-resolution covers.

<div align="center">
  <img alt="In-App Chapter Editor" src="screenshots/04_edit_chapters.png" width="300px" style="margin-right: 12px;" />
  <img alt="In-App Metadata Provider Match" src="screenshots/05_edit_match.png" width="300px" style="margin-right: 12px;" />
  <img alt="In-App Cover Art Manager" src="screenshots/06_edit_cover.png" width="300px" />
</div>

---

### 5. Material You & 14 Built-In Themes

- **Android 12+ Material You (Monet):** Dynamically extracts wallpaper colors for both standard `material-you` and pitch-black `material-you-amoled` (`#000000`).
- **12 Curated Palettes:** `dracula`, `tokyo-night`, `gruvbox`, `rose-pine`, `black`, `nord`, `catppuccin`, `forest`, `sepia`, `slate`, `dark`, and `light`—all verified for WCAG AA button contrast (`>= 4.5:1`).
- **Custom Accent Picker:** Override any theme's accent color live in Settings.

<div align="center">
  <img alt="Material You and Built-In Theme Picker" src="screenshots/08_theme_picker.png" width="360px" />
</div>

---

### 6. Download Manager, Widgets, Android Auto & Verified In-App Updates

- **Resilient Download Manager (`/downloading`):** Real-time progress cards, per-file breakdowns for multi-part audiobooks, exponential backoff retry (1s to 30s, max 5 attempts), batch Retry/Clear/Cancel controls, and Smart Storage caps with 1-tap cleanup.
- **Material 3 Home Screen Widget & Hardened Android Auto:** Rounded Material 3 widget with Glide cover art and 48 dp media buttons; upstream `MediaBrowserServiceCompat` Android Auto hardened with `setSessionActivity(null)`, dual bitmap+URI dashboard cover art (`#1973`), and Bluetooth/headphone controls (`#1913`/`#2087`, `#2076`).
- **SHA-256 + Shizuku In-App Updater:** Checks for new GitHub Releases on startup, foreground resume, and network reconnect, enforces an HTTPS host/redirect allowlist, verifies the APK SHA-256 digest before installing, and supports optional **Shizuku** (`pm install -r -S`) installation for devices where an Android Work Profile blocks standard sideloading.
- **Automated Upstream Sync CI:** Daily GitHub Actions workflow tracks `advplyr/audiobookshelf-app` via `refs/upstream-tags/*`, runs the full QA harness, and publishes signed releases with refreshed GitHub Pages manifests.

---

<details>
<summary><strong>Recent Release Highlights (v0.14.20-beta – v0.14.24-beta)</strong></summary>

- **v0.14.24-beta:** Auto-Download Next Book in Series (Wi-Fi past 85%), native ExoPlayer Mono Downmix toggle, Dynamic Cover-Art Player Theming, per-book Character & Plot Notes modal, Smart Podcast Filter chips & Folder grouping UI, plus full code & memory-leak review.
- **v0.14.23-beta:** Android 11+ `<queries>` package visibility for Shizuku detection, CDN cache-busting on update checks, and automatic `workflow_call` Pages manifest refresh after every release.
- **v0.14.22-beta:** Dedicated Car Mode modal, Smart Podcast Filters & Folders engine, EQ cold-start restore, per-book speed auto-apply, Episode Inbox poller wiring, and upstream Android patches (`#1913`/`#2087`, `#2076`, `#2089`).
- **v0.14.21-beta:** Smart Rewind on Resume, 1-tap Undo Seek + position history, OPML 2.0 export & secret-free settings backup/restore, Castro-style Episode Inbox, 5-band native Equalizer, OIDC `charcuterieshelf://oauth` parity, and upstream patches (`#1973`, `#2131`, `#2136`).
- **v0.14.20-beta:** Combined Home 0.5s flash/fallback fix, Work Profile-safe Shizuku in-app update installer, and automated upgrade crash-safety verification.

</details>

---

## Join the Google Play Closed Test

Google Play requires personal developer accounts to keep 14–20 opted-in testers active for 14 consecutive days before unlocking production releases.

1. Email your Google Play account address to **[support@themagicsalami.net](mailto:support@themagicsalami.net)** (subject: `CharcuterieShelf Tester`) or open a **[Closed Testing Request Issue](https://github.com/cavant/CharcuterieShelf/issues/new?template=tester_request.yml)**.
2. Download signed releases or automated test APKs from the **[CharcuterieShelf Web Portal](https://cavant.github.io/CharcuterieShelf/)**.
3. Once added to the tester group, opt in on the web: **[Join Closed Testing](https://play.google.com/apps/testing/com.CharcuterieShelf)**
4. Install from Google Play: **[CharcuterieShelf on Google Play](https://play.google.com/store/apps/details?id=com.CharcuterieShelf)**
5. Keep the app installed for 14 days while using it normally.

---

## Privacy & Support

1. **No telemetry or analytics:** CharcuterieShelf does not collect, log, or transmit personal data, usage metrics, or device identifiers.
2. **Direct server connection:** Network traffic goes strictly between your device and your self-hosted Audiobookshelf server (plus GitHub/GitHub Pages only when checking for app updates, and any optional ad-detection endpoint you explicitly configure).
3. **Local-only storage:** Credentials, playback progress, and offline media stay on your device (`android:allowBackup="false"`).
4. **No ads or trackers:** Zero advertising SDKs or third-party tracking libraries.

CharcuterieShelf is free and open source under GPL-3.0. If you find it useful, you can support ongoing maintenance on [Buy Me a Coffee](https://buymeacoffee.com/themagicsalami).

<div align="center">
  <img alt="Support and Zero-Data Privacy Settings" src="screenshots/09_support_and_privacy.png" width="360px" />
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
npm run test:qa              # Run all automated verification suites
npm run test:full            # Full QA + Nuxt generate + Android Gradle debug compile
npm test                     # Frontend unit & regression tests
npm run test:i18n            # i18n syntax & ASCII sort check (42 locales)
npm run test:branding        # Package ID, custom URL scheme, and native manifests
npm run test:github          # GitHub Actions workflows and issue templates
npm run test:build           # Static Nuxt bundle check
npm run test:android         # Gradle wrapper, JDK 21, and Android SDK check
npm run test:android:compile # Native Android Gradle debug compilation
```

See [docs/ROADMAP.md](docs/ROADMAP.md) for the competitive roadmap and upstream Android bug tracker, and [docs/wiki/index.md](docs/wiki/index.md) for architecture notes.

---

## Credits & License

- **[Audiobookshelf](https://github.com/advplyr/audiobookshelf)** & **[audiobookshelf-app](https://github.com/advplyr/audiobookshelf-app)** by **advplyr** and contributors (GPL-3.0).
- **[Pocket Casts Android](https://github.com/Automattic/pocket-casts-android)** by **Automattic** (GPL-3.0) for podcatcher UX inspiration.
- **[Shizuku](https://github.com/RikkaApps/Shizuku)** by **RikkaApps** (Apache 2.0) for optional Work Profile-safe in-app updates.
- **[Nuxt.js](https://nuxtjs.org/)**, **[Vue.js](https://vuejs.org/)**, **[Capacitor](https://capacitorjs.com/)**, and **[ExoPlayer / Media3](https://github.com/androidx/media)**.

Licensed under the **GNU General Public License v3.0** (GPL-3.0). See [LICENSE](LICENSE).
