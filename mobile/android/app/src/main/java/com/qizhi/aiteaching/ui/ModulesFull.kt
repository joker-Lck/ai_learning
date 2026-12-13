package com.qizhi.aiteaching.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.qizhi.aiteaching.Api
import com.qizhi.aiteaching.Api2
import com.qizhi.aiteaching.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** ───────── AI 问答（与 Web TutorModule 对齐） ───────── */
@Composable
fun TutorScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var input by mutableStateOf("")
    var subject by mutableStateOf("")
    var loading by mutableStateOf(false)
    val messages = remember {
        mutableStateListOf(
            ChatMsg("ai", "你好！我是你的 AI 学习助手 👋\n\n有什么学习上的问题都可以问我，比如：\n📚 某个知识点的讲解\n💡 习题的解题思路\n🔍 概念之间的区别和联系\n\n（学科可不填）")
        )
    }

    Column(Modifier.fillMaxSize().padding(12.dp)) {
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(messages) { ChatBubbleSimple(it) }
        }
        Spacer(Modifier.height(8.dp))
        Text("学科（可选）", color = QizhiColors.ink4, fontSize = 11.sp)
        Spacer(Modifier.height(4.dp))
        GlassInput(subject, { subject = it }, placeholder = "如：数学")
        Spacer(Modifier.height(8.dp))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GlassInput(input, { input = it }, placeholder = "输入你的问题…", modifier = Modifier.weight(1f))
            PrimaryButton("提问", Modifier.width(72.dp), enabled = !loading && (input.isNotBlank() || false)) {
                val q = input.trim()
                if (q.isEmpty()) return@PrimaryButton
                messages.add(ChatMsg("user", q))
                input = ""
                loading = true
                scope.launch {
                    val ans = withContext(Dispatchers.IO) {
                        Api.askTutor(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), q, subject.trim())
                    }
                    messages.add(ChatMsg("ai", ans))
                    loading = false
                }
            }
        }
    }
}

@Composable
private fun ChatBubbleSimple(m: ChatMsg) {
    val isUser = m.role == "user"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start) {
        TechCard(
            modifier = Modifier.widthIn(max = 300.dp),
            contentPadding = PaddingValues(12.dp),
        ) {
            Text(m.text, color = if (isUser) QizhiColors.accent else QizhiColors.ink2, fontSize = 13.sp, lineHeight = 19.sp)
        }
    }
}

/** ───────── 学习资源 ───────── */
@Composable
fun ResourcesScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var subject by mutableStateOf("")
    var topic by mutableStateOf("")
    var difficulty by mutableStateOf("medium")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// AI RESOURCE")
        Text("AI 资源生成", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        GlassInput(subject, { subject = it }, placeholder = "学科，如：数学")
        Spacer(Modifier.height(8.dp))
        GlassInput(topic, { topic = it }, placeholder = "主题，如：导数")
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("easy" to "基础", "medium" to "中等", "hard" to "提高").forEach { (k, label) ->
                GhostButton(label, Modifier.weight(1f)) { difficulty = k }
            }
        }
        Spacer(Modifier.height(12.dp))
        PrimaryButton(if (loading) "生成中…" else "生成资源", Modifier.fillMaxWidth(), enabled = !loading && subject.isNotBlank() && topic.isNotBlank()) {
            loading = true
            result = ""
            scope.launch {
                val r = withContext(Dispatchers.IO) {
                    Api2.generateResources(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), subject, topic, difficulty)
                }
                result = formatJson(r)
                loading = false
            }
        }
        if (result.isNotBlank()) {
            Spacer(Modifier.height(12.dp))
            TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
        }
    }
}

/** ───────── 学习路径 ───────── */
@Composable
fun PathScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var goal by mutableStateOf("")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// LEARNING PATH")
        Text("学习路径与规划", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        GlassInput(goal, { goal = it }, placeholder = "学习目标，如：学好概率论", singleLine = false)
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("一周学习安排", "期末备考", "课余学新技能").forEach { preset ->
                GhostButton(preset, Modifier.weight(1f)) { goal = preset }
            }
        }
        Spacer(Modifier.height(12.dp))
        PrimaryButton(if (loading) "规划中…" else "生成路径与规划", Modifier.fillMaxWidth(), enabled = !loading && goal.isNotBlank()) {
            loading = true
            result = ""
            scope.launch {
                val p = withContext(Dispatchers.IO) {
                    Api2.planPath(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), goal)
                }
                val s = withContext(Dispatchers.IO) {
                    Api2.studyPlan(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), goal)
                }
                result = "【学习路径】\n" + formatJson(p) + "\n\n【周计划】\n" + formatJson(s)
                loading = false
            }
        }
        if (result.isNotBlank()) {
            Spacer(Modifier.height(12.dp))
            TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
        }
    }
}

