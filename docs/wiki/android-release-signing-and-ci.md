---
name: Android Release Signing and CI Pipeline
description: Externalized release keystore handling, Linux CI JDK portability, SHA-256 release manifests, and hardened in-app updates.
confidence: high
provenance: Verified in android/app/build.gradle, android/gradle.properties, .github/workflows/release-apk.yml, deploy-apk.yml, plugins/appUpdater.js, and AbsAppUpdater.kt.
---

# Android Release Signing & CI Pipeline

## Keystore & Secret Hygiene
- `android/app/release-key.jks` is untracked from git and ignored via `.gitignore`.
- Local builds read credentials from gitignored `android/keystore.properties`; CI builds inject `RELEASE_STORE_FILE`, `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_ALIAS`, and `RELEASE_KEY_PASSWORD` via GitHub Secrets (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`) and always delete the decoded `.jks` in an `if: always()` step.
- `android/gradle.properties` never hardcodes a Windows `org.gradle.java.home` path; all Linux CI workflows explicitly pass `-Dorg.gradle.java.home="$JAVA_HOME"` alongside Java 21.

## Release & In-App Updater Architecture
- `.github/workflows/release-apk.yml` builds signed APK + AAB + `SHA256SUMS.txt` on `v*` tags (verifying tag matches `package.json` version) and optionally publishes AAB to Google Play via `scripts/publish_to_play_store.py` when `PLAY_SERVICE_ACCOUNT_JSON` is configured.
- `.github/workflows/deploy-apk.yml` generates GitHub Pages `latest.json` (stable, with `/releases/latest` fallback) and `latest-beta.json` (prerelease).
- `plugins/appUpdater.js` queries Pages manifests first (avoiding GitHub API rate limits) with GitHub Releases API fallback, supports Stable/Beta channel switching, and passes `expectedSha256` to `AbsAppUpdater.kt`.
- `AbsAppUpdater.kt` enforces an HTTPS host allowlist across manual redirects (`followRedirects(false)`), download directory `canonicalPath` containment, and streaming SHA-256 verification before launching `FileProvider` install.
- See also [[upstream-fork-sync-workflow]] and [[webview-security-and-xss-sanitization]].
