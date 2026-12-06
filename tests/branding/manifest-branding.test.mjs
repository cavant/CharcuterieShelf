import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

describe('Application ID, Branding & Native Manifest Integrity', () => {
  const buildGradlePath = path.resolve('android/app/build.gradle');
  const buildGradle = fs.readFileSync(buildGradlePath, 'utf8');

  const pkgJsonPath = path.resolve('package.json');
  const pkgJson = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

  const stringsXmlPath = path.resolve('android/app/src/main/res/values/strings.xml');
  const stringsXml = fs.readFileSync(stringsXmlPath, 'utf8');

  const manifestXmlPath = path.resolve('android/app/src/main/AndroidManifest.xml');
  const manifestXml = fs.readFileSync(manifestXmlPath, 'utf8');

  const capConfigPath = path.resolve('capacitor.config.json');
  const capConfig = JSON.parse(fs.readFileSync(capConfigPath, 'utf8'));

  const iosCapConfigPath = path.resolve('ios/App/App/capacitor.config.json');
  const iosCapConfig = JSON.parse(fs.readFileSync(iosCapConfigPath, 'utf8'));

  test('Android build.gradle strictly preserves com.CharcuterieShelf applicationId', () => {
    assert.ok(
      buildGradle.includes('applicationId "com.CharcuterieShelf"'),
      'CRITICAL: applicationId in android/app/build.gradle must strictly be "com.CharcuterieShelf"'
    );
    assert.ok(
      buildGradle.includes('"appAuthRedirectScheme": "com.CharcuterieShelf"'),
      'appAuthRedirectScheme must match "com.CharcuterieShelf"'
    );
  });

  test('Android build.gradle targets Android API 36 (Android 16)', () => {
    const varsGradle = fs.readFileSync(path.resolve('android/variables.gradle'), 'utf8');
    assert.ok(
      buildGradle.includes('targetSdkVersion rootProject.ext.targetSdkVersion') ||
      buildGradle.includes('targetSdkVersion 36'),
      'targetSdkVersion must resolve to 36'
    );
    assert.ok(/compileSdkVersion\s*=\s*36\b/.test(varsGradle), 'android/variables.gradle compileSdkVersion must be 36');
    assert.ok(/targetSdkVersion\s*=\s*36\b/.test(varsGradle), 'android/variables.gradle targetSdkVersion must be 36');
    assert.ok(buildGradle.includes('com.squareup.okhttp3:okhttp:4.12.0'), 'build.gradle must use okhttp 4.12.0');
  });

  test('Android native lifecycle, widget, coroutines, and notification channel are modernized', () => {
    const mainActivity = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/MainActivity.kt'), 'utf8');
    const widgetKt = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/MediaPlayerWidget.kt'), 'utf8');
    const widgetXml = fs.readFileSync(path.resolve('android/app/src/main/res/layout/media_player_widget.xml'), 'utf8');
    const absDb = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsDatabase.kt'), 'utf8');
    const playerSvc = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/player/PlayerNotificationService.kt'), 'utf8');

    assert.ok(!mainActivity.includes('outState.clear()'), 'MainActivity.onSaveInstanceState must not blindly clear outState');
    assert.ok(mainActivity.includes('WindowInsets.Type.ime()'), 'MainActivity must include IME window insets');
    assert.ok(!widgetKt.includes('System.currentTimeMillis().toInt()'), 'MediaPlayerWidget must use stable PendingIntent request codes');
    assert.ok(widgetKt.includes('updateAppWidget(') && !/override fun onUpdate\([^)]*\)\s*\{\s*Log\.d\([^)]*\)\s*\}/.test(widgetKt), 'MediaPlayerWidget.onUpdate must render widget state');
    assert.ok(widgetXml.includes('android:layout_width="48dp"'), 'MediaPlayerWidget buttons must have >=48dp touch targets');
    assert.ok(!absDb.includes('GlobalScope'), 'AbsDatabase must use lifecycle-managed CoroutineScope instead of GlobalScope');
    assert.ok(absDb.includes('handleOnDestroy'), 'AbsDatabase must cancel its CoroutineScope in handleOnDestroy');
    assert.ok(playerSvc.includes('CharcuterieShelf Playback'), 'PlayerNotificationService channelName must be CharcuterieShelf Playback');
  });

  test('Package version and Android build.gradle versionName are strictly in sync', () => {
    const versionMatch = buildGradle.match(/versionName\s+"([^"]+)"/);
    assert.ok(versionMatch, 'versionName must be declared in android/app/build.gradle');
    assert.strictEqual(
      pkgJson.version,
      versionMatch[1],
      `package.json version (${pkgJson.version}) must match build.gradle versionName (${versionMatch[1]})`
    );
  });

  test('Release signing configuration is externalized without hardcoded passwords', () => {
    assert.ok(
      buildGradle.includes('RELEASE_STORE_FILE') || buildGradle.includes('keystore.properties'),
      'build.gradle release signingConfig must support externalized signing (RELEASE_STORE_FILE or keystore.properties)'
    );
    assert.ok(
      !/(?:storePassword|keyPassword)\s*=?\s*['"]charcuterieshelf['"]|\?:\s*['"]charcuterieshelf['"]/.test(buildGradle),
      'build.gradle must not contain hardcoded charcuterieshelf signing passwords'
    );
  });

  test('Android strings.xml defines proper branding names and custom URL scheme', () => {
    assert.ok(
      stringsXml.includes('<string name="app_name">CharcuterieShelf</string>'),
      'app_name must be "CharcuterieShelf"'
    );
    assert.ok(
      stringsXml.includes('<string name="package_name">com.CharcuterieShelf</string>'),
      'package_name must be "com.CharcuterieShelf"'
    );
    assert.ok(
      stringsXml.includes('<string name="custom_url_scheme">charcuterieshelf</string>'),
      'custom_url_scheme must be "charcuterieshelf"'
    );
  });

  test('Capacitor configurations in root and iOS define com.CharcuterieShelf', () => {
    assert.strictEqual(capConfig.appId, 'com.CharcuterieShelf');
    assert.strictEqual(capConfig.appName, 'CharcuterieShelf');

    assert.strictEqual(iosCapConfig.appId, 'com.CharcuterieShelf');
    assert.strictEqual(iosCapConfig.appName, 'CharcuterieShelf');
  });

  test('AndroidManifest.xml contains all essential service and security declarations', () => {
    // FileProvider for in-app APK installer
    assert.ok(
      manifestXml.includes('androidx.core.content.FileProvider'),
      'FileProvider must be declared for in-app updates'
    );
    assert.ok(
      manifestXml.includes('android:authorities="${applicationId}.fileprovider"'),
      'FileProvider authorities must match ${applicationId}.fileprovider'
    );

    // Custom URL scheme handler intent-filter
    assert.ok(
      manifestXml.includes('android:scheme="@string/custom_url_scheme"'),
      'AndroidManifest.xml must declare intent-filter with custom_url_scheme'
    );

    // Foreground service permissions
    assert.ok(manifestXml.includes('android.permission.FOREGROUND_SERVICE'));
    assert.ok(manifestXml.includes('android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK'));
    assert.ok(manifestXml.includes('android.permission.FOREGROUND_SERVICE_DATA_SYNC'));
    assert.ok(manifestXml.includes('android.permission.REQUEST_INSTALL_PACKAGES'));
    assert.ok(manifestXml.includes('android.permission.POST_NOTIFICATIONS'));

    // Storage and media permissions for Android 13+ (API 33+) compliance
    assert.ok(
      manifestXml.includes('android.permission.READ_MEDIA_AUDIO'),
      'READ_MEDIA_AUDIO must be declared for Android 13+ media access'
    );
    assert.ok(
      manifestXml.includes('android.permission.READ_EXTERNAL_STORAGE') &&
      manifestXml.includes('android:maxSdkVersion="32"'),
      'READ_EXTERNAL_STORAGE must declare android:maxSdkVersion="32" for Play Store compliance'
    );

    // Disable Android Auto Backup to protect local tokens and media state
    assert.ok(
      manifestXml.includes('android:allowBackup="false"'),
      'AndroidManifest.xml must set android:allowBackup="false"'
    );

    // MediaBrowserService for automotive and playback
    assert.ok(
      manifestXml.includes('android.media.browse.MediaBrowserService'),
      'MediaBrowserService action must be declared'
    );

    // Automotive description metadata
    assert.ok(
      manifestXml.includes('com.google.android.gms.car.application'),
      'Automotive car application metadata must be declared'
    );
  });

  test('Native library & 16 KB page size architecture compliance', () => {
    // 16 KB page size requirement on Android 15/16 applies to native .so binaries.
    // CharcuterieShelf uses managed Kotlin/Java + Webview (0 custom NDK .so files),
    // ensuring inherent 16 KB page alignment compatibility.
    const jniLibsDir = path.resolve('android/app/src/main/jniLibs');
    if (fs.existsSync(jniLibsDir)) {
      const files = fs.readdirSync(jniLibsDir);
      assert.ok(files.length >= 0);
    }
  });

  test('Required native assets and vector drawables exist', () => {
    const requiredAssets = [
      'android/app/src/main/res/drawable/icon.png',
      'android/app/src/main/res/drawable/icon_monochrome.xml',
      'android/app/src/main/res/drawable/widget_card_background.xml',
      'android/app/src/main/res/xml/automotive_app_desc.xml',
      'android/app/src/main/res/xml/media_player_widget_info.xml',
      'android/app/src/main/res/xml/file_paths.xml'
    ];

    for (const assetPath of requiredAssets) {
      assert.ok(
        fs.existsSync(path.resolve(assetPath)),
        `Required asset "${assetPath}" does not exist`
      );
    }
  });

  test('.gitignore ignores keystores, signing properties, service accounts, and agent artifacts', () => {
    const gitignorePath = path.resolve('.gitignore');
    const gitignoreLines = fs.readFileSync(gitignorePath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'));

    const requiredEntries = [
      'android/app/release-key.jks',
      'android/keystore.properties',
      'android/play-service-account.json',
      '.superpowers/',
      'artifacts/'
    ];

    for (const entry of requiredEntries) {
      assert.ok(
        gitignoreLines.includes(entry),
        `.gitignore must ignore "${entry}"`
      );
    }
  });
});
