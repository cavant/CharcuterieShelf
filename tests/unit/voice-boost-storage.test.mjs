import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { clampVoiceBoostGainMb, selectDownloadsToPrune } from '../../utils/smartStorage.js';

describe('Native Voice Boost (LoudnessEnhancer) & Smart Storage Cleanup', () => {
  test('clampVoiceBoostGainMb safely bounds gain to 0..900 mB', () => {
    assert.strictEqual(clampVoiceBoostGainMb(600), 600);
    assert.strictEqual(clampVoiceBoostGainMb(-100), 0);
    assert.strictEqual(clampVoiceBoostGainMb(2500), 900);
    assert.strictEqual(clampVoiceBoostGainMb('bad', 500), 500);
  });

  test('selectDownloadsToPrune enforces per-show cap and global storage cap while never evicting active playback item', () => {
    const downloads = [
      { id: 'ep1', podcastId: 'p1', sizeBytes: 50_000_000, downloadedAt: 100, isFinished: true },
      { id: 'ep2', podcastId: 'p1', sizeBytes: 50_000_000, downloadedAt: 200, isFinished: false },
      { id: 'ep3', podcastId: 'p1', sizeBytes: 50_000_000, downloadedAt: 300, isFinished: false },
      { id: 'ep4', podcastId: 'p2', sizeBytes: 80_000_000, downloadedAt: 150, isFinished: true }
    ];

    // maxEpisodesPerShow = 2, maxStorageBytes = 140MB, excludeActiveItemId = 'ep1'
    const toDelete = selectDownloadsToPrune(downloads, {
      maxEpisodesPerShow: 2,
      maxStorageBytes: 140_000_000,
      excludeActiveItemId: 'ep1'
    });

    assert.ok(!toDelete.some((d) => d.id === 'ep1'), 'Active playback item must never be evicted');
    assert.ok(toDelete.some((d) => d.id === 'ep2'), 'Oldest non-active episode exceeding per-show cap must be evicted');
    assert.ok(toDelete.some((d) => d.id === 'ep4'), 'Finished episode should be evicted to meet global storage cap');
  });

  test('Native Android Voice Boost and Smart Storage contracts exist across Kotlin and JS bridges', () => {
    const svc = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/player/PlayerNotificationService.kt'), 'utf8');
    const audioPlugin = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAudioPlayer.kt'), 'utf8');
    const audioJs = fs.readFileSync(path.resolve('plugins/capacitor/AbsAudioPlayer.js'), 'utf8');
    const fsPlugin = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsFileSystem.kt'), 'utf8');
    const fsJs = fs.readFileSync(path.resolve('plugins/capacitor/AbsFileSystem.js'), 'utf8');

    assert.ok(svc.includes('LoudnessEnhancer'), 'PlayerNotificationService must attach LoudnessEnhancer');
    assert.ok(svc.includes('setVoiceBoost'), 'PlayerNotificationService must expose setVoiceBoost');
    assert.ok(svc.includes('loudnessEnhancer?.release()'), 'PlayerNotificationService must release LoudnessEnhancer');
    assert.ok(audioPlugin.includes('fun setVoiceBoost'), 'AbsAudioPlayer.kt must expose setVoiceBoost');
    assert.ok(audioJs.includes('setVoiceBoost'), 'AbsAudioPlayer.js must expose setVoiceBoost');
    assert.ok(fsPlugin.includes('fun getDownloadedStorageUsage'), 'AbsFileSystem.kt must expose getDownloadedStorageUsage');
    assert.ok(fsPlugin.includes('fun pruneOldDownloads'), 'AbsFileSystem.kt must expose pruneOldDownloads');
    assert.ok(fsJs.includes('getDownloadedStorageUsage'), 'AbsFileSystem.js must expose getDownloadedStorageUsage');
    assert.ok(fsJs.includes('pruneOldDownloads'), 'AbsFileSystem.js must expose pruneOldDownloads');

    const listener = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/player/PlayerListener.kt'), 'utf8');
    assert.ok(listener.includes('onAudioSessionIdChanged'), 'PlayerListener must rebind LoudnessEnhancer on onAudioSessionIdChanged');
  });
});
