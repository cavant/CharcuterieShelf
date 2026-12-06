---
trigger: model_decision
description: Detailed feature reference for CharcuterieShelf (local-first sync, Material You palettes, Pocket Casts playback, Android Auto, widgets, OPML, and in-app updater).
---

# CharcuterieShelf Core Distinctive Features & Capabilities

### 2.1 Unified Local & Remote Server Connection with Local-First Priority
- Allows configuring a single server profile with two network addresses:
  1. `address` / `remoteAddress`: Remote WAN URL (e.g. `https://audio.mydomain.com`).
  2. `localAddress`: Local LAN URL (e.g. `http://192.168.1.69:13378`).
  3. `localNetworks`: Comma-separated Wi-Fi SSIDs for legacy matching.
- **Local-First Priority (`utils/serverAddressResolver.js`)**:
  - Always probes `localAddress` first with a fast 1500ms ping (`/ping` endpoint), completely bypassing Android 10+ SSID location permissions.
  - Cellular connections with private LAN IPs receive an ultra-fast 800ms ping to smoothly accommodate VPN users without delaying standard fallback.
  - Automatically falls back to `remoteAddress` if LAN is unreachable.
  - Active lifecycle listener (`plugins/init.client.js`) triggers auto-switching whenever the app returns to the foreground.

### 2.2 Material You Dynamic Theming & 14 Curated Palettes
- **Monet Dynamic Theming Engine**: Android 12+ (API 31+) wallpaper extraction via `AbsThemePlugin.kt` and `MainActivity.kt`.
- Injected dynamic CSS tokens: `--dynamic-accent`, `--dynamic-bg`, `--dynamic-primary`, `--dynamic-secondary`, `--dynamic-fg`, etc.
- **14 Built-In Hand-Crafted Themes** in `assets/tailwind.css`:
  1. `material-you`: Android 12+ Monet wallpaper extraction with adaptive neutral tones.
  2. `material-you-amoled`: True OLED pitch black (`#000000`) with Monet dynamic accents.
  3. `dark`: Default Audiobookshelf balanced charcoal dark theme.
  4. `black`: Pitch Black OLED (`#000000`) theme for AMOLED battery saving.
  5. `nord`: Arctic blue-gray developer palette (`#2e3440`).
  6. `catppuccin`: Macchiato pastel tones on rich plum (`#24273a`).
  7. `dracula`: Iconic vampire dark theme with rich purple & pink accents (`#282a36`).
  8. `tokyo-night`: Cyberpunk deep navy with electric cyan highlights (`#1a1b26`).
  9. `gruvbox`: Retro warm dark with golden yellow accents (`#282828`).
  10. `rose-pine`: Muted elegance with soft rose accents (`#191724`).
  11. `forest`: Deep pine evergreen with mint highlights (`#14221c`).
  12. `sepia`: Warm antique paper and terracotta tones (`#2e2621`).
  13. `slate`: Midnight blue slate with cyan trackbars (`#18212f`).
  14. `light`: Crisp daytime white theme (`#ffffff`).
- **Interactive Custom Accent Color Picker**: Settings page allows picking custom accent tones (Default, Emerald, Electric Cyan, Sky Blue, Royal Violet, Hot Pink, Sunset Amber, Crimson Red, Lime) that react in real-time across all components.

