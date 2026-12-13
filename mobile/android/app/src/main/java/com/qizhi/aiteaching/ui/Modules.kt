package com.qizhi.aiteaching.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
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

/** 学习资源生成 */
@Composable
fun ResourcesScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var subject by mutableStateOf("")
    var topic by mutableStateOf("")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text("AI 资源生成", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text("生成讲解文档等学习材料", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(subject, { subject = it }, label = { Text("学科") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(topic, { topic = it }, label = { Text("主题") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(12.dp))
        Button(
            onClick = {
                loading = true
                result = ""
                scope.launch {
                    val r = withContext(Dispatchers.IO) {
                        Api2.generateResources(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), subject, topic)
                    }
                    result = formatJson(r)
                    loading = false
                }
            },
            enabled = !loading && subject.isNotBlank() && topic.isNotBlank(),
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (loading) "生成中…" else "生成资源") }
        Spacer(Modifier.height(12.dp))
        if (result.isNotBlank()) {
            Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
        }
    }
}

/** 学习路径 */
@Composable
fun PathScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var goal by mutableStateOf("")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text("学习路径与规划", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(goal, { goal = it }, label = { Text("学习目标") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
        Spacer(Modifier.height(12.dp))
        Button(
            onClick = {
                loading = true
                result = ""
                scope.launch {
                    val r = withContext(Dispatchers.IO) {
                        Api2.planPath(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), goal)
                    }
                    result = formatJson(r)
                    loading = false
                }
            },
            enabled = !loading && goal.isNotBlank(),
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (loading) "规划中…" else "生成路径与规划") }
        Spacer(Modifier.height(12.dp))
        if (result.isNotBlank()) Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

/** 学习画像 */
@Composable
fun ProfileScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("正在加载…")
    LaunchedEffect(Unit) {
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                Api2.getProfile(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty())
            }
            result = formatJson(r)
        }
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text("学习画像", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Spacer(Modifier.height(10.dp))
        Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

/** 在线做题（简易） */
@Composable
fun QuizScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var subject by mutableStateOf("数学")
    var topic by mutableStateOf("")
    var result by mutableStateOf("")
    var loading by mutableStateOf(false)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text("在线做题", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(subject, { subject = it }, label = { Text("学科") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(topic, { topic = it }, label = { Text("知识点") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(12.dp))
        Button(
            onClick = {
                loading = true
                scope.launch {
                    val r = withContext(Dispatchers.IO) {
                        Api2.startQuiz(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), subject, topic)
                    }
                    result = formatJson(r)
                    loading = false
                }
            },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth(),
        ) { Text(if (loading) "出题中…" else "生成题目") }
        Spacer(Modifier.height(12.dp))
        if (result.isNotBlank()) Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

/** 班级 / 考试 */
@Composable
fun ClassExamScreen(isTeacher: Boolean = false) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("加载中…")

    LaunchedEffect(Unit) {
        scope.launch {
            val api = Prefs.apiBase(ctx)
            val token = Prefs.token(ctx).orEmpty()
            val r = withContext(Dispatchers.IO) {
                val classes = if (isTeacher) Api2.teacherClasses(api, token) else Api2.myClasses(api, token)
                val exam = Api2.myAssignments(api, token)
                JSONObject()
                    .put("classes", classes.optJSONObject("data") ?: classes)
                    .put("assignments", exam.optJSONObject("data") ?: exam)
            }
            result = formatJson(r)
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text(if (isTeacher) "教师端 · 班级" else "我的班级 / 考试", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Spacer(Modifier.height(10.dp))
        Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

/** 设置 */
@Composable
fun SettingsScreen() {
    val ctx = LocalContext.current
    val cs = MaterialTheme.colorScheme
    var apiBase by mutableStateOf(Prefs.apiBase(ctx))
    var font by mutableStateOf(Prefs.getString(ctx, Prefs.KEY_FONT_SCALE, "standard") ?: "standard")
    var saved by mutableStateOf("")

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        Text("设置", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(apiBase, { apiBase = it }, label = { Text("服务器 API 地址") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("small" to "小", "standard" to "标准", "large" to "大").forEach { (k, label) ->
                FilterChip(
                    selected = font == k,
                    onClick = {
                        font = k
                        Prefs.putString(ctx, Prefs.KEY_FONT_SCALE, k)
                        saved = "字号已保存，重启应用生效"
                    },
                    label = { Text(label) },
                )
            }
        }
        Spacer(Modifier.height(12.dp))
        Button(onClick = {
            Prefs.putString(ctx, Prefs.KEY_API_BASE, apiBase.trim())
            saved = "服务器地址已保存"
        }, modifier = Modifier.fillMaxWidth()) { Text("保存设置") }
        if (saved.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Text(saved, color = cs.primary, fontSize = 13.sp)
        }
    }
}

/** 随身采集：拍照上传（调用系统相机） */
@Composable
fun CaptureScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var result by mutableStateOf("请拍照或选择图片上传")
    var photoFile by mutableStateOf<java.io.File?>(null)

    val takePicture = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.TakePicturePreview()
    ) { bmp ->
        if (bmp != null) {
            val f = java.io.File(ctx.cacheDir, "capture_${System.currentTimeMillis()}.jpg")
            f.outputStream().use { out -> bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, out) }
            photoFile = f
            result = "已拍照，点击上传识别"
        }
    }
    val pickImage = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            val f = java.io.File(ctx.cacheDir, "capture_${System.currentTimeMillis()}.jpg")
            ctx.contentResolver.openInputStream(uri)?.use { input ->
                f.outputStream().use { output -> input.copyTo(output) }
            }
            photoFile = f
            result = "已选择图片，点击上传识别"
        }
    }

    Column(Modifier.fillMaxSize().padding(14.dp)) {
        Text("随身采集", fontWeight = FontWeight.Bold, fontSize = 18.sp)
        Text("拍板书 / 讲义 / 错题 → AI 识别入知识库", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
        Spacer(Modifier.height(14.dp))
        Button(onClick = { takePicture.launch(null) }, modifier = Modifier.fillMaxWidth()) { Text("拍照") }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = { pickImage.launch("image/*") }, modifier = Modifier.fillMaxWidth()) { Text("从相册选择") }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = {
                val f = photoFile
                if (f == null) {
                    result = "请先拍照或选择图片"
                    return@Button
                }
                scope.launch {
                    result = "上传识别中…"
                    val r = withContext(Dispatchers.IO) {
                        Api2.uploadCapture(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty(), f)
                    }
                    result = formatJson(r)
                }
            },
            enabled = photoFile != null,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("上传识别") }
        Spacer(Modifier.height(12.dp))
        Card { Text(result, Modifier.padding(12.dp), fontSize = 13.sp, lineHeight = 19.sp) }
    }
}

internal fun formatJson(o: JSONObject): String {
    return try {
        val s = o.toString(2)
        if (s.length > 4000) s.take(4000) + "\n…" else s
    } catch (_: Exception) {
        o.optString("message", o.toString().take(2000))
    }
}
