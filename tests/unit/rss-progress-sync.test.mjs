import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  RSS_PROGRESS_BOOKMARK_PREFIX,
  RSS_PROGRESS_BOOKMARK_TIME,
  MAX_ENTRIES,
  MAX_TITLE_LENGTH,
  encodeRssProgressSnapshot,
  decodeRssProgressSnapshot,
  mergeRssProgressMaps,
  matchRssEpisodeToServer
} from '../../utils/rssProgressSync.js';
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

function createStore(serverConfig = null, userId = 'u1') {
  const vuexStore = {
    state: {
      user: {
        user: userId ? { id: userId } : null,
        serverConnectionConfig: serverConfig
      }
    }
  };
  const adapter = new MemoryPreferencesAdapter();
  const store = new LocalStorage(vuexStore, adapter);
  store._vuexStore = vuexStore;
  return store;
}

describe('Hybrid RSS Progress Sync Utilities (utils/rssProgressSync.js)', () => {
  test('encodeRssProgressSnapshot and decodeRssProgressSnapshot round-trip compact format', () => {
    const encoded = encodeRssProgressSnapshot({
      rss_ep1: { currentTime: 123.7, duration: 1800.2, isFinished: false, lastUpdate: 1700000000500 },
      rss_ep2: { currentTime: 0, duration: 900, isFinished: true, lastUpdate: 1700000500999 }
    });

    assert.ok(encoded.startsWith(RSS_PROGRESS_BOOKMARK_PREFIX));
    assert.strictEqual(RSS_PROGRESS_BOOKMARK_PREFIX, 'cs_rss_v1:');
    assert.strictEqual(RSS_PROGRESS_BOOKMARK_TIME, 1);

    const decoded = decodeRssProgressSnapshot(encoded);
    assert.deepStrictEqual(decoded, {
      rss_ep1: { t: 124, d: 1800, f: 0, u: 1700000000 },
      rss_ep2: { t: 0, d: 900, f: 1, u: 1700000500 }
    });
  });

  test('encodeRssProgressSnapshot caps at MAX_ENTRIES (40) keeping most recent', () => {
    assert.strictEqual(MAX_ENTRIES, 40);
    const map = {};
    for (let i = 0; i < 55; i++) {
      map[`rss_ep_${i}`] = { currentTime: i * 10, duration: 1000, isFinished: false, lastUpdate: (1000 + i) * 1000 };
    }
    const encoded = encodeRssProgressSnapshot(map);
    const decoded = decodeRssProgressSnapshot(encoded);
    const keys = Object.keys(decoded);
    assert.strictEqual(keys.length, 40);
    // Oldest 15 (0..14) dropped, newest 40 (15..54) kept
    assert.strictEqual(decoded.rss_ep_0, undefined);
    assert.strictEqual(decoded.rss_ep_14, undefined);
    assert.ok(decoded.rss_ep_15);
    assert.ok(decoded.rss_ep_54);
  });

  test('encodeRssProgressSnapshot enforces <= 3500 chars by dropping oldest entries', () => {
    assert.strictEqual(MAX_TITLE_LENGTH, 3500);
    const map = {};
    // Long rssIds so 40 entries would exceed 3500 chars
    for (let i = 0; i < 40; i++) {
      const longId = `rss_${'x'.repeat(90)}_${i}`;
      map[longId] = { currentTime: 12345, duration: 99999, isFinished: false, lastUpdate: (2000 + i) * 1000 };
    }
    const encoded = encodeRssProgressSnapshot(map);
    assert.ok(encoded.length <= 3500, `Expected length <= 3500, got ${encoded.length}`);
    const decoded = decodeRssProgressSnapshot(encoded);
    const keys = Object.keys(decoded);
    assert.ok(keys.length > 0 && keys.length < 40);
    // Newest entry must be preserved, oldest dropped
    assert.ok(decoded[`rss_${'x'.repeat(90)}_39`]);
    assert.strictEqual(decoded[`rss_${'x'.repeat(90)}_0`], undefined);
  });

  test('decodeRssProgressSnapshot returns {} safely for non-rss titles and corrupt JSON', () => {
    assert.deepStrictEqual(decodeRssProgressSnapshot(null), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot(undefined), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot(''), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot('cs_subscription'), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot('My favorite chapter'), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot('cs_rss_v1:{not valid json'), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot('cs_rss_v1:[1,2,3]'), {});
    assert.deepStrictEqual(decodeRssProgressSnapshot('cs_rss_v1:null'), {});
  });

  test('mergeRssProgressMaps merges by highest u timestamp', () => {
    const localMap = {
      rss_1: { t: 100, d: 1000, f: 0, u: 2000 },
      rss_2: { t: 300, d: 1000, f: 0, u: 1000 },
      rss_local_only: { t: 50, d: 500, f: 0, u: 1500 }
    };
    const remoteMap = {
      rss_1: { t: 50, d: 1000, f: 0, u: 1000 },
      rss_2: { t: 1000, d: 1000, f: 1, u: 3000 },
      rss_remote_only: { t: 600, d: 1200, f: 0, u: 2500 }
    };

    const merged = mergeRssProgressMaps(localMap, remoteMap);
    assert.deepStrictEqual(merged, {
      rss_1: { t: 100, d: 1000, f: 0, u: 2000 },
      rss_2: { t: 1000, d: 1000, f: 1, u: 3000 },
      rss_local_only: { t: 50, d: 500, f: 0, u: 1500 },
      rss_remote_only: { t: 600, d: 1200, f: 0, u: 2500 }
    });
  });

  test('matchRssEpisodeToServer matches normalized enclosure URL and falls back to title + UTC day', () => {
    const serverEpisodes = [
      {
        id: 'ep_1',
        title: 'Episode 1: Pilot',
        publishedAt: Date.UTC(2025, 4, 10, 15, 30, 0),
        enclosure: { url: 'http://CDN.Example.com/audio/ep1.mp3/?token=old#t=5' }
      },
      {
        id: 'ep_2',
        title: 'Episode   2:  Deep Dive',
        publishedAt: Date.UTC(2025, 4, 17, 23, 50, 0),
        enclosure: { url: 'https://cdn.example.com/audio/ep2-rehosted.mp3' }
      }
    ];

    // Match 1: http vs https, uppercase host, query string, hash, trailing slash
    const matchByUrl = matchRssEpisodeToServer(
      {
        title: 'Different RSS Title',
        enclosure: { url: 'https://cdn.example.com/audio/ep1.mp3?utm=feed#section' }
      },
      serverEpisodes
    );
    assert.strictEqual(matchByUrl?.id, 'ep_1');

    // Match 2: different enclosure URL, exact normalized title + same UTC day
    const matchByTitleAndDay = matchRssEpisodeToServer(
      {
        title: '  episode 2: deep dive ',
        publishedAt: Date.UTC(2025, 4, 17, 1, 0, 0),
        enclosure: { url: 'https://other-cdn.example.com/ep2.mp3' }
      },
      serverEpisodes
    );
    assert.strictEqual(matchByTitleAndDay?.id, 'ep_2');

    // Mismatch: same title, different UTC day
    const mismatchDay = matchRssEpisodeToServer(
      {
        title: 'Episode 2: Deep Dive',
        publishedAt: Date.UTC(2025, 4, 18, 0, 10, 0),
        enclosure: { url: 'https://other-cdn.example.com/ep2.mp3' }
      },
      serverEpisodes
    );
    assert.strictEqual(mismatchDay, null);
  });
});

