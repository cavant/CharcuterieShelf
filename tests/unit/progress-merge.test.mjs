import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import { pickLatestProgress } from '../../utils/progressMerge.js';
import { getters as globalsGetters } from '../../store/globals.js';

describe('Frontend Progress Timestamp Merge (utils/progressMerge.js)', () => {
  test('ignores null, undefined, and invalid candidates and returns null if none valid', () => {
    assert.strictEqual(pickLatestProgress(), null);
    assert.strictEqual(pickLatestProgress(null, undefined, false, 42, 'str', ['arr']), null);

    const valid = { currentTime: 120, lastUpdate: 500 };
    assert.strictEqual(pickLatestProgress(null, valid, undefined, 'bad'), valid);
  });

  test('coerces lastUpdate numerically and treats missing/NaN lastUpdate as 0', () => {
    const noTs = { currentTime: 50 };
    const nanTs = { currentTime: 60, lastUpdate: 'not-a-number' };
    const stringTs = { currentTime: 90, lastUpdate: '1500' };

    assert.strictEqual(pickLatestProgress(noTs, stringTs), stringTs);
    assert.strictEqual(pickLatestProgress(nanTs, stringTs), stringTs);

    // Tie-breaking at 0 prefers earlier argument
    assert.strictEqual(pickLatestProgress(noTs, nanTs), noTs);
  });

  test('tie-breaking prefers earlier argument when lastUpdate timestamps are equal', () => {
    const first = { source: 'local', currentTime: 300, lastUpdate: 2000 };
    const second = { source: 'server', currentTime: 300, lastUpdate: 2000 };

    assert.strictEqual(pickLatestProgress(first, second), first);
    assert.strictEqual(pickLatestProgress(second, first), second);
  });

  test('newer offline local progress beats stale server progress', () => {
    const localProg = { currentTime: 600, duration: 1800, isFinished: false, lastUpdate: 2000 };
    const serverProg = { currentTime: 100, duration: 1800, isFinished: false, lastUpdate: 1000 };

    assert.strictEqual(pickLatestProgress(localProg, serverProg), localProg);
    assert.strictEqual(pickLatestProgress(serverProg, localProg), localProg);
  });

  test('newer server progress beats older local progress (including finished state)', () => {
    const localProg = { currentTime: 600, duration: 1800, isFinished: false, lastUpdate: 2000 };
    const serverProg = { currentTime: 0, duration: 1800, isFinished: true, lastUpdate: 3000 };

    assert.strictEqual(pickLatestProgress(localProg, serverProg), serverProg);
    assert.strictEqual(pickLatestProgress(serverProg, localProg), serverProg);
  });

  test('resolves RSS-only episode progress when server progress is absent', () => {
    const rssEpisode = { id: null, _rssId: 'rss_abc' };
    const localDownloadedProg = null;
    const localStreamProg = {
      id: 'local_stream_pod1-rss_abc',
      libraryItemId: 'pod1',
      episodeId: rssEpisode._rssId,
      currentTime: 420,
      duration: 1200,
      isFinished: false,
      lastUpdate: 2500
    };
    const serverProg = rssEpisode.id ? { currentTime: 10, lastUpdate: 9999 } : null;

    const resolved = pickLatestProgress(localDownloadedProg, localStreamProg, serverProg);
    assert.strictEqual(resolved, localStreamProg);
  });

  test('globals.getLocalMediaProgressByServerItemId picks latest among stale downloaded and newer local_stream_ entries', () => {
    const staleDownloaded = {
      id: 'local_lib1-local_ep1',
      localLibraryItemId: 'local_lib1',
      localEpisodeId: 'local_ep1',
      libraryItemId: 'pod1',
      episodeId: 'ep1',
      currentTime: 120,
      lastUpdate: 1000
    };
    const newerStream = {
      id: 'local_stream_pod1-ep1',
      localLibraryItemId: '',
      libraryItemId: 'pod1',
      episodeId: 'ep1',
      currentTime: 950,
      lastUpdate: 5000
    };
    const unrelated = {
      id: 'local_stream_pod1-ep2',
      libraryItemId: 'pod1',
      episodeId: 'ep2',
      currentTime: 50,
      lastUpdate: 9999
    };

    const state = {
      localMediaProgress: [staleDownloaded, unrelated, newerStream]
    };

    const selected = globalsGetters.getLocalMediaProgressByServerItemId(state)('pod1', 'ep1');
    assert.strictEqual(selected, newerStream);

    // Reverse: newer downloaded beats stale stream
    const newerDownloaded = { ...staleDownloaded, currentTime: 1200, lastUpdate: 8000 };
    const state2 = {
      localMediaProgress: [newerStream, newerDownloaded]
    };
    assert.strictEqual(globalsGetters.getLocalMediaProgressByServerItemId(state2)('pod1', 'ep1'), newerDownloaded);
  });
});