### 2.3 Pocket Casts-Inspired Podcatcher Playback & Feed Parity
- **Per-User Podcast Siloing**: Each user on a server maintains an independent subscription list stored in device preferences (`podcast_subs_${serverAddress}_${userId}`). Subscribed podcasts appear on personalized shelves and bookshelf grids.
- **Device-Only Downloads & Direct Streaming**: Audio files download strictly to the Android device via `AbsDownloader.kt` or stream directly over HTTP/HTTPS (`PLAYMETHOD_DIRECTSTREAM`). The server's hard drive is never filled with media files.
- **Downloaded-First Smart Sort**: Downloaded episodes automatically float to the top of the episode list with a visual section divider in `EpisodesTable.vue`.
- **Auto-Delete Played Episodes**: Automatically deletes downloaded podcast episode audio files from local storage upon playback completion (`PlayerNotificationService.kt:handlePlaybackEnded`), cleaning up empty local library containers in SQLite DB and notifying the webview via `onLocalEpisodeDeleted` without touching server files or listening progress.
- **Configurable Auto-Delete Controls**: Global master toggle in Settings ("Podcasts & Downloads" → "Auto-Delete Played Podcasts", stored in `DeviceSettings` and `$store.state.settings.autoDeletePlayedPodcasts`) and per-podcast override toggle in `PodcastSettingsModal.vue`, enabled by default.
- **Manual Click-to-Delete Downloads**: Interactive `download_done` badge on episode rows (`EpisodeRow.vue`, `LatestEpisodeRow.vue`) allowing 1-tap confirmation and deletion of downloaded media directly from episode lists with instant reactive UI update.
- **Silence Trimming**: Native ExoPlayer audio pipeline integration via `AbsAudioPlayer.setSkipSilence({ enabled })`.
- **Intro & Outro Skipping**: Configurable seconds (`skipFirst` and `skipLast`) stored per-podcast in `$localStore` via `components/modals/PodcastSettingsModal.vue`.
- **Custom Playback Speeds**: Remembers playback speeds per podcast show.
- **End of Episode Sleep Timer**: Automatically computes remaining episode time in `SleepTimerModal.vue`.
- **Quick Filters & Search**: Real-time title search and horizontal status chips (`All`, `Unplayed`, `In Progress`, `Complete`, `Downloaded`) in `EpisodesTable.vue`.
- **Flexible Episode Sorting**: Newest/Oldest, Shortest/Longest duration, Title A→Z/Z→A, Season & Episode number.

### 2.4 Podcast 3-Column Reorderable Favorites Grid
- **Dedicated Favorites Tab**: Located under Podcasts navigation (`pages/bookshelf/favorites.vue`).
- **Pocket Casts-Style 3-Column Badge Grid**: Displays podcast cover art with circular unplayed episode count badges in the top-right corner.
- **Drag-and-Drop Reordering**: Long-press any show or tap the "Reorder" button to activate reorder mode with tactile wobble animation and drag-and-drop icon reordering via `vuedraggable`.
- **Per-User Local Persistence**: Ordering is saved per user and server connection profile in `$localStore` (`podcast_favs_${serverAddress}_${userId}`).
- **Batch Add & Manage Modal**: Filterable picker modal to favorite or unfavorite shows across the library with 1 tap.
- **1-Tap Seeding from Subscriptions**: Automatically populates the favorites shelf from current user subscriptions when empty.

### 2.5 Resilient Download Manager & Queue Recovery
- **Dedicated Download Queue View**: Redesigned `/downloading` page with thumbnails, real-time download percentages, MB counters, and animated indicators.
- **Error Recovery & Exponential Backoff**: Prevents download stalls with smart exponential retry backoff (1s, 2s, 4s, 8s, 16s, capped at 30s; max 5 retries) in `DownloadItemManager.kt` and `utils/downloadQueueUtils.js`.
- **Granular Item Controls**: Individual **Retry** and **Cancel / Remove** actions on every active or failed media download.
- **Global Batch Management**: 1-tap **Retry All Failed**, **Clear Failed**, and **Cancel All** batch controls.
- **Collapsible File-by-File Breakdown**: Inspect individual files and parts within a multi-file audiobook with specific progress and error diagnostics.
- **Safe Enclosure & CDN Auth Isolation**: Enclosure URLs starting with `http://` or `https://` are never prepended with the server address, the server's `Authorization: Bearer` header is never leaked to external third-party podcast CDNs, and requests include a clean mobile client `User-Agent` (`CharcuterieShelf/0.14.10`) to prevent CDN 403 Forbidden blocks.
- **Sane Disk Headroom Reservation**: `tryReserve()` and `hasAvailableSpace()` use a fixed 100MB buffer rather than 5% total device storage (which previously blocked downloads on large 256GB/512GB drives).

