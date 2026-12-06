package com.audiobookshelf.app.plugins

import android.app.AlertDialog
import android.content.Context
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.documentfile.provider.DocumentFile
import com.anggrayudi.storage.SimpleStorage
import com.anggrayudi.storage.callback.FolderPickerCallback
import com.anggrayudi.storage.callback.StorageAccessCallback
import com.anggrayudi.storage.file.*
import com.audiobookshelf.app.MainActivity
import com.audiobookshelf.app.data.LocalFolder
import com.audiobookshelf.app.device.DeviceManager
import com.fasterxml.jackson.core.json.JsonReadFeature
import com.fasterxml.jackson.module.kotlin.jacksonObjectMapper
import com.getcapacitor.*
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File

@CapacitorPlugin(name = "AbsFileSystem")
class AbsFileSystem : Plugin() {
  private val TAG = "AbsFileSystem"
  private val tag = "AbsFileSystem"
  private var jacksonMapper =
          jacksonObjectMapper()
                  .enable(JsonReadFeature.ALLOW_UNESCAPED_CONTROL_CHARS.mappedFeature())

  lateinit var mainActivity: MainActivity

  override fun load() {
    mainActivity = (activity as MainActivity)

    mainActivity.storage.storageAccessCallback =
            object : StorageAccessCallback {
              override fun onRootPathNotSelected(
                      requestCode: Int,
                      rootPath: String,
                      uri: Uri,
                      selectedStorageType: StorageType,
                      expectedStorageType: StorageType
              ) {
                Log.d(TAG, "STORAGE ACCESS CALLBACK")
              }

              override fun onCanceledByUser(requestCode: Int) {
                Log.d(TAG, "STORAGE ACCESS CALLBACK")
              }

              override fun onExpectedStorageNotSelected(
                      requestCode: Int,
                      selectedFolder: DocumentFile,
                      selectedStorageType: StorageType,
                      expectedBasePath: String,
                      expectedStorageType: StorageType
              ) {
                Log.d(TAG, "STORAGE ACCESS CALLBACK")
              }

              override fun onStoragePermissionDenied(requestCode: Int) {
                Log.d(TAG, "STORAGE ACCESS CALLBACK")
              }

              override fun onRootPathPermissionGranted(requestCode: Int, root: DocumentFile) {
                Log.d(TAG, "STORAGE ACCESS CALLBACK")
              }
            }
  }

  @PluginMethod
  fun setFolderPickerStrings(call: PluginCall) {
    mainActivity.getSharedPreferences(FOLDER_PICKER_PREFERENCES, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_WRITE_ACCESS_REQUIRED, call.getString("writeAccessRequired"))
            .putString(KEY_ALLOW, call.getString("allow"))
            .putString(KEY_CANCEL, call.getString("cancel"))
            .putString(KEY_ACCESS_DENIED, call.getString("accessDenied"))
            .putString(KEY_PERMISSION_DENIED, call.getString("permissionDenied"))
            .apply()
    call.resolve()
  }

