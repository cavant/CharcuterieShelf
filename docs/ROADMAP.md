# CharcuterieShelf Competitive Research & Future Additions Roadmap

This roadmap benchmarks **CharcuterieShelf** against the broader **Audiobookshelf third-party client ecosystem** (`audiobookshelf.org/docs` & GitHub) and leading **standalone podcast & audiobook players** to prioritize high-impact future enhancements.

---

## 1. Competitive Landscape Analysis

### 1.1 Audiobookshelf Third-Party Clients
| Client | Platforms | Standout Capabilities |
|---|---|---|
| **Absorb** | Android, iOS (GPL) | EPUB3 Media Overlays / transcription-matched Read-Along highlighting, Wear OS companion + standalone watch downloads, built-in e-reader (e-ink mode, auto-scroll, dictionary, quote-card sharing), auto-download next book in series, 5-band EQ, server/admin tools. |
| **SoundLeaf** | iOS, macOS, Watch, CarPlay | Synced Read-Along EPUB highlighting, standalone Apple Watch playback, refined per-show podcast settings. |
| **ShelfPlayer** | iOS, CarPlay | Multi-server & multi-library unified search, on-device collection/playlist/queue management. |
| **Lissen** | Android | Minimalist native Material UI, Android Auto, OIDC authentication (`lissen://oauth`). |
| **Buchable (`abs_flutter`)** | Android, Windows, Linux, Web | Offline-first local caching, multi-account quick switcher, AMOLED theme, desktop tray integration. |
| **Plappa** | iOS | Multi-backend support (Audiobookshelf + Jellyfin + Emby) under a unified library UI. |
| **AudioBooth / Still / Prologue / absigami** | iOS / Linux KDE | Fast native playback shells, CarPlay polish, and Linux Kirigami desktop integration. |

### 1.2 Standalone Podcast & Audiobook Leaders
| App | Standout Capabilities |
|---|---|
| **Pocket Casts** | Smart Filters (unplayed/downloaded/duration rules), Podcast Folders, cross-device Up Next sync, archive rules, custom playback effects. |
| **AntennaPod** | Full OPML Export (not just import), Queue Lock, hardware/headphone multi-click button remapping, open-source community reliability. |
| **Snipd** | AI-generated chapters & transcripts, 1-tap audio clip/quote snipping exported to Markdown, Obsidian, or Readwise. |
| **Smart AudioBook Player** | Per-book playback speed, 5-band Equalizer, pitch control, mono downmix (great for single-earbud listening), character/book notes, playback position history timeline. |
| **Listen Audiobook Player** | Dual short/long skip buttons, volume-button skip/chapter controls, encrypted cloud backup of app settings. |

---

## 2. Prioritized Roadmap for CharcuterieShelf

### Phase A — Near-Term (Next 1–2 Releases)
1. **OIDC / SSO Redirect Parity & Official Community Listing**
   - Register `charcuterieshelf://oauth` alongside `com.CharcuterieShelf` for frictionless OIDC login (Authelia, Authentik, Pocket ID, Keycloak).
   - Submit a PR to `audiobookshelf.org/docs` (Community → Third-Party Apps) listing CharcuterieShelf.
2. **OPML Export & Settings Backup/Restore** *(AntennaPod / Listen inspired)*
   - Pair the existing Pocket Casts OPML Importer with 1-tap OPML Export and JSON export/import of per-show podcast settings, favorites order, and custom themes.
3. **5-Band Equalizer & Mono Downmix** *(Smart AudioBook Player / Absorb inspired)*
   - Extend `PlayerNotificationService.kt` alongside `LoudnessEnhancer` Voice Boost with Android `Equalizer` presets + mono audio downmix toggle for single-earbud listening.
4. **Playback Position History Timeline** *(Smart AudioBook Player inspired)*
   - Record automatic seek/pause breadcrumbs per item so listeners can jump back if they accidentally scrubbed their spot.

### Phase B — Mid-Term (3–6 Months)
5. **On-Device AI Ad Detection & Podly RSS Proxy Integration** *(Zero-server extension of Task 16B)*
   - Add optional downloadable quantized Whisper/Silero-VAD model (ONNX Runtime / ExecuTorch) for fully offline mid-roll ad detection when chapters/show-notes don't mark sponsor breaks, plus 1-tap Podly / MinusPod self-hosted RSS proxy setup.
6. **Pocket Casts-Style Smart Filters & Podcast Folders**
   - Dynamic virtual playlists ("Unplayed & Downloaded", "Under 30 min", "New This Week") and custom collapsible folders in the Podcasts view.
7. **Auto-Download Next Book in Series** *(Absorb inspired)*
   - Automatically pre-fetch the next unread audiobook in a series when the current book passes 85% completion (Wi-Fi constrained).
8. **Multi-Server & Multi-Library Unified Search** *(ShelfPlayer / Buchable inspired)*
   - Query across saved server profiles and libraries from a single search bar with quick account switching.

### Phase C — Long-Term (6–12 Months)
9. **Synced EPUB3 Read-Along & Quote-Card Sharing** *(Absorb / SoundLeaf inspired)*
   - Synchronized text highlighting with audio playback for matched audiobook + ebook pairs, plus shareable quote cards.
10. **1-Tap Audio Clip & Transcript Snipping** *(Snipd inspired)*
    - Save 30–60s timestamped audio/transcript highlights directly to Markdown, Obsidian vaults, or Readwise.
11. **Wear OS Companion App** *(Absorb / SoundLeaf inspired)*
    - Standalone Wear OS playback + offline episode/book transfer for phone-free runs and workouts.
