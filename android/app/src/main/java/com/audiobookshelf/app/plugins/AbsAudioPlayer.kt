package com.audiobookshelf.app.plugins

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.core.app.NotificationCompat
import com.audiobookshelf.app.MainActivity
import com.audiobookshelf.app.R
import com.audiobookshelf.app.data.*
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.media.MediaEventManager
import com.audiobookshelf.app.player.CastManager
import com.audiobookshelf.app.player.PlayerListener
import com.audiobookshelf.app.player.PlayerNotificationService
import com.audiobookshelf.app.player.PLAYMETHOD_DIRECTSTREAM
import com.audiobookshelf.app.server.ApiHandler
import com.fasterxml.jackson.core.json.JsonReadFeature
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.cast.CastDevice
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import org.json.JSONObject
import java.util.UUID

@CapacitorPlugin(name = "AbsAudioPlayer")
class AbsAudioPlayer : Plugin() {
  private val tag = "AbsAudioPlayer"
  private var jacksonMapper = jacksonObjectMapper().enable(JsonReadFeature.ALLOW_UNESCAPED_CONTROL_CHARS.mappedFeature())

  private lateinit var mainActivity: MainActivity
  private lateinit var apiHandler:ApiHandler
  var castManager:CastManager? = null

  lateinit var playerNotificationService: PlayerNotificationService
  private var pendingVoiceBoost: Pair<Boolean, Int>? = null
  private var pendingEqualizer: Triple<Boolean, String, IntArray>? = null
  private var pendingMonoDownmix: Boolean? = null

  private var isCastAvailable:Boolean = false

  // Track foreground state to avoid flooding WebView with events while backgrounded
  private var isInForeground: Boolean = true

  override fun load() {
    mainActivity = (activity as MainActivity)
    apiHandler = ApiHandler(mainActivity)

    try {
      initCastManager()
    } catch(e:Exception) {
      Log.e(tag, "initCastManager exception ${e.printStackTrace()}")
    }

    val foregroundServiceReady : () -> Unit = {
      try {
        if (mainActivity.isPlayerNotificationServiceInitialized()) {
          playerNotificationService = mainActivity.foregroundService
          pendingVoiceBoost?.let { (en, gain) -> playerNotificationService.setVoiceBoost(en, gain) }
          pendingEqualizer?.let { (en, preset, bands) -> playerNotificationService.setEqualizer(en, preset, bands) }
          pendingMonoDownmix?.let { en -> playerNotificationService.setMonoDownmix(en) }

          playerNotificationService.clientEventEmitter = (object : PlayerNotificationService.ClientEventEmitter {
          override fun onPlaybackSession(playbackSession: PlaybackSession) {
            notifyListeners("onPlaybackSession", JSObject(jacksonMapper.writeValueAsString(playbackSession)))
          }

          override fun onPlaybackClosed() {
            emit("onPlaybackClosed", true)
          }

          override fun onPlayingUpdate(isPlaying: Boolean) {
            emit("onPlayingUpdate", isPlaying)
          }

          override fun onMetadata(metadata: PlaybackMetadata) {
            // Skip frequent metadata updates when app is backgrounded, but ALWAYS forward terminal ENDED for Up Next auto-advance
            if (!isInForeground && metadata.playerState != PlayerState.ENDED) return
            notifyListeners("onMetadata", JSObject(jacksonMapper.writeValueAsString(metadata)))
          }

          override fun onSleepTimerEnded(currentPosition: Long) {
            emit("onSleepTimerEnded", currentPosition)
          }

          override fun onSleepTimerSet(sleepTimeRemaining: Int, isAutoSleepTimer:Boolean) {
            // Skip sleep timer updates when app is backgrounded to prevent event queue buildup
            if (!isInForeground) return
            val ret = JSObject()
            ret.put("value", sleepTimeRemaining)
            ret.put("isAuto", isAutoSleepTimer)
            notifyListeners("onSleepTimerSet", ret)
          }

          override fun onLocalMediaProgressUpdate(localMediaProgress: LocalMediaProgress) {
            // Skip progress updates when app is backgrounded to prevent event queue buildup
            if (!isInForeground) return
            notifyListeners("onLocalMediaProgressUpdate", JSObject(jacksonMapper.writeValueAsString(localMediaProgress)))
          }

          override fun onPlaybackFailed(errorMessage: String) {
            emit("onPlaybackFailed", errorMessage)
          }

          override fun onMediaPlayerChanged(mediaPlayer:String) {
            emit("onMediaPlayerChanged", mediaPlayer)
          }

          override fun onProgressSyncFailing() {
            emit("onProgressSyncFailing", "")
          }

          override fun onProgressSyncSuccess() {
            emit("onProgressSyncSuccess", "")
          }

          override fun onNetworkMeteredChanged(isUnmetered:Boolean) {
            emit("onNetworkMeteredChanged", isUnmetered)
          }

          override fun onMediaItemHistoryUpdated(mediaItemHistory:MediaItemHistory) {
            notifyListeners("onMediaItemHistoryUpdated", JSObject(jacksonMapper.writeValueAsString(mediaItemHistory)))
          }

          override fun onPlaybackSpeedChanged(playbackSpeed:Float) {
            emit("onPlaybackSpeedChanged", playbackSpeed)
          }

          override fun onLocalEpisodeDeleted(localLibraryItemId: String, localEpisodeId: String, serverEpisodeId: String) {
            val ret = JSObject()
            ret.put("localLibraryItemId", localLibraryItemId)
            ret.put("localEpisodeId", localEpisodeId)
            ret.put("serverEpisodeId", serverEpisodeId)
            notifyListeners("onLocalEpisodeDeleted", ret)
          }
        })

        MediaEventManager.clientEventEmitter = playerNotificationService.clientEventEmitter
      }
    } catch (t: Throwable) {
      Log.e(tag, "Error in foregroundServiceReady", t)
    }
  }
    mainActivity.pluginCallback = foregroundServiceReady

    if (mainActivity.isPlayerNotificationServiceInitialized()) {
      Log.d(tag, "Foreground service already initialized, executing foregroundServiceReady immediately")
      try {
        foregroundServiceReady()
      } catch (t: Throwable) {
        Log.e(tag, "Failed to run foregroundServiceReady immediately", t)
      }
    }
  }

