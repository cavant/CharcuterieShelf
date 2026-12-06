---
name: WebView Security and XSS Sanitization
description: Defense-in-depth protections for untrusted RSS/server HTML, external CDN auth isolation, and APK download integrity.
confidence: high
provenance: Verified in utils/sanitizeHtml.js, tests/unit/sanitize-html.test.mjs, PodcastSyncWorker.kt, AbsAppUpdater.kt, and utils/podcastAdDetector.js.
---

# WebView Security & XSS Sanitization

- **HTML Sanitization (`utils/sanitizeHtml.js`):** Every `v-html` sink (`EpisodeRow.vue`, `LatestEpisodeRow.vue`, item/episode pages, `SideDrawer.vue`, `ServerConnectForm.vue`) passes through `$sanitizeHtml` backed by `dompurify` in the WebView and an HTML5 attribute-state-machine fallback in Node tests. `parseEpisodeDescription()` sanitizes first and supports opt-in timestamp hash linking without permitting `javascript:` or attribute-breakout XSS.
- **External CDN & Endpoint Auth Isolation:** Audiobookshelf server `Authorization: Bearer` tokens are NEVER sent to external podcast CDNs (`AbsDownloader.kt`, `PodcastSyncWorker.kt`) or user-configured external ad-detection endpoints (`utils/podcastAdDetector.js`).
- **In-App Update Integrity:** `AbsAppUpdater.kt` rejects non-HTTPS URLs, untrusted redirect hosts, path traversal outside app download storage, and SHA-256 digest mismatches.
- See also [[android-release-signing-and-ci]] and [[podcast-ad-removal-architecture]].
