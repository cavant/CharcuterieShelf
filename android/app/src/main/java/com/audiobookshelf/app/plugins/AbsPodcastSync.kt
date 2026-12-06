package com.audiobookshelf.app.plugins

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.audiobookshelf.app.workers.PodcastSyncWorker
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.concurrent.TimeUnit

@CapacitorPlugin(name = "AbsPodcastSync")
class AbsPodcastSync : Plugin() {

  @PluginMethod
  fun saveSyncConfig(call: PluginCall) {
    val prefs = context.getSharedPreferences(PodcastSyncWorker.PREFS_NAME, Context.MODE_PRIVATE)
    val editor = prefs.edit()
    call.getString("serverAddress")?.let { editor.putString("serverAddress", it) }
    call.getArray("podcastIds")?.let { editor.putString("podcastIds", it.toString()) }
    call.getBoolean("notifyNewEpisodes")?.let { editor.putBoolean("notifyNewEpisodes", it) }
    call.getBoolean("enabled")?.let { editor.putBoolean("enabled", it) }
    editor.apply()
    call.resolve(JSObject().put("success", true))
  }

  @PluginMethod
  fun scheduleSync(call: PluginCall) {
    val enabled = call.getBoolean("enabled") ?: true
    val intervalMinutes = (call.getInt("intervalMinutes") ?: 60).coerceAtLeast(15).toLong()
    val wifiOnly = call.getBoolean("wifiOnly") ?: false

    val prefs = context.getSharedPreferences(PodcastSyncWorker.PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putBoolean("enabled", enabled).apply()

    val workManager = WorkManager.getInstance(context)
    if (!enabled) {
      workManager.cancelUniqueWork(PodcastSyncWorker.UNIQUE_WORK_NAME)
      call.resolve(JSObject().put("scheduled", false))
      return
    }

    val constraints = Constraints.Builder()
      .setRequiredNetworkType(if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
      .build()

    val request = PeriodicWorkRequestBuilder<PodcastSyncWorker>(intervalMinutes, TimeUnit.MINUTES)
      .setConstraints(constraints)
      .build()

    workManager.enqueueUniquePeriodicWork(
      PodcastSyncWorker.UNIQUE_WORK_NAME,
      ExistingPeriodicWorkPolicy.UPDATE,
      request
    )
    call.resolve(JSObject().put("scheduled", true).put("intervalMinutes", intervalMinutes))
  }

  @PluginMethod
  fun cancelSync(call: PluginCall) {
    val prefs = context.getSharedPreferences(PodcastSyncWorker.PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putBoolean("enabled", false).apply()
    WorkManager.getInstance(context).cancelUniqueWork(PodcastSyncWorker.UNIQUE_WORK_NAME)
    call.resolve(JSObject().put("cancelled", true))
  }

  @PluginMethod
  fun syncNow(call: PluginCall) {
    val constraints = Constraints.Builder()
      .setRequiredNetworkType(NetworkType.CONNECTED)
      .build()
    val request = OneTimeWorkRequestBuilder<PodcastSyncWorker>()
      .setConstraints(constraints)
      .build()
    WorkManager.getInstance(context).enqueue(request)
    call.resolve(JSObject().put("enqueued", true))
  }
}
