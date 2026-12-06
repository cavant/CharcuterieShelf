package com.audiobookshelf.app.media

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.BufferedOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer

/**
 * Lossless native Android audio slicer for removing ad segments from downloaded podcast episodes.
 * - MP3: frame-level MPEG-1/2/2.5 Layer III stream copy (preserves ID3v2, strips stale Xing/Info/VBRI header).
 * - M4A/MP4/AAC: zero-reencode MediaExtractor + MediaMuxer sample copy with monotonically shifted timestamps.
 */
object AudioAdSlicer {

  data class CutRangeUs(val startUs: Long, val endUs: Long)

  data class SliceResult(
    val outputFile: File,
    val originalDurationSec: Double,
    val newDurationSec: Double,
    val removedSeconds: Double,
    val format: String
  )

  fun normalizeCutsUs(cutsSec: List<Pair<Double, Double>>): List<CutRangeUs> {
    val sorted = cutsSec
      .mapNotNull { (s, e) ->
        if (!s.isFinite() || !e.isFinite() || e <= s) null
        else CutRangeUs((s.coerceAtLeast(0.0) * 1_000_000.0).toLong(), (e.coerceAtLeast(0.0) * 1_000_000.0).toLong())
      }
      .sortedBy { it.startUs }

    if (sorted.isEmpty()) return emptyList()
    val merged = mutableListOf(sorted[0])
    for (i in 1 until sorted.size) {
      val cur = sorted[i]
      val prev = merged.last()
      if (cur.startUs <= prev.endUs) {
        merged[merged.lastIndex] = CutRangeUs(prev.startUs, maxOf(prev.endUs, cur.endUs))
      } else {
        merged.add(cur)
      }
    }
    return merged
  }

  fun sliceAudioFile(
    inputFile: File,
    mimeType: String?,
    cutsSec: List<Pair<Double, Double>>,
    outputFile: File
  ): SliceResult {
    val cutsUs = normalizeCutsUs(cutsSec)
    require(cutsUs.isNotEmpty()) { "At least one valid cut range is required" }

    val lowerName = inputFile.name.lowercase()
    val lowerMime = (mimeType ?: "").lowercase()
    val isMp3 = lowerMime.contains("mpeg") || lowerMime.contains("mp3") || lowerName.endsWith(".mp3")

    return if (isMp3) {
      sliceMp3Lossless(inputFile, cutsUs, outputFile)
    } else {
      sliceWithMediaMuxer(inputFile, cutsUs, outputFile)
    }
  }

  private fun isTimeInCut(timeUs: Long, cutsUs: List<CutRangeUs>): Boolean {
    for (cut in cutsUs) {
      if (timeUs in cut.startUs until cut.endUs) return true
      if (timeUs < cut.startUs) return false
    }
    return false
  }

  private fun cumulativeCutBefore(timeUs: Long, cutsUs: List<CutRangeUs>): Long {
    var removed = 0L
    for (cut in cutsUs) {
      if (timeUs >= cut.endUs) {
        removed += (cut.endUs - cut.startUs)
      } else if (timeUs > cut.startUs) {
        removed += (timeUs - cut.startUs)
        break
      } else {
        break
      }
    }
    return removed
  }

