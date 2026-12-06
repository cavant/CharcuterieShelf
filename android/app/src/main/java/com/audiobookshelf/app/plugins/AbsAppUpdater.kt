package com.audiobookshelf.app.plugins

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.util.Log
import androidx.core.content.FileProvider
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.io.FileOutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response

@CapacitorPlugin(name = "AbsAppUpdater")
class AbsAppUpdater : Plugin() {
  private val tag = "AbsAppUpdater"
  private val updaterScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  private val allowedHosts = setOf(
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "github-releases.githubusercontent.com",
    "cavant.github.io"
  )

  private val sha256Regex = Regex("^[a-fA-F0-9]{64}$")

  private val httpClient = OkHttpClient.Builder()
    .connectTimeout(30, TimeUnit.SECONDS)
    .readTimeout(60, TimeUnit.SECONDS)
    .followRedirects(false)
    .followSslRedirects(false)
    .build()

  override fun handleOnDestroy() {
    super.handleOnDestroy()
    updaterScope.cancel()
  }

  private fun validateAllowedHttpsUrl(rawUrl: String): HttpUrl? {
    val parsed = rawUrl.toHttpUrlOrNull() ?: return null
    if (!parsed.scheme.equals("https", ignoreCase = true)) return null
    if (!allowedHosts.contains(parsed.host.lowercase())) return null
    return parsed
  }

  private fun sanitizeApkFileName(rawName: String?): String {
    val base = rawName?.let { File(it).name }?.replace(Regex("[^A-Za-z0-9._-]"), "_") ?: ""
    if (base.isBlank() || base == "." || base == "..") {
      return "CharcuterieShelf-update.apk"
    }
    return if (base.endsWith(".apk", ignoreCase = true)) base else "$base.apk"
  }

  private fun isContainedInDir(file: File, dir: File): Boolean {
    val dirCanonical = dir.canonicalPath.trimEnd(File.separatorChar) + File.separatorChar
    return file.canonicalPath.startsWith(dirCanonical)
  }

  private fun executeWithValidatedRedirects(initialUrl: HttpUrl, maxRedirects: Int = 5): Response {
    var currentUrl = initialUrl
    for (hop in 0..maxRedirects) {
      val request = Request.Builder()
        .url(currentUrl)
        .header("User-Agent", "CharcuterieShelf-AppUpdater")
        .build()
      val response = httpClient.newCall(request).execute()
      if (response.code in listOf(301, 302, 303, 307, 308)) {
        val location = response.header("Location")
        response.close()
        if (location.isNullOrBlank()) {
          throw IllegalStateException("Redirect missing Location header")
        }
        val resolved = currentUrl.resolve(location)
          ?: throw IllegalStateException("Malformed redirect URL")
        if (!resolved.scheme.equals("https", ignoreCase = true) || !allowedHosts.contains(resolved.host.lowercase())) {
          throw SecurityException("Blocked redirect to untrusted host: ${resolved.host}")
        }
        currentUrl = resolved
      } else {
        return response
      }
    }
    throw IllegalStateException("Too many redirects while downloading update")
  }

