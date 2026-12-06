package com.audiobookshelf.app.media

import android.os.Handler
import android.os.Looper
import android.util.Log
import com.audiobookshelf.app.data.LocalMediaProgress
import com.audiobookshelf.app.data.MediaProgress
import com.audiobookshelf.app.data.PlaybackSession
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.player.PlayerNotificationService
import com.audiobookshelf.app.plugins.AbsLogger
import com.audiobookshelf.app.server.ApiHandler
import java.util.*
import kotlin.concurrent.schedule

data class MediaProgressSyncData(
        var timeListened: Long, // seconds
        var duration: Double, // seconds
        var currentTime: Double // seconds
)

data class SyncResult(
        var serverSyncAttempted: Boolean,
        var serverSyncSuccess: Boolean?,
        var serverSyncMessage: String?
)

class MediaProgressSyncer(
        val playerNotificationService: PlayerNotificationService,
        private val apiHandler: ApiHandler
) {
  private val tag = "MediaProgressSync"
  private val METERED_CONNECTION_SYNC_INTERVAL = 60000

  private var listeningTimerTask: TimerTask? = null
  var listeningTimerRunning: Boolean = false

  private var lastSyncTime: Long = 0
  private var failedSyncs: Int = 0
  private var sessionGeneration: Long = 0L

  private fun postCallback(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) {
      block()
    } else {
      Handler(Looper.getMainLooper()).post(block)
    }
  }

  var currentPlaybackSession: PlaybackSession? = null // copy of pb session currently syncing
  var currentLocalMediaProgress: LocalMediaProgress? = null

  private val currentDisplayTitle
    get() = currentPlaybackSession?.displayTitle ?: "Unset"
  val currentIsLocal
    get() = currentPlaybackSession?.isLocal == true || currentPlaybackSession?.isDirectStream == true
  val currentSessionId
    get() = currentPlaybackSession?.id ?: ""
  private val currentPlaybackDuration
    get() = currentPlaybackSession?.getTotalDuration() ?: 0.0

  fun start(playbackSession: PlaybackSession) {
    if (listeningTimerRunning) {
      Log.d(tag, "start: Timer already running for $currentDisplayTitle")
      if (playbackSession.id != currentSessionId) {
        Log.d(tag, "Playback session changed, reset timer")
        currentLocalMediaProgress = null
        listeningTimerTask?.cancel()
        lastSyncTime = 0L
        Log.d(tag, "start: Set last sync time 0 $lastSyncTime")
        failedSyncs = 0
      } else {
        return
      }
    } else if (playbackSession.id != currentSessionId) {
      currentLocalMediaProgress = null
    }

    sessionGeneration++
    listeningTimerRunning = true
    lastSyncTime = System.currentTimeMillis()
    currentPlaybackSession = playbackSession.clone()
    Log.d(
            tag,
            "start: init last sync time $lastSyncTime with playback session id=${currentPlaybackSession?.id}"
    )

    listeningTimerTask =
            Timer("ListeningTimer", false).schedule(15000L, 15000L) {
              Handler(Looper.getMainLooper()).post() {
                if (playerNotificationService.currentPlayer.isPlaying) {
                  // Set auto sleep timer if enabled and within start/end time
                  playerNotificationService.sleepTimerManager.checkAutoSleepTimer()

                  // Only sync with server on unmetered connection every 15s OR sync with server if
                  // last sync time is >= 60s
                  val shouldSyncServer =
                          PlayerNotificationService.isUnmeteredNetwork ||
                                  System.currentTimeMillis() - lastSyncTime >=
                                          METERED_CONNECTION_SYNC_INTERVAL

                  val currentTime = playerNotificationService.getCurrentTimeSeconds()
                  if (currentTime > 0) {
                    sync(shouldSyncServer, currentTime) { syncResult ->
                      Log.d(tag, "Sync complete")

                      currentPlaybackSession?.let { playbackSession ->
                        MediaEventManager.saveEvent(playbackSession, syncResult)
                      }
                    }
                  }
                }
              }
            }
  }

  fun play(playbackSession: PlaybackSession) {
    Log.d(tag, "play ${playbackSession.displayTitle}")
    MediaEventManager.playEvent(playbackSession)

    start(playbackSession)
  }

  fun stop(shouldSync: Boolean? = true, cb: () -> Unit) {
    if (!listeningTimerRunning) {
      reset()
      return postCallback { cb() }
    }

    listeningTimerTask?.cancel()
    listeningTimerTask = null
    listeningTimerRunning = false
    Log.d(tag, "stop: Stopping listening for $currentDisplayTitle")

    val gen = sessionGeneration
    val currentTime =
            if (shouldSync == true) playerNotificationService.getCurrentTimeSeconds() else 0.0
    if (currentTime > 0) { // Current time should always be > 0 on stop
      sync(true, currentTime, force = true) { syncResult ->
        postCallback {
          if (sessionGeneration == gen) {
            currentPlaybackSession?.let { playbackSession ->
              MediaEventManager.stopEvent(playbackSession, syncResult)
            }
            reset()
          }
          cb()
        }
      }
    } else {
      currentPlaybackSession?.let { playbackSession ->
        MediaEventManager.stopEvent(playbackSession, null)
      }

      reset()
      postCallback { cb() }
    }
  }

  fun pause(cb: () -> Unit) {
    if (!listeningTimerRunning) return postCallback { cb() }

    listeningTimerTask?.cancel()
    listeningTimerTask = null
    listeningTimerRunning = false
    Log.d(tag, "pause: Pausing progress syncer for $currentDisplayTitle")
    Log.d(tag, "pause: Last sync time $lastSyncTime")

    val gen = sessionGeneration
    val currentTime = playerNotificationService.getCurrentTimeSeconds()
    if (currentTime > 0) { // Current time should always be > 0 on pause
      sync(true, currentTime, force = true) { syncResult ->
        postCallback {
          if (sessionGeneration == gen) {
            lastSyncTime = 0L
            Log.d(tag, "pause: Set last sync time 0 $lastSyncTime")
            failedSyncs = 0

            currentPlaybackSession?.let { playbackSession ->
              MediaEventManager.pauseEvent(playbackSession, syncResult)
            }
          }
          cb()
        }
      }
    } else {
      lastSyncTime = 0L
      Log.d(tag, "pause: Set last sync time 0 $lastSyncTime (current time < 0)")
      failedSyncs = 0

      currentPlaybackSession?.let { playbackSession ->
        MediaEventManager.pauseEvent(playbackSession, null)
      }

      postCallback { cb() }
    }
  }

  fun finished(cb: () -> Unit) {
    if (!listeningTimerRunning && currentPlaybackSession == null) return postCallback { cb() }

    listeningTimerTask?.cancel()
    listeningTimerTask = null
    listeningTimerRunning = false
    Log.d(tag, "finished: Stopping listening for $currentDisplayTitle")

    val gen = sessionGeneration
    val session = currentPlaybackSession
    val currentTime = playerNotificationService.getCurrentTimeSeconds()
    val endPos = session?.getTotalDuration()?.takeIf { it > 0.0 } ?: currentTime

    sync(true, endPos, force = true, forceFinished = true) { syncResult ->
      postCallback {
        session?.let { playbackSession ->
          MediaEventManager.finishedEvent(playbackSession, syncResult)
        }
        if (sessionGeneration == gen) {
          reset()
        }
        cb()
      }
    }
  }

  fun seek() {
    currentPlaybackSession?.currentTime = playerNotificationService.getCurrentTimeSeconds()
    Log.d(tag, "seek: $currentDisplayTitle, currentTime=${currentPlaybackSession?.currentTime}")

    if (currentPlaybackSession == null) {
      Log.e(tag, "seek: Playback session not set")
      return
    }

    MediaEventManager.seekEvent(currentPlaybackSession!!, null)
  }

  // Currently unused
  fun syncFromServerProgress(mediaProgress: MediaProgress) {
    currentPlaybackSession?.let {
      it.updatedAt = mediaProgress.lastUpdate
      it.currentTime = mediaProgress.currentTime

      MediaEventManager.syncEvent(
              mediaProgress,
              "Received from server get media progress request while playback session open"
      )
      saveLocalProgress(it)
    }
  }

  fun sync(
    shouldSyncServer: Boolean,
    currentTime: Double,
    force: Boolean = false,
    forceFinished: Boolean = false,
    cb: (SyncResult?) -> Unit
  ) {
    if (lastSyncTime <= 0 && !force) {
      Log.e(tag, "Last sync time is not set $lastSyncTime")
      return postCallback { cb(null) }
    }

    val diffSinceLastSync = if (lastSyncTime > 0) System.currentTimeMillis() - lastSyncTime else 0L
    if (!force && diffSinceLastSync < 1000L) {
      return postCallback { cb(null) }
    }
    val listeningTimeToAdd = maxOf(0L, diffSinceLastSync / 1000L)

    val syncData = MediaProgressSyncData(listeningTimeToAdd, currentPlaybackDuration, currentTime)
    currentPlaybackSession?.syncData(syncData)

    if (currentPlaybackSession?.progress?.isFinite() != true) {
      Log.e(
              tag,
              "Current Playback Session invalid progress ${currentPlaybackSession?.progress} | Current Time: ${currentPlaybackSession?.currentTime} | Duration: ${currentPlaybackSession?.getTotalDuration()}"
      )
      return postCallback { cb(null) }
    }

    val session = currentPlaybackSession
    if (session?.isRssOnlyEpisode == true) {
      saveLocalProgress(session, forceFinished)
      lastSyncTime = System.currentTimeMillis()
      AbsLogger.info("MediaProgressSyncer", "sync: Saved local-only RSS progress (title: \"$currentDisplayTitle\") (currentTime: $currentTime) (session id: ${session.id})")
      return postCallback { cb(SyncResult(false, null, null)) }
    }

    val hasNetworkConnection = DeviceManager.checkConnectivity(playerNotificationService)

    // Save playback session to db (server linked sessions only)
    //   Sessions are removed once successfully synced with the server
    session?.let { DeviceManager.dbManager.savePlaybackSession(it) }

    val gen = sessionGeneration
    if (currentIsLocal) {
      // Save local progress sync
      session?.let {
        saveLocalProgress(it, forceFinished)
        lastSyncTime = System.currentTimeMillis()

        Log.d(
                tag,
                "Sync local device current serverConnectionConfigId=${DeviceManager.serverConnectionConfig?.id}"
        )
        AbsLogger.info("MediaProgressSyncer", "sync: Saved local progress (title: \"$currentDisplayTitle\") (currentTime: $currentTime) (session id: ${it.id})")

        // Local library item is linked to a server library item
        // Send sync to server also if connected to this server and local item belongs to this
        val isConnectedToSameServer = (it.serverConnectionConfigId != null && DeviceManager.serverConnectionConfig?.id == it.serverConnectionConfigId) ||
                (DeviceManager.isConnectedToServer && !DeviceManager.serverAddress.isNullOrEmpty() && (it.serverAddress.isNullOrEmpty() || it.serverAddress == DeviceManager.serverAddress))
        if (hasNetworkConnection &&
                        shouldSyncServer &&
                        !it.libraryItemId.isNullOrEmpty() &&
                        isConnectedToSameServer
        ) {
          val capturedSessionId = it.id
          val capturedTitle = it.displayTitle ?: "Unset"
          apiHandler.sendLocalProgressSync(it) { syncSuccess, errorMsg ->
            postCallback {
              if (syncSuccess) {
                DeviceManager.dbManager.removePlaybackSession(capturedSessionId) // Remove session from db
                if (sessionGeneration == gen) {
                  failedSyncs = 0
                  playerNotificationService.alertSyncSuccess()
                }
                AbsLogger.info("MediaProgressSyncer", "sync: Successfully synced local progress (title: \"$capturedTitle\") (currentTime: $currentTime) (session id: $capturedSessionId)")
              } else {
                if (sessionGeneration == gen) {
                  failedSyncs++
                  if (failedSyncs == 2) {
                    playerNotificationService.alertSyncFailing() // Show alert in client
                    failedSyncs = 0
                  }
                }
                AbsLogger.error("MediaProgressSyncer", "sync: Local progress sync failed (count: $failedSyncs) (title: \"$capturedTitle\") (currentTime: $currentTime) (session id: $capturedSessionId) (${DeviceManager.serverConnectionConfigName})")
              }

              cb(SyncResult(true, syncSuccess, errorMsg))
            }
          }
        } else {
          AbsLogger.info("MediaProgressSyncer", "sync: Not sending local progress to server (title: \"$currentDisplayTitle\") (currentTime: $currentTime) (session id: ${it.id}) (hasNetworkConnection: $hasNetworkConnection) (isConnectedToSameServer: $isConnectedToSameServer)")
          postCallback { cb(SyncResult(false, null, null)) }
        }
      }
    } else if (hasNetworkConnection && shouldSyncServer) {
      val capturedSessionId = currentSessionId
      val capturedTitle = currentDisplayTitle
      val capturedSession = currentPlaybackSession
      AbsLogger.info("MediaProgressSyncer", "sync: Sending progress sync to server (title: \"$capturedTitle\") (currentTime: $currentTime) (session id: $capturedSessionId) (${DeviceManager.serverConnectionConfigName})")

      apiHandler.sendProgressSync(capturedSessionId, syncData) { syncSuccess, errorMsg ->
        postCallback {
          if (syncSuccess) {
            AbsLogger.info("MediaProgressSyncer", "sync: Successfully synced progress (title: \"$capturedTitle\") (currentTime: $currentTime) (session id: $capturedSessionId) (${DeviceManager.serverConnectionConfigName})")

            DeviceManager.dbManager.removePlaybackSession(capturedSessionId) // Remove session from db
            if (sessionGeneration == gen) {
              failedSyncs = 0
              playerNotificationService.alertSyncSuccess()
              lastSyncTime = System.currentTimeMillis()
            }
          } else {
            if (errorMsg != null && errorMsg.contains("404") && capturedSession != null) {
              // Upstream #2131 recovery: server closed the active session; fall back to local-session sync so progress is never dropped
              AbsLogger.info("MediaProgressSyncer", "sync: Session $capturedSessionId returned 404; falling back to sendLocalProgressSync")
              apiHandler.sendLocalProgressSync(capturedSession) { fallbackOk, fallbackErr ->
                postCallback {
                  if (fallbackOk) {
                    DeviceManager.dbManager.removePlaybackSession(capturedSessionId)
                    if (sessionGeneration == gen) {
                      failedSyncs = 0
                      playerNotificationService.alertSyncSuccess()
                      lastSyncTime = System.currentTimeMillis()
                    }
                  } else if (sessionGeneration == gen) {
                    failedSyncs++
                    if (failedSyncs == 2) {
                      playerNotificationService.alertSyncFailing()
                      failedSyncs = 0
                    }
                  }
                  cb(SyncResult(true, fallbackOk, fallbackErr ?: errorMsg))
                }
              }
              return@postCallback
            }
            if (sessionGeneration == gen) {
              failedSyncs++
              if (failedSyncs == 2) {
                playerNotificationService.alertSyncFailing() // Show alert in client
                failedSyncs = 0
              }
            }
            AbsLogger.error("MediaProgressSyncer", "sync: Progress sync failed (count: $failedSyncs) (title: \"$capturedTitle\") (currentTime: $currentTime) (session id: $capturedSessionId) (${DeviceManager.serverConnectionConfigName})")
          }
          cb(SyncResult(true, syncSuccess, errorMsg))
        }
      }
    } else {
      AbsLogger.info("MediaProgressSyncer", "sync: Not sending progress to server (title: \"$currentDisplayTitle\") (currentTime: $currentTime) (session id: $currentSessionId) (${DeviceManager.serverConnectionConfigName}) (hasNetworkConnection: $hasNetworkConnection)")
      postCallback { cb(SyncResult(false, null, null)) }
    }
  }

  private fun saveLocalProgress(playbackSession: PlaybackSession, forceFinished: Boolean = false) {
    if (currentLocalMediaProgress == null) {
      val mediaProgress =
              DeviceManager.dbManager.getLocalMediaProgress(playbackSession.localMediaProgressId)
      currentLocalMediaProgress = mediaProgress ?: playbackSession.getNewLocalMediaProgress()
    }
    currentLocalMediaProgress?.updateFromPlaybackSession(playbackSession, forceFinished)

    currentLocalMediaProgress?.let {
      if (!it.progress.isFinite()) {
        Log.e(tag, "Invalid progress on local media progress")
      } else {
        DeviceManager.dbManager.saveLocalMediaProgress(it)
        playerNotificationService.clientEventEmitter?.onLocalMediaProgressUpdate(it)
        Log.d(
                tag,
                "Saved Local Progress Current Time: ID ${it.id} | ${it.currentTime} | Duration ${it.duration} | Progress ${it.progressPercent}%"
        )
      }
    }
  }

  fun reset() {
    sessionGeneration++
    currentPlaybackSession = null
    currentLocalMediaProgress = null
    lastSyncTime = 0L
    Log.d(tag, "reset: Set last sync time 0 $lastSyncTime")
    failedSyncs = 0
  }
}