describe('LocalStorage RSS Progress Persistence & Bookmark Isolation (plugins/localStore.js)', () => {
  test('_rssProgressKey isolates by user, server, and podcastId and honors serverConfig.id', () => {
    const store = createStore({ id: 'srv-uuid-1', remoteAddress: 'https://wan.example.com' });
    const kLan = store._rssProgressKey('u1', 'http://192.168.1.50:13378', 'pod-1');
    const kWan = store._rssProgressKey('u1', 'https://wan.example.com/', 'pod-1');
    const kUser2 = store._rssProgressKey('u2', 'https://wan.example.com/', 'pod-1');
    const kPod2 = store._rssProgressKey('u1', 'https://wan.example.com/', 'pod-2');

    assert.strictEqual(kLan, kWan);
    assert.notStrictEqual(kLan, kUser2);
    assert.notStrictEqual(kLan, kPod2);
  });

  test('saveRssEpisodeProgress saves locally immediately and posts time:1 bookmark when immediate:true', async () => {
    const store = createStore();
    const posts = [];
    const mockHttp = {
      post: async (url, data) => {
        posts.push({ url, data });
        return { url, data };
      }
    };

    await store.saveRssEpisodeProgress(
      'u1',
      'https://abs.example.com',
      'pod-99',
      'rss_abc',
      { currentTime: 325, duration: 1800, isFinished: false, lastUpdate: 1700000100000 },
      { immediate: true },
      mockHttp
    );

    const saved = await store.getRssProgressMap('u1', 'https://abs.example.com', 'pod-99');
    assert.deepStrictEqual(saved, {
      rss_abc: { t: 325, d: 1800, f: 0, u: 1700000100 }
    });

    assert.strictEqual(posts.length, 1);
    assert.strictEqual(posts[0].url, '/api/me/item/pod-99/bookmark');
    assert.strictEqual(posts[0].data.time, 1);
    assert.ok(posts[0].data.title.startsWith('cs_rss_v1:'));
    assert.deepStrictEqual(decodeRssProgressSnapshot(posts[0].data.title), saved);
  });

  test('saveRssEpisodeProgress debounces rapid updates and never collides with time:0', async () => {
    const store = createStore();
    const posts = [];
    const mockHttp = {
      post: async (url, data) => {
        posts.push({ url, data });
        return { url, data };
      }
    };

    await store.saveRssEpisodeProgress(
      'u1',
      'https://abs.example.com',
      'pod-1',
      'rss_a',
      { currentTime: 10, duration: 500, isFinished: false, lastUpdate: 1000000 },
      mockHttp,
      { debounceMs: 25 }
    );
    await store.saveRssEpisodeProgress(
      'u1',
      'https://abs.example.com',
      'pod-1',
      'rss_a',
      { currentTime: 20, duration: 500, isFinished: false, lastUpdate: 1002000 },
      mockHttp,
      { debounceMs: 25 }
    );

    assert.strictEqual(posts.length, 0, 'Debounced updates should not fire immediately');
    await new Promise((r) => setTimeout(r, 60));
    assert.strictEqual(posts.length, 1, 'Debounced updates should coalesce into a single POST');
    assert.strictEqual(posts[0].data.time, 1);
    assert.deepStrictEqual(decodeRssProgressSnapshot(posts[0].data.title), {
      rss_a: { t: 20, d: 500, f: 0, u: 1002 }
    });
  });

  test('saveRssEpisodeProgress skips debounced HTTP POST if user logs out before timer fires', async () => {
    const store = createStore(null, 'u1');
    const posts = [];
    const mockHttp = {
      post: async (url, data) => {
        posts.push({ url, data });
        return { url, data };
      }
    };

    await store.saveRssEpisodeProgress(
      'u1',
      'https://abs.example.com',
      'pod-1',
      'rss_a',
      { currentTime: 45, duration: 500, isFinished: false, lastUpdate: 1005000 },
      mockHttp,
      { debounceMs: 25 }
    );

    // Simulate logout before debounce timer fires
    store._vuexStore.state.user.user = null;
    await new Promise((r) => setTimeout(r, 60));
    assert.strictEqual(posts.length, 0, 'Must not fire bookmark POST after user logout');
  });

  test('hydrateRssProgressFromBookmarks merges remote and local maps and returns LocalMediaProgress entries', async () => {
    const store = createStore();
    const userId = 'u1';
    const server = 'https://abs.example.com';

    // Pre-existing local map has newer rss_local_newer and older rss_remote_newer
    await store.setRssProgressMap(userId, server, 'pod-1', {
      rss_local_newer: { t: 450, d: 1000, f: 0, u: 5000 },
      rss_remote_newer: { t: 100, d: 1000, f: 0, u: 1000 }
    });

    const remoteTitle = encodeRssProgressSnapshot({
      rss_local_newer: { currentTime: 120, duration: 1000, isFinished: false, lastUpdate: 2000000 },
      rss_remote_newer: { currentTime: 1000, duration: 1000, isFinished: true, lastUpdate: 6000000 },
      rss_only_remote: { currentTime: 300, duration: 600, isFinished: false, lastUpdate: 3000000 }
    });

    const mockUser = {
      id: userId,
      bookmarks: [
        { libraryItemId: 'pod-1', time: 0, title: 'cs_subscription' },
        { libraryItemId: 'pod-1', time: 1, title: remoteTitle },
        { libraryItemId: 'book-1', time: 42, title: 'User bookmark' }
      ]
    };

    const hydrated = await store.hydrateRssProgressFromBookmarks(userId, server, mockUser);
    assert.strictEqual(hydrated.length, 3);

    const byEp = Object.fromEntries(hydrated.map((e) => [e.episodeId, e]));
    assert.deepStrictEqual(byEp.rss_local_newer, {
      id: 'local_stream_pod-1-rss_local_newer',
      localLibraryItemId: '',
      libraryItemId: 'pod-1',
      episodeId: 'rss_local_newer',
      currentTime: 450,
      duration: 1000,
      progress: 0.45,
      isFinished: false,
      lastUpdate: 5000000
    });
    assert.deepStrictEqual(byEp.rss_remote_newer, {
      id: 'local_stream_pod-1-rss_remote_newer',
      localLibraryItemId: '',
      libraryItemId: 'pod-1',
      episodeId: 'rss_remote_newer',
      currentTime: 1000,
      duration: 1000,
      progress: 1,
      isFinished: true,
      lastUpdate: 6000000
    });
    assert.deepStrictEqual(byEp.rss_only_remote, {
      id: 'local_stream_pod-1-rss_only_remote',
      localLibraryItemId: '',
      libraryItemId: 'pod-1',
      episodeId: 'rss_only_remote',
      currentTime: 300,
      duration: 600,
      progress: 0.5,
      isFinished: false,
      lastUpdate: 3000000
    });
  });

  test('store/user.js getUserBookmarksForItem excludes cs_subscription and cs_rss_v1: bookmarks', () => {
    const userStoreSrc = fs.readFileSync(path.resolve('store/user.js'), 'utf8');
    const match = userStoreSrc.match(/getUserBookmarksForItem:\s*(\(state\)\s*=>\s*\(libraryItemId\)\s*=>\s*\{[\s\S]*?\n\s*\}),/);
    assert.ok(match, 'Expected getUserBookmarksForItem getter in store/user.js');
    const getUserBookmarksForItem = new Function(`return (${match[1]});`)();

    const state = {
      user: {
        bookmarks: [
          { libraryItemId: 'pod-1', time: 0, title: 'cs_subscription' },
          { libraryItemId: 'pod-1', time: 1, title: 'cs_rss_v1:{"rss_ep1":{"t":10,"d":100,"f":0,"u":100}}' },
          { libraryItemId: 'pod-1', time: 120, title: 'Great quote' },
          { libraryItemId: 'pod-2', time: 50, title: 'Other item bookmark' }
        ]
      }
    };

    const visible = getUserBookmarksForItem(state)('pod-1');
    assert.deepStrictEqual(visible, [{ libraryItemId: 'pod-1', time: 120, title: 'Great quote' }]);
  });
});
