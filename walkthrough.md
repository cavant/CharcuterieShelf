# CharcuterieShelf Walkthrough & Verification Summary

This document summarizes the latest hardening, podcast progress sync, upstream automation, visual accessibility, and feature engineering upgrades shipped in **CharcuterieShelf**.

## 1. Security & Signing Hygiene
- Untracked `android/app/release-key.jks` from git and externalized release signing in `android/app/build.gradle` to gitignored `android/keystore.properties` (local) and `RELEASE_*` environment variables / GitHub Secrets (CI).
- Disabled Android backup (`android:allowBackup="false"`), stripped embedded credentials from `.git/config`, and removed hardcoded Windows `org.gradle.java.home` from `android/gradle.properties` for Linux CI portability.
- Sanitized all `v-html` sinks with `dompurify` (`utils/sanitizeHtml.js` + `$sanitizeHtml`) with an HTML5 attribute-state-machine fallback for Node tests.

## 2. Podcast Progress Sync & Playback Fixes
- Preserved `local_stream_` records across cold starts in `DbManager.kt`, fixed `duration == 0` resume resets and `exoDurationSec` propagation in `PlayerNotificationService.kt`, marshaled sync callbacks to the main looper with `sessionGeneration` guards in `MediaProgressSyncer.kt`, and eliminated `404` storms on `rss_*` episodes.
- Implemented hybrid cross-device RSS progress sync (`utils/rssProgressSync.js`) using compact ABS user bookmarks (`time: 1`, `cs_rss_v1:<json>`) and timestamp-based UI merging (`utils/progressMerge.js`).
- Repaired podcast `customSpeed` (`setPlaybackSpeed` + global rate restoration), `skipFirst` (`seek` + `seekLoading` reset + short-clip guard), `skipLast` (`shouldTriggerOutroSkip`), and the `Direct Stream` playback indicator.

## 3. Automated Upstream Sync, Signed CI Releases & Hardened Updater
- Anchored fork history to upstream `advplyr/audiobookshelf-app` `v0.14.0-beta` (`12025ab5`) via `-s ours`, isolated upstream tags into `refs/upstream-tags/*`, added `.gitattributes` `merge=ours` guards, `scripts/bump-version.js`, and `scripts/upstream-conflict-runbook.md`.
- Added `.github/workflows/upstream-sync.yml` (daily sync PR + beta pre-release + conflict issue reporting) and `.github/workflows/release-apk.yml` (signed APK/AAB + `SHA256SUMS.txt` + optional Google Play publish), and upgraded `.github/workflows/deploy-apk.yml` to publish `latest.json` and `latest-beta.json`.
- Hardened `plugins/appUpdater.js` and `AbsAppUpdater.kt` with Stable/Beta channel selection, Pages manifest primary lookup, HTTPS host/redirect allowlist, path containment, and streaming SHA-256 verification.

## 4. Android API 36 Modernization & WCAG AA Theming
- Upgraded `compileSdkVersion = 36`, `targetSdkVersion = 36`, and `okhttp:4.12.0`.
- Fixed `MainActivity.kt` IME insets and `onSaveInstanceState`, implemented `MediaPlayerWidget.onUpdate()` with `48dp` transport buttons and stable PendingIntents, migrated `AbsDatabase.kt` to a lifecycle-managed `CoroutineScope`, and updated the playback channel name to `CharcuterieShelf Playback`.
- Added `utils/themeContrast.js` and dynamic `--color-on-accent`, bringing all 14 themes to `>= 4.5:1` WCAG AA contrast.

## 5. New Power-Listener Features
- **Persistent Up Next Queue:** `utils/playbackQueue.js`, `PlaybackQueueModal.vue` (`vuedraggable`), `SideDrawer` + `AudioPlayer` queue badges, `EpisodeRow` enqueue action, and guarded auto-advance on `ENDED`.
- **Android WorkManager Episode Poller:** `PodcastSyncWorker.kt` + `AbsPodcastSync.kt` + `/api/podcasts/feed` fallback with seed-first protection and strict CDN auth isolation.
- **Native Voice Boost & Smart Storage:** `LoudnessEnhancer` (`0..900` mB) in `PlayerNotificationService.kt` + `AbsAudioPlayer.kt` and `getDownloadedStorageUsage` / `pruneOldDownloads` in `AbsFileSystem.kt`.
- **Podcast Episode Ad Removal:** Offline chapter/show-notes ad detection + optional BYO HTTP(S) AI endpoint (`utils/podcastAdDetector.js`), non-destructive playback auto-skip in `AudioPlayer.vue`, and lossless native MP3/M4A file splicing (`AudioAdSlicer.kt`, `AbsAdRemover.kt`, `AdRemoverModal.vue`).

## 6. Verification & Knowledge Artifacts
- Full 21-suite QA harness (`scripts/run-qa-harness.js`) + non-interactive ADB smoke script (`scripts/verify-android-ui.ps1`).
- Compiled engineering wiki in [`docs/wiki/index.md`](docs/wiki/index.md) and competitive future roadmap in [`docs/ROADMAP.md`](docs/ROADMAP.md).
