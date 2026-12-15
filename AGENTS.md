# AGENTS.md — AI Agent Development Guide for CharcuterieShelf

Welcome to **CharcuterieShelf**! This repository is a community-first, feature-packed fork of [Audiobookshelf](https://github.com/advplyr/audiobookshelf-app) created and maintained by **TheMagicSalami** ([cavant](https://github.com/cavant)).

Repository: `https://github.com/cavant/CharcuterieShelf.git`  
Upstream Origin: `https://github.com/advplyr/audiobookshelf-app`  
Author: **TheMagicSalami**  
Tester Support: `support@themagicsalami.net`  
Live Tester Portal: `https://cavant.github.io/CharcuterieShelf/`  
Support: [Buy Me a Coffee](https://buymeacoffee.com/themagicsalami)

---

## 1. Architectural Overview

CharcuterieShelf is a hybrid mobile client powered by **Nuxt.js (Vue 2)** embedded within a native **Capacitor 7** shell for Android (Kotlin & Gradle) and iOS.

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          CharcuterieShelf Client                        │
├─────────────────────────────────────────────────────────────────────────┤
│  Frontend Webview (Nuxt 2 / Vue 2.x / Tailwind CSS 3.4)                 │
│  - Pages: Bookshelf, Favorites, Player, Downloading, Settings, Modals   │
│  - State: Vuex Store, $localStore (Capacitor Preferences), $appUpdater  │
│  - Theming: 14 Palettes + Material You Monet Dynamic Accent Engine      │
├─────────────────────────────────────────────────────────────────────────┤
│  Capacitor Bridge Plugins                                               │
│  - AbsAudioPlayer (ExoPlayer playback, speed, silence trim, streaming)  │
│  - AbsDatabase (SQLite offline cache & local storage)                   │
│  - AbsDownloader (Foreground DownloadService, scoped storage, retry)    │
│  - AbsFileSystem (Media file resolution & cache cleanup)                │
│  - AbsThemePlugin (Android 12+ Monet dynamic wallpaper color extraction)│
│  - AbsAppUpdater (GitHub release checker, APK download & installer)     │
├─────────────────────────────────────────────────────────────────────────┤
│  Native Android (Kotlin & AndroidX)                                     │
│  - MainActivity (Edge-to-edge window insets, Monet CSS injection)       │
│  - PlayerNotificationService (ExoPlayer media session, small icon)      │
│  - MediaBrowserServiceCompat (Android Auto in-car dashboard playback)   │
│  - MediaPlayerWidget (Home screen AppWidgetProvider with Glide art)     │
│  - DownloadService & DownloadItemManager (Queue recovery, backoff)      │
│  - NetworkCallback (Local-first ping resolver & LAN/WAN auto-switch)     │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Core Distinctive Features & Capabilities

> Detailed feature specifications live in `.agents/rules/features-reference.md` (loaded on demand so `AGENTS.md` stays strictly under Antigravity's 24 KB rule cap).

- **2.1 Local-First Server Connection**: Dual LAN/WAN profiles (`utils/serverAddressResolver.js`) with 1500ms LAN / 800ms VPN probe and automatic WAN fallback.
- **2.2 Material You & 14 Curated Palettes**: Android 12+ Monet dynamic wallpaper theming (`AbsThemePlugin.kt`) + 14 built-in themes and custom accent picker.
- **2.3 Pocket Casts-Inspired Podcatcher**: Per-user podcast siloing, device-only downloads, downloaded-first sort, auto-delete played episodes, silence trim, intro/outro skip, custom speeds, and sleep timer.
- **2.4 3-Column Reorderable Favorites Grid**: Drag-and-drop podcast favorites (`pages/bookshelf/favorites.vue`) with unplayed badges and per-user persistence.
- **2.5 Resilient Download Manager**: `/downloading` queue with exponential backoff (`DownloadItemManager.kt`), batch retry/clear, safe CDN auth isolation, and 100 MB headroom buffer.
- **2.6 In-App GitHub Releases & Shizuku Updater**: Automated release detection (`plugins/appUpdater.js`), SHA-256 verification, 1-tap APK install via `FileProvider`, and optional Work Profile-safe Shizuku `pm install -r -S` streaming (`AbsAppUpdater.kt`).
- **2.7 Android Auto (Inherited Upstream + Hardened)**: `MediaBrowserServiceCompat` in-car playback with `setSessionActivity(null)` isolation, Home root node, and crash-safe FileProvider/null guards.
- **2.8 Material 3 Playback Widget**: Home screen `MediaPlayerWidget.kt` with 16dp rounded card, Glide cover art, and media controls.
- **2.9 Small Notification Icons & Branding**: Monochrome vector `R.drawable.icon_monochrome` + gourmet CharcuterieShelf iconography.
- **2.10 In-App Metadata, Chapters, Match & Cover Parity**: Full `EditItemModal.vue` editing parity with the web client.
- **2.11 3-Way Segment Switcher**: `Home | Audiobooks | Podcasts` (`components/home/MediaSectionSwitcher.vue`) persisted in `$localStore`, with generation-guarded, section-filtered shelf loading (`utils/homeShelves.js`) to prevent cross-section flashes.
- **2.12 Pocket Casts OPML Import**: Dual-mode file/paste OPML subscription importer (`OpmlImportModal.vue`).
- **2.13 New Episode Automation & WorkManager Poller**: Foreground + native Android `WorkManager` (`PodcastSyncWorker.kt`, `AbsPodcastSync.kt`) background scanner with seed-first protection, `/api/podcasts/feed` fallback, device-only downloads, and push notifications.
- **2.14 Persistent Up Next Queue, Voice Boost & Smart Storage**: Per-user persisted `PlaybackQueueModal.vue` with guarded auto-advance, native `LoudnessEnhancer` Voice Boost (`0..900` mB), and `AbsFileSystem.kt` storage usage/pruning caps.
- **2.15 Podcast Episode Ad Removal**: Offline chapter/show-notes ad detector (`utils/podcastAdDetector.js`), optional BYO HTTP(S) AI/Podly endpoint, non-destructive playback auto-skip, and lossless native MP3/M4A file splicing (`AudioAdSlicer.kt`, `AbsAdRemover.kt`, `AdRemoverModal.vue`).
- **2.16 Automated Upstream Sync & Hardened SHA-256 Updater**: Isolated `refs/upstream-tags/*` ancestry anchor (`12025ab5`), `.gitattributes` `merge=ours`, `scripts/bump-version.js`, `upstream-sync.yml` / `release-apk.yml` / `deploy-apk.yml` (`latest.json` / `latest-beta.json`), Stable/Beta channel selector, HTTPS allowlist, and streaming SHA-256 APK verification.
- **2.17 Durable Knowledge Base & Roadmap**: Compiled architecture wiki in `docs/wiki/index.md` and competitive roadmap in `docs/ROADMAP.md`.

---

## 3. Important Rules & Constraints for AI Agents

> [!CAUTION]
> **Preserve Android Application ID**:
> The internal Android package name / applicationId is **`com.CharcuterieShelf`**.
> This provides complete autonomy from the upstream Play Store app, avoids signature conflicts or Play Store update ownership blocks, and allows side-by-side installation. All future APK builds must retain `com.CharcuterieShelf`.

> [!IMPORTANT]
> **Headless Execution & No Interactive Prompts**:
> When running in headless or remote sessions, NEVER execute commands that trigger interactive UAC dialogs or prompt for user interaction in terminal.
> All Gradle commands should use `$env:JAVA_HOME = "C:\Java\jdk-21"` and run non-interactively via PowerShell.

> [!TIP]
> **Cloud Distribution Path**:
> After building release or debug APKs/AABs, copy the resulting binaries to:
> 1. `E:\Google Drive\CharcuterieShelf.apk` and `E:\Google Drive\CharcuterieShelf.aab`
> 2. `C:\Users\Connor\OneDrive\CharcuterieShelf.apk` and `C:\Users\Connor\OneDrive\CharcuterieShelf.aab`

> [!IMPORTANT]
> **Tester Contact & Google Play Closed Testing**:
> Tester contact email in documentation and Google Play callouts must be **`support@themagicsalami.net`**.
> Closed testing requires 14–20 opted-in testers active for 14 consecutive days. Issue templates and workflows must accommodate tester request submissions without auto-closing them.

> [!IMPORTANT]
> **In-App Update Notification Rule (Version Bump + Tag Required)**:
> Pushing commits to `master` alone only updates the debug build and does **NOT** notify existing installed apps of an update (`latest.json` / `latest-beta.json` track signed GitHub Releases). Whenever shipping user-facing fixes or releases that existing installs should receive via the in-app updater, agents MUST bump the version with `node scripts/bump-version.js --version <next> --bump-code`, push `master`, and push the matching `v<next>` git tag so `release-apk.yml` builds/signs the release, refreshes GitHub Pages manifests, and passes `verify-pages-manifests`.

> [!IMPORTANT]
> **Mandatory Documentation Maintenance**:
> Any time the application is updated with new or modified features, agents MUST update project documentation to accurately reflect the current feature set. Specifically:
> 1. Maintain an up-to-date, comprehensive feature list and screenshots in `readme.md`.
> 2. Update `walkthrough.md` to document the latest feature set and verification results.
> 3. Ensure `AGENTS.md` remains 100% comprehensive and synchronized.

---

## 4. Full-Stack End-to-End Testing & Code Review Harness

CharcuterieShelf includes an end-to-end automated testing and code review harness in `tests/` executed via `scripts/run-qa-harness.js`.

### 4.1 Running the Harness
```powershell
# Run entire test harness (all 34 verification suites)
npm run test:qa
# or
node scripts/run-qa-harness.js --all

# Run full end-to-end suite including static Nuxt generation AND native Android debug compilation
npm run test:full
# or
node scripts/run-qa-harness.js --full

# Run individual verification suites
npm test                  # Frontend unit & regression suite
npm run test:i18n         # i18n syntax & ASCII sort check
npm run test:branding     # Application ID, manifests, and branding assets
npm run test:github       # GitHub Actions workflow & issue template validation
npm run test:build        # Nuxt generate & static bundle health
npm run test:android      # Gradle environment, SDK & JDK 21 integrity
npm run test:android:compile # Execute native Android gradle debug compilation
```

### 4.2 Reusable Antigravity Skill
The harness is packaged as a single canonical reusable agent skill located at:
- `.agents/skills/charcuterieshelf-qa-review/SKILL.md`
Agents can activate this skill whenever reviewing PRs, onboarding new features, or certifying releases for deployment.

---

## 5. Development & Build Workflow

### 5.1 Prerequisites
- Node.js 20+ (Node 24 supported)
- Java JDK 21 (`C:\Java\jdk-21`)
- Android SDK (`C:\Android\Sdk`)

### 5.2 Compiling the Frontend & Syncing
```powershell
# Compile Nuxt static bundle into /dist
npm run generate

# Sync web assets and Capacitor configuration with Android native project
npx cap sync
```

### 5.3 Building Android APKs & AAB (Play Store)
```powershell
$env:JAVA_HOME = "C:\Java\jdk-21"
$env:Path = "C:\Java\jdk-21\bin;" + $env:Path
cd android

# Build Debug APK
.\gradlew.bat assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk

# Build Signed Release APK (applicationId: com.CharcuterieShelf)
.\gradlew.bat assembleRelease
# Output: android/app/build/outputs/apk/release/app-release.apk

# Build Signed Release Android App Bundle (AAB for Google Play)
.\gradlew.bat bundleRelease
# Output: android/app/build/outputs/bundle/release/app-release.aab
```

### 5.4 Git & Push Workflow
Remote URL: `https://github.com/cavant/CharcuterieShelf.git`  
Branch: `master`
```powershell
git add .
git commit -m "Your commit message"
git push origin master
```

---

## 6. Directory Structure Reference

```
F:\audiobookshelf_app\
├── .agents/
│   ├── plugins.json                      # Scoped Tier-2 plugins (mobile, UI, Android CLI)
│   ├── rules/features-reference.md       # On-demand detailed feature specs (<24 KB)
│   └── skills/charcuterieshelf-qa-review/ # Canonical Antigravity QA skill
├── .github/
│   ├── ISSUE_TEMPLATE/                   # Bug report, feature request, tester request
│   ├── workflows/                        # build-apk, deploy-apk, i18n-check, close_blank_issues
│   └── testing-page-template.html        # GitHub Pages test deployment template
├── android\                              # Android native project (Kotlin & Gradle)
│   ├── app\src\main\
│   │   ├── java\com\audiobookshelf\app\
│   │   │   ├── MainActivity.kt           # Webview container, Monet color injection
│   │   │   ├── MediaPlayerWidget.kt      # Home screen AppWidgetProvider
│   │   │   ├── managers\                 # DownloadItemManager, DbManager
│   │   │   ├── player\                   # PlayerNotificationService (ExoPlayer & MediaSession)
│   │   │   ├── plugins\                  # AbsAudioPlayer, AbsDownloader, AbsAppUpdater, AbsThemePlugin
│   │   │   └── services\                 # DownloadService, DownloadServiceHost
│   │   └── res\
│   │       ├── drawable/                 # Vector assets, icon_monochrome, widget_card_background
│   │       ├── layout\                   # media_player_widget.xml
│   │       ├── values\strings.xml        # App branding & URL scheme
│   │       └── xml\                      # automotive_app_desc.xml, file_paths.xml
├── assets\                               # Stylesheets (tailwind.css - 14 themes, app.css)
├── components\
│   ├── app\                              # Appbar, AudioPlayer, SideDrawer, MediaSectionSwitcher
│   ├── modals\                           # AppUpdateModal, PodcastSettingsModal, SleepTimerModal
│   ├── tables\podcast\                   # EpisodesTable, EpisodeRow, LatestEpisodeRow
│   └── widgets\                          # DownloadProgressIndicator, LoadingSpinner
├── pages\
│   ├── bookshelf\                        # Bookshelf index, favorites.vue, latest.vue
│   ├── downloading.vue                   # Download queue manager & error recovery
│   ├── item\_id\                         # Audiobook / Podcast details screen
│   └── settings.vue                      # App updates, 14 themes, accent picker, Android Auto guide
├── plugins\
│   ├── appUpdater.js                     # GitHub releases update checker & semver
│   ├── localStore.js                     # Per-user podcast subscriptions & favorites
│   └── serverAddressResolver.js          # Local-first LAN ping probe & WAN fallback
├── scripts\
│   ├── run-qa-harness.js                 # Master QA test harness runner
│   └── publish_to_play_store.py          # Google Play Developer API publisher
├── tests\                                # Full-stack automated unit & regression test suites
│   ├── unit/                             # update-checker, duration, favorites, theming, queue, i18n
│   ├── branding/                         # Application ID, manifests, and assets
│   ├── github/                           # Workflow linting and issue templates
│   └── e2e/                              # Static bundle health & android gradle integrity
├── strings\                              # 42 localization JSON files (en-us.json, etc.)
├── capacitor.config.json                 # Capacitor settings (com.CharcuterieShelf)
├── package.json                          # Project dependencies, scripts & metadata
└── nuxt.config.js                        # Nuxt application configuration
```

---

## 7. Workspace Configuration

- **Scoped Plugins (`.agents/plugins.json`):** `frontend-mobile-development`, `ui-design`, and `android-cli-plugin` loaded automatically alongside global Tier-1 core plugins.
- **Memory & Code Intelligence:**
  - `claude-mem` (`:37727`) — project `audiobookshelf_app` (backfilled episodic history + live hooks).
  - `Hindsight` (`:8888` / UI `:9998`) — banks `antigravity-audiobookshelf_app` & `antigravity-general`.
  - `codebase-memory-mcp` (`:9749`) — indexed as `F-audiobookshelf_app` (use `search_graph`/`trace_path` before brute-force grepping).
- **MCP Servers:** `github-mcp-server` (uses `GITHUB_PERSONAL_ACCESS_TOKEN` from Windows User Env) and `chrome-devtools-mcp` enabled globally.
- **Active Plans:** Preserve `.superpowers/sdd/2026-12-05-roadmap/` untouched; see `docs/agents/workspace-configuration-plan.md` for the workspace configuration record.