  @PluginMethod
  fun canRequestPackageInstalls(call: PluginCall) {
    val canInstall = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.packageManager.canRequestPackageInstalls()
    } else {
      true
    }
    val ret = JSObject()
    ret.put("canInstall", canInstall)
    call.resolve(ret)
  }

  @PluginMethod
  fun openInstallPermissionSettings(call: PluginCall) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
        data = Uri.parse("package:${context.packageName}")
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      activity.startActivity(intent)
    }
    call.resolve()
  }

  @PluginMethod
  fun installApk(call: PluginCall) {
    val filePath = call.getString("filePath")
    if (filePath.isNullOrEmpty()) {
      return call.reject("filePath is required")
    }

    val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir
    val apkFile = File(filePath)
    val allowed = isContainedInDir(apkFile, downloadDir) || isContainedInDir(apkFile, context.filesDir)
    if (!allowed) {
      return call.reject("APK path is outside permitted app storage")
    }
    if (!apkFile.exists()) {
      return call.reject("APK file does not exist at $filePath")
    }

    launchInstaller(apkFile, call, null, false)
  }

  @PluginMethod
  fun downloadAndInstall(call: PluginCall) {
    val url = call.getString("url")
    if (url.isNullOrEmpty()) {
      return call.reject("Download URL is required")
    }
    val validatedUrl = validateAllowedHttpsUrl(url)
      ?: return call.reject("Untrusted update download URL")

    val expectedSha256Raw = call.getString("expectedSha256")?.trim()
    val expectedSha256 = if (expectedSha256Raw.isNullOrEmpty()) null else expectedSha256Raw.lowercase()
    if (expectedSha256 != null && !sha256Regex.matches(expectedSha256)) {
      return call.reject("Invalid expectedSha256 digest format")
    }

    val safeFileName = sanitizeApkFileName(call.getString("fileName"))

    updaterScope.launch {
      val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: context.filesDir
      val apkFile = File(downloadDir, safeFileName)
      if (!isContainedInDir(apkFile, downloadDir)) {
        call.reject("Invalid APK destination path")
        return@launch
      }

      try {
        if (apkFile.exists()) {
          apkFile.delete()
        }

        executeWithValidatedRedirects(validatedUrl).use { response ->
          val body = response.body
          if (!response.isSuccessful || body == null) {
            call.reject("Failed to download update: HTTP ${response.code}")
            return@launch
          }

          val contentLength = body.contentLength()
          val digest = MessageDigest.getInstance("SHA-256")
          val buffer = ByteArray(8192)
          var totalBytesRead = 0L
          var lastEmittedPercent = -1

          body.byteStream().use { inputStream ->
            FileOutputStream(apkFile).use { outputStream ->
              var bytesRead: Int
              while (inputStream.read(buffer).also { bytesRead = it } != -1) {
                outputStream.write(buffer, 0, bytesRead)
                digest.update(buffer, 0, bytesRead)
                totalBytesRead += bytesRead

                if (contentLength > 0L) {
                  val progress = ((totalBytesRead * 100L) / contentLength).toInt().coerceIn(0, 100)
                  if (progress != lastEmittedPercent) {
                    lastEmittedPercent = progress
                    val progressObj = JSObject().apply {
                      put("progress", progress)
                      put("bytesDownloaded", totalBytesRead)
                      put("totalBytes", contentLength)
                    }
                    notifyListeners("downloadProgress", progressObj)
                  }
                }
              }
              outputStream.flush()
            }
          }

          val actualSha256 = digest.digest().joinToString("") { "%02x".format(it) }
          if (expectedSha256 != null && actualSha256 != expectedSha256) {
            apkFile.delete()
            Log.e(tag, "SHA-256 mismatch: expected=$expectedSha256 actual=$actualSha256")
            call.reject("Update integrity check failed (SHA-256 mismatch)")
            return@launch
          }

          Log.d(tag, "Update downloaded to ${apkFile.absolutePath} (${apkFile.length()} bytes, sha256=$actualSha256)")

          notifyListeners("downloadProgress", JSObject().apply {
            put("progress", 100)
            put("bytesDownloaded", apkFile.length())
            put("totalBytes", apkFile.length())
          })

          activity.runOnUiThread {
            launchInstaller(apkFile, call, actualSha256, expectedSha256 != null)
          }
        }
      } catch (e: Exception) {
        if (apkFile.exists()) {
          apkFile.delete()
        }
        Log.e(tag, "Error downloading update", e)
        call.reject("Download failed: ${e.message}")
      }
    }
  }

  private fun launchInstaller(apkFile: File, call: PluginCall, sha256: String?, sha256Verified: Boolean) {
    try {
      val authority = "${context.packageName}.fileprovider"
      val contentUri = FileProvider.getUriForFile(context, authority, apkFile)

      val installIntent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(contentUri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }

      context.startActivity(installIntent)
      val res = JSObject().apply {
        put("success", true)
        put("filePath", apkFile.absolutePath)
        if (sha256 != null) put("sha256", sha256)
        put("sha256Verified", sha256Verified)
      }
      call.resolve(res)
    } catch (e: Exception) {
      Log.e(tag, "Error launching package installer", e)
      call.reject("Failed to open package installer: ${e.message}")
    }
  }
}
