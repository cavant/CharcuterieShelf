---
name: Podcast Progress Sync Architecture
description: How CharcuterieShelf synchronizes downloaded, server-streamed, and RSS-only podcast playback progress without data loss or 404 storms.
confidence: high
provenance: Verified in DbManager.kt, MediaProgressSyncer.kt, PlayerNotificationService.kt, utils/rssProgressSync.js, utils/progressMerge.js, and unit tests.
---

# Podcast Progress Sync Architecture

CharcuterieShelf supports three podcast playback paths that share a unified progress model:

1. **Downloaded local episodes (`PLAYMETHOD_LOCAL`)**: Stored in PaperDB `localMediaProgress` under `${localLibraryItemId}-${localEpisodeId}` and synced to `/api/session/local` when online.
2. **Server-resident direct streams (`PLAYMETHOD_DIRECTSTREAM`)**: Persisted locally under `local_stream_${libraryItemId}-${episodeId}` (`DbManager.kt:cleanLocalMediaProgress()` explicitly preserves `local_stream_` records on cold start).
3. **RSS-only episodes (`rss_*` episode IDs)**: Because unmodified Audiobookshelf servers return `404` for `/api/session/local` or `/api/me/progress` on RSS-only episodes not yet downloaded to the server:
   - `PlaybackSession.isRssOnlyEpisode` causes `MediaProgressSyncer.kt` to persist locally without calling `/api/session/local`.
   - Cross-device/reinstall sync encodes a compact map into a dedicated ABS user bookmark at `time: 1` with prefix `cs_rss_v1:<json>` (`utils/rssProgressSync.js`), never colliding with subscription bookmarks stored at `time: 0` (`cs_subscription`).
   - `store/user.js` filters both `cs_subscription` and `cs_rss_v1:` from user-visible bookmark lists.

## Merge & Lifecycle Invariants
- Frontend UI always resolves conflicts using `pickLatestProgress(serverProgress, localProgress)` (`utils/progressMerge.js`), comparing `lastUpdate` timestamps instead of blindly favoring server or local state.
- `PlayerNotificationService.kt` guards resume against `duration == 0`, propagates ExoPlayer's resolved `exoDurationSec` into `MediaProgressSyncer`, and marshals sync callbacks to the main thread (`Handler(Looper.getMainLooper()).post`) with a `sessionGeneration` race guard.
- See also [[podcast-ad-removal-architecture]] and [[android-auto-and-media-session-invariants]].