  @PluginMethod
  fun selectFolder(call: PluginCall) {
    val mediaType = call.data.getString("mediaType", "book").toString()
    val REQUEST_CODE_SELECT_FOLDER = 6
    val REQUEST_CODE_SDCARD_ACCESS = 7

    mainActivity.storage.folderPickerCallback =
            object : FolderPickerCallback {
              override fun onFolderSelected(requestCode: Int, folder: DocumentFile) {
                Log.d(TAG, "ON FOLDER SELECTED ${folder.uri} ${folder.name}")
                val absolutePath = folder.getAbsolutePath(activity)
                val storageType = folder.getStorageType(activity)
                val basePath = folder.getBasePath(activity)
                val folderId =
                        android.util.Base64.encodeToString(
                                folder.id.toByteArray(),
                                android.util.Base64.DEFAULT
                        )

                val localFolder =
                        LocalFolder(
                                folderId,
                                folder.name ?: "",
                                folder.uri.toString(),
                                basePath,
                                absolutePath,
                                storageType.toString(),
                                mediaType
                        )

                DeviceManager.dbManager.saveLocalFolder(localFolder)
                call.resolve(JSObject(jacksonMapper.writeValueAsString(localFolder)))
              }

              override fun onStorageAccessDenied(
                      requestCode: Int,
                      folder: DocumentFile?,
                      storageType: StorageType,
                      storageId: String
              ) {
                Log.e(tag, "Storage Access Denied ${folder?.getAbsolutePath(mainActivity)}")

                val jsobj = JSObject()
                if (requestCode == REQUEST_CODE_SELECT_FOLDER) {

                  val builder: AlertDialog.Builder = AlertDialog.Builder(mainActivity)
                  builder.setMessage(folderPickerString(KEY_WRITE_ACCESS_REQUIRED, DEFAULT_WRITE_ACCESS_REQUIRED))
                  builder.setNegativeButton(folderPickerString(KEY_CANCEL, DEFAULT_CANCEL)) { _, _ ->
                    run {
                      jsobj.put("error", folderPickerString(KEY_ACCESS_DENIED, DEFAULT_ACCESS_DENIED))
                      call.resolve(jsobj)
                    }
                  }
                  builder.setPositiveButton(folderPickerString(KEY_ALLOW, DEFAULT_ALLOW)) { _, _ ->
                    mainActivity.storageHelper.requestStorageAccess(
                            REQUEST_CODE_SDCARD_ACCESS,
                            initialPath = FileFullPath(mainActivity, storageId, "")
                    )
                  }
                  builder.show()
                } else {
                  Log.d(TAG, "STORAGE ACCESS DENIED $requestCode")
                  jsobj.put("error", folderPickerString(KEY_ACCESS_DENIED, DEFAULT_ACCESS_DENIED))
                  call.resolve(jsobj)
                }
              }

              override fun onStoragePermissionDenied(requestCode: Int) {
                Log.d(TAG, "STORAGE PERMISSION DENIED $requestCode")
                val jsobj = JSObject()
                jsobj.put("error", folderPickerString(KEY_PERMISSION_DENIED, DEFAULT_PERMISSION_DENIED))
                call.resolve(jsobj)
              }
            }

    mainActivity.storage.openFolderPicker(REQUEST_CODE_SELECT_FOLDER)
  }

  @RequiresApi(Build.VERSION_CODES.R)
  @PluginMethod
  fun requestStoragePermission(call: PluginCall) {
    Log.d(TAG, "Request Storage Permissions")
    mainActivity.storageHelper.requestStorageAccess()
    call.resolve()
  }

  @PluginMethod
  fun checkStoragePermission(call: PluginCall) {
    val res: Boolean
    if (Build.VERSION.SDK_INT <= android.os.Build.VERSION_CODES.P) {
      res = SimpleStorage.hasStoragePermission(context)
      Log.d(TAG, "checkStoragePermission: Check Storage Access $res")
    } else {
      Log.d(TAG, "checkStoragePermission: Has permission on Android 10 or up")
      res = true
    }

    val jsobj = JSObject()
    jsobj.put("value", res)
    call.resolve(jsobj)
  }

  @PluginMethod
  fun checkFolderPermissions(call: PluginCall) {
    val folderUrl = call.data.getString("folderUrl", "").toString()
    Log.d(TAG, "Check Folder Permissions for $folderUrl")

    val hasAccess = SimpleStorage.hasStorageAccess(context, folderUrl, true)

    val jsobj = JSObject()
    jsobj.put("value", hasAccess)
    call.resolve(jsobj)
  }

  @PluginMethod
  fun getSDKVersion(call: PluginCall) {
    val jsObject = JSObject()
    jsObject.put("version", Build.VERSION.SDK_INT)
    call.resolve(jsObject)
  }

