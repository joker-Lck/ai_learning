package com.qizhi.aiteaching

import android.content.Context
import android.content.SharedPreferences

/** 统一用户/偏好存储，长期登录 + 字号 + 服务器地址 */
object Prefs {
    private const val NAME = "qizhi"
    private fun sp(context: Context): SharedPreferences =
        context.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    const val KEY_TOKEN = "auth_token"
    const val KEY_USER_JSON = "user_info"
    const val KEY_GUEST = "is_guest"
    const val KEY_API_BASE = "api_base_url"
    const val KEY_FONT_SCALE = "font_scale"
    const val KEY_THEME = "theme"

    fun putString(ctx: Context, k: String, v: String?) = sp(ctx).edit().putString(k, v).apply()
    fun getString(ctx: Context, k: String, def: String? = null): String? =
        sp(ctx).getString(k, def)

    fun putBoolean(ctx: Context, k: String, v: Boolean) = sp(ctx).edit().putBoolean(k, v).apply()
    fun getBoolean(ctx: Context, k: String, def: Boolean = false): Boolean =
        sp(ctx).getBoolean(k, def)

    fun token(ctx: Context): String? = getString(ctx, KEY_TOKEN)
    fun apiBase(ctx: Context): String {
        val custom = getString(ctx, KEY_API_BASE)?.trim().orEmpty()
        return if (custom.isNotEmpty()) custom.trimEnd('/')
        else "http://101.201.80.167:8000/api"
    }

    fun fontScale(ctx: Context): Float =
        when (getString(ctx, KEY_FONT_SCALE, "standard")) {
            "small" -> 0.88f
            "large" -> 1.12f
            else -> 1f
        }

    fun saveLogin(ctx: Context, token: String, username: String, role: String, email: String = "") {
        putString(ctx, KEY_TOKEN, token)
        putString(ctx, KEY_USER_JSON, """{"username":"$username","role":"$role","email":"$email"}""")
        putBoolean(ctx, KEY_GUEST, role == "guest")
    }

    fun logout(ctx: Context) {
        sp(ctx).edit()
            .remove(KEY_TOKEN)
            .remove(KEY_USER_JSON)
            .remove(KEY_GUEST)
            .apply()
    }

    fun isLoggedIn(ctx: Context): Boolean =
        !token(ctx).isNullOrBlank() && !getBoolean(ctx, KEY_GUEST, false)

    fun username(ctx: Context): String {
        val j = getString(ctx, KEY_USER_JSON).orEmpty()
        val m = Regex("\"username\"\\s*:\\s*\"([^\"]+)\"").find(j)
        return m?.groupValues?.getOrNull(1) ?: "同学"
    }

    fun role(ctx: Context): String {
        val j = getString(ctx, KEY_USER_JSON).orEmpty()
        val m = Regex("\"role\"\\s*:\\s*\"([^\"]+)\"").find(j)
        return m?.groupValues?.getOrNull(1) ?: "student"
    }
}
