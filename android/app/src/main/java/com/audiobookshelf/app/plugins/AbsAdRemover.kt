package com.audiobookshelf.app.plugins

import android.net.Uri
import android.util.Log
import com.audiobookshelf.app.data.Podcast
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.media.AudioAdSlicer
import com.audiobookshelf.app.player.PlayerNotificationService
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

@CapacitorPlugin(name = "AbsAdRemover")
class AbsAdRemover : Plugin() {
  private val tag = "AbsAdRemover"
  private val slicerScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun handleOnDestroy() {
    super.handleOnDestroy()
    slicerScope.cancel()
  }

  private fun remapTimeSec(timeSec: Double, cuts: List<Pair<Double, Double>>): Double {
    var removed = 0.0
    for ((start, end) in cuts) {
      if (timeSec >= end) {
        removed += (end - start)
      } else if (timeSec > start && timeSec < end) {
        removed += (timeSec - start)
        break
      } else {
        break
      }
    }
    return (timeSec - removed).coerceAtLeast(0.0)
  }

  @PluginMethod
  fun stripAdSegments(call: PluginCall) {
    val localLibraryItemId = call.getString("localLibraryItemId")
    val localEpisodeId = call.getString("localEpisodeId")
    val segmentsArr = call.getArray("segments")

    if (localLibraryItemId.isNullOrBlank() || localEpisodeId.isNullOrBlank()) {
      return call.reject("localLibraryItemId and localEpisodeId are required")
    }
    if (segmentsArr == null || segmentsArr.length() == 0) {
      return call.reject("At least one ad segment is required")
    }

    val rawCuts = mutableListOf<Pair<Double, Double>>()
    for (i in 0 until segmentsArr.length()) {
      val obj = segmentsArr.optJSONObject(i) ?: continue
      val start = obj.optDouble("start", -1.0)
      val end = obj.optDouble("end", -1.0)
      if (start >= 0.0 && end > start) {
        rawCuts.add(Pair(start, end))
      }
    }
    if (rawCuts.isEmpty()) {
      return call.reject("No valid ad segments provided")
    }

    slicerScope.launch {
      var tempInput: File? = null
      var tempOutput: File? = null
      try {
        val localItem = DeviceManager.dbManager.getLocalLibraryItem(localLibraryItemId)
          ?: return@launch call.reject("Downloaded podcast item not found")
        val podcast = localItem.media as? Podcast
          ?: return@launch call.reject("Target item is not a podcast")
        val episode = podcast.episodes?.find { it.id == localEpisodeId || it.serverEpisodeId == localEpisodeId }
          ?: return@launch call.reject("Downloaded episode not found")
        val track = episode.audioTrack
          ?: return@launch call.reject("Downloaded episode audio track not found")
        val localFile = localItem.localFiles.find { it.id == track.localFileId }
          ?: return@launch call.reject("Downloaded local file metadata not found")

        // Guard against modifying an actively playing file (checks both server episodeId and localEpisodeId)
        val activeSession = DeviceManager.deviceData.lastPlaybackSession
        if (!PlayerNotificationService.isClosed &&
            activeSession != null &&
            (activeSession.localEpisodeId == episode.id || activeSession.episodeId == episode.id || activeSession.episodeId == episode.serverEpisodeId) &&
            (activeSession.localLibraryItem?.id == localItem.id || activeSession.libraryItemId == localItem.libraryItemId)
        ) {
          return@launch call.reject("Pause or close this episode before stripping ads from its downloaded file")
        }

        val directFile = File(localFile.absolutePath)
        val useDirectFile = directFile.exists() && directFile.canRead() && directFile.canWrite()
        val ext = (localFile.filename ?: "episode.mp3").substringAfterLast('.', "mp3").lowercase()
        val workingInput: File = if (useDirectFile) {
          directFile
        } else {
          val uri = Uri.parse(localFile.contentUrl)
          val copied = File(context.cacheDir, "adslice_in_${System.currentTimeMillis()}.$ext")
          context.contentResolver.openInputStream(uri)?.use { input ->
            FileOutputStream(copied).use { output -> input.copyTo(output) }
          } ?: return@launch call.reject("Could not open downloaded episode for reading")
          tempInput = copied
          copied
        }

        val originalBytes = workingInput.length()
        tempOutput = File(context.cacheDir, "adslice_out_${System.currentTimeMillis()}.$ext")

        val result = AudioAdSlicer.sliceAudioFile(
          inputFile = workingInput,
          mimeType = localFile.mimeType ?: track.mimeType,
          cutsSec = rawCuts,
          outputFile = tempOutput
        )

        if (!tempOutput.exists() || tempOutput.length() <= 0L) {
          return@launch call.reject("Ad slicing produced an empty output file")
        }

        // Atomically replace downloaded episode audio file (backup + rename for direct files)
        val newBytes = tempOutput.length()
        if (useDirectFile) {
          val siblingTemp = File(directFile.parentFile, "${directFile.name}.adslice.tmp")
          val backupFile = File(directFile.parentFile, "${directFile.name}.adslice.bak")
          try {
            if (siblingTemp.exists()) siblingTemp.delete()
            if (backupFile.exists()) backupFile.delete()
            FileInputStream(tempOutput).use { input ->
              FileOutputStream(siblingTemp, false).use { output ->
                input.copyTo(output)
                output.flush()
              }
            }
            if (siblingTemp.length() != newBytes) {
              siblingTemp.delete()
              return@launch call.reject("Staged audio verification failed before replacement")
            }
            if (!directFile.renameTo(backupFile)) {
              siblingTemp.delete()
              return@launch call.reject("Could not stage backup before atomic swap")
            }
            if (!siblingTemp.renameTo(directFile)) {
              backupFile.renameTo(directFile)
              siblingTemp.delete()
              return@launch call.reject("Atomic file replacement failed; original audio restored")
            }
            backupFile.delete()
          } catch (swapErr: Exception) {
            if (!directFile.exists() && backupFile.exists()) {
              backupFile.renameTo(directFile)
            }
            siblingTemp.delete()
            throw swapErr
          }
        } else {
          val uri = Uri.parse(localFile.contentUrl)
          context.contentResolver.openOutputStream(uri, "wt")?.use { output ->
            FileInputStream(tempOutput).use { input ->
              input.copyTo(output)
              output.flush()
            }
          } ?: return@launch call.reject("Could not open downloaded episode for writing")
        }

        val bytesSaved = (originalBytes - newBytes).coerceAtLeast(0L)
        val normalizedCuts = AudioAdSlicer.normalizeCutsUs(rawCuts)
          .map { Pair(it.startUs / 1_000_000.0, it.endUs / 1_000_000.0) }

        // Update local metadata, duration, chapters, and saved progress
        localFile.size = newBytes
        if (result.newDurationSec > 0.0) {
          track.duration = result.newDurationSec
          episode.duration = result.newDurationSec
        }
        episode.chapters = episode.chapters?.mapNotNull { ch ->
          val newStart = remapTimeSec(ch.start, normalizedCuts)
          val newEnd = remapTimeSec(ch.end, normalizedCuts)
          if (newEnd - newStart < 0.5) null else {
            ch.start = newStart
            ch.end = newEnd
            ch
          }
        }?.toMutableList() ?: mutableListOf()

        DeviceManager.dbManager.saveLocalLibraryItem(localItem)

        val progressKey = "${localItem.id}-${episode.id}"
        DeviceManager.dbManager.getLocalMediaProgress(progressKey)?.let { prog ->
          prog.currentTime = remapTimeSec(prog.currentTime, normalizedCuts)
          if (result.newDurationSec > 0.0) {
            prog.duration = result.newDurationSec
            prog.progress = if (prog.isFinished) 1.0 else (prog.currentTime / result.newDurationSec).coerceIn(0.0, 1.0)
          }
          prog.lastUpdate = System.currentTimeMillis()
          DeviceManager.dbManager.saveLocalMediaProgress(prog)
        }

        Log.i(tag, "Stripped ${result.removedSeconds}s (${bytesSaved} bytes) from ${episode.title} [${result.format}]")
        call.resolve(JSObject().apply {
          put("success", true)
          put("originalDuration", result.originalDurationSec)
          put("newDuration", result.newDurationSec)
          put("removedSeconds", result.removedSeconds)
          put("bytesSaved", bytesSaved)
          put("format", result.format)
        })
      } catch (e: Exception) {
        Log.e(tag, "stripAdSegments failed", e)
        call.reject("Ad removal failed: ${e.message}")
      } finally {
        try { tempInput?.delete() } catch (_: Throwable) {}
        try { tempOutput?.delete() } catch (_: Throwable) {}
      }
    }
  }
}