  fun emit(evtName: String, value: Any) {
    val ret = JSObject()
    ret.put("value", value)
    notifyListeners(evtName, ret)
  }

  override fun handleOnPause() {
    try {
      super.handleOnPause()
    } catch (t: Throwable) {
      Log.w(tag, "Error in super.handleOnPause: ${t.message}")
    }
    isInForeground = false
  }

  override fun handleOnResume() {
    try {
      super.handleOnResume()
    } catch (t: Throwable) {
      Log.w(tag, "Error in super.handleOnResume: ${t.message}")
    }
    isInForeground = true

    // Send current state to UI after resume to sync up (with small delay to let WebView fully resume)
    try {
      Handler(Looper.getMainLooper()).postDelayed({
        try {
          emit("onAppResumed", true)
          if (::playerNotificationService.isInitialized && !PlayerNotificationService.isClosed && playerNotificationService.currentPlaybackSession != null) {
            playerNotificationService.sendClientMetadata(PlayerState.READY)
            playerNotificationService.sleepTimerManager.sendCurrentSleepTimerState()
            playerNotificationService.mediaProgressSyncer.currentLocalMediaProgress?.let {
              playerNotificationService.clientEventEmitter?.onLocalMediaProgressUpdate(it)
            }
          }
        } catch (t: Throwable) {
          Log.e(tag, "Error in handleOnResume postDelayed callback: ${t.message}", t)
        }
      }, 100)
    } catch (t: Throwable) {
      Log.e(tag, "Error in handleOnResume: ${t.message}", t)
    }
  }

