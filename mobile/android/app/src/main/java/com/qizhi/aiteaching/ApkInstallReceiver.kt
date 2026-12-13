package com.qizhi.aiteaching

import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.FileProvider
import java.io.File

/**
 * 轮询 DownloadManager 直到 APK 下载完成，然后拉起系统安装器。
 * （不注册全局 BroadcastReceiver，避免额外清单权限与泄漏）
 */
object ApkInstallReceiver {
    private val handler = Handler(Looper.getMainLooper())

    fun register(activity: Activity, dm: DownloadManager, downloadId: Long) {
        poll(activity, dm, downloadId, 0)
    }

    private fun poll(activity: Activity, dm: DownloadManager, downloadId: Long, tries: Int) {
        if (tries > 600) return // 超时约 5 分钟
        val q = DownloadManager.Query().setFilterById(downloadId)
        val cursor = dm.query(q)
        var status = -1
        var localUri: String? = null
        cursor.use {
            if (it.moveToFirst()) {
                status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                localUri = it.getString(it.getColumnIndexOrThrow(DownloadManager.COLUMN_LOCAL_URI))
            }
        }
        when (status) {
            DownloadManager.STATUS_SUCCESSFUL -> {
                handler.post {
                    try {
                        installApk(activity, localUri, dm, downloadId)
                    } catch (_: Exception) {}
                }
            }
            DownloadManager.STATUS_FAILED -> {
                handler.post {
                    android.widget.Toast.makeText(activity, "下载失败，请重试", android.widget.Toast.LENGTH_LONG).show()
                }
            }
            else -> handler.postDelayed({ poll(activity, dm, downloadId, tries + 1) }, 500)
        }
    }

    private fun installApk(activity: Activity, localUri: String?, dm: DownloadManager, downloadId: Long) {
        val uri: Uri = if (!localUri.isNullOrEmpty()) {
            Uri.parse(localUri)
        } else {
            Uri.fromFile(File(activity.getExternalFilesDir(null), "qizhi.apk"))
        }
        val installUri: Uri = if (uri.scheme == "file") {
            try {
                FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", File(uri.path ?: ""))
            } catch (_: Exception) {
                uri
            }
        } else {
            uri
        }
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(installUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        try {
            activity.startActivity(intent)
        } catch (_: Exception) {
            // 兜底：打开下载目录
            val open = Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try { activity.startActivity(open) } catch (_: Exception) {}
        }
    }
}