  @PluginMethod
  fun removeFolder(call: PluginCall) {
    val folderId = call.data.getString("folderId", "").toString()
    DeviceManager.dbManager.removeLocalFolder(folderId)
    call.resolve()
  }

  @PluginMethod
  fun removeLocalLibraryItem(call: PluginCall) {
    val localLibraryItemId = call.data.getString("localLibraryItemId", "").toString()
    DeviceManager.dbManager.removeLocalLibraryItem(localLibraryItemId)
    call.resolve()
  }

  @PluginMethod
  fun deleteItem(call: PluginCall) {
    val localLibraryItemId = call.data.getString("id", "").toString()
    val absolutePath = call.data.getString("absolutePath", "").toString()
    val contentUrl = call.data.getString("contentUrl", "").toString()
    Log.d(tag, "deleteItem $absolutePath | $contentUrl")

    // Check if should delete subfolder
    val localLibraryItem = DeviceManager.dbManager.getLocalLibraryItem(localLibraryItemId)

    val success: Boolean

    // If internal library item use File to delete
    if (localLibraryItem?.folderId?.startsWith("internal-") == true) {
      Log.d(tag, "Deleting internal library item at absolutePath $absolutePath")
      val file = File(absolutePath)
      success =
              if (file.exists()) {
                file.deleteRecursively()
              } else {
                true
              }
    } else {
      var subfolderPathToDelete = ""
      localLibraryItem?.folderId?.let { folderId ->
        val folder = DeviceManager.dbManager.getLocalFolder(folderId)
        folder?.absolutePath?.let { folderPath ->
          val splitAbsolutePath = absolutePath.split("/")
          val fullSubDir =
                  splitAbsolutePath.subList(0, splitAbsolutePath.size - 1).joinToString("/")
          if (fullSubDir != folderPath) {
            val subdirHasAnItem =
                    DeviceManager.dbManager.getLocalLibraryItems().any { _localLibraryItem ->
                      if (_localLibraryItem.id == localLibraryItemId) {
                        false
                      } else {
                        _localLibraryItem.absolutePath.startsWith(fullSubDir)
                      }
                    }
            subfolderPathToDelete = if (subdirHasAnItem) "" else fullSubDir
          }
        }
      }

      val docfile = DocumentFileCompat.fromUri(mainActivity, Uri.parse(contentUrl))
      if (docfile?.exists() == true) {
        success = docfile.delete() == true
      } else {
        Log.d(tag, "Folder $contentUrl doesn't exist")
        success = true
      }

      if (subfolderPathToDelete != "") {
        Log.d(tag, "Deleting empty subfolder at $subfolderPathToDelete")
        val docfilesub = DocumentFileCompat.fromFullPath(mainActivity, subfolderPathToDelete)
        docfilesub?.delete()
      }
    }

    if (success) {
      DeviceManager.dbManager.removeLocalLibraryItem(localLibraryItemId)
    }
    call.resolve(JSObject("{\"success\":$success}"))
  }