  private fun initCastManager() {
    val googleApi = GoogleApiAvailability.getInstance()
    val statusCode = googleApi.isGooglePlayServicesAvailable(mainActivity)

    if (statusCode != ConnectionResult.SUCCESS) {
        if (statusCode == ConnectionResult.SERVICE_MISSING) {
          Log.w(tag, "initCastManager: Google Api Missing")
        } else if (statusCode == ConnectionResult.SERVICE_DISABLED) {
          Log.w(tag, "initCastManager: Google Api Disabled")
        } else if (statusCode == ConnectionResult.SERVICE_INVALID) {
          Log.w(tag, "initCastManager: Google Api Invalid")
        } else if (statusCode == ConnectionResult.SERVICE_UPDATING) {
          Log.w(tag, "initCastManager: Google Api Updating")
        } else if (statusCode == ConnectionResult.SERVICE_VERSION_UPDATE_REQUIRED) {
          Log.w(tag, "initCastManager: Google Api Update Required")
        }
        return
    }

    val connListener = object: CastManager.ChromecastListener() {
      override fun onReceiverAvailableUpdate(available: Boolean) {
        Log.d(tag, "ChromecastListener: CAST Receiver Update Available $available")
        isCastAvailable = available
        emit("onCastAvailableUpdate", available)
      }

      override fun onSessionRejoin(jsonSession: JSONObject?) {
        Log.d(tag, "ChromecastListener: CAST onSessionRejoin")
      }

      override fun onMediaLoaded(jsonMedia: JSONObject?) {
        Log.d(tag, "ChromecastListener: CAST onMediaLoaded")
      }

      override fun onMediaUpdate(jsonMedia: JSONObject?) {
        Log.d(tag, "ChromecastListener: CAST onMediaUpdate")
      }

      override fun onSessionUpdate(jsonSession: JSONObject?) {
        Log.d(tag, "ChromecastListener: CAST onSessionUpdate")
      }

      override fun onSessionEnd(jsonSession: JSONObject?) {
        Log.d(tag, "ChromecastListener: CAST onSessionEnd")
      }

      override fun onMessageReceived(p0: CastDevice, p1: String, p2: String) {
        Log.d(tag, "ChromecastListener: CAST onMessageReceived")
      }
    }

    castManager = CastManager(mainActivity)
    castManager?.startRouteScan(connListener)
  }

  @PluginMethod
  fun prepareLibraryItem(call: PluginCall) {
    val libraryItemId = call.getString("libraryItemId", "").toString()
    val episodeId = call.getString("episodeId", "").toString()
    val playWhenReady = call.getBoolean("playWhenReady") == true
    val playbackRate = call.getFloat("playbackRate",1f) ?: 1f
    val startTimeOverride = call.getDouble("startTime")

    AbsLogger.info("AbsAudioPlayer", "prepareLibraryItem: lid=$libraryItemId, startTimeOverride=$startTimeOverride, playbackRate=$playbackRate")

    if (libraryItemId.isEmpty()) {
      Log.e(tag, "Invalid call to play library item no library item id")
      return call.resolve(JSObject("{\"error\":\"Invalid request\"}"))
    }

    val streamUrl = call.getString("streamUrl") ?: ""
    if (streamUrl.isNotEmpty()) {
      val title = call.getString("title") ?: (if (episodeId.isNotEmpty()) episodeId else "Episode")
      val author = call.getString("author") ?: ""
      val duration = call.getDouble("duration") ?: 0.0
      val coverUrl = call.getString("coverUrl") ?: ""

      val safeFilename = "${title.replace(Regex("[?:\"*|/\\\\<>]"), "")}.mp3"
      val fileMeta = FileMetadata(safeFilename, ".mp3", safeFilename, safeFilename, 0L)
      val audioTrack = AudioTrack(
        index = 1,
        startOffset = 0.0,
        duration = duration,
        title = title,
        contentUrl = streamUrl,
        mimeType = "audio/mpeg",
        metadata = fileMeta,
        isLocal = false,
        localFileId = null,
        serverIndex = null
      )
      val sessionId = UUID.randomUUID().toString()
      val pMeta = PodcastMetadata(title, author, null, mutableListOf(), false)
      val initialStartTime: Double = startTimeOverride ?: run {
        val progressId = if (episodeId.isNotEmpty()) "${libraryItemId}-${episodeId}" else libraryItemId
        val savedProg = DeviceManager.dbManager.getLocalMediaProgress("local_stream_$progressId")
          ?: DeviceManager.dbManager.getLocalMediaProgress(progressId)
        if (savedProg != null && !savedProg.isFinished && savedProg.currentTime > 0) {
          Log.d(tag, "prepareLibraryItem: Resuming direct stream at saved time ${savedProg.currentTime}")
          savedProg.currentTime
        } else {
          0.0
        }
      }
      val session = PlaybackSession(
        sessionId,
        DeviceManager.serverUserId,
        libraryItemId,
        episodeId,
        "podcast",
        pMeta,
        playerNotificationService.getDeviceInfo(),
        mutableListOf(),
        title,
        author,
        if (coverUrl.isNotEmpty()) coverUrl else null,
        duration,
        PLAYMETHOD_DIRECTSTREAM,
        System.currentTimeMillis(),
        System.currentTimeMillis(),
        0L,
        mutableListOf(audioTrack),
        initialStartTime,
        null,
        null,
        null,
        DeviceManager.serverConnectionConfigId,
        DeviceManager.serverAddress,
        "exo-player"
      )