### 2.6 In-App Update Detection & Installation from GitHub Releases
- **Automated Update Detection**: CharcuterieShelf checks GitHub Releases API for newer versions automatically in the background on startup (`plugins/appUpdater.js`).
- **One-Tap Download & Install**: Streamlines APK downloading with a live progress bar and automatically launches Android's system package installer via `FileProvider` (`AbsAppUpdater.kt`).
- **On-Demand Checking & Release Notes**: Check for updates anytime from **Settings → App Updates**, read formatted changelogs, or tap the pulsing **Update Available** badge in `SideDrawer.vue`.
- **Permission & Security**: Uses `REQUEST_INSTALL_PACKAGES` permission and secure `FileProvider` content URIs (`com.CharcuterieShelf.fileprovider`).

### 2.7 Android Auto In-Car Dashboard Playback (Inherited Upstream Feature & Enhanced Stability)
- **Inherited Upstream Capability**: MediaBrowserServiceCompat integration is inherited directly from upstream Audiobookshelf and works by default. Do not advertise or highlight Android Auto as a custom fork-exclusive differentiator in public readmes or feature lists.
- **MediaBrowserServiceCompat Integration**: In-car dashboard playback, media browsing, and search support directly through Android Auto (`PlayerNotificationService.kt`).
- **Driver Distraction & In-Car Screen Isolation**: Standard Android Auto media apps render via system templates from `MediaBrowserServiceCompat` and must NOT declare `distractionOptimized="true"` on `MainActivity` or `<application>` (which erroneously tells Android Auto to launch the phone activity on click). In `PlayerNotificationService.kt:onGetRoot()`, `mediaSession.setSessionActivity(null)` is set upon connection so Android Auto displays its native in-car Now Playing and media browser UI directly on the head unit instead of launching the phone activity. Phone notifications continue to use `sessionActivityPendingIntent` via `AbMediaDescriptionAdapter.kt`.
- **Active Session Management & Background Sleep Integrity**: Media playback is initiated on-demand by explicit user selection in the UI or Android Auto browse tree. Premature session injection (`restoreLastPlaybackSessionIfNeeded`) is permanently disabled to eliminate background sleep/resume crashes and `ForegroundServiceStartNotAllowedException` on Android 12–15.
- **Now Playing Back/Home Navigation**: When navigating back from the Now Playing screen in Android Auto, root (`/`) presents a dedicated **Home** (`HOME_ROOT = "__HOME__"`) node featuring combined audiobooks and podcasts (Continue Listening, Recently Added, and Downloads).
- **Crash Immunity & Scoped Storage FileProvider**: In `res/xml/file_paths.xml`, added `<external-path name="external" path="." />` to resolve `IllegalArgumentException` when FileProvider accesses downloaded media art in external storage. All episode browser loaders and cover art decoders (`LocalLibraryItem.kt`, `MediaManager.kt`, `PlayerNotificationService.kt`) are wrapped in safe try-catches and null guards to prevent binder crashes.
- **Sideload vs Google Play Distribution**: Android Auto restricts sideloaded APKs while driving unless installed with Google Play source origin (`com.android.vending`) via AAEnabler (`malebuffy/AAEnabler`), KingInstaller (`fcaronte/KingInstaller`), ADB (`adb install -i "com.android.vending"`), or official Google Play Closed Testing track with "Unknown sources" toggled in Android Auto Developer Settings.
- **Instant Root Menu & Background Refresh**: `onLoadChildren("/")` returns available/local items instantly to prevent Android Auto's 5-second binder timeout, followed by background synchronization and `notifyChildrenChanged("/")`.
- **Universal Automotive Connection**: `isValid()` allows all connecting media browser clients across wireless adapters, head units, and Android Automotive OS.
- **Automotive Metadata**: Declares `automotive_app_desc.xml` and small car icon metadata in `AndroidManifest.xml`.

