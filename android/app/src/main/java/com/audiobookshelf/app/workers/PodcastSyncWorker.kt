package com.audiobookshelf.app.workers

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.audiobookshelf.app.BuildConfig
import com.audiobookshelf.app.MainActivity
import com.audiobookshelf.app.R
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.managers.DbManager
import java.util.concurrent.TimeUnit
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject

class PodcastSyncWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

  companion object {
    const val TAG = "PodcastSyncWorker"
    const val PREFS_NAME = "charcuterieshelf_podcast_sync"
    const val CHANNEL_ID = "charcuterieshelf_episodes"
    const val CHANNEL_NAME = "New Podcast Episodes"
    const val UNIQUE_WORK_NAME = "charcuterieshelf_podcast_periodic_sync"
  }

  private val httpClient = OkHttpClient.Builder()
    .connectTimeout(15, TimeUnit.SECONDS)
    .readTimeout(20, TimeUnit.SECONDS)
    .build()

  override suspend fun doWork(): Result {
    val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    if (!prefs.getBoolean("enabled", false)) {
      return Result.success()
    }

    val serverAddress = prefs.getString("serverAddress", null)?.trim()?.trimEnd('/') ?: return Result.success()
    val podcastIdsJson = prefs.getString("podcastIds", "[]") ?: "[]"
    val notifyEnabled = prefs.getBoolean("notifyNewEpisodes", true)

    val podcastIds = try {
      val arr = JSONArray(podcastIdsJson)
      (0 until arr.length()).mapNotNull { arr.optString(it).takeIf { s -> s.isNotBlank() } }
    } catch (e: Exception) {
      emptyList()
    }
    if (podcastIds.isEmpty()) return Result.success()

    DbManager.initialize(applicationContext)
    val serverHost = serverAddress.toHttpUrlOrNull()?.host?.lowercase() ?: return Result.success()
    val serverToken = DeviceManager.dbManager.getDeviceData().serverConnectionConfigs
      .firstOrNull { cfg ->
        val cfgHost = cfg.address.toHttpUrlOrNull()?.host?.lowercase()
        cfgHost != null && cfgHost == serverHost
      }?.token

    var newEpisodeCount = 0
    var latestTitle = ""

    for (podcastId in podcastIds) {
      try {
        val url = "$serverAddress/api/items/$podcastId"
        val parsed = url.toHttpUrlOrNull() ?: continue
        val reqBuilder = Request.Builder()
          .url(parsed)
          .header("User-Agent", "CharcuterieShelf/${BuildConfig.VERSION_NAME}")
        // Strictly send Bearer token ONLY to the configured ABS server host, never to external CDNs
        if (!serverToken.isNullOrBlank() && parsed.host.lowercase() == serverHost) {
          reqBuilder.header("Authorization", "Bearer $serverToken")
        }

        httpClient.newCall(reqBuilder.build()).execute().use { response ->
          if (!response.isSuccessful) return@use
          val bodyStr = response.body?.string() ?: return@use
          val root = JSONObject(bodyStr)
          val media = root.optJSONObject("media") ?: return@use
          val episodes = media.optJSONArray("episodes") ?: return@use
          val podcastTitle = media.optJSONObject("metadata")?.optString("title").orEmpty()

          val currentIds = mutableListOf<String>()
          val idToTitle = mutableMapOf<String, String>()
          for (i in 0 until episodes.length()) {
            val ep = episodes.optJSONObject(i) ?: continue
            val epId = ep.optString("id")
            if (epId.isNotBlank()) {
              currentIds.add(epId)
              idToTitle[epId] = ep.optString("title").ifBlank { podcastTitle }
            }
          }
          if (currentIds.isEmpty()) return@use

          val knownKey = "known_$podcastId"
          val knownRaw = prefs.getString(knownKey, null)
          if (knownRaw == null) {
            // Seed-first protection: record existing episodes without spamming notifications
            prefs.edit().putString(knownKey, JSONArray(currentIds).toString()).apply()
            return@use
          }

          val knownSet = mutableSetOf<String>()
          val knownArr = JSONArray(knownRaw)
          for (i in 0 until knownArr.length()) {
            knownSet.add(knownArr.optString(i))
          }

          val discovered = currentIds.filter { !knownSet.contains(it) }
          if (discovered.isNotEmpty()) {
            newEpisodeCount += discovered.size
            latestTitle = idToTitle[discovered.first()] ?: podcastTitle
            val merged = (knownSet + currentIds).toList().takeLast(500)
            prefs.edit().putString(knownKey, JSONArray(merged).toString()).apply()
          }
        }
      } catch (e: Exception) {
        Log.w(TAG, "Error polling podcast $podcastId: ${e.message}")
      }
    }

    if (notifyEnabled && newEpisodeCount > 0) {
      postNewEpisodesNotification(newEpisodeCount, latestTitle)
    }

    return Result.success()
  }

  private fun postNewEpisodesNotification(count: Int, latestTitle: String) {
    val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val channel = NotificationChannel(CHANNEL_ID, CHANNEL_NAME, NotificationManager.IMPORTANCE_DEFAULT)
      nm.createNotificationChannel(channel)
    }

    val openIntent = Intent(applicationContext, MainActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    }
    val pendingIntent = PendingIntent.getActivity(
      applicationContext,
      4001,
      openIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val title = if (count == 1) "New Podcast Episode" else "$count New Podcast Episodes"
    val text = if (latestTitle.isNotBlank()) latestTitle else "Tap to view in CharcuterieShelf"

    val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
      .setSmallIcon(R.drawable.icon_monochrome)
      .setContentTitle(title)
      .setContentText(text)
      .setAutoCancel(true)
      .setContentIntent(pendingIntent)
      .build()

    try {
      nm.notify(4001, notification)
    } catch (se: SecurityException) {
      Log.w(TAG, "Notification permission not granted: ${se.message}")
    }
  }
}
