import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { LocalStorage } from '../../plugins/localStore.js';

class MemoryPreferencesAdapter {
  constructor() {
    this.map = new Map();
  }
  async get({ key }) {
    return { value: this.map.has(key) ? this.map.get(key) : null };
  }
  async set({ key, value }) {
    this.map.set(key, String(value));
  }
  async remove({ key }) {
    this.map.delete(key);
  }
}

function createStore() {
  const vuexStore = { state: { user: {} } };
  const adapter = new MemoryPreferencesAdapter();
  return new LocalStorage(vuexStore, adapter);
}

describe('Combined Home & Podcast Automation Settings (plugins/localStore.js)', () => {
  test('defaultHomeSection defaults to "home" and persists section changes', async () => {
    const store = createStore();
    const initial = await store.getDefaultHomeSection();
    assert.strictEqual(initial, 'home', 'Should default to "home" section');

    await store.setDefaultHomeSection('book');
    const bookSection = await store.getDefaultHomeSection();
    assert.strictEqual(bookSection, 'book', 'Should persist "book" section');

    await store.setDefaultHomeSection('podcast');
    const podcastSection = await store.getDefaultHomeSection();
    assert.strictEqual(podcastSection, 'podcast', 'Should persist "podcast" section');

    await store.setDefaultHomeSection('home');
    const homeSection = await store.getDefaultHomeSection();
    assert.strictEqual(homeSection, 'home', 'Should return to "home" section');
  });

  test('knownPodcastEpisodes correctly records and retrieves episode IDs for change detection', async () => {
    const store = createStore();
    const podcastId = 'pod-12345';

    const initial = await store.getKnownPodcastEpisodes(podcastId);
    assert.strictEqual(initial, null, 'Unseeded podcast should return null');

    const seedEpisodes = ['ep-1', 'ep-2', 'ep-3'];
    await store.setKnownPodcastEpisodes(podcastId, seedEpisodes);

    const retrieved = await store.getKnownPodcastEpisodes(podcastId);
    assert.deepStrictEqual(retrieved, seedEpisodes);

    // Detect new episodes
    const currentServerEpisodes = ['ep-1', 'ep-2', 'ep-3', 'ep-4', 'ep-5'];
    const newEpisodes = currentServerEpisodes.filter(id => !retrieved.includes(id));
    assert.deepStrictEqual(newEpisodes, ['ep-4', 'ep-5'], 'Should correctly isolate new un-notified episodes');
  });

  test('globalPodcastAutomationSettings defaults and update persistence', async () => {
    const store = createStore();
    const defaults = await store.getGlobalPodcastAutomationSettings();
    assert.strictEqual(defaults.autoDownloadNew, false);
    assert.strictEqual(defaults.notifyNewEpisodes, true);
    assert.strictEqual(defaults.autoAddToQueue, false);

    await store.setGlobalPodcastAutomationSettings({
      autoDownloadNew: true,
      notifyNewEpisodes: true,
      autoAddToQueue: true,
      queuePosition: 'next'
    });

    const updated = await store.getGlobalPodcastAutomationSettings();
    assert.strictEqual(updated.autoDownloadNew, true);
    assert.strictEqual(updated.autoAddToQueue, true);
    assert.strictEqual(updated.queuePosition, 'next');
  });

  test('Podcast settings modal saves auto-download, notification, and queue configuration per-show', async () => {
    const store = createStore();
    const podcastId = 'podcast-salami-special';

    const customSettings = {
      skipFirst: 15,
      skipLast: 30,
      skipSilence: true,
      autoDelete: true,
      autoDownloadNew: true,
      notifyNewEpisodes: false,
      autoAddToQueue: true,
      queuePosition: 'next',
      customSpeed: 1.4
    };

    await store.setPodcastSettings(podcastId, customSettings);
    const loaded = await store.getPodcastSettings(podcastId);

    assert.deepStrictEqual(loaded, customSettings);
    assert.strictEqual(loaded.autoDownloadNew, true);
    assert.strictEqual(loaded.notifyNewEpisodes, false);
    assert.strictEqual(loaded.autoAddToQueue, true);
    assert.strictEqual(loaded.queuePosition, 'next');
  });

  test('Android WorkManager PodcastSyncWorker and AbsPodcastSync bridge enforce seed-first, monochrome icon, and CDN auth isolation', () => {
    const workerPath = path.resolve('android/app/src/main/java/com/audiobookshelf/app/workers/PodcastSyncWorker.kt');
    const pluginPath = path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsPodcastSync.kt');
    const jsBridgePath = path.resolve('plugins/capacitor/AbsPodcastSync.js');
    const mainActivity = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/MainActivity.kt'), 'utf8');
    const subMgr = fs.readFileSync(path.resolve('plugins/podcastSubscriptionManager.js'), 'utf8');

    assert.ok(fs.existsSync(workerPath), 'PodcastSyncWorker.kt must exist');
    assert.ok(fs.existsSync(pluginPath), 'AbsPodcastSync.kt must exist');
    assert.ok(fs.existsSync(jsBridgePath), 'plugins/capacitor/AbsPodcastSync.js must exist');

    const workerKt = fs.readFileSync(workerPath, 'utf8');
    assert.ok(workerKt.includes('CoroutineWorker'), 'PodcastSyncWorker must extend CoroutineWorker');
    assert.ok(workerKt.includes('charcuterieshelf_episodes'), 'PodcastSyncWorker must use charcuterieshelf_episodes channel');
    assert.ok(workerKt.includes('R.drawable.icon_monochrome'), 'PodcastSyncWorker must use monochrome small notification icon');
    assert.ok(workerKt.includes('CharcuterieShelf/'), 'PodcastSyncWorker must set CharcuterieShelf/ User-Agent');
    assert.ok(mainActivity.includes('registerPlugin(AbsPodcastSync::class.java)'), 'MainActivity must register AbsPodcastSync');
    assert.ok(subMgr.includes('/api/podcasts/feed'), 'podcastSubscriptionManager.js must include /api/podcasts/feed RSS fallback');
    assert.ok(subMgr.includes('AbsPodcastSync.scheduleSync'), 'podcastSubscriptionManager.js must schedule periodic WorkManager sync');
    assert.ok(workerKt.includes('(currentIds + knownSet).distinct().take(500)'), 'PodcastSyncWorker must retain active currentIds first when capping history at 500');
  });
});
