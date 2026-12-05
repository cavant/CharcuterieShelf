import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';

const androidRoot = path.resolve('android/app/src/main/java/com/audiobookshelf/app');

function readKotlin(relPath) {
  return fs.readFileSync(path.join(androidRoot, relPath), 'utf8');
}

function extractFunctionBody(source, signatureRegex) {
  const match = signatureRegex.exec(source);
  assert.ok(match, `Expected to find function matching ${signatureRegex}`);
  const startIdx = source.indexOf('{', match.index);
  assert.ok(startIdx !== -1, 'Expected opening brace for function');
  let depth = 0;
  for (let i = startIdx; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(match.index, i + 1);
      }
    }
  }
  throw new Error(`Unclosed function body for ${signatureRegex}`);
}

describe('Native Android Podcast Progress Sync Pipeline Contracts', () => {
  test('DbManager.cleanLocalMediaProgress preserves local_stream_ entries and migrates legacy direct-stream entries', () => {
    const src = readKotlin('managers/DbManager.kt');
    const fnBody = extractFunctionBody(src, /fun\s+cleanLocalMediaProgress\s*\(/);

    assert.ok(
      fnBody.includes('startsWith("local_stream_")'),
      'cleanLocalMediaProgress must explicitly handle local_stream_ entries'
    );
    assert.ok(
      fnBody.includes('localLibraryItemId.isEmpty()') && fnBody.includes('libraryItemId.isNullOrEmpty()'),
      'cleanLocalMediaProgress must detect legacy direct-stream entries (empty localLibraryItemId, non-empty libraryItemId)'
    );
    assert.ok(
      fnBody.includes('local_stream_') && fnBody.includes('saveLocalMediaProgress') && fnBody.includes('.delete('),
      'cleanLocalMediaProgress must migrate legacy direct-stream entries to local_stream_ key and delete old key'
    );
    assert.ok(
      fnBody.includes('getPlaybackSessions') &&
        fnBody.includes('startsWith("rss_")') &&
        fnBody.includes('removePlaybackSession'),
      'cleanLocalMediaProgress must prune orphaned RSS-only playbackSession entries'
    );
  });

  test('PlaybackSession defines isRssOnlyEpisode, local_stream_ prefix for non-local progress, and zero-duration guard', () => {
    const src = readKotlin('data/PlaybackSession.kt');

    assert.match(
      src,
      /@get:JsonIgnore\s+val\s+isRssOnlyEpisode[\s\S]*?episodeId\?\.startsWith\("rss_"\)\s*==\s*true/,
      'PlaybackSession must define @get:JsonIgnore val isRssOnlyEpisode checking episodeId?.startsWith("rss_") == true'
    );

    const progressIdMatch = src.match(/val\s+localMediaProgressId[\s\S]*?(?=@get:JsonIgnore\s+val\s+progress)/);
    assert.ok(progressIdMatch, 'PlaybackSession must define localMediaProgressId');
    assert.ok(
      progressIdMatch[0].includes('"local_stream_${libraryItemId ?: ""}"') &&
        progressIdMatch[0].includes('"local_stream_${libraryItemId ?: ""}-$episodeId"'),
      'PlaybackSession.localMediaProgressId must use local_stream_ prefix for non-local sessions'
    );

    const progressGetterMatch = src.match(/val\s+progress[\s\S]*?(?=@get:JsonIgnore\s+val\s+mediaItemId)/);
    assert.ok(progressGetterMatch, 'PlaybackSession must define progress getter');
    assert.ok(
      progressGetterMatch[0].includes('getTotalDuration()') &&
        progressGetterMatch[0].includes('!total.isFinite()') &&
        progressGetterMatch[0].includes('<= 0.0') &&
        progressGetterMatch[0].includes('!currentTime.isFinite()') &&
        progressGetterMatch[0].includes('coerceIn(0.0, 1.0)'),
      'PlaybackSession.progress must guard against !total.isFinite(), getTotalDuration() <= 0.0, and !currentTime.isFinite(), and clamp to [0.0, 1.0]'
    );
  });

  test('AbsAudioPlayer uses UUID sessionId, local_stream_ progress lookup with fallback, and emits onAppResumed', () => {
    const src = readKotlin('plugins/AbsAudioPlayer.kt');

    assert.ok(src.includes('import java.util.UUID'), 'AbsAudioPlayer must import java.util.UUID');

    const prepareBody = extractFunctionBody(src, /fun\s+prepareLibraryItem\s*\(/);
    assert.ok(
      prepareBody.includes('UUID.randomUUID().toString()'),
      'prepareLibraryItem direct-stream path must generate a per-session UUID sessionId'
    );
    assert.ok(
      prepareBody.includes('getLocalMediaProgress("local_stream_$progressId")') &&
        prepareBody.includes('getLocalMediaProgress(progressId)'),
      'prepareLibraryItem must look up "local_stream_$progressId" first with legacy fallback to progressId'
    );
    assert.match(
      prepareBody,
      /mediaProgressSyncer\.stop\s*\{\s*Handler\(Looper\.getMainLooper\(\)\)\.post\s*\{[\s\S]*?preparePlayer\(session,\s*playWhenReady,\s*playbackRate\)/,
      'prepareLibraryItem direct-stream stop callback must post preparePlayer to Looper.getMainLooper()'
    );

    const resumeBody = extractFunctionBody(src, /override\s+fun\s+handleOnResume\s*\(/);
    assert.ok(
      resumeBody.includes('emit("onAppResumed", true)'),
      'handleOnResume must emit onAppResumed even when currentPlaybackSession is null'
    );
    const emitIdx = resumeBody.indexOf('emit("onAppResumed", true)');
    const sessionCheckIdx = resumeBody.indexOf('playerNotificationService.currentPlaybackSession != null');
    assert.ok(
      sessionCheckIdx !== -1 && emitIdx < sessionCheckIdx,
      'emit("onAppResumed", true) must execute outside/before the currentPlaybackSession != null guard'
    );
  });

  test('PlayerNotificationService guards duration > 0, sets CharcuterieShelf UA, propagates Exo duration, and finishes sync before delete', () => {
    const src = readKotlin('player/PlayerNotificationService.kt');

    const prepareBody = extractFunctionBody(src, /fun\s+preparePlayer\s*\(/);
    assert.ok(
      prepareBody.includes('playbackSession.duration > 0.0 && playbackSession.duration - playbackSession.currentTime < 5'),
      'preparePlayer must guard playbackSession.duration > 0.0 before resetting currentTime to 0.0'
    );
    assert.ok(
      prepareBody.includes('setUserAgent("CharcuterieShelf/${BuildConfig.VERSION_NAME}")'),
      'preparePlayer must set CharcuterieShelf/${BuildConfig.VERSION_NAME} User-Agent'
    );

    const metadataBody = extractFunctionBody(src, /fun\s+sendClientMetadata\s*\(/);
    assert.ok(
      metadataBody.includes('mediaProgressSyncer.currentPlaybackSession') &&
        metadataBody.includes('mediaProgressSyncer.currentLocalMediaProgress') &&
        metadataBody.includes('exoDurationSec'),
      'sendClientMetadata must propagate resolved ExoPlayer duration into mediaProgressSyncer.currentPlaybackSession and currentLocalMediaProgress'
    );

    const endedBody = extractFunctionBody(src, /fun\s+handlePlaybackEnded\s*\(/);
    assert.ok(
      endedBody.includes('val endedSession = currentPlaybackSession'),
      'handlePlaybackEnded must capture endedSession before finished() resets syncer state'
    );
    const finishedIdx = endedBody.indexOf('mediaProgressSyncer.finished');
    const deleteIdx = endedBody.indexOf('deletePlayedPodcastDownload');
    assert.ok(
      finishedIdx !== -1 && deleteIdx !== -1 && finishedIdx < deleteIdx,
      'handlePlaybackEnded must run mediaProgressSyncer.finished BEFORE deletePlayedPodcastDownload'
    );
    assert.ok(
      !endedBody.slice(finishedIdx).includes('currentPlaybackSession?.isPodcastEpisode'),
      'handlePlaybackEnded callback must check endedSession instead of currentPlaybackSession'
    );
  });

  test('MediaProgressSyncer supports force/forceFinished, isFinite check, session capture in finished(), and skips server calls for RSS-only episodes', () => {
    const src = readKotlin('media/MediaProgressSyncer.kt');

    assert.match(
      src,
      /fun\s+sync\s*\(\s*shouldSyncServer:\s*Boolean,\s*currentTime:\s*Double,\s*force:\s*Boolean\s*=\s*false,\s*forceFinished:\s*Boolean\s*=\s*false,\s*cb:\s*\(SyncResult\?\)\s*->\s*Unit\s*\)/,
      'MediaProgressSyncer.sync must accept force: Boolean = false and forceFinished: Boolean = false'
    );

    const syncBody = extractFunctionBody(src, /fun\s+sync\s*\(/);
    assert.ok(
      syncBody.includes('!force && diffSinceLastSync < 1000L'),
      'sync must bypass the 1000ms debounce when force == true'
    );
    assert.ok(
      syncBody.includes('maxOf(0L, diffSinceLastSync / 1000L)'),
      'sync must clamp listeningTimeToAdd with maxOf(0L, ...)'
    );
    assert.ok(
      syncBody.includes('progress?.isFinite() != true'),
      'sync must validate progress with isFinite() != true instead of isNaN()'
    );
    assert.ok(
      syncBody.includes('isRssOnlyEpisode') &&
        (syncBody.includes('saveLocalProgress(session, forceFinished)') ||
          syncBody.includes('saveLocalProgress(it, forceFinished)')),
      'sync must handle isRssOnlyEpisode locally via saveLocalProgress(..., forceFinished)'
    );
    const rssBranchStart = syncBody.indexOf('isRssOnlyEpisode');
    const savePlaybackSessionIdx = syncBody.indexOf('savePlaybackSession(');
    assert.ok(
      rssBranchStart !== -1 && savePlaybackSessionIdx !== -1 && rssBranchStart < savePlaybackSessionIdx,
      'isRssOnlyEpisode early return must happen before savePlaybackSession so RSS-only sessions are never queued or sent to server'
    );

    const stopBody = extractFunctionBody(src, /fun\s+stop\s*\(/);
    assert.ok(stopBody.includes('force = true'), 'stop() must pass force = true to sync()');

    const pauseBody = extractFunctionBody(src, /fun\s+pause\s*\(/);
    assert.ok(pauseBody.includes('force = true'), 'pause() must pass force = true to sync()');

    const finishedBody = extractFunctionBody(src, /fun\s+finished\s*\(/);
    assert.ok(
      finishedBody.includes('listeningTimerRunning || currentPlaybackSession != null') ||
        finishedBody.includes('!listeningTimerRunning && currentPlaybackSession == null'),
      'finished() must proceed when listeningTimerRunning || currentPlaybackSession != null'
    );
    assert.ok(
      finishedBody.includes('val session = currentPlaybackSession'),
      'finished() must capture currentPlaybackSession before reset()'
    );
    assert.ok(
      finishedBody.includes('force = true') && finishedBody.includes('forceFinished = true'),
      'finished() must pass force = true and forceFinished = true to sync()'
    );
    const eventIdx = finishedBody.indexOf('MediaEventManager.finishedEvent');
    const resetIdx = finishedBody.indexOf('reset()');
    assert.ok(
      eventIdx !== -1 && resetIdx !== -1 && eventIdx < resetIdx,
      'finished() must fire MediaEventManager.finishedEvent with captured session before reset()'
    );

    const saveLocalBody = extractFunctionBody(src, /fun\s+saveLocalProgress\s*\(/);
    assert.ok(
      saveLocalBody.includes('forceFinished: Boolean = false') &&
        saveLocalBody.includes('updateFromPlaybackSession(playbackSession, forceFinished)') &&
        saveLocalBody.includes('!it.progress.isFinite()'),
      'saveLocalProgress must forward forceFinished to updateFromPlaybackSession and guard !it.progress.isFinite()'
    );

    const postCallbackBody = extractFunctionBody(src, /fun\s+postCallback\s*\(/);
    assert.ok(
      postCallbackBody.includes('Looper.getMainLooper()') && postCallbackBody.includes('Handler(Looper.getMainLooper()).post'),
      'MediaProgressSyncer.postCallback must marshal callbacks onto Looper.getMainLooper()'
    );
    assert.ok(
      src.includes('private var sessionGeneration: Long = 0L'),
      'MediaProgressSyncer must track sessionGeneration'
    );
    const startBody = extractFunctionBody(src, /fun\s+start\s*\(/);
    const resetBody = extractFunctionBody(src, /fun\s+reset\s*\(/);
    assert.ok(startBody.includes('sessionGeneration++'), 'start() must increment sessionGeneration');
    assert.ok(resetBody.includes('sessionGeneration++'), 'reset() must increment sessionGeneration');
    assert.ok(
      syncBody.includes('val gen = sessionGeneration') &&
        syncBody.includes('removePlaybackSession(capturedSessionId)') &&
        syncBody.includes('sessionGeneration == gen') &&
        syncBody.includes('postCallback'),
      'sync() must capture sessionGeneration & capturedSessionId and marshal callbacks via postCallback'
    );
    assert.ok(
      pauseBody.includes('val gen = sessionGeneration') &&
        pauseBody.includes('sessionGeneration == gen') &&
        pauseBody.includes('postCallback'),
      'pause() must guard lastSyncTime reset with sessionGeneration == gen and use postCallback'
    );
    assert.ok(
      finishedBody.includes('val gen = sessionGeneration') &&
        finishedBody.includes('sessionGeneration == gen') &&
        finishedBody.includes('postCallback'),
      'finished() must guard reset() with sessionGeneration == gen and use postCallback'
    );
  });

  test('PlayerListener skips mediaProgressSyncer.pause() when playbackState == Player.STATE_ENDED', () => {
    const src = readKotlin('player/PlayerListener.kt');
    const fnBody = extractFunctionBody(src, /override\s+fun\s+onIsPlayingChanged\s*\(/);
    assert.ok(
      fnBody.includes('player.playbackState != Player.STATE_ENDED') &&
        fnBody.includes('mediaProgressSyncer.pause'),
      'onIsPlayingChanged must skip mediaProgressSyncer.pause when player.playbackState == Player.STATE_ENDED'
    );
  });

  test('LocalMediaProgress.updateFromPlaybackSession refreshes duration > 0 and supports forceFinished', () => {
    const src = readKotlin('data/LocalMediaProgress.kt');
    const fnBody = extractFunctionBody(src, /fun\s+updateFromPlaybackSession\s*\(/);

    assert.match(
      fnBody,
      /fun\s+updateFromPlaybackSession\s*\(\s*playbackSession:\s*PlaybackSession,\s*forceFinished:\s*Boolean\s*=\s*false\s*\)/,
      'updateFromPlaybackSession must accept forceFinished: Boolean = false'
    );
    assert.ok(
      fnBody.includes('playbackSession.getTotalDuration()') && fnBody.includes('if (sessionDuration > 0.0)'),
      'updateFromPlaybackSession must refresh duration when sessionDuration > 0.0'
    );
    assert.ok(
      fnBody.includes('isFinished = forceFinished || playbackSession.progress >= 0.99') &&
        fnBody.includes('if (isFinished) progress = 1.0'),
      'updateFromPlaybackSession must set isFinished = forceFinished || playbackSession.progress >= 0.99 and progress = 1.0 when finished'
    );
  });
});
