package com.qizhi.aiteaching

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.core.view.WindowCompat

/**
 * 云服务器版 — WebView 加载服务器界面
 *
 * 黑屏卡顿优化：
 * - 启动即显示品牌启动层（避免黑屏）
 * - 顶部加载进度条
 * - WebView 背景与主题一致
 * - DOMStorage/缓存开启，二次打开更快
 */
class MainActivity : ComponentActivity() {
    private var webView: WebView? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        window.statusBarColor = Color.parseColor("#121214")

        val startUrl = intent?.getStringExtra("url")
            ?: "http://101.201.80.167:8000/app/index.html"

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#121214"))
        }

        // 启动层：Logo + 文案，避免黑屏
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
        s.setGeolocationEnabled(false)
        s.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, true)

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                if (newProgress >= 100) {
                    progress.visibility = ProgressBar.GONE
                } else {
                    progress.visibility = ProgressBar.VISIBLE
                }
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
                        startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, request.url))
                    } catch (_: Exception) {}
                    true
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                splash.visibility = TextView.GONE
            }
        }

        // 预热首页，降低首次空白感
        try { wv.loadUrl(startUrl) } catch (_: Exception) {}
    }

    override fun onBackPressed() {
        val wv = webView
        if (wv != null && wv.canGoBack()) wv.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        webView?.destroy()
        webView = null
        super.onDestroy()
    }
}
