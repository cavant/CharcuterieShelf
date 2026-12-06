package com.audiobookshelf.app

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.util.Log
import android.view.ViewGroup
import android.view.WindowInsets
import android.webkit.WebView
import androidx.core.app.ActivityCompat
import androidx.core.view.updateLayoutParams
import com.anggrayudi.storage.SimpleStorage
import com.anggrayudi.storage.SimpleStorageHelper
import com.audiobookshelf.app.managers.DbManager
import com.audiobookshelf.app.player.PlayerNotificationService
import com.audiobookshelf.app.plugins.AbsAdRemover
import com.audiobookshelf.app.plugins.AbsAppUpdater
import com.audiobookshelf.app.plugins.AbsAudioPlayer
import com.audiobookshelf.app.plugins.AbsDatabase
import com.audiobookshelf.app.plugins.AbsDownloader
import com.audiobookshelf.app.plugins.AbsFileSystem
import com.audiobookshelf.app.plugins.AbsLogger
import com.audiobookshelf.app.plugins.AbsPodcastSync
import com.audiobookshelf.app.plugins.AbsThemePlugin
import androidx.core.content.ContextCompat
import com.getcapacitor.BridgeActivity


class MainActivity : BridgeActivity() {
  private val tag = "MainActivity"

  private var mBounded = false
  lateinit var foregroundService : PlayerNotificationService
  private lateinit var mConnection : ServiceConnection

  var pluginCallback : (() -> Unit)? = null

  val storageHelper = SimpleStorageHelper(this)
  val storage = SimpleStorage(this)

  val REQUEST_PERMISSIONS = 1

  public override fun onCreate(savedInstanceState: Bundle?) {
    DbManager.initialize(applicationContext)

    registerPlugin(AbsAudioPlayer::class.java)
    registerPlugin(AbsDownloader::class.java)
    registerPlugin(AbsFileSystem::class.java)
    registerPlugin(AbsDatabase::class.java)
    registerPlugin(AbsLogger::class.java)
    registerPlugin(AbsThemePlugin::class.java)
    registerPlugin(AbsAppUpdater::class.java)
    registerPlugin(AbsPodcastSync::class.java)
    registerPlugin(AbsAdRemover::class.java)

    super.onCreate(savedInstanceState)
    Log.d(tag, "onCreate")

    // Update the margins to handle edge-to-edge enforced in SDK 35
    // See: https://developer.android.com/develop/ui/views/layout/edge-to-edge
    try {
      val webView: WebView? = bridge?.webView ?: findViewById(R.id.webview)
      webView?.setOnApplyWindowInsetsListener { v, insets ->
        try {
          val (left, top, right, bottom) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val sysInsets = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.ime())
            Log.d(tag, "safe sysInsets+ime: $sysInsets")
            arrayOf(sysInsets.left, sysInsets.top, sysInsets.right, sysInsets.bottom)
          } else {
            arrayOf(
              insets.systemWindowInsetLeft,
              insets.systemWindowInsetTop,
              insets.systemWindowInsetRight,
              insets.systemWindowInsetBottom
            )
          }

          // Inject as CSS variables
          // NOTE: Possibly able to use in the future to support edge-to-edge better.
          val js = """
            if (document && document.documentElement) {
              document.documentElement.style.setProperty('--safe-area-inset-top', '${top}px');
              document.documentElement.style.setProperty('--safe-area-inset-bottom', '${bottom}px');
              document.documentElement.style.setProperty('--safe-area-inset-left', '${left}px');
              document.documentElement.style.setProperty('--safe-area-inset-right', '${right}px');
            }
          """.trimIndent()
          webView.evaluateJavascript(js, null)

          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
              val accent1 = ContextCompat.getColor(this, android.R.color.system_accent1_500)
              val accent1Light = ContextCompat.getColor(this, android.R.color.system_accent1_200)
              val neutral900 = ContextCompat.getColor(this, android.R.color.system_neutral1_900)
              val neutral800 = ContextCompat.getColor(this, android.R.color.system_neutral1_800)
              val neutral700 = ContextCompat.getColor(this, android.R.color.system_neutral1_700)
              val neutral100 = ContextCompat.getColor(this, android.R.color.system_neutral1_100)
              val neutral500 = ContextCompat.getColor(this, android.R.color.system_neutral2_500)

              fun toRgb(c: Int) = "${(c shr 16) and 0xFF} ${(c shr 8) and 0xFF} ${c and 0xFF}"

              val dynamicJs = """
                if (document && document.documentElement) {
                  document.documentElement.style.setProperty('--dynamic-accent', '${toRgb(accent1)}');
                  document.documentElement.style.setProperty('--dynamic-accent-light', '${toRgb(accent1Light)}');
                  document.documentElement.style.setProperty('--dynamic-bg', '${toRgb(neutral900)}');
                  document.documentElement.style.setProperty('--dynamic-primary', '${toRgb(neutral800)}');
                  document.documentElement.style.setProperty('--dynamic-secondary', '${toRgb(neutral700)}');
                  document.documentElement.style.setProperty('--dynamic-border', '${toRgb(neutral700)}');
                  document.documentElement.style.setProperty('--dynamic-fg', '${toRgb(neutral100)}');
                  document.documentElement.style.setProperty('--dynamic-fg-muted', '${toRgb(neutral500)}');
                }
              """.trimIndent()
              webView.evaluateJavascript(dynamicJs, null)
            } catch (e: Throwable) {
              Log.e(tag, "Failed to inject dynamic colors", e)
            }
          }