  @PluginMethod
  fun deleteTrackFromItem(call: PluginCall) {
    val localLibraryItemId = call.data.getString("id", "").toString()
    val trackLocalFileId = call.data.getString("trackLocalFileId", "").toString()
    val contentUrl = call.data.getString("trackContentUrl", "").toString()
    Log.d(tag, "deleteTrackFromItem $contentUrl")

    val localLibraryItem = DeviceManager.dbManager.getLocalLibraryItem(localLibraryItemId)
    if (localLibraryItem == null) {
      Log.e(tag, "deleteTrackFromItem: LLI does not exist $localLibraryItemId")
      return call.resolve(JSObject("{\"success\":false}"))
    }

    var success = false
    try {
      if (contentUrl.startsWith("file://") || contentUrl.startsWith("/")) {
        val filePath = if (contentUrl.startsWith("file://")) Uri.parse(contentUrl).path else contentUrl
        if (!filePath.isNullOrEmpty()) {
          val file = File(filePath)
          success = if (file.exists()) file.delete() else true
        }
      } else if (contentUrl.isNotEmpty()) {
        val docfile = DocumentFileCompat.fromUri(mainActivity, Uri.parse(contentUrl))
        success = docfile?.delete() == true
      } else {
        // If contentUrl is empty, consider file removed
        success = true
      }
    } catch (e: Exception) {
      Log.w(tag, "deleteTrackFromItem: Error deleting file: ${e.message}")
    }

    if (success) {
      localLibraryItem.media.removeAudioTrack(trackLocalFileId)
      localLibraryItem.removeLocalFile(trackLocalFileId)
      if (localLibraryItem.localFiles.isEmpty() || localLibraryItem.media.getAudioTracks().isEmpty()) {
        DeviceManager.dbManager.removeLocalLibraryItem(localLibraryItemId)
        Log.d(tag, "deleteTrackFromItem: Removed empty localLibraryItem $localLibraryItemId")
        call.resolve(JSObject("{\"id\":\"$localLibraryItemId\",\"removed\":true,\"localFiles\":[]}"))
      } else {
        DeviceManager.dbManager.saveLocalLibraryItem(localLibraryItem)
        call.resolve(JSObject(jacksonMapper.writeValueAsString(localLibraryItem)))
      }
    } else {
      call.resolve(JSObject("{\"success\":false}"))
    }
  }

  @PluginMethod
  fun getDownloadedStorageUsage(call: PluginCall) {
    try {
      val items = DeviceManager.dbManager.getLocalLibraryItems()
      var totalBytes = 0L
      val itemsArr = JSArray()
      for (item in items) {
        var itemBytes = 0L
        for (lf in item.localFiles) {
          val file = File(lf.absolutePath)
          val sz = if (file.exists()) file.length() else lf.size
          itemBytes += sz
        }
        totalBytes += itemBytes
        itemsArr.put(JSObject().apply {
          put("id", item.id)
          put("libraryItemId", item.libraryItemId)
          put("mediaType", item.mediaType)
          put("title", item.title)
          put("bytes", itemBytes)
          put("fileCount", item.localFiles.size)
        })
      }
      call.resolve(JSObject().apply {
        put("totalBytes", totalBytes)
        put("itemCount", items.size)
        put("items", itemsArr)
      })
    } catch (e: Exception) {
      Log.e(tag, "getDownloadedStorageUsage error", e)
      call.reject("Failed to calculate storage usage: ${e.message}")
    }
  }

