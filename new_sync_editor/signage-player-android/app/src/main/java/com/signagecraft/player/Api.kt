package com.signagecraft.player

import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

/**
 * Minimal backend client — no third-party HTTP library, to keep the APK small
 * and dependable on low-end Android 10 boxes. All calls are blocking and must
 * run off the main thread (MainActivity uses a background executor).
 */
object Api {

    /** POST /api/devices/register -> { device_id, api_token, pairing_code } */
    fun registerDevice(server: String, name: String): JSONObject {
        val body = JSONObject().put("name", name)
        return postJson("$server/api/devices/register", body, null)
    }

    /** GET /api/devices/me/playlist (header X-Device-Token) */
    fun fetchPlaylist(server: String, token: String): JSONObject {
        val url = URL("$server/api/devices/me/playlist")
        val c = url.openConnection() as HttpURLConnection
        c.requestMethod = "GET"
        c.setRequestProperty("X-Device-Token", token)
        c.connectTimeout = 8000
        c.readTimeout = 8000
        return readJson(c)
    }

    /**
     * POST /api/devices/me/heartbeat
     * Also reports the content version (refresh_at) this device has finished
     * downloading + applying, so the dashboard can confirm delivery.
     */
    fun heartbeat(server: String, token: String, appliedRefreshAt: Long = 0L) {
        try {
            val c = URL("$server/api/devices/me/heartbeat").openConnection() as HttpURLConnection
            c.requestMethod = "POST"
            c.doOutput = true
            c.setRequestProperty("X-Device-Token", token)
            c.setRequestProperty("Content-Type", "application/json")
            c.connectTimeout = 8000
            c.readTimeout = 8000
            OutputStreamWriter(c.outputStream).use {
                it.write(JSONObject().put("applied_refresh_at", appliedRefreshAt).toString())
            }
            c.responseCode // fire and forget
            c.disconnect()
        } catch (_: Exception) { /* offline is fine */ }
    }

    private fun postJson(urlStr: String, body: JSONObject, token: String?): JSONObject {
        val c = URL(urlStr).openConnection() as HttpURLConnection
        c.requestMethod = "POST"
        c.doOutput = true
        c.setRequestProperty("Content-Type", "application/json")
        if (token != null) c.setRequestProperty("X-Device-Token", token)
        c.connectTimeout = 8000
        c.readTimeout = 8000
        OutputStreamWriter(c.outputStream).use { it.write(body.toString()) }
        return readJson(c)
    }

    private fun readJson(c: HttpURLConnection): JSONObject {
        val code = c.responseCode
        val stream = if (code in 200..299) c.inputStream else c.errorStream
        val text = stream?.bufferedReader()?.use { it.readText() } ?: "{}"
        c.disconnect()
        return JSONObject(text)
    }
}