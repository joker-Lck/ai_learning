package com.qizhi.aiteaching.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.qizhi.aiteaching.Api
import com.qizhi.aiteaching.Prefs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class ChatMsg(val role: String, val text: String)

@Composable
fun TutorScreen() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val cs = MaterialTheme.colorScheme

    val messages = remember {
        mutableStateListOf(
            ChatMsg("ai", "你好！我是 AI 学习助手。\n\n有什么学习问题都可以问我，比如：知识点讲解、解题思路、概念区别。\n\n（支持简洁回答，学科可不填）")
        )
    }
    var input by mutableStateOf("")
    var subject by mutableStateOf("")
    var loading by mutableStateOf(false)
    val listState = rememberLazyListState()

    LaunchedEffect(messages.size) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1)
    }

    Column(Modifier.fillMaxSize().padding(horizontal = 12.dp, vertical = 8.dp)) {
        LazyColumn(
            state = listState,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            items(messages) { m ->
                ChatBubble(m, cs.primary, cs.surface, cs.onSurface, cs.onSurfaceVariant)
            }
        }

        // 学科可选
        OutlinedTextField(
            value = subject,
            onValueChange = { subject = it },
            label = { Text("学科（可选）", fontSize = 12.sp) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(8.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = input,
                onValueChange = { input = it },
                placeholder = { Text("输入你的问题…", fontSize = 13.sp) },
                modifier = Modifier.weight(1f),
                maxLines = 3,
            )
            Spacer(Modifier.width(8.dp))
            Button(
                onClick = {
                    val q = input.trim()
                    if (q.isEmpty() || loading) return@Button
                    messages.add(ChatMsg("user", q))
                    input = ""
                    loading = true
                    scope.launch {
                        val token = Prefs.token(ctx).orEmpty()
                        val base = Prefs.apiBase(ctx)
                        val ans = withContext(Dispatchers.IO) {
                            Api.askTutor(base, token, q, subject.trim())
                        }
                        messages.add(ChatMsg("ai", ans))
                        loading = false
                    }
                },
                enabled = !loading && input.isNotBlank(),
                modifier = Modifier.height(48.dp),
            ) {
                Text(if (loading) "…" else "提问", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun ChatBubble(
    m: ChatMsg,
    primary: androidx.compose.ui.graphics.Color,
    surface: androidx.compose.ui.graphics.Color,
    onSurface: androidx.compose.ui.graphics.Color,
    onSurfaceVariant: androidx.compose.ui.graphics.Color,
) {
    val isUser = m.role == "user"
    Row(Modifier.fillMaxWidth(), horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start) {
        Surface(
            color = if (isUser) primary else surface,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.widthIn(max = 320.dp),
        ) {
            Text(
                m.text,
                color = if (isUser) androidx.compose.ui.graphics.Color(0xFF2A1600) else onSurface,
                fontSize = 14.sp,
                lineHeight = 20.sp,
                modifier = Modifier.padding(12.dp),
            )
        }
    }
}