  @PluginMethod
  fun pruneOldDownloads(call: PluginCall) {
    try {
      val maxEpisodesPerShow = call.getInt("maxEpisodesPerShow") ?: 0
      val maxStorageBytes = call.getLong("maxStorageBytes") ?: 0L
      val excludeActiveItemId = call.getString("excludeActiveItemId")

      data class EpisodeRecord(
        val localItem: com.audiobookshelf.app.data.LocalLibraryItem,
        val episode: com.audiobookshelf.app.data.PodcastEpisode,
        val localFile: com.audiobookshelf.app.data.LocalFile,
        val sizeBytes: Long,
        val timestamp: Long,
        val isFinished: Boolean
      )

      val records = mutableListOf<EpisodeRecord>()
      val podcastItems = DeviceManager.dbManager.getLocalLibraryItems("podcast")
      for (item in podcastItems) {
        val podcast = item.media as? com.audiobookshelf.app.data.Podcast ?: continue
        val episodes = podcast.episodes ?: continue
        for (ep in episodes) {
          val trackLocalFileId = ep.audioTrack?.localFileId ?: continue
          val lf = item.localFiles.find { it.id == trackLocalFileId } ?: continue
          val f = File(lf.absolutePath)
          val sz = if (f.exists()) f.length() else lf.size
          val ts = if (f.exists()) f.lastModified() else (ep.publishedAt ?: 0L)
          val prog = DeviceManager.dbManager.getLocalMediaProgress("${item.id}-${ep.id}")
          records.add(EpisodeRecord(item, ep, lf, sz, ts, prog?.isFinished == true))
        }
      }

      val toEvict = linkedSetOf<EpisodeRecord>()
      fun isProtected(r: EpisodeRecord): Boolean {
        if (excludeActiveItemId.isNullOrBlank()) return false
        return r.episode.id == excludeActiveItemId ||
          r.episode.serverEpisodeId == excludeActiveItemId ||
          r.localItem.id == excludeActiveItemId ||
          r.localItem.libraryItemId == excludeActiveItemId
      }

      if (maxEpisodesPerShow > 0) {
        records.groupBy { it.localItem.id }.values.forEach { showEps ->
          val sortedNewest = showEps.sortedByDescending { it.timestamp }
          if (sortedNewest.size > maxEpisodesPerShow) {
            val unprotectedOldest = sortedNewest.reversed().filter { !isProtected(it) }
            val excess = sortedNewest.size - maxEpisodesPerShow
            unprotectedOldest.take(excess).forEach { toEvict.add(it) }
          }
        }
      }

      if (maxStorageBytes > 0L) {
        val surviving = records.filter { !toEvict.contains(it) }
        var total = surviving.sumOf { it.sizeBytes }
        if (total > maxStorageBytes) {
          val order = surviving
            .filter { !isProtected(it) }
            .sortedWith(compareByDescending<EpisodeRecord> { it.isFinished }.thenBy { it.timestamp })
          for (rec in order) {
            if (total <= maxStorageBytes) break
            toEvict.add(rec)
            total -= rec.sizeBytes
          }
        }
      }

      var deletedCount = 0
      var bytesFreed = 0L
      val touchedItems = mutableSetOf<com.audiobookshelf.app.data.LocalLibraryItem>()

      for (rec in toEvict) {
        val file = File(rec.localFile.absolutePath)
        val deleted = if (file.exists()) file.delete() else true
        if (deleted) {
          deletedCount++
          bytesFreed += rec.sizeBytes
          rec.localItem.media.removeAudioTrack(rec.localFile.id)
          rec.localItem.removeLocalFile(rec.localFile.id)
          (rec.localItem.media as? com.audiobookshelf.app.data.Podcast)?.episodes?.removeAll { it.id == rec.episode.id }
          touchedItems.add(rec.localItem)
        }
      }

      for (item in touchedItems) {
        if (item.localFiles.isEmpty() || item.media.getAudioTracks().isEmpty()) {
          DeviceManager.dbManager.removeLocalLibraryItem(item.id)
        } else {
          DeviceManager.dbManager.saveLocalLibraryItem(item)
        }
      }

      call.resolve(JSObject().apply {
        put("deletedCount", deletedCount)
        put("bytesFreed", bytesFreed)
      })
    } catch (e: Exception) {
      Log.e(tag, "pruneOldDownloads error", e)
      call.reject("Failed to prune downloads: ${e.message}")
    }
  }

  private fun folderPickerString(key: String, defaultValue: String): String =
          mainActivity.getSharedPreferences(FOLDER_PICKER_PREFERENCES, Context.MODE_PRIVATE)
                  .getString(key, defaultValue) ?: defaultValue

  private companion object {
    const val FOLDER_PICKER_PREFERENCES = "folder_picker"
    const val KEY_WRITE_ACCESS_REQUIRED = "write_access_required"
    const val KEY_ALLOW = "allow"
    const val KEY_CANCEL = "cancel"
    const val KEY_ACCESS_DENIED = "access_denied"
    const val KEY_PERMISSION_DENIED = "permission_denied"
    const val DEFAULT_WRITE_ACCESS_REQUIRED =
            "You do not have write access to this folder. Would you like to grant access?"
    const val DEFAULT_ALLOW = "Allow"
    const val DEFAULT_CANCEL = "Cancel"
    const val DEFAULT_ACCESS_DENIED = "Access denied"
    const val DEFAULT_PERMISSION_DENIED = "Permission denied"
  }
}
