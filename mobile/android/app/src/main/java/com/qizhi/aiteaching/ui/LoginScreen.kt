package com.qizhi.aiteaching.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.qizhi.aiteaching.Api
import com.qizhi.aiteaching.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * 登录 / 注册 — 与 Web 版对齐
 * Bug 修复：
 *  - BasicTextField 保证手机可输入
 *  - 提交时以输入框内容为准（不丢字）
 *  - 注册可选邮箱、角色
 *  - 长期登录保存
 */
@Composable
fun LoginScreen(onLoginSuccess: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val cs = MaterialTheme.colorScheme

    var isLogin by mutableStateOf(true)
    var username by mutableStateOf("")
    var password by mutableStateOf("")
    var email by mutableStateOf("")
    var role by mutableStateOf("student")
    var loading by mutableStateOf(false)
    var error by mutableStateOf("")

    Column(
        Modifier
            .fillMaxSize()
            .background(QizhiColors.bg)
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 20.dp, vertical = 24.dp)
            .imePadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        QizhiLogo(size = 44.dp)
        Spacer(Modifier.height(10.dp))
        Text("QIZHI.AI", color = QizhiColors.accent, fontWeight = FontWeight.Bold, fontSize = 22.sp, letterSpacing = 3.sp)
        Text("AI LEARNING AGENT SYSTEM", color = QizhiColors.ink3, fontSize = 10.sp, letterSpacing = 2.5.sp)
        Spacer(Modifier.height(28.dp))

        // 卡片
        TechCard(modifier = Modifier.fillMaxWidth(), contentPadding = PaddingValues(16.dp)) {
            TechKicker("01 / ACCESS TERMINAL")
            Spacer(Modifier.height(6.dp))
            Text(if (isLogin) "登录系统" else "创建账号", color = QizhiColors.ink, fontWeight = FontWeight.Bold, fontSize = 22.sp)
            Spacer(Modifier.height(14.dp))

            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PrimaryButton("登录", Modifier.weight(1f), enabled = !isLogin) { isLogin = true; error = "" }
                GhostButton("注册", Modifier.weight(1f), enabled = isLogin) { isLogin = false; error = "" }
            }
            Spacer(Modifier.height(14.dp))

            if (!isLogin) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    GhostButton("我是学生", Modifier.weight(1f)) { role = "student" }
                    PrimaryButton("我是老师", Modifier.weight(1f)) { role = "teacher" }
                }
                Spacer(Modifier.height(12.dp))
            }

            Text("01  USERNAME", color = QizhiColors.ink4, fontSize = 11.sp, letterSpacing = 1.5.sp)
            Spacer(Modifier.height(6.dp))
            GlassInput(username, { username = it }, placeholder = "请输入用户名", enabled = !loading)
            Spacer(Modifier.height(12.dp))
            Text("02  PASSWORD", color = QizhiColors.ink4, fontSize = 11.sp, letterSpacing = 1.5.sp)
            Spacer(Modifier.height(6.dp))
            GlassInput(
                password, { password = it },
                placeholder = "请输入密码",
                enabled = !loading,
                isPassword = true,
                keyboardType = KeyboardType.Password,
            )

            if (!isLogin) {
                Spacer(Modifier.height(12.dp))
                Text("03  EMAIL（可选）", color = QizhiColors.ink4, fontSize = 11.sp, letterSpacing = 1.5.sp)
                Spacer(Modifier.height(6.dp))
                GlassInput(email, { email = it }, placeholder = "your@email.com", enabled = !loading, keyboardType = KeyboardType.Email)
            }

            if (error.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Text(error, color = QizhiColors.danger, fontSize = 13.sp)
            }

            Spacer(Modifier.height(18.dp))
            PrimaryButton(if (loading) "请稍候…" else if (isLogin) "登录系统  →" else "创建账号", Modifier.fillMaxWidth(), enabled = !loading) {
                val u = username.trim()
                val p = password
                if (u.isEmpty() || p.isEmpty()) { error = "请填写用户名和密码"; return@PrimaryButton }
                if (!isLogin && u.length < 3) { error = "用户名至少3个字符"; return@PrimaryButton }
                if (!isLogin && p.length < 6) { error = "密码至少6位"; return@PrimaryButton }
                loading = true
                error = ""
                scope.launch {
                    val base = Prefs.apiBase(ctx)
                    val res = withContext(Dispatchers.IO) {
                        if (isLogin) Api.login(base, u, p)
                        else Api.register(base, u, p, email.trim(), role)
                    }
                    loading = false
                    if (res.ok && res.token.isNotBlank()) {
                        Prefs.saveLogin(ctx, res.token, res.username, res.role.ifBlank { role }, email.trim())
                        onLoginSuccess()
                    } else {
                        error = res.msg.ifBlank { "操作失败，请重试" }
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            GhostButton("游客模式体验", Modifier.fillMaxWidth()) {
                Prefs.saveLogin(ctx, "", "游客", "guest")
                onLoginSuccess()
            }

            Spacer(Modifier.height(14.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("POWERED BY MULTI-AGENT AI", color = QizhiColors.ink4, fontSize = 10.sp, letterSpacing = 1.5.sp)
                Text("ENCRYPTED · LOCAL", color = QizhiColors.accent, fontSize = 10.sp, letterSpacing = 1.5.sp)
            }
        }

        Spacer(Modifier.height(16.dp))
        MarqueeBar(
            listOf("六大智能体协同", "个性化学习路径", "智能辅导", "学情分析", "资源生成", "班级管理"),
        )
        Text("© 2026 QIZHI.AI · MULTI-AGENT LEARNING SYSTEM", color = QizhiColors.ink4, fontSize = 10.sp, letterSpacing = 1.5.sp)
    }
}
