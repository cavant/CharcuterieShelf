# CharcuterieShelf Workspace Configuration Plan (Pilot)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` or `superpowers:subagent-driven-development` only after explicit user approval.  
> **Target save path upon approval:** `F:\audiobookshelf_app\docs\agents\workspace-configuration-plan.md`

**Goal:** Make **CharcuterieShelf** (`F:\audiobookshelf_app`) 100% work-ready for Antigravity by fixing its >24 KB rule truncation, consolidating its triplicated QA skill + stale `c:\` paths, organizing root clutter, wiring dual memory (`claude-mem` + `Hindsight`) + `codebase-memory-mcp`, and scoping high-signal Nuxt/Capacitor/Android/GitHub plugins & MCPs.

**Repo Purpose:** CharcuterieShelf (`cavant/CharcuterieShelf`, forked from `advplyr/audiobookshelf-app`) is a self-hosted audiobook and podcast mobile app built with **Nuxt 2 (Vue 2 / Vuex / Tailwind CSS)** wrapped in **Capacitor 7** for Android (Kotlin / Gradle / Android Auto / Material You widgets) and iOS, featuring Pocket Casts-inspired podcast playback/progress sync, an in-app GitHub Releases updater, and automated upstream-sync & signed APK/AAB release CI workflows. *(Currently on branch `feat/hardening-sync-automation` with an active `.superpowers/sdd/2026-12-05-roadmap` — preserved untouched.)*

**Global Constraints:**
- Every rule file (`AGENTS.md`, `.agents/rules/*.md`) must stay strictly under **24,000 bytes (24 KB)**.
- Never delete files without explicit user approval (archive/move or `.gitignore` root clutter only).
- Leave `.superpowers/sdd/2026-12-05-roadmap/` untouched (record status in memory only).
- All external skills/plugins installed must comply with `~/.gemini/config/rules/external-plugin-compat.md` and pass `agy plugin validate`.
- Never commit secrets or raw tokens into repo files or memory.

**Review Focus:**
- `AGENTS.md` drops from **26,634 B → ~11.8 KB** while `.agents/rules/features-reference.md` stays ~14.8 KB with valid `trigger: model_decision`.
- Only **one** canonical `charcuterieshelf-qa-review` skill exists (`.agents/skills/charcuterieshelf-qa-review/SKILL.md`), referencing `F:\audiobookshelf_app` (zero stale `c:\audiobookshelf_app` refs).
- All existing QA suites (`npm run test:unit`, `npm run test:github`, `npm run test:branding`) remain 100% green.
- Fresh Antigravity session in `F:\audiobookshelf_app` recalls CharcuterieShelf history from both `claude-mem` and `Hindsight`, loads scoped mobile/UI plugins, and triggers zero rule-truncation warnings.

---

## Discovery & Candidate Evaluation (Scored `/25`)

| Candidate | Source | Score (/25) | Decision | Rationale |
| :--- | :--- | :---: | :--- | :--- |
| `frontend-mobile-development` | Installed local plugin | **23/25** | **Include** (`.agents/plugins.json`) | Already on disk; adds mobile/frontend architecture patterns without global bloat. |
| `ui-design` | Installed local plugin | **23/25** | **Include** (`.agents/plugins.json`) | Directly supports Material You theming, accessibility, and mobile UI polish. |
| `android-cli-plugin` | Installed official plugin | **24/25** | **Include** (`.agents/plugins.json`) | Core Android CLI, emulator/device hub, and native Android debugging (`adb`/Gradle). |
| `github-mcp-server` | Global MCP (needs env PAT enabled) | **24/25** | **Include** (Enable) | Powers `upstream-sync.yml`, signed APK/AAB release triage, and PR/issue checks against `cavant/CharcuterieShelf` & `advplyr/audiobookshelf-app`. |
| `codebase-memory-mcp` | Global native C MCP | **25/25** | **Include** (Index repo) | Maps Nuxt Vue components + Kotlin Android native bridge call graphs in milliseconds. |
| **Context7** (`antigravity-plugins-partners/plugin/context7`) | Official Antigravity Marketplace | **22/25** | **Recommend Install** | Version-pinned docs lookup for Nuxt 2, Capacitor 7, and Android Auto Media3 APIs. |
| **`capawesome-team/skills`** (`capacitor-app-development`, `capacitor-android-dex-optimization`) | GitHub (via `market-hub` adapter) | **21/25** | **Recommend Install** (Workspace `.agents/skills/`) | Purpose-built Capacitor 7 Gradle/Android manifest & Play Store R8/DEX optimization skills. |
| **`cap-go/capgo-skills` (`capacitor-mcp`)** | GitHub | **19/25** | **Optional** | Nice for Capacitor live-reload & emulator automation, overlaps partially with `android-cli-plugin`. |
| `Tommertom/awesome-ionic-mcp` | Market Hub (MCP Registry) | **16/25** | **Skip** | Focused mainly on Ionic UI components; CharcuterieShelf uses Nuxt 2 + Tailwind, not Ionic UI. |

---

## Section A: Workspace & Agent File Hygiene
- [ ] **A1. Split oversized `AGENTS.md` (26,634 B → ~11.8 KB):**
  - Extract `## 2. Core Distinctive Features & Capabilities` (14,808 B) into `F:\audiobookshelf_app\.agents\rules\features-reference.md` with frontmatter:
    ```markdown
    ---
    trigger: model_decision
    description: Detailed feature reference for CharcuterieShelf (local-first sync, Material You palettes, Pocket Casts playback, Android Auto, widgets, OPML, and in-app updater).
    ---
    ```
  - Replace Section 2 in `AGENTS.md` with a compact 13-bullet index linking to `.agents/rules/features-reference.md`.
  - Verify both files are strictly `< 24,000` bytes.
- [ ] **A2. Deduplicate `charcuterieshelf-qa-review` skill & fix stale paths:**
  - Keep `F:\audiobookshelf_app\.agents\skills\charcuterieshelf-qa-review\SKILL.md` as the sole canonical copy; update `c:\audiobookshelf_app` → `F:\audiobookshelf_app` inside it.
  - Archive/remove duplicate `F:\audiobookshelf_app\.gemini\skills\charcuterieshelf-qa-review\` and malformed global `C:\Users\Connor\.gemini\config\plugins\charcuterieshelf-plugin\` (move to `~/.gemini/antigravity_backup_20261205/retired_duplicates/` so nothing is destructively lost).
- [ ] **A3. Tidy repo-root clutter (non-destructive):**
  - Move `walkthrough.md` (67.7 KB) to `F:\audiobookshelf_app\docs\walkthrough-archive.md`.
  - Add `audiobookshelf-app-master.zip` (8.3 MB) to `.gitignore` and move it to `F:\audiobookshelf_app\.local-archive\` (or delete only if you explicitly instruct).
  - Leave `.superpowers/sdd/2026-12-05-roadmap/` untouched.

## Section B: Memory & Code-Graph Wiring
- [ ] **B1.** Confirm `claude-mem` holds backfilled `audiobookshelf_app` observations & summaries and returns hits for `"podcast progress sync"`.
- [ ] **B2.** Confirm `Hindsight` bank (`antigravity-audiobookshelf_app` + `antigravity-general`) recalls CharcuterieShelf architecture, upstream merge base (`v0.14.0-beta`), and roadmap status.
- [ ] **B3.** Confirm `codebase-memory-mcp` has `F:\audiobookshelf_app` indexed and responds to symbol/call-graph queries.

## Section C: Scoped Plugins & Skills
- [ ] **C1.** Create `F:\audiobookshelf_app\.agents\plugins.json`:
  ```json
  {
    "entries": [
      {
        "path": "~/.gemini/config/plugins",
        "include_only": [
          "frontend-mobile-development",
          "ui-design",
          "android-cli-plugin"
        ]
      }
    ]
  }
  ```
- [ ] **C2.** *(If approved)* Install `capawesome-team/skills` (`capacitor-app-development`, `capacitor-android-dex-optimization`) into `.agents/skills/` via `market-hub` adapter, verify Antigravity compatibility per `external-plugin-compat.md`.

## Section D: MCP Servers & Credentials
- [ ] **D1.** Enable `github-mcp-server` (inheriting approved `GITHUB_PERSONAL_ACCESS_TOKEN` from Task 1B Windows Env Vars — zero plaintext tokens in config).
- [ ] **D2.** Enable `chrome-devtools-mcp` (pairs with `chrome-devtools-plugin` for Nuxt web preview debugging on `localhost:1337`).
- [ ] **D3.** *(Optional)* Add **Context7** from Antigravity Marketplace for live Nuxt 2 / Capacitor 7 docs.

## Section E: Documentation & Agent Guide Refresh
- [ ] **E1.** Verify Section 4 & Section 5 of `AGENTS.md` list every active npm script (`test:unit`, `test:qa`, `test:github`, `test:branding`, `test:build`, `test:android:compile`) and reflect `F:\audiobookshelf_app` + current `upstream-sync.yml` / `release-apk.yml` workflows.

## Section F: Verification
- [ ] **F1.** Run repo QA suites:
  ```powershell
  cd F:\audiobookshelf_app
  npm run test:unit
  npm run test:github
  npm run test:branding
  ```
  Expected: 0 failures.
- [ ] **F2.** Verify rule sizes (`AGENTS.md` < 24,000 B, `.agents/rules/features-reference.md` < 24,000 B) and single canonical QA skill.
- [ ] **F3.** Open a fresh Antigravity session in `F:\audiobookshelf_app`, confirm memory recall on `"what did we change in podcast progress sync?"`, confirm `android-cli-plugin` / `ui-design` / `frontend-mobile-development` load automatically, and confirm zero rule truncation.

## Section G: Memory & Docs Writeback
- [ ] **G1.** Record CharcuterieShelf workspace configuration decisions (rule split, skill deduplication, scoped plugins, active roadmap status) in both `claude-mem` and `Hindsight`.
- [ ] **G2.** Append a concise `## Workspace Configuration` section to `F:\audiobookshelf_app\AGENTS.md` documenting active scoped plugins, memory bank names, and CBM index usage.
