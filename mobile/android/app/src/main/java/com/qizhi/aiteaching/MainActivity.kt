package com.qizhi.aiteaching

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import java.io.File

/**
 * 云服务器版 — WebView 加载服务器界面
 *
 * 能力补齐：
 * - 文件/图片/相机选择（onShowFileChooser）
 * - 语音/摄像头 WebRTC 授权（onPermissionRequest + 运行时权限）
 * - 剪贴板桥（navigator.clipboard 在 http 下不可用，注入 JS 桥）
 * - 启动防黑屏 + 顶部进度条 + 缓存
 */
class MainActivity : ComponentActivity() {
    private var webView: WebView? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraUri: Uri? = null

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { /* 结果在下次触发时再判断 */ }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        val data = result.data
        var uris: Array<Uri>? = null
        if (result.resultCode == RESULT_OK) {
            if (data?.clipData != null) {
                val list = mutableListOf<Uri>()
                val cd = data.clipData!!
                for (i in 0 until cd.itemCount) {
                    cd.getItemAt(i).uri?.let { list.add(it) }
                }
                if (list.isNotEmpty()) uris = list.toTypedArray()
            } else {
                val single = data?.data ?: cameraUri
                if (single != null) uris = arrayOf(single)
            }
        }
        cameraUri = null
        cb.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#121214")

        requestRuntimePermissions()

