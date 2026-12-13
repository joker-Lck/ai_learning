package com.qizhi.aiteaching

import android.app.Activity
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File

/**
 * 轮询 DownloadManager 直到 APK 下载完成，然后拉起系统安装器。
 * 安装前检查「允许安装未知应用」权限，未授权则弹系统式询问框引导授权。
 */
object ApkInstallReceiver {
    private val handler = Handler(Looper.getMainLooper())
    private var pendingInstallUri: Uri? = null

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
                        installApk(activity, localUri)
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

    private fun installApk(activity: Activity, localUri: String?) {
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

        // 安装前权限检查：允许安装未知应用
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            pendingInstallUri = installUri
            showInstallPermissionDialog(activity)
            return
        }
        launchInstall(activity, installUri)
    }

    /** 系统式询问框：是否允许安装此应用 */
    private fun showInstallPermissionDialog(activity: Activity) {
        try {
            AlertDialog.Builder(activity)
                .setTitle("需要安装权限")
                .setMessage("App 更新需要安装安装包。请在接下来的系统设置中，允许「${appName(activity)}」安装应用，返回后将自动继续安装。")
                .setPositiveButton("去授权") { _, _ ->
                    try {
                        val intent = Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:${activity.packageName}")
                        )
                        activity.startActivity(intent)
                    } catch (_: Exception) {
                        try {
                            activity.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS))
                        } catch (_: Exception) {}
                    }
                }
                .setNegativeButton("暂不") { dialog, _ ->
                    pendingInstallUri = null
                    dialog.dismiss()
                }
                .setCancelable(true)
                .show()
        } catch (_: Exception) {}
    }

    /** 从设置页返回后可调用：继续安装 */
    fun resumePendingInstall(activity: Activity) {
        val uri = pendingInstallUri ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
            return // 仍未授权
        }
        pendingInstallUri = null
        launchInstall(activity, uri)
    }

    /** 当前是否已有安装权限 */
    fun canInstall(activity: Activity): Boolean {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || activity.packageManager.canRequestPackageInstalls()
    }

    private fun launchInstall(activity: Activity, installUri: Uri) {
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(installUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        try {
            activity.startActivity(intent)
        } catch (_: Exception) {
            val open = Intent(DownloadManager.ACTION_VIEW_DOWNLOADS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try { activity.startActivity(open) } catch (_: Exception) {}
        }
    }

    private fun appName(activity: Activity): String {
        return try {
            activity.applicationInfo.loadLabel(activity.packageManager).toString()
        } catch (_: Exception) {
            "本应用"
        }
    }
}
