package com.qizhi.aiteaching.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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

/**
 * 教师端 — 与 Web TeacherDashboard 菜单对齐
 */
private data class TeacherItem(val title: String, val desc: String, val key: String)

@Composable
fun TeacherScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var selected by mutableStateOf<String?>(null)
    var result by mutableStateOf("")

    if (selected == null) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
            TechKicker("// TEACHER CONSOLE")
            Text("教师端", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
            Text("班级管理 · 学情 · 教学工具", color = QizhiColors.ink3, fontSize = 12.sp)
            Spacer(Modifier.height(12.dp))
            val items = listOf(
                TeacherItem("教学概览", "班级人数 / 活跃度", "overview"),
                TeacherItem("班级管理", "创建班级 / 邀请码", "classes"),
                TeacherItem("学生学情", "学生列表 / 详情", "students"),
                TeacherItem("班级学情", "全班维度分析", "analytics"),
                TeacherItem("学情画像", "查看学生画像", "profile"),
                TeacherItem("教学资源", "AI 生成 / 发布到班级", "resources"),
                TeacherItem("教学路径", "路径模板 / 一键下发", "path"),
                TeacherItem("教学辅导", "备课答疑 / 高频提问", "tutor"),
                TeacherItem("班级评估", "单生 / 全班对比", "assessment"),
                TeacherItem("题库测验", "组卷发布 / 查看作答", "quiz"),
                TeacherItem("教案 & PPT", "AI 生成教案课件", "lesson"),
                TeacherItem("AI 出题 / 组卷", "智能命题 / 试卷导出", "exam"),
                TeacherItem("批改主观题", "手写识别 / AI 批改", "grading"),
            )
            LazyVerticalGrid(
                columns = GridCells.Fixed(2),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.heightIn(max = 560.dp),
            ) {
                items(items) { it ->
                    QizhiModuleCard((items.indexOf(it) + 1).toString().padStart(2, '0'), it.title, it.desc) {
                        selected = it.key
                        result = "加载中…"
                        scope.launch {
                            val r = withContext(Dispatchers.IO) {
                                Api2.teacherClasses(Prefs.apiBase(ctx), Prefs.token(ctx).orEmpty())
                            }
                            result = "【" + it.title + "】\n" + formatJson(r)
                        }
                    }
                }
            }
        }
    } else {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
            TextButton(onClick = { selected = null }) { Text("← 返回教师菜单") }
            TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
        }
    }
}

/**
 * 考试中心 — 与 Web /exam 页签对齐
 */
@Composable
fun ExamCenterScreenFull() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var tab by mutableStateOf("classes")
    var result by mutableStateOf("加载中…")

    LaunchedEffect(tab) {
        scope.launch {
            val r = withContext(Dispatchers.IO) {
                val api = Prefs.apiBase(ctx)
                val token = Prefs.token(ctx).orEmpty()
                when (tab) {
                    "classes" -> Api2.myClasses(api, token)
                    else -> Api2.myAssignments(api, token)
                }
            }
            result = formatJson(r.optJSONObject("data") ?: r)
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(14.dp)) {
        TechKicker("// EXAM")
        Text("班级考试", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 20.sp)
        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            GhostButton("我的班级", Modifier.weight(1f)) { tab = "classes" }
            PrimaryButton("考试作业", Modifier.weight(1f)) { tab = "assignments" }
        }
        Spacer(Modifier.height(12.dp))
        TechCard { Text(result, color = QizhiColors.ink2, fontSize = 12.sp, lineHeight = 18.sp) }
    }
}