        val startUrl = intent?.getStringExtra("url")
            ?: "http://101.201.80.167:8000/app/index.html"

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#121214"))
        }

        val splash = TextView(this).apply {
            text = "QIZHI.AI\nAI LEARNING AGENT SYSTEM"
            setTextColor(Color.parseColor("#FFB020"))
            textSize = 16f
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#121214"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }

        val progress = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            isIndeterminate = true
            visibility = ProgressBar.GONE
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                6,
                Gravity.TOP,
            )
        }

        val wv = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#121214"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
        }
        webView = wv

        root.addView(wv)
        root.addView(progress)
        root.addView(splash)
        setContentView(root)

        val s = wv.settings
        s.javaScriptEnabled = true
        s.domStorageEnabled = true
        s.databaseEnabled = true
        s.useWideViewPort = true
        s.loadWithOverviewMode = true
        s.setSupportZoom(true)
        s.builtInZoomControls = true
        s.displayZoomControls = false
        s.cacheMode = WebSettings.LOAD_CACHE_ELSE_NETWORK
        s.setGeolocationEnabled(true)
        s.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        s.mediaPlaybackRequiresUserGesture = false
        s.allowFileAccess = true
        s.allowContentAccess = true
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)

        // 剪贴板 JS 桥（http 下 navigator.clipboard 受限）
        wv.addJavascriptInterface(ClipboardBridge(this), "AndroidClipboard")
        // 安装权限询问桥（点更新时先弹系统询问）
        wv.addJavascriptInterface(InstallBridge(this), "AndroidInstall")

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                progress.visibility = if (newProgress >= 100) ProgressBar.GONE else ProgressBar.VISIBLE
            }

            // 文件 / 图片 / 相机 选择
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val accept = fileChooserParams?.acceptTypes ?: emptyArray()
                val isImage = accept.any { it.startsWith("image") || it == "*/*" }
                val capture = fileChooserParams?.isCaptureEnabled == true

                val galleryIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (accept.isNotEmpty() && accept[0].isNotEmpty()) accept[0] else "*/*"
                    if (accept.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, accept)
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                }

                val intents = mutableListOf<Intent>()
                if (isImage && hasCamera()) {
                    val uri = createCameraUri()
                    if (uri != null) {
                        cameraUri = uri
                        intents.add(
                            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                        )
                    }
                }
                val chooser = Intent(Intent.ACTION_CHOOSER).apply {
                    putExtra(Intent.EXTRA_INTENT, galleryIntent)
                    putExtra(Intent.EXTRA_TITLE, "选择文件")
                    if (intents.isNotEmpty()) {
                        putExtra(Intent.EXTRA_INITIAL_INTENTS, intents.toTypedArray())
                    }
                }
                fileChooserLauncher.launch(chooser)
                return true
            }

            // 语音 / 摄像头 WebRTC 授权
            override fun onPermissionRequest(request: PermissionRequest?) {
                request ?: return
                runOnUiThread {
                    val needed = request.resources.filter {
                        it == PermissionRequest.RESOURCE_AUDIO_CAPTURE ||
                            it == PermissionRequest.RESOURCE_VIDEO_CAPTURE
                    }.toTypedArray()
                    if (needed.isEmpty()) {
                        request.deny()
                        return@runOnUiThread
                    }
                    val audioOk = ContextCompat.checkSelfPermission(
                        this@MainActivity, Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    val camOk = ContextCompat.checkSelfPermission(
                        this@MainActivity, Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                    val needAudio = needed.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    val needCam = needed.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                    if ((needAudio && !audioOk) || (needCam && !camOk)) {
                        permissionLauncher.launch(
                            buildList {
                                if (needAudio && !audioOk) add(Manifest.permission.RECORD_AUDIO)
                                if (needCam && !camOk) add(Manifest.permission.CAMERA)
                            }.toTypedArray()
                        )
                    }
                    request.grant(needed)
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String?,
                callback: GeolocationPermissions.Callback?
            ) {
                callback?.invoke(origin, true, false)
            }
        }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val u = request?.url?.toString() ?: return false
                return if (u.startsWith("http://101.201.80.167") ||
                    u.startsWith("https://101.201.80.167") ||
                    u.startsWith("file:") ||
                    u.startsWith("data:")
                ) {
                    false
                } else {
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    } catch (_: Exception) {}
                    true
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                splash.visibility = TextView.GONE
                // 注入真实 APK 版本号，供界面更新检测使用
                val ver = try {
                    packageManager.getPackageInfo(packageName, 0).versionName ?: "1.0.0"
                } catch (_: Exception) {
                    "1.0.0"
                }
                view?.evaluateJavascript("window.__APK_VERSION__ = '$ver';", null)
                // 注入剪贴板兜底（navigator.clipboard 不可用时走原生桥）
                view?.evaluateJavascript(
                    """
                    (function(){
                      if (window.__qizhiClipboardPatched) return;
                      window.__qizhiClipboardPatched = true;
                      function nativeCopy(t){
                        try { AndroidClipboard.copy(String(t)); return true; } catch(e) { return false; }
                      }
                      function nativePaste(){
                        try { return AndroidClipboard.paste() || ''; } catch(e) { return ''; }
                      }
                      try {
                        if (!navigator.clipboard) {
                          navigator.clipboard = {};
                        }
                        if (!navigator.clipboard.writeText) {
                          navigator.clipboard.writeText = function(t){ return Promise.resolve(nativeCopy(t)); };
                        }
                        if (!navigator.clipboard.readText) {
                          navigator.clipboard.readText = function(){ return Promise.resolve(nativePaste()); };
                        }
                        var origWrite = navigator.clipboard.writeText && navigator.clipboard.writeText.bind(navigator.clipboard);
                        navigator.clipboard.writeText = function(t){
                          return Promise.resolve().then(function(){ nativeCopy(t); if (origWrite) return origWrite(t); });
                        };
                      } catch(e) {}
                    })();
                    """.trimIndent(),
                    null
                )
            }
        }

        // 下载监听：APK 等文件下载完成后自动拉起安装/打开
        wv.setDownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
            try {
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType) ?: "download.bin"
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setTitle(fileName)
                    setDescription("正在下载…")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    if (!userAgent.isNullOrEmpty()) addRequestHeader("User-Agent", userAgent)
                    if (mimeType.isNullOrEmpty()) setMimeType("application/octet-stream") else setMimeType(mimeType)
                }
                val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                val id = dm.enqueue(req)
                Toast.makeText(this, "已开始下载 $fileName", Toast.LENGTH_SHORT).show()
                // APK 下载完成后拉起安装
                if (mimeType == "application/vnd.android.package-archive" || url.endsWith(".apk")) {
                    ApkInstallReceiver.register(this, dm, id)
                }
            } catch (e: Exception) {
                Toast.makeText(this, "下载失败：${e.message}", Toast.LENGTH_SHORT).show()
            }
        }

        try { wv.loadUrl(startUrl) } catch (_: Exception) {}
    }

    private fun requestRuntimePermissions() {
        val perms = buildList {
            add(Manifest.permission.RECORD_AUDIO)
            add(Manifest.permission.CAMERA)
            if (Build.VERSION.SDK_INT >= 33) {
                add(Manifest.permission.READ_MEDIA_IMAGES)
                add(Manifest.permission.READ_MEDIA_VIDEO)
                add(Manifest.permission.READ_MEDIA_AUDIO)
            } else {
                add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (perms.isNotEmpty()) permissionLauncher.launch(perms.toTypedArray())
    }

    private fun hasCamera(): Boolean =
        packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)

    private fun createCameraUri(): Uri? {
        return try {
            val dir = File(cacheDir, "captures").apply { mkdirs() }
            val f = File(dir, "cap_${System.currentTimeMillis()}.jpg")
            FileProvider.getUriForFile(this, "${packageName}.fileprovider", f)
        } catch (_: Exception) {
            null
        }
    }

    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) wv.goBack() else super.onBackPressed()
    }

    override fun onResume() {
        super.onResume()
        // 从安装权限设置页返回后，自动继续安装
        ApkInstallReceiver.resumePendingInstall(this)
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }

    /** 安装权限询问桥：网页点更新时先询问，授权后自动装 */
    class InstallBridge(private val activity: Activity) {
        @JavascriptInterface
        fun canInstall(): Boolean = ApkInstallReceiver.canInstall(activity)

        @JavascriptInterface
        fun requestPermission() {
            activity.runOnUiThread {
                try {
                    if (!ApkInstallReceiver.canInstall(activity)) {
                        // 复用安装询问框
                        val intent = Intent(
                            android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:${activity.packageName}")
                        )
                        activity.startActivity(intent)
                    }
                } catch (_: Exception) {}
            }
        }

        /** 启动 APK 下载，返回 downloadId（网页据此轮询进度） */
        @JavascriptInterface
        fun startDownload(url: String?): String {
            return try {
                if (url.isNullOrBlank()) return "-1"
                val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                val fileName = "qizhi-${System.currentTimeMillis()}.apk"
                val req = DownloadManager.Request(Uri.parse(url)).apply {
                    setTitle("启智AI 更新")
                    setDescription("正在下载更新包…")
                    setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                    setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    setMimeType("application/vnd.android.package-archive")
                }
                val id = dm.enqueue(req)
                ApkInstallReceiver.register(activity, dm, id)
                id.toString()
            } catch (_: Exception) {
                "-1"
            }
        }

        /** 查询下载状态：{"status":"running|success|failed|unknown","progress":0-100} */
        @JavascriptInterface
        fun getDownloadStatus(downloadId: String?): String {
            return try {
                val id = downloadId?.toLongOrNull() ?: return "{\"status\":\"unknown\",\"progress\":0}"
                val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                val q = DownloadManager.Query().setFilterById(id)
                val cursor = dm.query(q)
                cursor.use {
                    if (it.moveToFirst()) {
                        val status = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                        val total = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES))
                        val done = it.getLong(it.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))
                        val progress = if (total > 0) ((done * 100) / total).toInt() else 0
                        val s = when (status) {
                            DownloadManager.STATUS_SUCCESSFUL -> "success"
                            DownloadManager.STATUS_FAILED -> "failed"
                            DownloadManager.STATUS_PAUSED -> "paused"
                            else -> "running"
                        }
                        "{\"status\":\"$s\",\"progress\":$progress}"
                    } else {
                        "{\"status\":\"unknown\",\"progress\":0}"
                    }
                }
            } catch (_: Exception) {
                "{\"status\":\"unknown\",\"progress\":0}"
            }
        }
    }

    /** 剪贴板桥：http 页面 navigator.clipboard 受限，走原生 */
    class ClipboardBridge(private val ctx: Context) {
        @JavascriptInterface
        fun copy(text: String?) {
            try {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                cm.setPrimaryClip(ClipData.newPlainText("text", text ?: ""))
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun paste(): String {
            return try {
                val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                val clip = cm.primaryClip
                if (clip != null && clip.itemCount > 0) {
                    clip.getItemAt(0).coerceToText(ctx)?.toString() ?: ""
                } else ""
            } catch (_: Exception) {
                ""
            }
        }
    }
}
