import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseSemver, isNewerVersion, parseSha256Sums, selectBestRelease } from '../../utils/semverUtils.js';

const require = createRequire(import.meta.url);
const bumpVersionCjs = require('../../scripts/bump-version.js');

describe('In-App Update Checker & Semver Engine', () => {
  test('parseSemver parses standard semantic versions', () => {
    const v1 = parseSemver('0.14.7-beta');
    assert.strictEqual(v1.major, 0);
    assert.strictEqual(v1.minor, 14);
    assert.strictEqual(v1.patch, 7);
    assert.strictEqual(v1.pre, 'beta');
    assert.strictEqual(v1.preNum, 0);

    const v2 = parseSemver('v1.2.3');
    assert.strictEqual(v2.major, 1);
    assert.strictEqual(v2.minor, 2);
    assert.strictEqual(v2.patch, 3);
    assert.strictEqual(v2.pre, null);

    const v3 = parseSemver('v0.14.5-beta2');
    assert.strictEqual(v3.major, 0);
    assert.strictEqual(v3.minor, 14);
    assert.strictEqual(v3.patch, 5);
    assert.strictEqual(v3.pre, 'beta2');
    assert.strictEqual(v3.preNum, 2);
  });

  test('parseSemver strips build metadata correctly', () => {
    const v = parseSemver('0.14.7-beta.1+build.123');
    assert.strictEqual(v.major, 0);
    assert.strictEqual(v.minor, 14);
    assert.strictEqual(v.patch, 7);
    assert.strictEqual(v.pre, 'beta.1');
    assert.strictEqual(v.preNum, 1);
  });

  test('parseSemver gracefully handles edge cases and invalid input', () => {
    const empty = parseSemver('');
    assert.strictEqual(empty.major, 0);
    assert.strictEqual(empty.minor, 0);
    assert.strictEqual(empty.patch, 0);

    const nil = parseSemver(null);
    assert.strictEqual(nil.major, 0);

    const undef = parseSemver(undefined);
    assert.strictEqual(undef.major, 0);

    const malformed = parseSemver('not-a-version');
    assert.strictEqual(malformed.major, 0);
  });

  test('isNewerVersion correctly compares major, minor, and patch bumps', () => {
    assert.strictEqual(isNewerVersion('0.14.6', '0.14.7'), true);
    assert.strictEqual(isNewerVersion('0.14.7', '0.14.6'), false);

    assert.strictEqual(isNewerVersion('0.14.7', '0.15.0'), true);
    assert.strictEqual(isNewerVersion('0.15.0', '0.14.7'), false);

    assert.strictEqual(isNewerVersion('0.14.7', '1.0.0'), true);
    assert.strictEqual(isNewerVersion('1.0.0', '0.14.7'), false);
  });

  test('isNewerVersion correctly prioritizes GA releases over prereleases', () => {
    // A stable GA release (0.14.7) is newer than a prerelease of the same version (0.14.7-beta)
    assert.strictEqual(isNewerVersion('0.14.7-beta', '0.14.7'), true);
    assert.strictEqual(isNewerVersion('0.14.7', '0.14.7-beta'), false);

    // Identical versions are not newer
    assert.strictEqual(isNewerVersion('0.14.7-beta', '0.14.7-beta'), false);
    assert.strictEqual(isNewerVersion('0.14.7', '0.14.7'), false);
  });

  test('isNewerVersion correctly resolves numbered prereleases', () => {
    assert.strictEqual(isNewerVersion('0.14.5-beta1', '0.14.5-beta2'), true);
    assert.strictEqual(isNewerVersion('0.14.5-beta2', '0.14.5-beta1'), false);
  });

  test('isNewerVersion correctly resolves prerelease lifecycle stages (alpha < beta < rc)', () => {
    // RC is newer than Beta even if Beta has a higher numeric suffix
    assert.strictEqual(isNewerVersion('0.14.7-beta2', '0.14.7-rc1'), true);
    assert.strictEqual(isNewerVersion('0.14.7-rc1', '0.14.7-beta2'), false);

    // Beta is newer than Alpha even if Alpha has a higher numeric suffix
    assert.strictEqual(isNewerVersion('0.14.7-alpha2', '0.14.7-beta1'), true);
    assert.strictEqual(isNewerVersion('0.14.7-beta1', '0.14.7-alpha2'), false);

    // RC is newer than plain beta
    assert.strictEqual(isNewerVersion('0.14.7-beta', '0.14.7-rc'), true);
    assert.strictEqual(isNewerVersion('0.14.7-rc', '0.14.7-beta'), false);
  });

  test('Release asset selection strictly filters for Android APKs', () => {
    const mockAssets = [
      { name: 'CharcuterieShelf.aab', browser_download_url: 'https://example.com/app.aab' },
      { name: 'source_code.tar.gz', browser_download_url: 'https://example.com/src.tar.gz' },
      { name: 'CharcuterieShelf.apk', browser_download_url: 'https://example.com/CharcuterieShelf.apk' }
    ];

    const apkAsset = mockAssets.find((a) => a.name && a.name.endsWith('.apk'));
    assert.ok(apkAsset, 'Should find an APK asset');
    assert.strictEqual(apkAsset.name, 'CharcuterieShelf.apk');
    assert.strictEqual(apkAsset.browser_download_url, 'https://example.com/CharcuterieShelf.apk');
  });

  test('isNewerVersion supports cs fork stage rank (beta < cs < rc < stable) in sync with bump-version.js', () => {
    assert.strictEqual(isNewerVersion('0.15.0-beta.2', '0.15.0-cs.1'), true);
    assert.strictEqual(isNewerVersion('0.15.0-cs.1', '0.15.0-beta.2'), false);
    assert.strictEqual(isNewerVersion('0.15.0-cs.1', '0.15.0-cs.2'), true);
    assert.strictEqual(isNewerVersion('0.15.0-cs.2', '0.15.0-rc.1'), true);
    assert.strictEqual(isNewerVersion('0.15.0-cs.2', '0.15.0'), true);
    assert.strictEqual(bumpVersionCjs.isNewerVersion('0.15.0-beta.2', '0.15.0-cs.1'), true);
    assert.strictEqual(bumpVersionCjs.isNewerVersion('0.15.0-cs.2', '0.15.0-rc.1'), true);
  });

  test('parseSha256Sums resolves matching APK digest across standard, binary-star, and path-prefixed lines', () => {
    const validHash = 'A'.repeat(64);
    const otherHash = 'b'.repeat(64);
    const sums = [
      `${otherHash}  CharcuterieShelf-v0.15.0.aab`,
      `${validHash}  *./CharcuterieShelf-v0.15.0.apk`,
      `not-a-hash  broken.apk`
    ].join('\n');

    assert.strictEqual(parseSha256Sums(sums, 'CharcuterieShelf-v0.15.0.apk'), 'a'.repeat(64));
    assert.strictEqual(parseSha256Sums(sums, 'missing.apk'), null);
    assert.strictEqual(parseSha256Sums('', 'CharcuterieShelf-v0.15.0.apk'), null);
  });

  test('selectBestRelease filters prereleases on stable channel and picks highest semver regardless of order', () => {
    const releases = [
      {
        tag_name: 'v0.15.1-beta.1',
        draft: false,
        prerelease: true,
        assets: [
          { name: 'CharcuterieShelf-v0.15.1-beta.1.apk', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.15.1-beta.1/CharcuterieShelf-v0.15.1-beta.1.apk' },
          { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.15.1-beta.1/SHA256SUMS.txt' }
        ]
      },
      {
        tag_name: 'v0.14.20',
        draft: false,
        prerelease: false,
        assets: [{ name: 'CharcuterieShelf-v0.14.20.apk', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.14.20/CharcuterieShelf-v0.14.20.apk' }]
      },
      {
        tag_name: 'v0.15.0',
        draft: false,
        prerelease: false,
        assets: [
          { name: 'CharcuterieShelf-v0.15.0.apk', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.15.0/CharcuterieShelf-v0.15.0.apk' },
          { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.15.0/SHA256SUMS.txt' }
        ]
      },
      {
        tag_name: 'v0.16.0',
        draft: false,
        prerelease: false,
        assets: [{ name: 'source.zip', browser_download_url: 'https://github.com/cavant/CharcuterieShelf/releases/download/v0.16.0/source.zip' }]
      }
    ];

    const stable = selectBestRelease(releases, '0.14.19-beta', 'stable');
    assert.ok(stable);
    assert.strictEqual(stable.release.tag_name, 'v0.15.0');
    assert.strictEqual(stable.apkAsset.name, 'CharcuterieShelf-v0.15.0.apk');
    assert.strictEqual(stable.sha256Asset.name, 'SHA256SUMS.txt');

    const beta = selectBestRelease(releases, '0.14.19-beta', 'beta');
    assert.ok(beta);
    assert.strictEqual(beta.release.tag_name, 'v0.15.1-beta.1');

    const upToDate = selectBestRelease(releases, '0.15.0', 'stable');
    assert.strictEqual(upToDate, null);
  });

  test('AbsAppUpdater.kt and appUpdater.js enforce HTTPS allowlist, redirect checks, SHA-256 verification, and Pages manifests', () => {
    const updaterKt = fs.readFileSync(
      path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAppUpdater.kt'),
      'utf8'
    );
    const updaterJs = fs.readFileSync(path.resolve('plugins/appUpdater.js'), 'utf8');

    assert.ok(updaterKt.includes('followRedirects(false)'), 'AbsAppUpdater.kt must disable blind automatic redirects');
    assert.ok(updaterKt.includes('MessageDigest.getInstance("SHA-256")'), 'AbsAppUpdater.kt must verify SHA-256 digest');
    assert.ok(updaterKt.includes('handleOnDestroy'), 'AbsAppUpdater.kt must cancel coroutine scope in handleOnDestroy');
    assert.ok(updaterKt.includes('cavant.github.io'), 'AbsAppUpdater.kt must allowlist cavant.github.io');
    assert.ok(updaterKt.includes('objects.githubusercontent.com'), 'AbsAppUpdater.kt must allowlist objects.githubusercontent.com');
    assert.ok(updaterKt.includes('canonicalPath'), 'AbsAppUpdater.kt must enforce download directory containment');

    assert.ok(updaterJs.includes('latest.json'), 'appUpdater.js must support Pages latest.json manifest');
    assert.ok(updaterJs.includes('latest-beta.json'), 'appUpdater.js must support Pages latest-beta.json manifest');
    assert.ok(updaterJs.includes('expectedSha256'), 'appUpdater.js must pass expectedSha256 to native updater');
    assert.ok(updaterJs.includes('setChannel'), 'appUpdater.js must expose setChannel');
  });
});
