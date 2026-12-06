---
name: Upstream Fork Sync Workflow
description: How CharcuterieShelf tracks advplyr/audiobookshelf-app releases using an isolated tag namespace, -s ours ancestry anchor, and daily CI automation.
confidence: high
provenance: Verified in .upstream-base, .gitattributes, scripts/bump-version.js, scripts/upstream-conflict-runbook.md, and .github/workflows/upstream-sync.yml.
---

# Upstream Fork Sync Workflow

Because CharcuterieShelf's initial commit was squashed from upstream `v0.14.0-beta` (`12025ab59a5c9f5654b31b4b68c1fc71ad676f61`) and CharcuterieShelf's own `origin` tags (`v0.14.0-beta`..`v0.14.13-beta`) share names with upstream tags, upstream sync relies on three invariants:

1. **Ancestry Anchor (`-s ours`):** Commit `5a973a98` merged upstream `12025ab5` with `--allow-unrelated-histories -s ours`, establishing a real 3-way merge base for all future upstream releases. Always inspect fork commits via `git log --first-parent`.
2. **Isolated Tag Namespace:** Both local git config and `.github/workflows/upstream-sync.yml` set `remote.upstream.tagOpt --no-tags` and fetch `+refs/tags/*:refs/upstream-tags/*` so upstream tags never collide with `refs/tags/*`.
3. **Protected Fork Assets:** `.gitattributes` assigns `merge=ours` (requiring `git config merge.ours.driver true`) to `readme.md`, `AGENTS.md`, `walkthrough.md`, `PRIVACY.md`, `docs/**`, `.upstream-base`, mipmap icons, and branded drawables.

## Automation Flow
- `.github/workflows/upstream-sync.yml` runs daily (`17 6 * * *` UTC) and on `workflow_dispatch`.
- Clean merges invoke `scripts/bump-version.js --upstream <tag> --channel beta --bump-code`, run `npm run generate` + `node scripts/run-qa-harness.js --all` + `npx cap sync`, open/update a PR to `master` (guarded against duplicate force-pushes via parent-SHA idempotency), and publish a signed Beta Pre-Release APK + `SHA256SUMS.txt` when signing secrets are configured.
- Conflicting merges abort cleanly and open/update a deduplicated `upstream-sync` GitHub Issue pointing to `scripts/upstream-conflict-runbook.md`.
- See also [[android-release-signing-and-ci]].
