package com.qizhi.aiteaching

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** 轻量 API 客户端（登录/问答/健康检查） */
object Api {
    private val json = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(120, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    data class LoginResult(val ok: Boolean, val token: String, val username: String, val role: String, val msg: String)

    fun login(baseUrl: String, username: String, password: String): LoginResult {
        val body = JSONObject()
            .put("username", username)
            .put("password", password)
            .toString()
            .toRequestBody(json)
        val req = Request.Builder().url("$baseUrl/auth/login").post(body).build()
        return try {
            client.newCall(req).execute().use { resp ->
                val txt = resp.body?.string().orEmpty()
                val o = JSONObject(txt)
                if (o.optBoolean("success", false)) {
                    val u = o.optJSONObject("user") ?: JSONObject()
                    LoginResult(
                        ok = true,
                        token = o.optString("token"),
                        username = u.optString("username", username),
                        role = u.optString("role", "student"),
                        msg = o.optString("message", "ok"),
                    )
                } else {
                    LoginResult(false, "", "", "", o.optString("message", "登录失败"))
                }
            }
        } catch (e: Exception) {
            LoginResult(false, "", "", "", "网络错误：${e.message ?: "无法连接服务器"}")
        }
    }

    fun register(baseUrl: String, username: String, password: String, email: String, role: String): LoginResult {
        val body = JSONObject()
            .put("username", username)
            .put("password", password)
            .put("email", email)
            .put("role", role)
            .toString()
            .toRequestBody(json)
        val req = Request.Builder().url("$baseUrl/auth/register").post(body).build()
        return try {
            client.newCall(req).execute().use { resp ->
                val txt = resp.body?.string().orEmpty()
                val o = JSONObject(txt)
                if (o.optBoolean("success", false)) {
                    val u = o.optJSONObject("user") ?: JSONObject()
                    LoginResult(true, o.optString("token"), u.optString("username", username), u.optString("role", role), o.optString("message", "ok"))
                } else {
                    LoginResult(false, "", "", "", o.optString("message", "注册失败"))
                }
            }
        } catch (e: Exception) {
            LoginResult(false, "", "", "", "网络错误：${e.message ?: "无法连接服务器"}")
        }
    }

    /** AI 问答（非流式，简洁接口） */
    fun askTutor(baseUrl: String, token: String, question: String, subject: String): String {
        val body = JSONObject()
            .put("question", question)
            .put("subject", subject.ifBlank { "通用" })
            .put("preferred_format", "concise")
            .toString()
            .toRequestBody(json)
        val req = Request.Builder()
            .url("$baseUrl/agent/tutor")
            .post(body)
            .header("Authorization", "Bearer $token")
            .build()
        return try {
            client.newCall(req).execute().use { resp ->
                val txt = resp.body?.string().orEmpty()
                val o = JSONObject(txt)
                val data = o.optJSONObject("data") ?: o
                val answer = data.optJSONObject("answer") ?: data
                val text = answer.optJSONObject("text_answer")?.optString("summary")
                    ?: answer.optString("summary")
                    ?: answer.optString("content")
                    ?: txt
                text.ifBlank { txt.take(2000) }
            }
        } catch (e: Exception) {
            "网络错误：${e.message ?: "请检查服务器"}"
        }
    }

    fun health(baseUrl: String): Boolean {
        val req = Request.Builder().url("$baseUrl/health").get().build()
        return try {
            client.newCall(req).execute().use { it.isSuccessful }
        } catch (_: Exception) {
            false
        }
    }
}
