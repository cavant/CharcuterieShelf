package com.audiobookshelf.app.player

import com.google.android.exoplayer2.C
import com.google.android.exoplayer2.audio.AudioProcessor
import com.google.android.exoplayer2.audio.BaseAudioProcessor
import java.nio.ByteBuffer

/**
 * Live-toggleable stereo-to-mono PCM 16-bit audio processor for single-earbud listening.
 * Keeps output format identical to stereo input so toggling requires no pipeline rebuild.
 */
class MonoDownmixAudioProcessor : BaseAudioProcessor() {
  @Volatile
  var monoEnabled: Boolean = false

  override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT || inputAudioFormat.channelCount != 2) {
      return AudioProcessor.AudioFormat.NOT_SET
    }
    return inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val remaining = inputBuffer.remaining()
    if (remaining <= 0) return

    val out = replaceOutputBuffer(remaining)
    out.order(inputBuffer.order())
    if (!monoEnabled) {
      out.put(inputBuffer)
      out.flip()
      return
    }

    var pos = inputBuffer.position()
    val limit = inputBuffer.limit()
    while (pos + 3 < limit) {
      val left = inputBuffer.getShort(pos).toInt()
      val right = inputBuffer.getShort(pos + 2).toInt()
      val mono = ((left + right) / 2).toShort()
      out.putShort(mono)
      out.putShort(mono)
      pos += 4
    }
    while (pos < limit) {
      out.put(inputBuffer.get(pos))
      pos += 1
    }
    inputBuffer.position(limit)
    out.flip()
  }
}