/** ───────── 学习画像（含简易雷达） ───────── */
@Composable
fun ProfileScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("加载中…")
    LaunchedEffect(Unit) {
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                Api2.getProfile(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty())
            }
            result = formatJson(r)
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// PROFILE")
        Text("学习画像", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        TechCard {
            Text("学习能力画像", color = QizhiColors.ink, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Spacer(Modifier.height(8.dp))
            SimpleRadar(
                data = listOf("知识基础" to 3f, "认知风格" to 4f, "学习目标" to 4f, "兴趣领域" to 3f, "薄弱环节" to 4f, "学习广度" to 5f),
            )
        }
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}

/** 简易雷达（自绘，保证显示） */
@Composable
fun SimpleRadar(data: List<Pair<String, Float>>) {
    val n = data.size.coerceAtLeast(3)
    val cx = 160f
    val cy = 140f
    val r = 100f
    androidx.compose.foundation.Canvas(Modifier.fillMaxWidth().height(220.dp)) {
        val cxp = cx * (size.width / 320f)
        val cyp = cy * (size.height / 280f)
        val rp = r * (size.width / 320f).coerceAtMost(1.2f)
        // grid
        for (k in listOf(0.25f, 0.5f, 0.75f, 1f)) {
            val pts = (0 until n).map { i ->
                val a = (Math.PI * 2 * i / n - Math.PI / 2).toFloat()
                androidx.compose.ui.geometry.Offset(cxp + rp * k * kotlin.math.cos(a), cyp + rp * k * kotlin.math.sin(a))
            }
            drawPath(
                androidx.compose.ui.graphics.Path().apply {
                    pts.forEachIndexed { idx, p -> if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }
                    close()
                },
                color = QizhiColors.line,
                style = androidx.compose.ui.graphics.drawscope.Stroke(1f),
            )
        }
        // data
        val pts = data.mapIndexed { i, (_, v) ->
            val a = (Math.PI * 2 * i / n - Math.PI / 2).toFloat()
            val rr = rp * (v / 5f).coerceIn(0f, 1f)
            androidx.compose.ui.geometry.Offset(cxp + rr * kotlin.math.cos(a), cyp + rr * kotlin.math.sin(a))
        }
        drawPath(
            androidx.compose.ui.graphics.Path().apply {
                pts.forEachIndexed { idx, p -> if (idx == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }
                close()
            },
            color = QizhiColors.accent2.copy(alpha = 0.35f),
        )
        pts.forEach { drawCircle(QizhiColors.accent2, radius = 4f, center = it) }
    }
}

/** ───────── 在线做题 ───────── */
@Composable
fun QuizScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var subject by mutableStateOf("数学")
    var topic by mutableStateOf("")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// QUIZ")
        Text("在线做题", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        GlassInput(subject, { subject = it }, placeholder = "学科")
        Spacer(Modifier.height(8.dp))
        GlassInput(topic, { topic = it }, placeholder = "知识点（可选）")
        Spacer(Modifier.height(12.dp))
        PrimaryButton(if (loading) "出题中…" else "生成题目", Modifier.fillMaxWidth(), enabled = !loading) {
            loading = true
            result = ""
            scope.launch {
                val r = withContext(Dispatchers.IO) {
                    Api2.startQuiz(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), subject, topic)
                }
                result = formatJson(r)
                loading = false
            }
        }
        if (result.isNotBlank()) {
            Spacer(Modifier.height(12.dp))
            TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
        }
    }
}

