---
name: Podcast Ad Removal Architecture
description: Three-tier offline/BYO-AI ad detection, non-destructive playback auto-skip, and lossless native Android MP3/M4A file splicing.
confidence: high
provenance: Verified in utils/podcastAdDetector.js, AudioAdSlicer.kt, AbsAdRemover.kt, AdRemoverModal.vue, and tests/unit/podcast-ad-removal.test.mjs.
---

# Podcast Ad Removal Architecture

CharcuterieShelf removes ads from podcast episodes without bundling heavy native FFmpeg `.so` libraries (preserving 16 KB page-size compliance for Android API 36):

## 1. Detection Tiers (`utils/podcastAdDetector.js`)
- **Tier 1 (Offline, Zero API Keys):**
  - Chapter-title heuristics (`detectAdSegmentsFromChapters`) matching explicit sponsor/ad/midroll/preroll/postroll markers while ignoring long editorial chapters.
  - Show-notes timestamp range parser (`detectAdSegmentsFromDescription`) matching `MM:SS - MM:SS` / `HH:MM:SS - HH:MM:SS` sponsor lines.
  - Manual range editor in `AdRemoverModal.vue` (`MM:SS` or `HH:MM:SS`).
- **Tier 2 (Optional BYO AI / Self-Hosted Endpoint):**
  - `detectAdSegmentsViaEndpoint()` calls a user-configured HTTP(S) Podly/custom JSON endpoint or OpenAI-compatible LLM endpoint directly from the device, strictly validating HTTP(S) URLs and never forwarding Audiobookshelf server Bearer tokens.
- **Safety Guard:** `mergeAdSegments()` clamps, sorts, merges adjacent ranges (within 1.5s), and throws if total cuts exceed 60% of episode duration.

## 2. Non-Destructive Auto-Skip vs Lossless File Stripping
- **Non-Destructive Auto-Skip:** Saved per-episode segments are watched in `AudioPlayer.vue:timeupdate()` and jumped once per session with a toast (`Skipped ad (XXs)`), allowing manual scrub-back if desired.
- **Lossless Native File Splicing (`AudioAdSlicer.kt` + `AbsAdRemover.kt`):**
  - **MP3:** Pure Kotlin MPEG-1/2/2.5 Layer III frame slicer that preserves ID3v2 headers, strips stale `Xing`/`Info`/`VBRI` header frames so duration recalculates accurately, and copies surviving frames verbatim.
  - **M4A/MP4/AAC:** Android framework `MediaExtractor` + `MediaMuxer` stream copy with monotonically shifted `presentationTimeUs` and zero re-encoding.
  - **Metadata & Progress Alignment:** Refuses to modify an actively playing episode, validates non-empty temp output before atomic replacement (supporting both `File` and SAF `content://` URIs), and updates `LocalFile.size`, `AudioTrack.duration`, `PodcastEpisode.duration`, remapped `chapters`, and `LocalMediaProgress` in `DbManager`.
- See also [[podcast-progress-sync-architecture]] and [[webview-security-and-xss-sanitization]].
