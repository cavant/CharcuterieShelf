import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  getQueueEntryKey,
  enqueueQueueEntry,
  removeQueueEntry,
  reorderQueueEntries,
  shiftQueueEntry
} from '../../utils/playbackQueue.js';

describe('Persistent Up Next Playback Queue Engine', () => {
  const itemA = { id: 'pod-1', media: { metadata: { title: 'Podcast One' } } };
  const ep1 = { id: 'ep-1', title: 'Episode 1', duration: 1200 };
  const ep2 = { id: 'ep-2', title: 'Episode 2', duration: 1800 };
  const ep3 = { id: 'rss_abc', title: 'RSS Episode 3', isRssOnly: true, enclosure: { url: 'https://cdn.example.com/3.mp3' } };

  test('getQueueEntryKey produces deterministic unique keys for episodes and audiobooks', () => {
    assert.strictEqual(getQueueEntryKey({ item: itemA, episode: ep1 }), 'pod-1::ep-1');
    assert.strictEqual(getQueueEntryKey({ item: itemA, episode: null }), 'pod-1::__book__');
  });

  test('enqueueQueueEntry supports play-last, play-next, and deduplicating moves', () => {
    let q = [];
    q = enqueueQueueEntry(q, { item: itemA, episode: ep1 }, 'last');
    q = enqueueQueueEntry(q, { item: itemA, episode: ep2 }, 'last');
    q = enqueueQueueEntry(q, { item: itemA, episode: ep3 }, 'next');
    assert.deepStrictEqual(q.map((e) => e.episode.id), ['rss_abc', 'ep-1', 'ep-2']);

    // Re-adding ep2 as "next" moves it to index 0 without duplicating
    q = enqueueQueueEntry(q, { item: itemA, episode: ep2 }, 'next');
    assert.deepStrictEqual(q.map((e) => e.episode.id), ['ep-2', 'rss_abc', 'ep-1']);
    assert.strictEqual(q.length, 3);
  });

  test('removeQueueEntry, reorderQueueEntries, and shiftQueueEntry mutate immutably and safely', () => {
    let q = [
      { item: itemA, episode: ep1 },
      { item: itemA, episode: ep2 },
      { item: itemA, episode: ep3 }
    ];
    q = reorderQueueEntries(q, 2, 0);
    assert.deepStrictEqual(q.map((e) => e.episode.id), ['rss_abc', 'ep-1', 'ep-2']);

    const { next, queue: afterShift } = shiftQueueEntry(q);
    assert.strictEqual(next.episode.id, 'rss_abc');
    assert.deepStrictEqual(afterShift.map((e) => e.episode.id), ['ep-1', 'ep-2']);

    const afterRemove = removeQueueEntry(afterShift, 0);
    assert.deepStrictEqual(afterRemove.map((e) => e.episode.id), ['ep-2']);
  });

  test('PlaybackQueueModal, localStore persistence, and AudioPlayerContainer auto-advance contracts exist', () => {
    const modalPath = path.resolve('components/modals/PlaybackQueueModal.vue');
    assert.ok(fs.existsSync(modalPath), 'PlaybackQueueModal.vue must exist');
    const modal = fs.readFileSync(modalPath, 'utf8');
    assert.ok(modal.includes('vuedraggable') || modal.includes('draggable'), 'PlaybackQueueModal must support drag reorder');

    const localStore = fs.readFileSync(path.resolve('plugins/localStore.js'), 'utf8');
    assert.ok(localStore.includes('getPlaybackQueue'), 'localStore must expose getPlaybackQueue');
    assert.ok(localStore.includes('setPlaybackQueue'), 'localStore must expose setPlaybackQueue');

    const container = fs.readFileSync(path.resolve('components/app/AudioPlayerContainer.vue'), 'utf8');
    assert.ok(container.includes('playNextFromQueue'), 'AudioPlayerContainer must wire playNextFromQueue auto-advance');
    assert.ok(modal.includes('payload.streamUrl = entry.episode.enclosure.url'), 'PlaybackQueueModal must pass streamUrl for RSS-only episodes');
    assert.ok(container.includes('payload.streamUrl = nextEntry.episode.enclosure.url'), 'AudioPlayerContainer.playNextFromQueue must pass streamUrl for RSS-only episodes');

    const audioPlugin = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAudioPlayer.kt'), 'utf8');
    assert.ok(audioPlugin.includes('PlayerState.ENDED'), 'AbsAudioPlayer.onMetadata must forward PlayerState.ENDED even when backgrounded');
  });
});