  private fun sliceWithMediaMuxer(
    inputFile: File,
    cutsUs: List<CutRangeUs>,
    outputFile: File
  ): SliceResult {
    val extractor = MediaExtractor()
    var muxer: MediaMuxer? = null
    try {
      extractor.setDataSource(inputFile.absolutePath)
      var audioTrackIndex = -1
      var audioFormat: MediaFormat? = null
      for (i in 0 until extractor.trackCount) {
        val fmt = extractor.getTrackFormat(i)
        val mime = fmt.getString(MediaFormat.KEY_MIME) ?: ""
        if (mime.startsWith("audio/")) {
          audioTrackIndex = i
          audioFormat = fmt
          break
        }
      }
      require(audioTrackIndex >= 0 && audioFormat != null) { "No audio track found in ${inputFile.name}" }

      extractor.selectTrack(audioTrackIndex)
      val origDurationUs = if (audioFormat.containsKey(MediaFormat.KEY_DURATION)) {
        audioFormat.getLong(MediaFormat.KEY_DURATION)
      } else 0L

      val maxInputSize = if (audioFormat.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        audioFormat.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE).coerceAtLeast(256 * 1024)
      } else {
        256 * 1024
      }

      muxer = MediaMuxer(outputFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      val muxTrackIndex = muxer.addTrack(audioFormat)
      muxer.start()

      val buffer = ByteBuffer.allocate(maxInputSize)
      val bufferInfo = MediaCodec.BufferInfo()
      var lastWrittenPtsUs = -1L
      var maxOrigPtsUs = origDurationUs

      while (true) {
        buffer.clear()
        val sampleSize = extractor.readSampleData(buffer, 0)
        if (sampleSize < 0) break

        val sampleTimeUs = extractor.sampleTime
        if (sampleTimeUs > maxOrigPtsUs) maxOrigPtsUs = sampleTimeUs

        if (!isTimeInCut(sampleTimeUs, cutsUs)) {
          val shiftedPtsUs = (sampleTimeUs - cumulativeCutBefore(sampleTimeUs, cutsUs)).coerceAtLeast(0L)
          val monotonicPtsUs = if (lastWrittenPtsUs >= 0L && shiftedPtsUs <= lastWrittenPtsUs) {
            lastWrittenPtsUs + 1L
          } else {
            shiftedPtsUs
          }
          bufferInfo.offset = 0
          bufferInfo.size = sampleSize
          bufferInfo.presentationTimeUs = monotonicPtsUs
          bufferInfo.flags = extractor.sampleFlags
          muxer.writeSampleData(muxTrackIndex, buffer, bufferInfo)
          lastWrittenPtsUs = monotonicPtsUs
        }

        extractor.advance()
      }

      muxer.stop()
      muxer.release()
      muxer = null

      val origSec = maxOrigPtsUs / 1_000_000.0
      val newSec = if (lastWrittenPtsUs > 0L) lastWrittenPtsUs / 1_000_000.0 else 0.0
      val removedSec = (origSec - newSec).coerceAtLeast(0.0)
      return SliceResult(outputFile, origSec, newSec, removedSec, "m4a")
    } finally {
      try { muxer?.release() } catch (_: Throwable) {}
      try { extractor.release() } catch (_: Throwable) {}
    }
  }

  private val BITRATE_MPEG1_L3 = intArrayOf(0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0)
  private val BITRATE_MPEG2_L3 = intArrayOf(0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0)
  private val SAMPLE_RATE_MPEG1 = intArrayOf(44100, 48000, 32000, 0)
  private val SAMPLE_RATE_MPEG2 = intArrayOf(22050, 24000, 16000, 0)
  private val SAMPLE_RATE_MPEG25 = intArrayOf(11025, 12000, 8000, 0)

  private fun containsVbrHeaderTag(frame: ByteArray): Boolean {
    val limit = minOf(frame.size - 4, 180)
    for (i in 4..limit) {
      if ((frame[i] == 'X'.code.toByte() && frame[i + 1] == 'i'.code.toByte() && frame[i + 2] == 'n'.code.toByte() && frame[i + 3] == 'g'.code.toByte()) ||
          (frame[i] == 'I'.code.toByte() && frame[i + 1] == 'n'.code.toByte() && frame[i + 2] == 'f'.code.toByte() && frame[i + 3] == 'o'.code.toByte()) ||
          (frame[i] == 'V'.code.toByte() && frame[i + 1] == 'B'.code.toByte() && frame[i + 2] == 'R'.code.toByte() && frame[i + 3] == 'I'.code.toByte())) {
        return true
      }
    }
    return false
  }

