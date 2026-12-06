# CharcuterieShelf Competitive Roadmap & Upstream Android Bug Triage

This roadmap compares **CharcuterieShelf** against third-party **Audiobookshelf** clients (Android and iOS) and standalone **audiobook and podcast players**, then tracks open upstream Android bugs in `advplyr/audiobookshelf-app` that we can patch ahead of upstream.

---

## 1. Competitive Landscape

### 1.1 Audiobookshelf Third-Party Clients
| Client | Platforms | Standout Capabilities |
|---|---|---|
| **Absorb** | Android, iOS | EPUB3 Media Overlays and transcription-matched read-along highlighting, Wear OS companion with standalone downloads, built-in e-reader (e-ink mode, quote cards), auto-download next book in series, 5-band EQ, server admin tools. |
| **Prologue** | iOS, Android, Watch, CarPlay | Plex and Audiobookshelf backend support, live transcript read-along, smart rewind proportional to pause duration, sentence-boundary snapping. |
| **Volume** | Android (Kotlin/Compose), iOS (SwiftUI) | Timestamped bookmarks, 1-tap undo-last-skip, dynamic theming sampled from the active book cover, transcription tracking. |
| **SoundLeaf** | iOS, macOS, Watch, CarPlay | Synced read-along EPUB highlighting, standalone Watch playback, per-show podcast settings. |
| **ShelfPlayer** | iOS, CarPlay | Multi-server and multi-library unified search, on-device collections and queue management. |
| **Plappa** | iOS, iPadOS | Multi-backend client (Audiobookshelf, Jellyfin, Emby) with embedded chapter reading and offline downloads. |
| **Buchable (`abs_flutter`)** | Android, iOS, Windows, macOS, Linux, Web | Cross-platform Flutter client with offline caching, multi-account quick switcher, AMOLED theme, and a dedicated Car Mode UI. |
| **Lissen / Litlyric / Still / AudioBooth** | Android / iOS | Streamlined native playback shells, Android Auto / CarPlay support, and OIDC login (`lissen://oauth`). |

### 1.2 Standalone Audiobook & Podcast Players
| App | Standout Capabilities |
|---|---|
| **Smart AudioBook Player** | Automatic sleep timer with shake-to-reset, per-book speed, 5-band EQ, pitch control, mono downmix for single-earbud listening, character/plot notes, playback position history timeline. |
| **Listen Audiobook Player** | Variable speed up to 6x, background noise reduction, dual short/long skip buttons, volume-button chapter/skip controls, encrypted settings backup, local folder + Plex/ABS support. |
| **BookPlayer** | "Combine into Volume" for multi-MP3 folders, WebDAV/Files/URL local imports, standalone Apple Watch playback. |
| **Pocket Casts** | Smart Filters (unplayed, downloaded, duration rules), Podcast Folders, cross-device Up Next sync, archive rules, Trim Silence + Volume Boost. |
| **Overcast** | Smart Speed (adaptive silence compression without pitch artifacts), Voice Boost 2.0 loudness normalization, granular per-podcast skip/speed overrides. |
| **Castro** | Episode **Inbox** triage workflow (new episodes land in an inbox to Queue Next, Queue Last, or Archive rather than flooding Up Next), easy sideloading of private audio files. |
| **AntennaPod** | Full OPML Export + Import, Queue Lock, hardware/headphone multi-click button remapping, strict storage controls. |
| **Snipd** | AI-generated transcripts and chapters, 1-tap audio/transcript clip snipping exported to Markdown, Obsidian, Notion, or Readwise. |

---

## 2. Prioritized Feature Roadmap

### Phase A — Near-Term (Next 1–2 Releases)
1. **Smart Rewind on Resume & Undo-Last-Skip** *(Prologue / Volume inspired)*
   - Automatically rewind 5–30 seconds when resuming after a long pause (scaled to pause length).
   - Keep a short seek/skip breadcrumb stack per item with a 1-tap "Undo Seek" snackbar and a Playback Position History sheet in the player.
2. **Castro-Style Podcast Episode Inbox Triage** *(Castro inspired)*
   - Optional Inbox view for newly detected episodes (powered by our existing `PodcastSyncWorker`) with swipe/button actions: **Play Next**, **Add to Queue**, or **Archive**.
3. **OPML Export & Full Settings Backup/Restore** *(AntennaPod / Listen inspired)*
   - Pair the existing Pocket Casts OPML Importer with 1-tap OPML Export and JSON backup/restore for per-show podcast settings, favorites order, and custom themes.
4. **5-Band Equalizer, Mono Downmix & Per-Book Speed** *(Smart AudioBook Player / Absorb inspired)*
   - Attach Android's native `Equalizer` next to our `LoudnessEnhancer` Voice Boost in `PlayerNotificationService.kt`, add a Mono Downmix toggle for single-earbud listening, and allow per-audiobook playback speed overrides.
5. **OIDC / SSO Redirect Parity & Official Community Listing** *(Lissen inspired)*
   - Register `charcuterieshelf://oauth` alongside `com.CharcuterieShelf` for Authelia, Authentik, Pocket ID, and Keycloak logins, and submit CharcuterieShelf to `audiobookshelf.org/docs` (Third-Party Apps).

### Phase B — Mid-Term (3–6 Months)
6. **Dynamic Cover-Art Player Theming & Dedicated Car Mode** *(Volume / Buchable inspired)*
   - Optional player-screen accent extraction from the active book/podcast cover art (complementing wallpaper Material You) plus a large-button Car Mode screen for vehicles without Android Auto.
