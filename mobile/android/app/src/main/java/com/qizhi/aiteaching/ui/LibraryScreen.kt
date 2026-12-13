package com.qizhi.aiteaching.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject

data class BookItem(val title: String, val chapter: String, val kind: String, val file: String)

@Composable
fun LibraryScreen() {
    val ctx = LocalContext.current
    var items by remember { mutableStateOf(listOf<BookItem>()) }
    var open by remember { mutableStateOf<BookItem?>(null) }
    var content by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        items = try {
            val raw = ctx.assets.open("offline-library/index.json").bufferedReader().use { it.readText() }
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o: JSONObject = arr.getJSONObject(i)
                    add(
                        BookItem(
                            title = o.optString("title"),
                            chapter = o.optString("chapter"),
                            kind = o.optString("kind"),
                            file = o.optString("file"),
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    if (open == null) {
        Column(Modifier.fillMaxSize().padding(12.dp)) {
            Text(
                "内置概率论教材 / 题库 · 无网可看 · ${items.size} 篇",
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                fontSize = 12.sp,
            )
            Spacer(Modifier.height(10.dp))
            if (items.isEmpty()) {
                Text("暂无离线内容（需把 offline-library 打进 assets）", fontSize = 13.sp)
            } else {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(items) { it ->
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    open = it
                                    content = try {
                                        ctx.assets.open("offline-library/${it.file}").bufferedReader().use { r -> r.readText() }
                                    } catch (_: Exception) {
                                        "无法打开文件"
                                    }
                                },
                        ) {
                            Column(Modifier.padding(12.dp)) {
                                Text(it.title, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                Text(
                                    "${it.chapter} · ${it.kind}",
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontSize = 11.sp,
                                )
                            }
                        }
                    }
                }
            }
        }
    } else {
        Column(Modifier.fillMaxSize().padding(12.dp)) {
            TextButton(onClick = { open = null }) { Text("← 返回列表") }
            Text(open!!.title, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            Text(open!!.chapter, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            Spacer(Modifier.height(8.dp))
            Card {
                Text(
                    content,
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(12.dp),
                    fontFamily = FontFamily.Serif,
                    fontSize = 14.sp,
                    lineHeight = 22.sp,
                )
            }
        }
    }
}
