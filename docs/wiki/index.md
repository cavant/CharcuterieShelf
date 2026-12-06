---
name: CharcuterieShelf Engineering Wiki Index
description: Index of durable architectural decisions, invariants, and subsystem guides for CharcuterieShelf.
confidence: high
provenance: Verified directly against CharcuterieShelf codebase and 21-suite QA harness.
---

# CharcuterieShelf Knowledge Base

- [[podcast-progress-sync-architecture]] — Native ExoPlayer `local_stream_` persistence, hybrid RSS bookmark snapshot (`time: 1`), and timestamp-based UI merge rules.
- [[podcast-ad-removal-architecture]] — Three-tier offline/BYO-AI ad detection, non-destructive playback auto-skip, and lossless native MP3/M4A file splicing.
- [[upstream-fork-sync-workflow]] — Isolated `refs/upstream-tags/*` ancestry anchor (`12025ab5`), `.gitattributes` `merge=ours` guards, and automated daily CI sync.
- [[android-release-signing-and-ci]] — Externalized Gradle signing (`keystore.properties` / CI secrets), `SHA256SUMS.txt` release pipeline, Pages update manifests, and Linux CI JDK hygiene.
- [[android-auto-and-media-session-invariants]] — Inherited Android Auto isolation (`setSessionActivity(null)`), API 36 targeting, `LoudnessEnhancer`, and `MediaPlayerWidget` invariants.
- [[theming-monet-and-wcag-contrast]] — 14 curated themes, Android 12+ Monet dynamic color injection, and automated WCAG AA (`>=4.5:1`) contrast & `--color-on-accent` enforcement.
- [[webview-security-and-xss-sanitization]] — DOMPurify + HTML5 state-machine fallback for all `v-html` sinks, HTTPS updater allowlist, and external CDN auth isolation.
