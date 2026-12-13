package com.qizhi.aiteaching.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.qizhi.aiteaching.Api2
import com.qizhi.aiteaching.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** PBL 项目式学习 */
@Composable
fun PblScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("加载中…")
    LaunchedEffect(Unit) {
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                try {
                    val conn = java.net.URL(Prefs.apiBase(ctx).removeSuffix("/api") + "/api/pbl/projects")
                        .openConnection() as java.net.HttpURLConnection
                    conn.requestMethod = "GET"
                    conn.setRequestProperty("Authorization", "Bearer " + (Prefs.token(ctx) ?: ""))
                    conn.connectTimeout = 15000
                    conn.readTimeout = 60000
                    conn.inputStream.bufferedReader().use { it.readText() }
                } catch (e: Exception) {
                    """{"message":"${e.message}"}"""
                }
            }
            result = try { formatJson(JSONObject(r)) } catch (_: Exception) { r.take(2000) }
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// PBL")
        Text("PBL 项目学习", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Text("里程碑推进 · AI 导师陪跑", color = QizhiColors.ink3, fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}

/** 沉浸式课堂 */
@Composable
fun ClassroomScreenFull() {
    var result by remember { mutableStateOf("课堂模式需要在 Web 端完整体验白板与模拟；原生端展示进行中会话。") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// CLASSROOM")
        Text("沉浸式课堂", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Text("AI 师生 · 白板 · 互动模拟", color = QizhiColors.ink3, fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}