/** ───────── 班级 / 考试 ───────── */
@Composable
fun ClassExamScreenFull(isTeacher: Boolean = false) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("加载中…")
    LaunchedEffect(Unit) {
        scope.launch {
            val api = Prefs.apiBase(ctx)
            val token = Prefs.token(ctx).orEmpty()
            val r = withContext(Dispatchers.IO) {
                val cls = if (isTeacher) Api2.teacherClasses(api, token) else Api2.myClasses(api, token)
                val exam = Api2.myAssignments(api, token)
                JSONObject()
                    .put("classes", cls.optJSONObject("data") ?: cls)
                    .put("assignments", exam.optJSONObject("data") ?: exam)
            }
            result = formatJson(r)
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker(if (isTeacher) "// TEACHER" else "// CLASS & EXAM")
        Text(if (isTeacher) "教师端" else "班级 / 考试", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}

/** ───────── 随身采集（拍照/相册） ───────── */
@Composable
fun CaptureScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("请拍照或选择图片")
    var photoFile by mutableStateOf<File?>(null)

    val takePicture = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { bmp ->
        if (bmp != null) {
            val f = File(ctx.cacheDir, "cap_${System.currentTimeMillis()}.jpg")
            f.outputStream().use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, it) }
            photoFile = f
            result = "已拍照，可点击上传识别"
        }
    }
    val pickImage = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            val f = File(ctx.cacheDir, "cap_${System.currentTimeMillis()}.jpg")
            ctx.contentResolver.openInputStream(uri)?.use { input -> f.outputStream().use { output -> input.copyTo(output) } }
            photoFile = f
            result = "已选图，可点击上传识别"
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// CAPTURE")
        Text("随身采集", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Text("拍板书 / 讲义 / 错题 → AI 识别入知识库", color = QizhiColors.ink3, fontSize = 12.sp)
        Spacer(Modifier.height(14.dp))
        PrimaryButton("拍照", Modifier.fillMaxWidth()) { takePicture.launch(null) }
        Spacer(Modifier.height(8.dp))
        GhostButton("从相册选择", Modifier.fillMaxWidth()) { pickImage.launch("image/*") }
        Spacer(Modifier.height(8.dp))
        PrimaryButton("上传识别", Modifier.fillMaxWidth(), enabled = photoFile != null) {
            val f = photoFile ?: return@PrimaryButton
            scope.launch {
                result = "上传识别中…"
                val r = withContext(Dispatchers.IO) {
                    Api2.uploadCapture(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), f)
                }
                result = formatJson(r)
            }
        }
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}

/** ───────── 设置（服务器 + 字号 + 主题） ───────── */
@Composable
fun SettingsScreenFull() {
    val ctx = LocalContext.current
    var apiBase by mutableStateOf(Prefs.apiBase(ctx))
    var font by mutableStateOf(Prefs.getString(ctx, Prefs.KEY_FONT_SCALE, "standard") ?: "standard")
    var dark by mutableStateOf(Prefs.getString(ctx, Prefs.KEY_THEME, "dark") != "light")
    var msg by mutableStateOf("")

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// SETTINGS")
        Text("设置", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        Text("服务器 API 地址", color = QizhiColors.ink3, fontSize = 12.sp)
        Spacer(Modifier.height(6.dp))
        GlassInput(apiBase, { apiBase = it }, placeholder = "http://host:8000/api")
        Spacer(Modifier.height(12.dp))
        Text("字体大小", color = QizhiColors.ink3, fontSize = 12.sp)
        Spacer(Modifier.height(6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("small" to "小", "standard" to "标准", "large" to "大").forEach { (k, label) ->
                GhostButton(label, Modifier.weight(1f)) {
                    font = k
                    Prefs.putString(ctx, Prefs.KEY_FONT_SCALE, k)
                    msg = "字号已保存，重启生效"
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        GhostButton(if (dark) "切换白天模式" else "切换夜间模式", Modifier.fillMaxWidth()) {
            dark = !dark
            Prefs.putString(ctx, Prefs.KEY_THEME, if (dark) "dark" else "light")
            msg = "主题已保存"
        }
        Spacer(Modifier.height(12.dp))
        PrimaryButton("保存设置", Modifier.fillMaxWidth()) {
            Prefs.putString(ctx, Prefs.KEY_API_BASE, apiBase.trim())
            msg = "服务器地址已保存"
        }
        if (msg.isNotBlank()) {
            Spacer(Modifier.height(10.dp))
            Text(msg, color = QizhiColors.accent, fontSize = 13.sp)
        }
    }
}

/** ───────── 学情分析 ───────── */
@Composable
fun AnalyticsScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("加载中…")
    LaunchedEffect(Unit) {
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                try {
                    val req = java.net.URL(Prefs.apiBase(ctx) + "/agent/analytics/overview")
                    val conn = (req.openConnection() as java.net.HttpURLConnection).apply {
                        requestMethod = "GET"
                        setRequestProperty("Authorization", "Bearer " + (Prefs.token(ctx) ?: ""))
                        connectTimeout = 20000
                        readTimeout = 60000
                    }
                    conn.inputStream.bufferedReader().use { it.readText() }
                } catch (e: Exception) {
                    """{"error":"${e.message}"}"""
                }
            }
            result = try {
                formatJson(JSONObject(result))
            } catch (_: Exception) {
                result.take(2000)
            }
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// ANALYTICS")
        Text("学情分析", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}