7. **Pocket Casts-Style Smart Filters & Podcast Folders**
   - Rule-based virtual playlists ("Unplayed & Downloaded", "Under 30 min", "New This Week") and collapsible podcast folders.
8. **On-Device AI Ad Detection & Podly RSS Proxy Setup** *(Extension of Ad Remover)*
   - Optional downloadable quantized Whisper / Silero-VAD model for fully offline mid-roll ad detection when chapters and show notes omit sponsor timestamps, plus guided Podly / MinusPod proxy setup.
9. **Auto-Download Next Book in Series & Character/Plot Notes** *(Absorb / Smart AudioBook Player inspired)*
   - Pre-fetch the next unread book in a series once the current book passes 85% on Wi-Fi, and store per-book character notes alongside bookmarks.
10. **Multi-Server & Multi-Library Unified Search** *(ShelfPlayer / Buchable inspired)*
    - Search across saved server profiles and libraries from one bar with quick account switching.

### Phase C — Long-Term (6–12 Months)
11. **Synced EPUB3 Read-Along & Quote-Card Sharing** *(Absorb / SoundLeaf / Prologue inspired)*
    - Synchronized text highlighting with audio playback for matched audiobook + ebook pairs and shareable quote cards.
12. **1-Tap Audio Clip & Transcript Snipping** *(Snipd inspired)*
    - Export 30–60 second timestamped clips and transcript excerpts to Markdown, Obsidian, or Readwise.
13. **Wear OS Companion App** *(Absorb / SoundLeaf inspired)*
    - Standalone Wear OS playback and offline episode/book transfer for phone-free workouts.

---

## 3. Upstream Android Bug Triage (`advplyr/audiobookshelf-app`)

### 3.1 Already Fixed Upstream Since `v0.14.0-beta` (Incoming via `upstream-sync.yml`)
Upstream `v0.14.1-beta` and `v0.14.2-beta` include several Android fixes that `upstream-sync.yml` will pull in automatically once run:
- **Download reliability (`0b1dfa4c` series):** Refresh auth token on download `401` without falsely logging out on transient errors, retry failed downloads from byte 0, fix range requests, use server-reported file size, fix concurrent podcast cover downloads, and wrap `cleanupExpired` / download scan in `try/catch`.
- **Media key & playback fixes:** Pause instead of closing the player on `KEYCODE_MEDIA_STOP` (`#1913`), fix playback session sync bug (`#2000`), and fix Cast availability + Cast sleep timer fade-out (`#2008`, `#2009`).
- **Navigation:** Leave playlist/collection detail pages when switching libraries (`#1711`, `#1712`).

### 3.2 Open Upstream Android Bugs to Patch Next
Tracked from open issues on `advplyr/audiobookshelf-app` (prioritized for upcoming CharcuterieShelf patch releases):

| Priority | Upstream Issue | Area | Summary & CharcuterieShelf Status / Patch Plan |
| :---: | :--- | :--- | :--- |
| **P0** | `#1973` | Android Auto | Missing cover art in Android Auto dashboard / split-screen window. **Plan:** Audit `MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI` / `FileProvider` URI permissions for `com.google.android.projection.gearhead` and pass scaled bitmap + content URI fallback. |
| **P0** | `#2122` & `#1491` | Android Auto | Podcast library appears empty or fails to sync/load in Android Auto. **Plan:** Verify `onLoadChildren` async result detachment and podcast episode item mapping in `PlayerNotificationService.kt` / `AbsAutoMediaBrowser.kt`. |
| **P0** | `#2131` & `#1940` | Progress Sync | Stale/duplicate session sends progress to a closed session (HTTP 404) or overwrites newer progress 12s apart. **Status:** Partially mitigated by our `sessionGeneration` guard in `MediaProgressSyncer.kt`; add explicit 404 session-reopen recovery and stop-previous-timer verification. |
| **P1** | `#2087` & `#2076` | Bluetooth / MediaSession | Headphone play/pause does nothing after short pause (Now Playing disappears); Galaxy Buds Pro 4 skip touch fails. **Plan:** Ensure `MediaSessionCompat` stays active with `ACTION_PLAY` / `ACTION_SKIP_TO_NEXT` / `ACTION_FAST_FORWARD` flags when paused and foreground notification isn't prematurely torn down. |
| **P1** | `#2136` | Downloads | Interrupted download stays stuck at 0% after retries fail until another download completes. **Plan:** Emit explicit failure/cleanup state from `DownloadItemManager.kt` when backoff retries exhaust. |
| **P1** | `#2089` | Auth | Android app logs out after a few days and prompts for password again. **Plan:** Audit JWT refresh-token handling on background wakeups and avoid clearing stored credentials on transient network/5xx errors. |
| **P2** | `#1962` | Covers | Cover stays blank / "Invalid Cover" after server cover is fixed or replaced. **Plan:** Add cache-busting query/ETag key or manual "Refresh Cover Cache" action for Glide + WebView. |
| **P2** | `#1882` & `#1107` | E-Reader | EPUB files fail to open on Android or swipe two pages at once. **Plan:** Audit Capacitor local file URI handling and touch swipe debounce in `EpubReader.vue`. |
| **P2** | `#1143` & `#2118` | Storage / Startup | Crashes on shared-storage books with cover images or during server connection. **Plan:** Add null/SAF permission guards around cover URI reads and server-connect hydration. |