          // Set margins
          v.updateLayoutParams<ViewGroup.MarginLayoutParams> {
            leftMargin = left
            bottomMargin = bottom
            rightMargin = right
            topMargin = top
          }
        } catch (t: Throwable) {
          Log.e(tag, "Error in onApplyWindowInsets", t)
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          WindowInsets.CONSUMED
        } else {
          insets
        }
      }
    } catch (t: Throwable) {
      Log.e(tag, "Error configuring webView insets listener", t)
    }

    try {
      requestNeededPermissions()
    } catch (t: Throwable) {
      Log.e(tag, "Error in requestNeededPermissions", t)
    }
  }

  private fun requestNeededPermissions() {
    val needed = mutableListOf<String>()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      if (ActivityCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
        needed.add(Manifest.permission.POST_NOTIFICATIONS)
      }
      if (ActivityCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_AUDIO) != PackageManager.PERMISSION_GRANTED) {
        needed.add(Manifest.permission.READ_MEDIA_AUDIO)
      }
    } else {
      if (ActivityCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
        needed.add(Manifest.permission.READ_EXTERNAL_STORAGE)
      }
    }
    if (needed.isNotEmpty()) {
      ActivityCompat.requestPermissions(this, needed.toTypedArray(), REQUEST_PERMISSIONS)
    }
  }

  override fun onDestroy() {
    if (mBounded && ::mConnection.isInitialized) {
      try {
        unbindService(mConnection)
      } catch (t: Throwable) {
        Log.w(tag, "Failed to unbind service in onDestroy: ${t.message}")
      }
      mBounded = false
    }
    super.onDestroy()
  }

  override fun onPostCreate(savedInstanceState: Bundle?) {
    super.onPostCreate(savedInstanceState)
    Log.d(tag, "onPostCreate MainActivity")

    mConnection = object : ServiceConnection {
      override fun onServiceDisconnected(name: ComponentName) {
        Log.w(tag, "Service Disconnected $name")
        mBounded = false
      }

      override fun onServiceConnected(name: ComponentName, service: IBinder) {
        Log.d(tag, "Service Connected $name")

        mBounded = true
        try {
          val mLocalBinder = service as PlayerNotificationService.LocalBinder
          foregroundService = mLocalBinder.getService()

          // Let NativeAudio know foreground service is ready and setup event listener
          pluginCallback?.invoke()
        } catch (t: Throwable) {
          Log.e(tag, "Error initializing foregroundService in onServiceConnected", t)
        }
      }
    }

    Intent(this, PlayerNotificationService::class.java).also { intent ->
      Log.d(tag, "Binding PlayerNotificationService")
      bindService(intent, mConnection, Context.BIND_AUTO_CREATE)
    }
  }

  fun isPlayerNotificationServiceInitialized():Boolean {
    return ::foregroundService.isInitialized
  }

  fun stopMyService() {
    if (mBounded && ::mConnection.isInitialized) {
      try {
        unbindService(mConnection)
      } catch (t: Throwable) {
        Log.w(tag, "Failed to unbind service", t)
      }
      mBounded = false
    }
    try {
      val stopIntent = Intent(this, PlayerNotificationService::class.java)
      stopService(stopIntent)
    } catch (t: Throwable) {
      Log.w(tag, "Failed to stop service", t)
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    try {
      storageHelper.onSaveInstanceState(outState)
    } catch (t: Throwable) {
      Log.e(tag, "Error saving storageHelper state", t)
    }
    super.onSaveInstanceState(outState)
  }

  override fun onRestoreInstanceState(savedInstanceState: Bundle) {
    super.onRestoreInstanceState(savedInstanceState)
    try {
      storageHelper.onRestoreInstanceState(savedInstanceState)
    } catch (t: Throwable) {
      Log.e(tag, "Error restoring storageHelper state", t)
    }
  }

  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    try {
      // Mandatory for Activity, but not for Fragment & ComponentActivity
      storageHelper.storage.onActivityResult(requestCode, resultCode, data)
    } catch (t: Throwable) {
      Log.e(tag, "Error handling onActivityResult in storageHelper", t)
    }
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    Log.d(tag, "onRequestPermissionResult $requestCode")
    try {
      permissions.forEach { Log.d(tag, "PERMISSION $it") }
      grantResults.forEach { Log.d(tag, "GRANTREUSLTS $it") }
      // Mandatory for Activity, but not for Fragment & ComponentActivity
      storageHelper.onRequestPermissionsResult(requestCode, permissions, grantResults)
    } catch (t: Throwable) {
      Log.e(tag, "Error handling onRequestPermissionsResult in storageHelper", t)
    }
  }
}