### 2.8 Modern Material 3 Playback Widget
- Home screen widget powered by `MediaPlayerWidget.kt` and `res/layout/media_player_widget.xml`.
- 16dp rounded card with subtle outline (`widget_card_background.xml`), rounded cover art (Glide transform), bold title, artist, and media controls (Rewind, Play/Pause, Fast-Forward).

### 2.9 Small Notification Icons & Bitmap Notifications
- **CharcuterieShelf Small Notification Icon**: Dedicated monochrome vector icon `R.drawable.icon_monochrome` (cutting board with salami slices & books) used in `DownloadService.kt`, `PlayerNotificationService.kt`, and Android Auto metadata to ensure crisp rendering on Android status bars without gray clipping boxes.
- **Library Icon & Play Store Branding**: Updated `abs_audiobookshelf.xml` and `ic_launcher-playstore.png` with full CharcuterieShelf gourmet iconography.
- **Media Notification Artwork**: Full-color bitmap artwork rendered into system media controls.

### 2.10 In-App Metadata, Chapters, Match & Cover Parity
- Full web client parity implemented in `components/modals/item/EditItemModal.vue`:
  - **Details Tab**: Title, author, narrator, series, description, genre, tags, ISBN, ASIN.
  - **Chapters Tab**: Interactive chapter timeline with `+/- 1s` fine increment and Audible lookup.
  - **Match Tab**: Online provider search via Google Books, Audible, OpenLibrary.
  - **Cover Tab**: Camera/gallery upload, URL import, provider cover selection.

### 2.11 3-Way Top-Level Segment Switcher (Home | Audiobooks | Podcasts)
- Three-cell top-level segmented toggle (`MediaSectionSwitcher.vue`) positioned below the Appbar.
- Defaults to **Home** (`home`), which simultaneously aggregates both audiobook and podcast shelves (Continue Listening, Recently Added, Recommendations, and Downloads) into a unified dashboard without forcing a switch to podcasts.
- Preserves user preference in `$localStore` (`defaultHomeSection`) so restarting the app seamlessly restores the chosen view (Home, Audiobooks, or Podcasts).
- Automated creation modal if no podcast library exists on the server.

### 2.12 Pocket Casts OPML Import & Device Storage Integrity
- OPML / XML feed import modal (`OpmlImportModal.vue`) supporting Pocket Casts subscription exports.
- Dual-mode input (file picker and text paste), feed preview, filter search, and batch creation on the server.
- Device-first local download architecture ensures media files remain on device while syncing progress with the server.

### 2.13 Pocket Casts Automation & New Episode Management
- **Background Subscription Scanner (`plugins/podcastSubscriptionManager.js`)**: Periodically monitors subscribed podcasts for newly published episodes.
- **Seed-First Protection**: On first run for each podcast, seeds existing episodes to `$localStore` (`known_episodes_${serverAddress}_${podcastId}`) without triggering notifications or bulk downloads.
- **Device-Only Auto-Download**: Automatically downloads newly released episodes to local storage via `AbsDownloader` without affecting server storage.
- **System Push Notifications**: Delivers native Android notifications for new episodes (`AbsAudioPlayer.kt:postEpisodeNotification()`) with channel `charcuterieshelf_episodes` and custom monochrome vector icon.
- **Auto-Add to Queue (Up Next)**: Automatically adds new episodes to the playback queue with configurable insertion position (`next` or `last`).
- **Global & Per-Podcast Controls**: Configurable globally in **Settings → Podcasts & Downloads** and individually per podcast in `PodcastSettingsModal.vue`.
