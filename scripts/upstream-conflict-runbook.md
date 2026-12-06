# CharcuterieShelf Upstream Sync & Conflict Resolution Runbook

This runbook documents how maintainers (or scheduled AI agents) resolve merge conflicts when syncing upstream releases from [`advplyr/audiobookshelf-app`](https://github.com/advplyr/audiobookshelf-app) into **CharcuterieShelf**.

---

## 1. One-Time Local Git Setup

Because CharcuterieShelf's `origin` tags (`v0.14.0-beta`..`v0.14.13-beta`) share names with upstream tags, **always isolate upstream tags under `refs/upstream-tags/*`**:

```powershell
git remote add upstream https://github.com/advplyr/audiobookshelf-app.git # if missing
git config remote.upstream.tagOpt --no-tags
git config --add remote.upstream.fetch "+refs/tags/*:refs/upstream-tags/*"
git config merge.ours.driver true
git fetch upstream master "+refs/tags/*:refs/upstream-tags/*" --prune
```

Verify the upstream merge base anchor is intact:

```powershell
git merge-base HEAD refs/upstream-tags/v0.14.0-beta
# Expected: 12025ab59a5c9f5654b31b4b68c1fc71ad676f61
```

---

## 2. Starting a Conflict Resolution Branch

Given an upstream target tag `<TAG>` (for example `v0.14.2-beta` or `v0.15.0`):

```powershell
git checkout master
git pull origin master
git checkout -B "upstream-sync/<TAG>"
git merge --no-commit --no-ff "refs/upstream-tags/<TAG>"
```

List all conflicting files:

```powershell
git diff --name-only --diff-filter=U
```

---

## 3. Hotspot Resolution Playbook (11 Recurring Files)

Files protected by `.gitattributes` (`readme.md`, `AGENTS.md`, `walkthrough.md`, `PRIVACY.md`, `docs/**`, `.upstream-base`, `mipmap*/**`, `drawable*/icon*`, `drawable*/abs_audiobookshelf*`) auto-keep CharcuterieShelf's version on 3-way conflict when `merge.ours.driver = true`.

For the 11 recurring conflict hotspots observed when merging upstream releases:

| File | Resolution Rule |
|---|---|
| `android/app/build.gradle` | **Keep** `applicationId "com.CharcuterieShelf"`, externalized `signingConfigs.release` (`keystore.properties` / `RELEASE_*` env vars), `okhttp:4.12.0`, and `versionCode`/`versionName` (updated by `scripts/bump-version.js`). Merge any new upstream dependencies cleanly. |
| `package.json` & `package-lock.json` | Keep CharcuterieShelf's `dompurify`, `vuedraggable`, test scripts, and `version`. Merge upstream dependency bumps, then regenerate `package-lock.json` with `npm install`. |
| `android/.../data/PlaybackSession.kt` | **Preserve** `isRssOnlyEpisode`, `local_stream_` progress IDs, and finite `progress` guards while adopting upstream schema additions. |
| `android/.../managers/DownloadItemManager.kt` | **Preserve** CharcuterieShelf's exponential backoff, queue recovery, 100 MB headroom buffer, and external CDN auth isolation (never send `Authorization: Bearer` to non-server hosts). |
| `android/.../managers/InternalDownloadManager.kt` | **Preserve** device-only podcast download handling and safe scoped storage / CDN header isolation. |
| `android/.../plugins/AbsDownloader.kt` | **Preserve** device-only direct-stream episode downloads (`PLAYMETHOD_DIRECTSTREAM`) and retry/clear queue hooks. |
| `pages/account.vue` | Merge upstream account UI improvements while keeping CharcuterieShelf server-address / local-first hooks intact. |
| `pages/downloading.vue` | **Preserve** batch retry/clear, storage status, and error recovery controls while merging upstream layout fixes. |
| `.github/ISSUE_TEMPLATE/bug_report.yml` & `feature_request.yml` | Keep CharcuterieShelf branding, `support@themagicsalami.net`, and `0.14.14-beta` (required by `tests/github/workflows-templates.test.mjs`). `scripts/bump-version.js` prepends the new version automatically. |

---

## 4. Version Bump, Full QA Verification & Push

After resolving all conflict markers and staging the resolved files:

```powershell
# Bump package.json, android/app/build.gradle, .upstream-base, and issue templates
node scripts/bump-version.js --upstream "<TAG>" --channel beta --bump-code

# Run full end-to-end QA suite (unit, i18n, branding, workflows, Nuxt generate, Android compile)
npm run test:full
```

Commit, push the sync branch, and open/update the PR against `master`:

```powershell
git add -A
git commit -m "chore(sync): merge upstream <TAG>"
git push -u origin "upstream-sync/<TAG>"
```

Once the PR is merged to `master`, tag a stable release (`v<version>`) to trigger `.github/workflows/release-apk.yml` (signed APK + AAB + `SHA256SUMS.txt` + optional Google Play Closed Testing upload).