      Handler(Looper.getMainLooper()).post {
        playerNotificationService.mediaProgressSyncer.stop {
          Handler(Looper.getMainLooper()).post {
            PlayerListener.lazyIsPlaying = false
            playerNotificationService.preparePlayer(session, playWhenReady, playbackRate)
          }
        }
      }
      return call.resolve(JSObject(jacksonMapper.writeValueAsString(session)))
    }

    if (libraryItemId.startsWith("local")) { // Play local media item
      DeviceManager.dbManager.getLocalLibraryItem(libraryItemId)?.let {
        var episode: PodcastEpisode? = null
        if (episodeId.isNotEmpty()) {
          val podcastMedia = it.media as Podcast
          episode = podcastMedia.episodes?.find { ep -> ep.id == episodeId }
          if (episode == null) {
            Log.e(tag, "prepareLibraryItem: Podcast episode not found $episodeId")
            return call.resolve(JSObject("{\"error\":\"Podcast episode not found\"}"))
          }
        }
        if (!it.hasTracks(mainActivity, episode)) {
          return call.resolve(JSObject("{\"error\":\"No audio files found on device. Download book again to fix.\"}"))
        }

        Handler(Looper.getMainLooper()).post {
          Log.d(tag, "prepareLibraryItem: Preparing Local Media item ${jacksonMapper.writeValueAsString(it)}")
          val playbackSession = it.getPlaybackSession(episode, playerNotificationService.getDeviceInfo())
          if (startTimeOverride != null) {
            Log.d(tag, "prepareLibraryItem: Using start time override $startTimeOverride")
            playbackSession.currentTime = startTimeOverride
          }

          if (playerNotificationService.mediaProgressSyncer.listeningTimerRunning) { // If progress syncing then first stop before preparing next
            playerNotificationService.mediaProgressSyncer.stop {
              Log.d(tag, "Media progress syncer was already syncing - stopped")
              PlayerListener.lazyIsPlaying = false

              Handler(Looper.getMainLooper()).post { // TODO: This was needed again which is probably a design a flaw
                playerNotificationService.preparePlayer(
                  playbackSession,
                  playWhenReady,
                  playbackRate
                )
              }
            }
          } else {
            playerNotificationService.mediaProgressSyncer.reset()
            playerNotificationService.preparePlayer(playbackSession, playWhenReady, playbackRate)
          }
        }
        return call.resolve(JSObject())
      }
    } else { // Play library item from server
      val playItemRequestPayload = playerNotificationService.getPlayItemRequestPayload(false)
      Handler(Looper.getMainLooper()).post {
        playerNotificationService.mediaProgressSyncer.stop {
          apiHandler.playLibraryItem(libraryItemId, episodeId, playItemRequestPayload) {
            if (it == null) {
              call.resolve(JSObject("{\"error\":\"Server play request failed\"}"))
            } else {
              if (startTimeOverride != null) {
                Log.d(tag, "prepareLibraryItem: Using start time override $startTimeOverride")
                it.currentTime = startTimeOverride
              }

              Handler(Looper.getMainLooper()).post {
                Log.d(tag, "Preparing Player playback session ${jacksonMapper.writeValueAsString(it)}")
                PlayerListener.lazyIsPlaying = false
                playerNotificationService.preparePlayer(it, playWhenReady, playbackRate)
              }
              call.resolve(JSObject(jacksonMapper.writeValueAsString(it)))
            }
          }
        }
      }
    }
  }

  @PluginMethod
  fun getCurrentTime(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      val currentTime = playerNotificationService.getCurrentTimeSeconds()
      val bufferedTime = playerNotificationService.getBufferedTimeSeconds()
      val ret = JSObject()
      ret.put("value", currentTime)
      ret.put("bufferedTime", bufferedTime)
      call.resolve(ret)
    }
  }

  @PluginMethod
  fun pausePlayer(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.pause()
      call.resolve()
    }
  }

  @PluginMethod
  fun playPlayer(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.play()
      call.resolve()
    }
  }

  @PluginMethod
  fun playPause(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      val playing = playerNotificationService.playPause()
      call.resolve(JSObject("{\"playing\":$playing}"))
    }
  }

  @PluginMethod
  fun seek(call: PluginCall) {
    val time: Double = call.getDouble("value", 0.0) ?: 0.0 // Value in seconds, fractional
    Log.d(tag, "seek action to $time")
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.seekPlayer((time * 1000L).toLong())
      call.resolve()
    }
  }

  @PluginMethod
  fun seekForward(call: PluginCall) {
    val amount:Int = call.getInt("value", 0) ?: 0
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.seekForward(amount * 1000L) // convert to ms
      call.resolve()
    }
  }

  @PluginMethod
  fun seekBackward(call: PluginCall) {
    val amount:Int = call.getInt("value", 0) ?: 0 // Value in seconds
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.seekBackward(amount * 1000L) // convert to ms
      call.resolve()
    }
  }

  @PluginMethod
  fun setPlaybackSpeed(call: PluginCall) {
    val playbackSpeed:Float = call.getFloat("value", 1.0f) ?: 1.0f

    Handler(Looper.getMainLooper()).post {
      playerNotificationService.setPlaybackSpeed(playbackSpeed)
      call.resolve()
    }
  }

  @PluginMethod
  fun closePlayback(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.closePlayback()
      call.resolve()
    }
  }

  @PluginMethod
  fun setSleepTimer(call: PluginCall) {
    val time:Long = call.getString("time", "360000")!!.toLong()
    val isChapterTime:Boolean = call.getBoolean("isChapterTime", false) == true

    Handler(Looper.getMainLooper()).post {
        val playbackSession: PlaybackSession? = playerNotificationService.mediaProgressSyncer.currentPlaybackSession ?: playerNotificationService.currentPlaybackSession
        val success:Boolean = playerNotificationService.sleepTimerManager.setManualSleepTimer(playbackSession?.id ?: "", time, isChapterTime)
        val ret = JSObject()
        ret.put("success", success)
        call.resolve(ret)
    }
  }

  @PluginMethod
  fun setSkipSilence(call: PluginCall) {
    val enabled = call.getBoolean("enabled", false) ?: false
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.setSkipSilence(enabled)
      val ret = JSObject()
      ret.put("success", true)
      call.resolve(ret)
    }
  }

  @PluginMethod
  fun getSkipSilence(call: PluginCall) {
    val isSkipping = playerNotificationService.getSkipSilence()
    val ret = JSObject()
    ret.put("value", isSkipping)
    call.resolve(ret)
  }

  @PluginMethod
  fun setVoiceBoost(call: PluginCall) {
    val enabled = call.getBoolean("enabled", false) ?: false
    val gainMb = (call.getInt("gainMb") ?: 600).coerceIn(0, 900)
    pendingVoiceBoost = Pair(enabled, gainMb)
    Handler(Looper.getMainLooper()).post {
      if (::playerNotificationService.isInitialized) {
        playerNotificationService.setVoiceBoost(enabled, gainMb)
      }
      val ret = JSObject()
      ret.put("success", true)
      ret.put("enabled", enabled)
      ret.put("gainMb", gainMb)
      call.resolve(ret)
    }
  }

  @PluginMethod
  fun getVoiceBoost(call: PluginCall) {
    val (enabled, gainMb) = if (::playerNotificationService.isInitialized) {
      playerNotificationService.getVoiceBoost()
    } else {
      pendingVoiceBoost ?: Pair(false, 600)
    }
    val ret = JSObject()
    ret.put("enabled", enabled)
    ret.put("gainMb", gainMb)
    call.resolve(ret)
  }

  @PluginMethod
  fun setEqualizer(call: PluginCall) {
    val enabled = call.getBoolean("enabled", false) ?: false
    val preset = call.getString("preset", "flat") ?: "flat"
    val bandsJson = call.getArray("bands")
    val bandLevels = if (bandsJson != null && bandsJson.length() > 0) {
      IntArray(bandsJson.length()) { idx -> bandsJson.optInt(idx, 0).coerceIn(-1200, 1200) }
    } else {
      intArrayOf(0, 0, 0, 0, 0)
    }
    pendingEqualizer = Triple(enabled, preset, bandLevels)
    Handler(Looper.getMainLooper()).post {
      if (::playerNotificationService.isInitialized) {
        playerNotificationService.setEqualizer(enabled, preset, bandLevels)
      }
      val ret = JSObject()
      ret.put("success", true)
      ret.put("enabled", enabled)
      ret.put("preset", preset)
      call.resolve(ret)
    }
  }

  @PluginMethod
  fun getEqualizer(call: PluginCall) {
    val (enabled, preset, bands) = if (::playerNotificationService.isInitialized) {
      playerNotificationService.getEqualizer()
    } else {
      pendingEqualizer ?: Triple(false, "flat", intArrayOf(0, 0, 0, 0, 0))
    }
    val ret = JSObject()
    ret.put("enabled", enabled)
    ret.put("preset", preset)
    ret.put("bands", com.getcapacitor.JSArray(bands.toList()))
    call.resolve(ret)
  }

  @PluginMethod
  fun setMonoDownmix(call: PluginCall) {
    val enabled = call.getBoolean("enabled", false) ?: false
    pendingMonoDownmix = enabled
    Handler(Looper.getMainLooper()).post {
      if (::playerNotificationService.isInitialized) {
        playerNotificationService.setMonoDownmix(enabled)
      }
      val ret = JSObject()
      ret.put("success", true)
      ret.put("enabled", enabled)
      call.resolve(ret)
    }
  }

  @PluginMethod
  fun getMonoDownmix(call: PluginCall) {
    val ret = JSObject()
    val enabled = if (::playerNotificationService.isInitialized) {
      playerNotificationService.getMonoDownmix()
    } else {
      pendingMonoDownmix ?: false
    }
    ret.put("enabled", enabled)
    call.resolve(ret)
  }

  @PluginMethod
  fun getSleepTimerTime(call: PluginCall) {
    val time = playerNotificationService.sleepTimerManager.getSleepTimerTime()
    val ret = JSObject()
    ret.put("value", time)
    call.resolve(ret)
  }

  @PluginMethod
  fun increaseSleepTime(call: PluginCall) {
    val time:Long = call.getString("time", "300000")!!.toLong()

    Handler(Looper.getMainLooper()).post {
      playerNotificationService.sleepTimerManager.increaseSleepTime(time)
      val ret = JSObject()
      ret.put("success", true)
      call.resolve()
    }
  }

  @PluginMethod
  fun decreaseSleepTime(call: PluginCall) {
    val time:Long = call.getString("time", "300000")!!.toLong()

    Handler(Looper.getMainLooper()).post {
      playerNotificationService.sleepTimerManager.decreaseSleepTime(time)
      val ret = JSObject()
      ret.put("success", true)
      call.resolve()
    }
  }

  @PluginMethod
  fun cancelSleepTimer(call: PluginCall) {
    Handler(Looper.getMainLooper()).post {
      playerNotificationService.sleepTimerManager.cancelSleepTimer()
    }
    call.resolve()
  }

  @PluginMethod
  fun requestSession(call: PluginCall) {
    // Need to make sure the player service has been started
    Log.d(tag, "CAST REQUEST SESSION PLUGIN")
    call.resolve()
    if (castManager == null) {
      Log.e(tag, "Cast Manager not initialized")
      return
    }
    castManager?.requestSession(playerNotificationService, object : CastManager.RequestSessionCallback() {
      override fun onError(errorCode: Int) {
        Log.e(tag, "CAST REQUEST SESSION CALLBACK ERROR $errorCode")
      }

      override fun onCancel() {
        Log.d(tag, "CAST REQUEST SESSION ON CANCEL")
      }

      override fun onJoin(jsonSession: JSONObject?) {
        Log.d(tag, "CAST REQUEST SESSION ON JOIN")
      }
    })
  }

  @PluginMethod
  fun getIsCastAvailable(call: PluginCall) {
    val jsobj = JSObject()
    jsobj.put("value", isCastAvailable)
    call.resolve(jsobj)
  }

  @PluginMethod
  fun postEpisodeNotification(call: PluginCall) {
    try {
      val title = call.getString("title") ?: "New Episode Available"
      val body = call.getString("body") ?: ""
      val podcastTitle = call.getString("podcastTitle") ?: "CharcuterieShelf"

      val channelId = "charcuterieshelf_episodes"
      val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          channelId,
          "New Podcast Episodes",
          NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
          description = "Notifications for newly released podcast episodes"
        }
        notificationManager.createNotificationChannel(channel)
      }

      val intent = Intent(context, MainActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pendingIntent = PendingIntent.getActivity(
        context,
        System.currentTimeMillis().toInt(),
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val notification = NotificationCompat.Builder(context, channelId)
        .setSmallIcon(R.drawable.icon_monochrome)
        .setContentTitle(podcastTitle)
        .setContentText(title)
        .setStyle(NotificationCompat.BigTextStyle().bigText(if (body.isNotEmpty()) "$title\n$body" else title))
        .setContentIntent(pendingIntent)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .build()

      val notificationId = (System.currentTimeMillis() % 100000).toInt()
      notificationManager.notify(notificationId, notification)
      call.resolve()
    } catch (e: Exception) {
      Log.e(tag, "postEpisodeNotification error: ${e.message}")
      call.reject(e.message)
    }
  }
}
