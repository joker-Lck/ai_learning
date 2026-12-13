package com.qizhi.aiteaching.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val DarkColors = darkColorScheme(
    primary = QizhiColors.accent,
    onPrimary = QizhiColors.onAccent,
    primaryContainer = QizhiColors.accent2,
    onPrimaryContainer = QizhiColors.onAccent,
    secondary = QizhiColors.accent2,
    onSecondary = QizhiColors.onAccent,
    background = QizhiColors.bg,
    onBackground = QizhiColors.ink,
    surface = QizhiColors.panel,
    onSurface = QizhiColors.ink,
    surfaceVariant = QizhiColors.panel2,
    onSurfaceVariant = QizhiColors.ink2,
    surfaceTint = QizhiColors.accent,
    outline = QizhiColors.lineStrong,
    outlineVariant = QizhiColors.line,
    error = QizhiColors.danger,
    onError = Color.White,
)

private val LightColors = lightColorScheme(
    primary = QizhiColors.lightAccent,
    onPrimary = QizhiColors.lightOnAccent,
    primaryContainer = QizhiColors.lightAccent2,
    onPrimaryContainer = QizhiColors.lightOnAccent,
    secondary = QizhiColors.lightAccent2,
    onSecondary = QizhiColors.lightOnAccent,
    background = QizhiColors.lightBg,
    onBackground = QizhiColors.lightInk,
    surface = QizhiColors.lightPanel,
    onSurface = QizhiColors.lightInk,
    surfaceVariant = QizhiColors.lightPanel2,
    onSurfaceVariant = QizhiColors.lightInk2,
    outline = Color(0x57121212),
    outlineVariant = QizhiColors.lightLine,
    error = QizhiColors.lightDanger,
    onError = Color.White,
)

@Composable
fun QizhiTheme(dark: Boolean = true, content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        content = content,
    )
}
