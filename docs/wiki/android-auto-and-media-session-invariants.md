---
name: Android Auto, Media Session, and Native Shell Invariants
description: Core Android native constraints including applicationId, API 36 targeting, Android Auto isolation, Voice Boost, and WorkManager.
confidence: high
provenance: Verified in android/variables.gradle, AndroidManifest.xml, MainActivity.kt, MediaPlayerWidget.kt, AbsDatabase.kt, PlayerNotificationService.kt, and PodcastSyncWorker.kt.
---

# Android Auto, Media Session & Native Shell Invariants

- **Identity Invariants:** `applicationId` MUST strictly remain `"com.CharcuterieShelf"`, `appAuthRedirectScheme` `"com.CharcuterieShelf"`, and `custom_url_scheme` `"charcuterieshelf"`. `android:allowBackup="false"` is enforced in `AndroidManifest.xml`.
- **Android API 36 & Lifecycle:** `compileSdkVersion = 36`, `targetSdkVersion = 36`, `okhttp:4.12.0`. `MainActivity.kt` combines `WindowInsets.Type.systemBars() or WindowInsets.Type.ime()` and preserves instance state without `outState.clear()`. `AbsDatabase.kt` uses a lifecycle-managed `CoroutineScope(SupervisorJob() + Dispatchers.IO)` cancelled in `handleOnDestroy()`.
- **Android Auto (Inherited Upstream + Hardened):** Preserve `mediaSession.setSessionActivity(null)` and keep zero `distractionOptimized` flags in `AndroidManifest.xml`. Do not market Android Auto as a fork-exclusive differentiator.
- **Audio Effects & Notifications:** `PlayerNotificationService.kt` uses channel name `"CharcuterieShelf Playback"` (keeping channel ID `"audiobookshelf_channel"` for upgrade continuity), attaches `LoudnessEnhancer` Voice Boost clamped to `0..900` mB with `try/catch` and `release()` on destroy, and flushes progress in `onTaskRemoved()`.
- **Widget & Background Sync:** `MediaPlayerWidget` renders current/idle state in `onUpdate()`, uses stable PendingIntent request codes with `FLAG_IMMUTABLE`, and enforces `48dp` transport buttons. `PodcastSyncWorker` runs periodic `WorkManager` checks with seed-first protection and `R.drawable.icon_monochrome`.
- See also [[podcast-progress-sync-architecture]] and [[podcast-ad-removal-architecture]].
