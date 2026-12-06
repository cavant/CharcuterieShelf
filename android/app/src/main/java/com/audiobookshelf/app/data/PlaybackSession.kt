package com.audiobookshelf.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.support.v4.media.MediaMetadataCompat
import android.util.Log
import androidx.core.content.FileProvider
import androidx.core.net.toFile
import com.audiobookshelf.app.BuildConfig
import com.audiobookshelf.app.R
import com.audiobookshelf.app.device.DeviceManager
import com.audiobookshelf.app.media.MediaProgressSyncData
import com.audiobookshelf.app.player.*
import com.fasterxml.jackson.annotation.JsonIgnore
import com.fasterxml.jackson.annotation.JsonIgnoreProperties
import com.google.android.exoplayer2.MediaItem
import com.google.android.exoplayer2.MediaMetadata
import com.google.android.gms.cast.MediaInfo
import com.google.android.gms.cast.MediaQueueItem
import com.google.android.gms.common.images.WebImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

@JsonIgnoreProperties(ignoreUnknown = true)
class PlaybackSession(
        var id: String,
        var userId: String?,
        var libraryItemId: String?,
        var episodeId: String?,
        var mediaType: String,
        var mediaMetadata: MediaTypeMetadata,
        var deviceInfo: DeviceInfo,
        var chapters: List<BookChapter>,
        var displayTitle: String?,
        var displayAuthor: String?,
        var coverPath: String?,
        var duration: Double,
        var playMethod: Int,
        var startedAt: Long,
        var updatedAt: Long,
        var timeListening: Long,
        var audioTracks: MutableList<AudioTrack>,
        var currentTime: Double,
        var libraryItem: LibraryItem?,
        var localLibraryItem: LocalLibraryItem?,
        var localEpisodeId: String?,
        var serverConnectionConfigId: String?,
        var serverAddress: String?,
        var mediaPlayer: String?
) {

  @get:JsonIgnore
  val isHLS
    get() = playMethod == PLAYMETHOD_TRANSCODE
  @get:JsonIgnore
  val isDirectPlay
    get() = playMethod == PLAYMETHOD_DIRECTPLAY
  @get:JsonIgnore
  val isLocal
    get() = playMethod == PLAYMETHOD_LOCAL
  @get:JsonIgnore
  val isDirectStream
    get() = playMethod == PLAYMETHOD_DIRECTSTREAM
  @get:JsonIgnore
  val isPodcastEpisode
    get() = mediaType == "podcast"
  @get:JsonIgnore
  val isRssOnlyEpisode
    get() = episodeId?.startsWith("rss_") == true
  @get:JsonIgnore
  val currentTimeMs
    get() = (currentTime * 1000L).toLong()
  @get:JsonIgnore
  val totalDurationMs
    get() = (getTotalDuration() * 1000L).toLong()
  @get:JsonIgnore
  val localLibraryItemId
    get() = localLibraryItem?.id ?: ""
  @get:JsonIgnore
  val localMediaProgressId
    get() =
            if (isLocal) {
              if (localEpisodeId.isNullOrEmpty()) localLibraryItemId
              else "$localLibraryItemId-$localEpisodeId"
            } else {
              if (episodeId.isNullOrEmpty()) "local_stream_${libraryItemId ?: ""}"
              else "local_stream_${libraryItemId ?: ""}-$episodeId"
            }
  @get:JsonIgnore
  val progress: Double
    get() {
      val total = getTotalDuration()
      return if (!total.isFinite() || total <= 0.0 || !currentTime.isFinite()) 0.0 else (currentTime / total).coerceIn(0.0, 1.0)
    }
  @get:JsonIgnore
  val mediaItemId
    get() = if (episodeId.isNullOrEmpty()) libraryItemId ?: "" else "$libraryItemId-$episodeId"
  @get:JsonIgnore
  val activeServerAddress: String?
    get() = if (DeviceManager.isConnectedToServer && DeviceManager.serverConnectionConfigId == serverConnectionConfigId && DeviceManager.serverAddress.isNotEmpty()) {
      DeviceManager.serverAddress
    } else {
      serverAddress
    }

  @JsonIgnore
  fun getCurrentTrackIndex(): Int {
    for (i in 0 until audioTracks.size) {
      val track = audioTracks[i]
      if (currentTimeMs >= track.startOffsetMs && (track.endOffsetMs > currentTimeMs)) {
        return i
      }
    }
    return audioTracks.size - 1
  }

  @JsonIgnore
  fun getNextTrackIndex(): Int {
    for (i in 0 until audioTracks.size) {
      val track = audioTracks[i]
      if (currentTimeMs < track.startOffsetMs) {
        return i
      }
    }
    return audioTracks.size - 1
  }

  @JsonIgnore
  fun getChapterForTime(time: Long): BookChapter? {
    if (chapters.isEmpty()) return null
    return chapters.find { time >= it.startMs && it.endMs > time }
  }

  @JsonIgnore
  fun getCurrentTrackEndTime(): Long {
    val currentTrack = audioTracks[this.getCurrentTrackIndex()]
    return currentTrack.startOffsetMs + currentTrack.durationMs
  }

  @JsonIgnore
  fun getNextChapterForTime(time: Long): BookChapter? {
    if (chapters.isEmpty()) return null
    return chapters.find { time < it.startMs } // First chapter where start time is > then time
  }

  @JsonIgnore
  fun getNextTrackEndTime(): Long {
    val currentTrack = audioTracks[this.getNextTrackIndex()]
    return currentTrack.startOffsetMs + currentTrack.durationMs
  }

  @JsonIgnore
  fun getCurrentTrackTimeMs(): Long {
    val currentTrack = audioTracks[this.getCurrentTrackIndex()]
    val time = currentTime - currentTrack.startOffset
    return (time * 1000L).toLong()
  }

  @JsonIgnore
  fun getTrackStartOffsetMs(index: Int): Long {
    if (index < 0 || index >= audioTracks.size) return 0L
    val currentTrack = audioTracks[index]
    return (currentTrack.startOffset * 1000L).toLong()
  }

  @JsonIgnore
  fun getTotalDuration(): Double {
    var total = 0.0
    audioTracks.forEach { total += it.duration }
    if (total <= 0.0 && duration > 0.0) {
      return duration
    }
    return total
  }

  @JsonIgnore
  fun checkIsServerVersionGte(compareVersion: String): Boolean {
    // Safety check this playback session is the same one currently connected (should always be)
    if (DeviceManager.serverConnectionConfigId != serverConnectionConfigId) {
      return false
    }

    return DeviceManager.isServerVersionGreaterThanOrEqualTo(compareVersion)
  }

  @JsonIgnore
  fun getCoverUri(ctx: Context): Uri {
    try {
      if (localLibraryItem?.coverContentUrl != null) {
        val coverUrl = localLibraryItem?.coverContentUrl.toString()
        if (coverUrl.startsWith("file:")) {
          val file = Uri.parse(coverUrl).toFile()
          if (file.exists()) {
            return FileProvider.getUriForFile(
                    ctx,
                    "${BuildConfig.APPLICATION_ID}.fileprovider",
                    file
            )
          }
        } else if (coverUrl.isNotEmpty()) {
          return Uri.parse(coverUrl)
        }
        return Uri.parse("android.resource://${BuildConfig.APPLICATION_ID}/" + R.drawable.icon)
      }

      if (coverPath == null) {
        return Uri.parse("android.resource://${BuildConfig.APPLICATION_ID}/" + R.drawable.icon)
      }
      if (coverPath?.startsWith("http:") == true || coverPath?.startsWith("https:") == true) {
        return Uri.parse(coverPath)
      }

      val serverAddr = activeServerAddress
      if (!serverAddr.isNullOrEmpty()) {
        if (checkIsServerVersionGte("2.17.0")) {
          return Uri.parse("$serverAddr/api/items/$libraryItemId/cover")
        }
        return Uri.parse("$serverAddr/api/items/$libraryItemId/cover?token=${DeviceManager.token}")
      }
    } catch (t: Throwable) {
      Log.w("PlaybackSession", "getCoverUri: Failed to resolve cover URI for $id: ${t.message}")
    }
    return Uri.parse("android.resource://${BuildConfig.APPLICATION_ID}/" + R.drawable.icon)
  }

  @JsonIgnore
  fun getContentUri(audioTrack: AudioTrack): Uri {
    if (isLocal) return Uri.parse(audioTrack.contentUrl) // Local content url
    if (audioTrack.contentUrl.startsWith("http://") || audioTrack.contentUrl.startsWith("https://")) {
      return Uri.parse(audioTrack.contentUrl)
    }
    // As of v2.22.0 tracks use a different endpoint
    // See: https://github.com/advplyr/audiobookshelf/pull/4263
    if (checkIsServerVersionGte("2.22.0")) {
      return if (isDirectPlay) {
        Uri.parse("$activeServerAddress/public/session/$id/track/${audioTrack.index}")
      } else {
        // Transcode uses HlsRouter on server
        Uri.parse("$activeServerAddress${audioTrack.contentUrl}")
      }
    }
    return Uri.parse("$activeServerAddress${audioTrack.contentUrl}?token=${DeviceManager.token}")
  }

  /** Bitmap for the cover art, once resolved */
  @JsonIgnore
  private var resolvedCoverBitmap: Bitmap? = null

  /**
   * Builds the current session metadata, including the cover art bitmap if it has already been resolved.
   */
  @JsonIgnore
  fun getMediaMetadataCompat(ctx: Context): MediaMetadataCompat {
    try {
      val coverUri = getCoverUri(ctx)
      val safeTitle = displayTitle ?: "CharcuterieShelf"
      val safeAuthor = displayAuthor ?: ""

      val metadataBuilder =
              MediaMetadataCompat.Builder()
                      .putString(MediaMetadataCompat.METADATA_KEY_TITLE, safeTitle)
                      .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_TITLE, safeTitle)
                      .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_AUTHOR, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ARTIST, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_DESCRIPTION, safeAuthor)
                      .putString(MediaMetadataCompat.METADATA_KEY_MEDIA_ID, id ?: "")
                      .putString(
                              MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON_URI,
                              coverUri.toString()
                      )
      if (totalDurationMs > 0L) {
        metadataBuilder.putLong(MediaMetadataCompat.METADATA_KEY_DURATION, totalDurationMs)
      }

      // Always populate cover art URIs so Android Auto dashboard/split-screen (#1973) can resolve art,
      // and also attach the decoded Bitmap when available for immediate rendering.
      metadataBuilder
        .putString(MediaMetadataCompat.METADATA_KEY_ALBUM_ART_URI, coverUri.toString())
        .putString(MediaMetadataCompat.METADATA_KEY_ART_URI, coverUri.toString())

      if (resolvedCoverBitmap != null) {
        metadataBuilder
          .putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, resolvedCoverBitmap)
          .putBitmap(MediaMetadataCompat.METADATA_KEY_ART, resolvedCoverBitmap)
          .putBitmap(MediaMetadataCompat.METADATA_KEY_DISPLAY_ICON, resolvedCoverBitmap)
      }

      return metadataBuilder.build()
    } catch (t: Throwable) {
      Log.e("PlaybackSession", "Failed to build getMediaMetadataCompat: ${t.message}")
      return MediaMetadataCompat.Builder().build()
    }
  }

  /**
   * Resolves the cover art bitmap (local covers are decoded synchronously, server-side covers
   * are fetched asynchronously) and calls `onArtResolved` once it's available
   *
   * Returns the Job for the async fetch, or `null` if the bitmap was resolved synchronously.
   */
  @JsonIgnore
  fun resolveCoverBitmapAsync(
          ctx: Context,
          coroutineScope: CoroutineScope,
          onArtResolved: () -> Unit
  ): Job? {
    val coverUri = getCoverUri(ctx)

    // Local covers get bitmap synchronously, no async fetch needed
    if (localLibraryItem?.coverContentUrl != null) {
      try {
        resolvedCoverBitmap =
                if (Build.VERSION.SDK_INT < 28) {
                  @Suppress("DEPRECATION")
                  MediaStore.Images.Media.getBitmap(ctx.contentResolver, coverUri)
                } else {
                  val source: ImageDecoder.Source =
                          ImageDecoder.createSource(ctx.contentResolver, coverUri)
                  ImageDecoder.decodeBitmap(source)
                }
      } catch (t: Throwable) {
        Log.w("PlaybackSession", "Failed to decode local cover bitmap: ${t.message}")
      }
      try {
        onArtResolved()
      } catch (t: Throwable) {
        Log.w("PlaybackSession", "Error in onArtResolved: ${t.message}")
      }
      return null
    }

    // Server-side cover: resolve the art bitmap async
    return coroutineScope.launch {
      try {
        val bitmap = resolveUriAsBitmap(ctx, coverUri)
        bitmap?.let {
          resolvedCoverBitmap = it
          onArtResolved()
        }
      } catch (t: Throwable) {
        Log.w("PlaybackSession", "Failed to resolve server cover bitmap: ${t.message}")
      }
    }
  }

  @JsonIgnore
  fun getExoMediaMetadata(ctx: Context): MediaMetadata {
    val coverUri = getCoverUri(ctx)

    val metadataBuilder =
            MediaMetadata.Builder()
                    .setTitle(displayTitle)
                    .setDisplayTitle(displayTitle)
                    .setArtist(displayAuthor)
                    .setAlbumArtist(displayAuthor)
                    .setSubtitle(displayAuthor)
                    .setAlbumTitle(displayAuthor)
                    .setDescription(displayAuthor)
                    .setArtworkUri(coverUri)
                    .setMediaType(MediaMetadata.MEDIA_TYPE_AUDIO_BOOK)

    return metadataBuilder.build()
  }

  @JsonIgnore
  fun getMediaItems(ctx: Context): List<MediaItem> {
    val mediaItems: MutableList<MediaItem> = mutableListOf()

    for (audioTrack in audioTracks) {
      val mediaMetadata = this.getExoMediaMetadata(ctx)
      val mediaUri = this.getContentUri(audioTrack)
      val mimeType = audioTrack.mimeType

      val queueItem = getQueueItem(audioTrack) // Queue item used in exo player CastManager
      val mediaItem =
              MediaItem.Builder()
                      .setUri(mediaUri)
                      .setTag(queueItem)
                      .setMediaMetadata(mediaMetadata)
                      .setMimeType(mimeType)
                      .build()
      mediaItems.add(mediaItem)
    }
    return mediaItems
  }

  @JsonIgnore
  fun getCastMediaMetadata(audioTrack: AudioTrack): com.google.android.gms.cast.MediaMetadata {
    val castMetadata =
            com.google.android.gms.cast.MediaMetadata(
                    com.google.android.gms.cast.MediaMetadata.MEDIA_TYPE_AUDIOBOOK_CHAPTER
            )

    // As of v2.17.0 token is not needed with cover image requests
    val coverUri = if (checkIsServerVersionGte("2.17.0")) {
      Uri.parse("$activeServerAddress/api/items/$libraryItemId/cover")
    } else {
      Uri.parse("$activeServerAddress/api/items/$libraryItemId/cover?token=${DeviceManager.token}")
    }

    // Cast always uses server cover uri
    coverPath?.let {
      castMetadata.addImage(WebImage(coverUri))
    }

    castMetadata.putString(com.google.android.gms.cast.MediaMetadata.KEY_TITLE, displayTitle ?: "")
    castMetadata.putString(
            com.google.android.gms.cast.MediaMetadata.KEY_ARTIST,
            displayAuthor ?: ""
    )
    castMetadata.putString(
            com.google.android.gms.cast.MediaMetadata.KEY_ALBUM_TITLE,
            displayAuthor ?: ""
    )
    castMetadata.putString(
            com.google.android.gms.cast.MediaMetadata.KEY_CHAPTER_TITLE,
            audioTrack.title
    )

    castMetadata.putInt(
            com.google.android.gms.cast.MediaMetadata.KEY_TRACK_NUMBER,
            audioTrack.index
    )
    return castMetadata
  }

  @JsonIgnore
  fun getQueueItem(audioTrack: AudioTrack): MediaQueueItem {
    val castMetadata = getCastMediaMetadata(audioTrack)

    val mediaUri = getContentUri(audioTrack)

    val mediaInfo =
            MediaInfo.Builder(mediaUri.toString())
                    .apply {
                      setContentUrl(mediaUri.toString())
                      setContentType(audioTrack.mimeType ?: "")
                      setMetadata(castMetadata)
                      setStreamType(MediaInfo.STREAM_TYPE_BUFFERED)
                    }
                    .build()

    return MediaQueueItem.Builder(mediaInfo)
            .apply { setPlaybackDuration(audioTrack.duration) }
            .build()
  }

  @JsonIgnore
  fun clone(): PlaybackSession {
    return PlaybackSession(
            id,
            userId,
            libraryItemId,
            episodeId,
            mediaType,
            mediaMetadata,
            deviceInfo,
            chapters,
            displayTitle,
            displayAuthor,
            coverPath,
            duration,
            playMethod,
            startedAt,
            updatedAt,
            timeListening,
            audioTracks,
            currentTime,
            libraryItem,
            localLibraryItem,
            localEpisodeId,
            serverConnectionConfigId,
            serverAddress,
            mediaPlayer
    )
  }

  @JsonIgnore
  fun syncData(syncData: MediaProgressSyncData) {
    timeListening += syncData.timeListened
    updatedAt = System.currentTimeMillis()
    currentTime = syncData.currentTime
  }

  @JsonIgnore
  fun getNewLocalMediaProgress(): LocalMediaProgress {
    return LocalMediaProgress(
            localMediaProgressId,
            localLibraryItemId,
            localEpisodeId,
            getTotalDuration(),
            progress,
            currentTime,
            false,
            null,
            null,
            updatedAt,
            startedAt,
            null,
            serverConnectionConfigId,
            serverAddress,
            userId,
            libraryItemId,
            episodeId
    )
  }
}
