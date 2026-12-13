package com.qizhi.aiteaching.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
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
import com.qizhi.aiteaching.Prefs
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class HomeTab { HOME, TUTOR, LIBRARY, ME }

enum class SubModule {
    NONE, TUTOR, LIBRARY, RESOURCES, PATH, PROFILE, QUIZ, CLASS, EXAM, CAPTURE, SETTINGS, TEACHER, ANALYTICS, PBL, CLASSROOM
}

data class ModuleItem(val title: String, val desc: String, val tag: String, val sub: SubModule)

@Composable
fun DashboardScreen(onLogout: () -> Unit) {
    val ctx = LocalContext.current
    var tab by mutableStateOf(HomeTab.HOME)
    var sub by mutableStateOf(SubModule.NONE)

    val title = when {
        sub == SubModule.NONE -> when (tab) {
            HomeTab.HOME -> "工作台"
            HomeTab.TUTOR -> "智能辅导"
            HomeTab.LIBRARY -> "离线教材"
            HomeTab.ME -> "我的"
        }
        else -> when (sub) {
            SubModule.TUTOR -> "智能辅导"
            SubModule.LIBRARY -> "离线教材"
            SubModule.RESOURCES -> "学习资源"
            SubModule.PATH -> "学习路径"
            SubModule.PROFILE -> "学习画像"
            SubModule.QUIZ -> "在线做题"
            SubModule.CLASS -> "班级"
            SubModule.EXAM -> "考试"
            SubModule.CAPTURE -> "随身采集"
            SubModule.SETTINGS -> "设置"
            SubModule.TEACHER -> "教师端"
            SubModule.ANALYTICS -> "学情分析"
            SubModule.PBL -> "PBL 项目"
            SubModule.CLASSROOM -> "沉浸式课堂"
            SubModule.NONE -> ""
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
    ) {
        TopBar(
            title = title,
            onBack = when {
                sub != SubModule.NONE -> ({ sub = SubModule.NONE })
                tab != HomeTab.HOME -> ({ tab = HomeTab.HOME })
                else -> null
            },
        )

        Box(Modifier.weight(1f)) {
            when {
                sub == SubModule.TUTOR -> TutorScreenFull()
                sub == SubModule.LIBRARY -> LibraryScreen()
                sub == SubModule.RESOURCES -> ResourcesScreenFull()
                sub == SubModule.PATH -> PathScreenFull()
                sub == SubModule.PROFILE -> ProfileScreenFull()
                sub == SubModule.QUIZ -> QuizScreenFull()
                sub == SubModule.CLASS -> ClassExamScreenFull(false)
                sub == SubModule.EXAM -> ExamCenterScreenFull()
                sub == SubModule.CAPTURE -> CaptureScreenFull()
                sub == SubModule.SETTINGS -> SettingsScreenFull()
                sub == SubModule.TEACHER -> TeacherScreenFull()
                sub == SubModule.ANALYTICS -> AnalyticsScreenFull()
                sub == SubModule.PBL -> PblScreenFull()
                sub == SubModule.CLASSROOM -> ClassroomScreenFull()
                tab == HomeTab.HOME -> HomeContent(onOpen = { sub = it })
                tab == HomeTab.TUTOR -> TutorScreenFull()
                tab == HomeTab.LIBRARY -> LibraryScreen()
                tab == HomeTab.ME -> MeScreen(
                    onLogout = onLogout,
                    onOpenSettings = { sub = SubModule.SETTINGS },
                    onOpenTeacher = { sub = SubModule.TEACHER },
                )
            }
        }

        NavigationBar {
            NavigationBarItem(selected = tab == HomeTab.HOME, onClick = { tab = HomeTab.HOME; sub = SubModule.NONE }, icon = { Text("▣") }, label = { Text("工作台") })
            NavigationBarItem(selected = tab == HomeTab.TUTOR, onClick = { tab = HomeTab.TUTOR; sub = SubModule.NONE }, icon = { Text("✦") }, label = { Text("AI问答") })
            NavigationBarItem(selected = tab == HomeTab.LIBRARY, onClick = { tab = HomeTab.LIBRARY; sub = SubModule.NONE }, icon = { Text("▤") }, label = { Text("教材") })
            NavigationBarItem(selected = tab == HomeTab.ME, onClick = { tab = HomeTab.ME; sub = SubModule.NONE }, icon = { Text("●") }, label = { Text("我的") })
        }
    }
}

@Composable
private fun TopBar(title: String, onBack: (() -> Unit)?) {
    val cs = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().height(52.dp).padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            TextButton(onClick = onBack) { Text("← 返回", color = cs.onSurfaceVariant, fontSize = 13.sp) }
        }
        Text(title, color = cs.onSurface, fontWeight = FontWeight.Bold, fontSize = 18.sp, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun HomeContent(onOpen: (SubModule) -> Unit) {
    val ctx = LocalContext.current
    val name = Prefs.username(ctx)
    val date = SimpleDateFormat("MM/dd EEE", Locale.getDefault()).format(Date())

    Column(
        Modifier
            .fillMaxSize()
            .background(QizhiColors.bg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 14.dp, vertical = 16.dp),
    ) {
        Text(
            "//$date · WORKSPACE",
            color = QizhiColors.accent,
            fontSize = 11.sp,
            letterSpacing = 2.sp,
        )
        Spacer(Modifier.height(8.dp))
        Text("你好，$name", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 22.sp)
        Text("准备好开始今天的学习了吗？", color = QizhiColors.ink3, fontSize = 13.sp)
        Spacer(Modifier.height(16.dp))

        val modules = listOf(
            ModuleItem("AI 问答", "多轮对话 · 知识库增强答疑", "01", SubModule.TUTOR),
            ModuleItem("离线教材", "内置概率论教材/题库 · 无网可看", "02", SubModule.LIBRARY),
            ModuleItem("学习资源", "7 种资源类型一键生成", "03", SubModule.RESOURCES),
            ModuleItem("学习路径", "自动规划最优学习计划", "04", SubModule.PATH),
            ModuleItem("学习画像", "9 维度动态能力画像", "05", SubModule.PROFILE),
            ModuleItem("在线做题", "自适应出题 · 错题重练", "06", SubModule.QUIZ),
            ModuleItem("我的班级", "班级 · 邀请码 · 作业", "07", SubModule.CLASS),
            ModuleItem("班级考试", "在线作答 · 定时交卷", "08", SubModule.EXAM),
            ModuleItem("随身采集", "拍板书/讲义 → AI 入知识库", "09", SubModule.CAPTURE),
            ModuleItem("教师端", "班级管理 · 学情", "10", SubModule.TEACHER),
            ModuleItem("设置", "服务器 · 字号", "11", SubModule.SETTINGS),
            ModuleItem("知识库", "云端检索增强", "12", SubModule.RESOURCES),
            ModuleItem("学情分析", "数据统计与趋势", "13", SubModule.ANALYTICS),
            ModuleItem("PBL 项目", "里程碑 · AI 导师", "14", SubModule.PBL),
            ModuleItem("沉浸式课堂", "AI 师生 · 白板", "15", SubModule.CLASSROOM),
        )

        Text("// MODULES", color = QizhiColors.accent, fontSize = 11.sp, letterSpacing = 2.sp)
        Spacer(Modifier.height(10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            modules.chunked(2).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { m ->
                        ModuleCard(
                            index = m.tag,
                            title = m.title,
                            desc = m.desc,
                            modifier = Modifier.weight(1f),
                            onClick = { onOpen(m.sub) },
                        )
                    }
                    if (row.size == 1) Spacer(Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun ModuleCard(
    index: String,
    title: String,
    desc: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    QizhiModuleCard(index, title, desc, modifier, onClick)
}

@Composable
private fun MeScreen(onLogout: () -> Unit, onOpenSettings: () -> Unit, onOpenTeacher: () -> Unit) {
    val ctx = LocalContext.current
    val cs = MaterialTheme.colorScheme
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Text("账号", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = cs.onSurface)
        Spacer(Modifier.height(8.dp))
        Text("用户：${Prefs.username(ctx)}", color = cs.onSurfaceVariant)
        Text("角色：${Prefs.role(ctx)}", color = cs.onSurfaceVariant)
        Text("服务器：${Prefs.apiBase(ctx)}", color = cs.onSurfaceVariant, fontSize = 12.sp)
        Spacer(Modifier.height(16.dp))
        OutlinedButton(onClick = onOpenSettings, modifier = Modifier.fillMaxWidth()) { Text("设置") }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = onOpenTeacher, modifier = Modifier.fillMaxWidth()) { Text("教师端") }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(onClick = onLogout, modifier = Modifier.fillMaxWidth()) { Text("退出登录", color = cs.error) }
    }
}