  private fun sliceMp3Lossless(
    inputFile: File,
    cutsUs: List<CutRangeUs>,
    outputFile: File
  ): SliceResult {
    var currentTimeUs = 0.0
    var keptDurationUs = 0.0
    var frameIndex = 0

    RandomAccessFile(inputFile, "r").use { raf ->
      val fileLen = raf.length()
      var offset = 0L
      var id3End = 0L

      // Preserve leading ID3v2 tag if present (streamed in 8 KB chunks)
      if (fileLen >= 10L) {
        val id3Header = ByteArray(10)
        raf.seek(0L)
        raf.readFully(id3Header)
        if (id3Header[0] == 'I'.code.toByte() && id3Header[1] == 'D'.code.toByte() && id3Header[2] == '3'.code.toByte()) {
          val syncSafeSize =
            ((id3Header[6].toInt() and 0x7F) shl 21) or
            ((id3Header[7].toInt() and 0x7F) shl 14) or
            ((id3Header[8].toInt() and 0x7F) shl 7) or
            (id3Header[9].toInt() and 0x7F)
          val hasFooter = (id3Header[5].toInt() and 0x10) != 0
          id3End = (10L + syncSafeSize.toLong() + if (hasFooter) 10L else 0L).coerceAtMost(fileLen)
          offset = id3End
        }
      }

      BufferedOutputStream(FileOutputStream(outputFile)).use { out ->
        if (id3End > 0L) {
          raf.seek(0L)
          val chunk = ByteArray(8192)
          var remaining = id3End
          while (remaining > 0L) {
            val toRead = minOf(chunk.size.toLong(), remaining).toInt()
            val read = raf.read(chunk, 0, toRead)
            if (read <= 0) break
            out.write(chunk, 0, read)
            remaining -= read.toLong()
          }
        }

        val headerBuf = ByteArray(4)
        while (offset + 4L <= fileLen) {
          raf.seek(offset)
          if (raf.read(headerBuf, 0, 4) < 4) break

          val b0 = headerBuf[0].toInt() and 0xFF
          val b1 = headerBuf[1].toInt() and 0xFF
          val b2 = headerBuf[2].toInt() and 0xFF

          // Check 11-bit frame sync (0xFFE)
          if (b0 != 0xFF || (b1 and 0xE0) != 0xE0) {
            offset++
            continue
          }

          val versionBits = (b1 shr 3) and 0x03 // 3=MPEG1, 2=MPEG2, 0=MPEG2.5
          val layerBits = (b1 shr 1) and 0x03   // 1=Layer III
          val bitrateIdx = (b2 shr 4) and 0x0F
          val sampleRateIdx = (b2 shr 2) and 0x03
          val padding = (b2 shr 1) and 0x01

          if (versionBits == 1 || layerBits != 1 || bitrateIdx == 0 || bitrateIdx == 15 || sampleRateIdx == 3) {
            offset++
            continue
          }

          val isMpeg1 = versionBits == 3
          val bitrateKbps = if (isMpeg1) BITRATE_MPEG1_L3[bitrateIdx] else BITRATE_MPEG2_L3[bitrateIdx]
          val sampleRate = when (versionBits) {
            3 -> SAMPLE_RATE_MPEG1[sampleRateIdx]
            2 -> SAMPLE_RATE_MPEG2[sampleRateIdx]
            else -> SAMPLE_RATE_MPEG25[sampleRateIdx]
          }
          if (bitrateKbps <= 0 || sampleRate <= 0) {
            offset++
            continue
          }

          val samplesPerFrame = if (isMpeg1) 1152 else 576
          val frameSize = ((samplesPerFrame / 8) * bitrateKbps * 1000) / sampleRate + padding
          if (frameSize < 4 || offset + frameSize.toLong() > fileLen) {
            break
          }

          val frameBytes = ByteArray(frameSize)
          System.arraycopy(headerBuf, 0, frameBytes, 0, 4)
          if (frameSize > 4) {
            raf.readFully(frameBytes, 4, frameSize - 4)
          }
          val frameDurationUs = (samplesPerFrame * 1_000_000.0) / sampleRate

          // Drop leading Xing/Info/VBRI header frame so players recalculate duration accurately
          if (frameIndex == 0 && containsVbrHeaderTag(frameBytes)) {
            offset += frameSize.toLong()
            frameIndex++
            continue
          }

          val frameMidUs = (currentTimeUs + frameDurationUs / 2.0).toLong()
          if (!isTimeInCut(frameMidUs, cutsUs)) {
            out.write(frameBytes)
            keptDurationUs += frameDurationUs
          }

          currentTimeUs += frameDurationUs
          offset += frameSize.toLong()
          frameIndex++
        }
        out.flush()
      }
    }

    val origSec = currentTimeUs / 1_000_000.0
    val newSec = keptDurationUs / 1_000_000.0
    val removedSec = (origSec - newSec).coerceAtLeast(0.0)
    return SliceResult(outputFile, origSec, newSec, removedSec, "mp3")
  }
}
