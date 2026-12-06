import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  detectAdSegmentsFromChapters,
  detectAdSegmentsFromDescription,
  mergeAdSegments,
  remapChaptersAfterCuts,
  remapTimeAfterCuts,
  detectAdSegmentsViaEndpoint
} from '../../utils/podcastAdDetector.js';

describe('Podcast Episode Ad Removal (Detection, Remapping & Native Lossless Slicer)', () => {
  test('detectAdSegmentsFromChapters identifies sponsor/ad/midroll chapters while avoiding normal editorial titles', () => {
    const chapters = [
      { id: 0, start: 0, end: 300, title: 'Intro & News' },
      { id: 1, start: 300, end: 420, title: 'Sponsor: BetterHelp' },
      { id: 2, start: 420, end: 1800, title: 'History of Advertising in the 1950s' },
      { id: 3, start: 1800, end: 1890, title: 'Midroll Ad Break' },
      { id: 4, start: 1890, end: 2400, title: 'Closing Thoughts' }
    ];

    const segs = detectAdSegmentsFromChapters(chapters);
    assert.strictEqual(segs.length, 2);
    assert.strictEqual(segs[0].start, 300);
    assert.strictEqual(segs[0].end, 420);
    assert.strictEqual(segs[1].start, 1800);
    assert.strictEqual(segs[1].end, 1890);
  });

  test('detectAdSegmentsFromDescription parses timestamped sponsor/ad ranges from show notes', () => {
    const desc = [
      '00:00 Welcome to the show',
      '12:30 - 14:05 Sponsor: Squarespace',
      '(00:25:00-00:26:15) Ad Break',
      '30:00 Main interview continues'
    ].join('\n');

    const segs = detectAdSegmentsFromDescription(desc, 3600);
    assert.strictEqual(segs.length, 2);
    assert.strictEqual(segs[0].start, 750);
    assert.strictEqual(segs[0].end, 845);
    assert.strictEqual(segs[1].start, 1500);
    assert.strictEqual(segs[1].end, 1575);
  });

  test('mergeAdSegments clamps, sorts, merges overlapping/adjacent ranges, and enforces 60% safety cap', () => {
    const merged = mergeAdSegments(
      [
        { start: 200, end: 260, label: 'Ad 2' },
        { start: 60, end: 120, label: 'Ad 1a' },
        { start: 121, end: 150, label: 'Ad 1b' },
        { start: 50, end: 40, label: 'Invalid' }
      ],
      1800
    );
    assert.strictEqual(merged.length, 2);
    assert.strictEqual(merged[0].start, 60);
    assert.strictEqual(merged[0].end, 150);
    assert.strictEqual(merged[1].start, 200);
    assert.strictEqual(merged[1].end, 260);

    // Safety cap: rejects cuts exceeding 60% of episode duration
    assert.throws(
      () => mergeAdSegments([{ start: 0, end: 900, label: 'Too long' }], 1000),
      /60%/
    );
  });

  test('remapTimeAfterCuts and remapChaptersAfterCuts accurately shift timestamps after physical cuts', () => {
    const cuts = [
      { start: 100, end: 160 }, // -60s
      { start: 500, end: 530 }  // -30s
    ];
    assert.strictEqual(remapTimeAfterCuts(50, cuts), 50);
    assert.strictEqual(remapTimeAfterCuts(130, cuts), 100);
    assert.strictEqual(remapTimeAfterCuts(300, cuts), 240);
    assert.strictEqual(remapTimeAfterCuts(600, cuts), 510);

    const chapters = [
      { id: 0, start: 0, end: 100, title: 'Part 1' },
      { id: 1, start: 100, end: 160, title: 'Sponsor' },
      { id: 2, start: 160, end: 600, title: 'Part 2' }
    ];
    const remapped = remapChaptersAfterCuts(chapters, cuts);
    assert.strictEqual(remapped.length, 2);
    assert.deepStrictEqual({ start: remapped[0].start, end: remapped[0].end }, { start: 0, end: 100 });
    assert.deepStrictEqual({ start: remapped[1].start, end: remapped[1].end }, { start: 100, end: 510 });
  });

  test('detectAdSegmentsViaEndpoint rejects non-HTTP(S) URLs cleanly', async () => {
    await assert.rejects(
      () => detectAdSegmentsViaEndpoint({ endpointUrl: 'file:///etc/passwd' }, { title: 'Ep 1' }),
      /HTTP\(S\)/i
    );
  });

  test('Native AudioAdSlicer.kt, AbsAdRemover.kt, MainActivity, and AdRemoverModal contracts exist', () => {
    const slicerPath = path.resolve('android/app/src/main/java/com/audiobookshelf/app/media/AudioAdSlicer.kt');
    const pluginPath = path.resolve('android/app/src/main/java/com/audiobookshelf/app/plugins/AbsAdRemover.kt');
    const jsBridgePath = path.resolve('plugins/capacitor/AbsAdRemover.js');
    const modalPath = path.resolve('components/modals/AdRemoverModal.vue');
    const mainActivity = fs.readFileSync(path.resolve('android/app/src/main/java/com/audiobookshelf/app/MainActivity.kt'), 'utf8');

    assert.ok(fs.existsSync(slicerPath), 'AudioAdSlicer.kt must exist');
    assert.ok(fs.existsSync(pluginPath), 'AbsAdRemover.kt must exist');
    assert.ok(fs.existsSync(jsBridgePath), 'AbsAdRemover.js must exist');
    assert.ok(fs.existsSync(modalPath), 'AdRemoverModal.vue must exist');

    const slicerKt = fs.readFileSync(slicerPath, 'utf8');
    const pluginKt = fs.readFileSync(pluginPath, 'utf8');

    assert.ok(slicerKt.includes('MediaExtractor') && slicerKt.includes('MediaMuxer'), 'AudioAdSlicer must support lossless M4A/MP4/AAC via MediaExtractor+MediaMuxer');
    assert.ok(slicerKt.includes('Xing') && slicerKt.includes('Info'), 'AudioAdSlicer MP3 slicer must strip stale Xing/Info VBR header frames');
    assert.ok(!slicerKt.includes('readBytes()'), 'AudioAdSlicer must stream MP3 frames without loading full file via readBytes()');
    assert.ok(slicerKt.includes('RandomAccessFile'), 'AudioAdSlicer must stream MP3 frames via RandomAccessFile');
    assert.ok(pluginKt.includes('fun stripAdSegments'), 'AbsAdRemover.kt must expose stripAdSegments');
    assert.ok(pluginKt.includes('handleOnDestroy'), 'AbsAdRemover.kt must cancel coroutine scope in handleOnDestroy');
    assert.ok(pluginKt.includes('localEpisodeId == episode.id'), 'AbsAdRemover must check activeSession.localEpisodeId for local playback guard');
    assert.ok(pluginKt.includes('renameTo('), 'AbsAdRemover must use atomic sibling backup+rename for direct files');
    assert.ok(mainActivity.includes('registerPlugin(AbsAdRemover::class.java)'), 'MainActivity must register AbsAdRemover');

    const audioPlayer = fs.readFileSync(path.resolve('components/app/AudioPlayer.vue'), 'utf8');
    assert.ok(audioPlayer.includes('localEpisodeId'), 'AudioPlayer ad-segment lookup must include localEpisodeId');
    assert.ok(audioPlayer.includes('getAdRemovalSettings'), 'AudioPlayer must respect adRemovalSettings.autoSkipAds toggle');
  });
});
