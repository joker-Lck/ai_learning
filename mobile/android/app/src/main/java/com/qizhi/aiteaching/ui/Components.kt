package com.qizhi.aiteaching.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** 像素风启智 Logo（与 Web 一致） */
@Composable
fun QizhiLogo(size: Dp = 36.dp) {
    val cell = size / 4.2f
    val gap = 2.dp
    val pattern = intArrayOf(0, 2, 4, 6, 8, 3)
    Column(
        Modifier
            .size(size)
            .border(1.dp, QizhiColors.accent, RoundedCornerShape(2.dp))
            .padding(3.dp),
        verticalArrangement = Arrangement.spacedBy(gap),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        repeat(3) { r ->
            Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                repeat(3) { c ->
                    val on = (r * 3 + c) in pattern
                    Box(
                        Modifier
                            .size(cell)
                            .background(if (on) QizhiColors.accent else Color.Transparent),
                    )
                }
            }
        }
    }
}

/** 科技卡片（glass / tech-card） */
@Composable
fun TechCard(
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(12.dp),
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(4.dp)
    val base = Modifier
        .then(modifier)
        .clip(shape)
        .background(QizhiColors.panel)
        .border(1.dp, QizhiColors.line, shape)
        .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
        .padding(contentPadding)
    Column(base) { content() }
}

/** 终端风格 kicker：// MODULES */
@Composable
fun TechKicker(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        color = QizhiColors.accent,
        fontSize = 11.sp,
        fontWeight = FontWeight.Medium,
        letterSpacing = 2.sp,
        modifier = modifier,
    )
}

/** 主按钮 */
@Composable
fun PrimaryButton(
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(2.dp)
    Box(
        modifier = modifier
            .height(42.dp)
            .clip(shape)
            .background(if (enabled) QizhiColors.accent else QizhiColors.accent.copy(alpha = 0.35f))
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = QizhiColors.onAccent,
            fontWeight = FontWeight.Bold,
            fontSize = 13.sp,
            letterSpacing = 1.5.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** 次按钮 */
@Composable
fun GhostButton(
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(2.dp)
    Box(
        modifier = modifier
            .height(42.dp)
            .clip(shape)
            .border(1.dp, QizhiColors.lineStrong, shape)
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text,
            color = QizhiColors.ink,
            fontWeight = FontWeight.Medium,
            fontSize = 13.sp,
            letterSpacing = 1.5.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** 模块卡（工作台十二宫格） */
@Composable
fun QizhiModuleCard(
    index: String,
    title: String,
    desc: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val shape = RoundedCornerShape(4.dp)
    Column(
        modifier
            .clip(shape)
            .background(QizhiColors.panel)
            .border(1.dp, QizhiColors.line, shape)
            .clickable(onClick = onClick),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .background(QizhiColors.panel2)
                .padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(index, color = QizhiColors.accent, fontSize = 10.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
            Spacer(Modifier.width(6.dp))
            Text(
                title,
                color = QizhiColors.ink,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.weight(1f))
            Box(
                Modifier
                    .size(5.dp)
                    .background(QizhiColors.accent, RoundedCornerShape(50)),
            )
        }
        Text(
            desc,
            color = QizhiColors.ink3,
            fontSize = 11.sp,
            lineHeight = 15.sp,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
        )
    }
}

/** 底部跑马灯条 */
@Composable
fun MarqueeBar(items: List<String>) {
    Box(
        Modifier
            .fillMaxWidth()
            .background(QizhiColors.accent)
            .padding(vertical = 8.dp),
    ) {
        Text(
            items.joinToString("    ◆    "),
            color = QizhiColors.onAccent,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.5.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 12.dp),
        )
    }
}

/** 玻璃输入框 */
@Composable
fun GlassInput(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    singleLine: Boolean = true,
    enabled: Boolean = true,
    isPassword: Boolean = false,
    keyboardType: androidx.compose.ui.text.input.KeyboardType = androidx.compose.ui.text.input.KeyboardType.Text,
) {
    val shape = RoundedCornerShape(2.dp)
    // 使用 BasicTextField 保证输入一定可用
    androidx.compose.foundation.text.BasicTextField(
        value = value,
        onValueChange = onValueChange,
        enabled = enabled,
        singleLine = singleLine,
        textStyle = androidx.compose.ui.text.TextStyle(
            color = QizhiColors.ink,
            fontSize = 14.sp,
        ),
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = keyboardType),
        visualTransformation = if (isPassword)
            androidx.compose.ui.text.input.PasswordVisualTransformation()
        else androidx.compose.ui.text.input.VisualTransformation.None,
        cursorBrush = androidx.compose.ui.graphics.SolidColor(QizhiColors.accent),
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(QizhiColors.glassBg)
            .border(1.dp, QizhiColors.line, shape)
            .padding(horizontal = 12.dp, vertical = 12.dp),
        decorationBox = { inner ->
            Box {
                if (value.isEmpty() && placeholder.isNotEmpty()) {
                    Text(placeholder, color = QizhiColors.ink4, fontSize = 14.sp)
                }
                inner()
            }
        },
    )
}
