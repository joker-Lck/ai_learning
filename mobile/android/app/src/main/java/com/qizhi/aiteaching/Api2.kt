package com.qizhi.aiteaching

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit

/** 扩展 API：资源/路径/画像/出题/教师/上传 */
object Api2 {
    private val json = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(180, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private fun auth(token: String): (Request.Builder) -> Request.Builder = {
        if (token.isNotBlank()) it.header("Authorization", "Bearer $token") else it
    }

    private fun post(baseUrl: String, path: String, token: String, body: JSONObject): JSONObject {
        val req = auth(token)(Request.Builder().url("$baseUrl$path").post(body.toString().toRequestBody(json))).build()
        return try {
            client.newCall(req).execute().use { it.body?.string()?.let { s -> JSONObject(s) } ?: JSONObject() }
        } catch (e: Exception) {
            JSONObject().put("success", false).put("message", "网络错误：${e.message}")
        }
    }

    private fun get(baseUrl: String, path: String, token: String): JSONObject {
        val req = auth(token)(Request.Builder().url("$baseUrl$path").get()).build()
        return try {
            client.newCall(req).execute().use { it.body?.string()?.let { s -> JSONObject(s) } ?: JSONObject() }
        } catch (e: Exception) {
            JSONObject().put("success", false).put("message", "网络错误：${e.message}")
        }
    }

    /** 生成学习资源 */
    fun generateResources(baseUrl: String, token: String, subject: String, topic: String, difficulty: String = "medium"): JSONObject {
        val body = JSONObject()
            .put("subject", subject)
            .put("topic", topic)
            .put("resource_types", JSONArray(listOf("document")))
            .put("difficulty", difficulty)
        return post(baseUrl, "/agent/generate-resources", token, body)
    }

    /** 学习路径规划 */
    fun planPath(baseUrl: String, token: String, goal: String): JSONObject {
        val body = JSONObject().put("goal", goal).put("learning_goal", goal)
        return post(baseUrl, "/agent/plan-path", token, body)
    }

    /** 学习画像 */
    fun getProfile(baseUrl: String, token: String): JSONObject = get(baseUrl, "/agent/get-profile", token)

    /** AI 学习计划 */
    fun studyPlan(baseUrl: String, token: String, goal: String): JSONObject {
        val body = JSONObject().put("plan_type", "weekly").put("user_requirements", goal).put("custom_goal", goal)
        return post(baseUrl, "/agent/generate-study-plan", token, body)
    }

    /** 自适应出题 */
    fun startQuiz(baseUrl: String, token: String, subject: String, topic: String, count: Int = 5): JSONObject {
        val body = JSONObject()
            .put("subject", (subject + " " + topic).trim().ifBlank { "综合" })
            .put("count", count)
        return post(baseUrl, "/agent/quiz/adaptive", token, body)
    }

    fun submitQuiz(baseUrl: String, token: String, sessionId: Int, answers: JSONArray): JSONObject {
        val body = JSONObject().put("session_id", sessionId).put("answers", answers)
        return post(baseUrl, "/agent/quiz/submit", token, body)
    }

    /** 我的班级 */
    fun myClasses(baseUrl: String, token: String): JSONObject = get(baseUrl, "/student/my-classes", token)

    /** 教师班级列表 */
    fun teacherClasses(baseUrl: String, token: String): JSONObject = get(baseUrl, "/teacher/classes", token)

    /** 考试作业 */
    fun myAssignments(baseUrl: String, token: String): JSONObject = get(baseUrl, "/exam/my-assignments", token)

    /** 拍照/文件上传（随身采集） */
    fun uploadCapture(baseUrl: String, token: String, file: File, kind: String = "board"): JSONObject {
        return try {
            val body = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("file", file.name, file.asRequestBody("image/*".toMediaType()))
                .addFormDataPart("kind", kind)
                .build()
            val req = auth(token)(Request.Builder().url("$baseUrl/capture/ingest").post(body)).build()
            client.newCall(req).execute().use { it.body?.string()?.let { s -> JSONObject(s) } ?: JSONObject() }
        } catch (e: Exception) {
            JSONObject().put("success", false).put("message", "上传失败：${e.message}")
        }
    }
}
