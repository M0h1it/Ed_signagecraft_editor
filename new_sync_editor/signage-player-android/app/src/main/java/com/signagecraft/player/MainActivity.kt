package com.signagecraft.player

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import android.net.Uri
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var prefs: Prefs
    private lateinit var web: WebView
    private lateinit var pairingOverlay: LinearLayout
    private lateinit var pairingCodeView: TextView
    private lateinit var setupOverlay: LinearLayout

    private lateinit var cache: MediaCache
    private lateinit var assetLoader: WebViewAssetLoader

    private val ui = Handler(Looper.getMainLooper())
    private val io = Executors.newSingleThreadScheduledExecutor()
    private val POLL_SECONDS = 7L

    // ── OFFLINE DOWNLOAD (no sync) ─────────────────────────────────────────────
    // Media is downloaded to filesDir/media and served via androidx
    // WebViewAssetLoader at https://appassets.androidplatform.net/media/<file>.
    // WebViewAssetLoader does correct native HTTP range handling, so playback is
    // local-fast AND decode-safe (we do NOT reuse the old hand-rolled range
    // server that corrupted the decoder). A download-progress popup in the page
    // is driven via window.__dl(...) while files download.
    private val USE_LOCAL_CACHE = true
    private val LOCAL_DOMAIN = "appassets.androidplatform.net"
    private val LOCAL_PREFIX = "https://appassets.androidplatform.net/media/"

    // The page is loaded with the HTTP server as its base origin (NOT the https
    // appassets domain). That way a not-yet-cached video (http://server/...) is
    // http-on-http (allowed), and cached files (https://appassets/...) are
    // https-on-http (also allowed) — no "mixed content" block either way.
    // MIXED_CONTENT_ALWAYS_ALLOW alone did NOT reliably allow media on this
    // WebView, so we avoid the https page origin entirely.
    private fun pageBaseUrl(): String = (prefs.serverUrl ?: "http://localhost").trimEnd('/') + "/"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        android.util.Log.i("SIGNAGE_BUILD", "phase33-clocksync")
        prefs = Prefs(this)
        cache = MediaCache(this)
        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/media/", WebViewAssetLoader.InternalStoragePathHandler(this, cache.directory()))
            .build()
        setContentView(R.layout.activity_main)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemBars()

        web = findViewById(R.id.web)
        pairingOverlay = findViewById(R.id.pairingOverlay)
        pairingCodeView = findViewById(R.id.pairingCode)
        setupOverlay = findViewById(R.id.setupOverlay)

        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.settings.cacheMode = android.webkit.WebSettings.LOAD_DEFAULT
        // The player page is served from the local https domain
        // (appassets.androidplatform.net), but a not-yet-cached video still
        // points at the server's http:// URL. Without this, the WebView blocks
        // that as "mixed content" → SRC_NOT_SUPPORTED on first load. Allow it so
        // streaming works until the file is downloaded and served locally.
        web.settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_ALWAYS_ALLOW

        // Serve cached media via WebViewAssetLoader (native, correct range
        // handling). Requests to the local domain are served from filesDir/media;
        // everything else passes through (server URLs stream as a fallback).
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val u = request.url ?: return null
                if (u.host == LOCAL_DOMAIN) {
                    return assetLoader.shouldInterceptRequest(u)
                }
                return null
            }
        }

        if (prefs.serverUrl.isNullOrBlank()) {
            showSetup()
        } else {
            restoreLastContent()
            start()
        }
    }

    private fun showSetup() {
        setupOverlay.visibility = View.VISIBLE
        pairingOverlay.visibility = View.GONE
        val input = findViewById<EditText>(R.id.serverInput)
        input.setText(prefs.serverUrl ?: "http://")
        findViewById<Button>(R.id.serverSave).setOnClickListener {
            val url = input.text.toString().trim().trimEnd('/')
            if (url.startsWith("http")) {
                prefs.serverUrl = url
                setupOverlay.visibility = View.GONE
                start()
            }
        }
    }

    /** Re-render whatever was last playing, from persisted JSON + cached files. */
    private fun restoreLastContent() {
        val itemsStr = prefs.lastItems ?: return
        try {
            val items = JSONArray(itemsStr)
            if (items.length() == 0) return
            val tile = prefs.lastTile?.let { JSONObject(it) }
            val fit = prefs.lastFit
            val sync = prefs.lastSync?.let { JSONObject(it) }
            val cover = prefs.lastCover?.let { JSONObject(it) }
            val localItems = rewriteToLocal(items, tile)   // local URLs -> play offline
            pairingOverlay.visibility = View.GONE
            val html = PlayerPage.build(localItems, sync, tile, fit, rewriteCoverToLocal(cover))
            web.loadDataWithBaseURL(pageBaseUrl(), html, "text/html", "utf-8", null)
            pageLoaded = true
        } catch (e: Exception) { /* corrupt cache — ignore, poll will load fresh */ }
    }

    private var pollStarted = false
    @Volatile private var preparing = false
    @Volatile private var pageLoaded = false
    // Smoothed, round-trip-compensated clock skew (device − server), ms.
    @Volatile private var smoothedSkew: Long? = null

    private fun start() {
        io.execute {
            try {
                if (prefs.deviceToken.isNullOrBlank()) {
                    val res = Api.registerDevice(prefs.serverUrl!!, android.os.Build.MODEL ?: "Screen")
                    prefs.deviceToken = res.optString("api_token")
                    prefs.pairingCode = res.optString("pairing_code")
                    ui.post { showPairing(prefs.pairingCode) }
                }
            } catch (e: Exception) {
                ui.post {
                    if (prefs.deviceToken.isNullOrBlank() && prefs.lastItems == null) {
                        android.widget.Toast.makeText(
                            this@MainActivity,
                            "Can't reach ${prefs.serverUrl} — will keep retrying",
                            android.widget.Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        }
        if (!pollStarted) {
            pollStarted = true
            io.scheduleWithFixedDelay({ poll() }, 0, POLL_SECONDS, TimeUnit.SECONDS)
        }
    }

    private fun poll() {
        val server = prefs.serverUrl ?: return
        val token = prefs.deviceToken ?: return
        if (token.isBlank()) return
        try {
            Api.heartbeat(server, token, prefs.appliedRefreshAt)
            val t0 = System.currentTimeMillis()
            val res = Api.fetchPlaylist(server, token)
            val t1 = System.currentTimeMillis()
            val paired = res.optBoolean("paired", false)
            val playlist = res.optJSONObject("playlist")
            val items = playlist?.optJSONArray("items")

            if (!paired || playlist == null || items == null || items.length() == 0) {
                if (prefs.lastItems == null) ui.post { showPairing(prefs.pairingCode) }
                return
            }

            val tile = res.optJSONObject("tile")
            val fit = res.optString("fit", "cover")
            val cover = res.optJSONObject("sync_cover")   // Issue 1: resync cover
            // refresh_at bumps when an admin clicks "Update all screens" or
            // changes tile/fit — folding it (plus tile + fit + cover) into the
            // signature forces a reload + re-apply on the next poll.
            val refreshAt = res.optLong("refresh_at", 0)
            val sig = playlist.optString("id") + ":" + playlist.optString("updated_at") +
                    ":" + (tile?.toString() ?: "") + ":" + fit + ":" + refreshAt +
                    ":" + (cover?.optString("url") ?: "")

            // Shared-clock sync block (Method 1). Present only if the device is
            // in a group with sync configured; null otherwise → free-running.
            val sync = res.optJSONObject("sync")

            // Clock skew with ROUND-TRIP compensation: the server stamped
            // server_time_ms mid-flight, so the best estimate of server time when
            // we received the response is server_time_ms + rtt/2. skew = (our wall
            // clock now) − (server wall clock now). Smoothed across polls so a
            // single slow response can't yank the shared clock around. We hand the
            // page this skew directly (skew_ms) instead of a raw server timestamp,
            // so it never re-introduces latency by measuring at JS-run time.
            if (sync != null) {
                val serverTime = sync.optLong("server_time_ms", 0L)
                if (serverTime > 0L) {
                    val rtt = (t1 - t0).coerceIn(0L, 10000L)
                    val rawSkew = t1 - (serverTime + rtt / 2)
                    val prev = smoothedSkew
                    smoothedSkew = if (prev == null) rawSkew else (prev * 3 + rawSkew) / 4
                }
                if (smoothedSkew != null) sync.put("skew_ms", smoothedSkew)
            }

            if (sig != prefs.lastUpdatedAt) {
                val prevRefresh = prefs.lastRefreshAt
                val force = refreshAt > 0 && refreshAt != prevRefresh
                prefs.lastRefreshAt = refreshAt
                applyNewContent(server, sig, items, sync, tile, fit, force, cover)
            } else if (sync != null && pageLoaded) {
                // Same content: just re-correct the shared clock (RTT-comp skew) so
                // the group stays locked together (no reload, no flicker).
                val sk = smoothedSkew ?: (t1 - sync.optLong("server_time_ms"))
                val an = sync.optLong("anchor_ms")
                val lp = sync.optLong("loop_duration_ms")
                ui.post {
                    web.evaluateJavascript(
                        "window.__resync && window.__resync($sk,$an,$lp)", null
                    )
                }
            }
        } catch (e: Exception) {
            // Offline: keep showing whatever is on screen; retry next tick.
        }
    }

    /**
     * Download every item to disk (showing the progress popup), then show it.
     * When the playlist changes, new files are downloaded and any file no longer
     * in the playlist is evicted (overwrite old with new).
     */
    private fun applyNewContent(
        server: String, sig: String, items: JSONArray,
        sync: JSONObject?, tile: JSONObject?, fit: String, force: Boolean, cover: JSONObject?
    ) {
        if (preparing) return
        preparing = true

        // Persist for cold-start restore (raw server URLs; rewritten to local
        // at render time when the file is cached).
        prefs.lastItems = items.toString()
        prefs.lastSync = sync?.toString()
        prefs.lastTile = tile?.toString()
        prefs.lastFit = fit
        prefs.lastCover = cover?.toString()

        val mediaUrls = mediaUrlsOf(items).toMutableList()
        // Issue 1: cache the resync cover too so it shows offline.
        val coverUrl = cover?.optString("url")
        if (!coverUrl.isNullOrBlank() && coverUrl.startsWith("http")) mediaUrls.add(coverUrl)
        val bundles = bundlesOf(items)
        val tileJsStr = (tile ?: JSONObject()).toString()
        val fitJsStr = fit
        val syncJsStr = (sync ?: JSONObject()).toString()
        val mediaCount = mediaUrls.count { it.startsWith("http") && !it.contains("/api/") }
        val bundleFileCount = bundles.sumOf { it.files.size }
        val totalAll = mediaCount + bundleFileCount

        // FIRST LOAD: load the page NOW (empty of media) so the download popup
        // exists and can show live progress. WebView calls MUST be on the UI
        // thread (applyNewContent runs on the poll background thread).
        if (!pageLoaded) {
            val html = PlayerPage.build(rewriteToLocal(items, tile), sync, tile, fit, rewriteCoverToLocal(cover))
            ui.post {
                web.loadDataWithBaseURL(pageBaseUrl(), html, "text/html", "utf-8", null)
                pageLoaded = true
            }
        }

        io.execute {
            if (USE_LOCAL_CACHE) {
                try {
                    if (totalAll > 0) dl("start", 0, totalAll)

                    // 1) media files
                    cache.downloadAll(mediaUrls) { done, _ ->
                        if (totalAll > 0) dl("progress", done, totalAll)
                    }
                    // 2) html bundles (index.html + assets), counted into the same bar
                    var done = mediaCount
                    for (b in bundles) {
                        cache.downloadBundle(b.folder, b.base, b.files) { d, _ ->
                            if (totalAll > 0) dl("progress", done + d, totalAll)
                        }
                        done += b.files.size
                    }

                    // overwrite old playlist: drop media + bundles no longer used
                    cache.evictExcept(mediaUrls)
                    cache.evictBundlesExcept(bundles.map { it.folder })

                    if (totalAll > 0) dl("done", totalAll, totalAll)
                    else dl("hide", 0, 0)
                } catch (e: Exception) {
                    dl("hide", 0, 0)
                }
            }

            val localItems = rewriteToLocal(items, tile)
            val itemsJsStr = localItems.toString()
            val coverJsStr = (rewriteCoverToLocal(cover) ?: JSONObject()).toString()

            ui.post {
                prefs.lastUpdatedAt = sig
                // Content is now downloaded + applied → remember the version and
                // tell the server right away so the dashboard confirms delivery.
                prefs.appliedRefreshAt = prefs.lastRefreshAt
                prefs.deviceToken?.let { tk ->
                    io.execute { Api.heartbeat(server, tk, prefs.appliedRefreshAt) }
                }
                pairingOverlay.visibility = View.GONE
                // Page is always loaded by now → always hot-swap the (now local)
                // content in. force=true on first load so it shows immediately.
                val js = "window.__update && window.__update(" +
                        org.json.JSONObject.quote(itemsJsStr) + "," +
                        tileJsStr + "," +
                        org.json.JSONObject.quote(fitJsStr) + "," +
                        (if (force) "true" else "false") + "," +
                        syncJsStr + "," +
                        coverJsStr + ")"
                web.evaluateJavascript(js, null)
                preparing = false
            }
        }
    }

    /** Drive the in-page download popup: state = start|progress|done|hide. */
    private fun dl(state: String, done: Int, total: Int) {
        ui.post {
            val js = "window.__dl && window.__dl(" +
                    org.json.JSONObject.quote(state) + "," + done + "," + total + ")"
            web.evaluateJavascript(js, null)
        }
    }

    /** A bundle to download: its folder name, server base URL, and file list. */
    private data class BundleSpec(val folder: String, val base: String, val files: List<String>)

    private fun jsonArrToList(a: JSONArray?): List<String> {
        if (a == null) return emptyList()
        val out = ArrayList<String>(a.length())
        for (i in 0 until a.length()) {
            val s = a.optString(i)
            if (s.isNotBlank()) out.add(s)
        }
        return out
    }

    /** Server URLs of NON-html (media) items — these are cached as single files. */
    private fun mediaUrlsOf(items: JSONArray): List<String> {
        val out = ArrayList<String>()
        for (i in 0 until items.length()) {
            val it = items.optJSONObject(i) ?: continue
            if (it.optString("kind") == "html") continue
            val u = it.optString("url")
            if (u.isNotBlank()) out.add(u)
        }
        return out
    }

    /** Map the resync cover's URL to its local cached copy when available. */
    private fun rewriteCoverToLocal(cover: JSONObject?): JSONObject? {
        if (cover == null) return null
        val url = cover.optString("url")
        if (url.isBlank() || !USE_LOCAL_CACHE || !url.startsWith("http")) return cover
        val f = cache.localFileFor(url)
        if (f != null) {
            val copy = JSONObject(cover.toString())
            copy.put("url", LOCAL_PREFIX + cache.fileNameFor(url))
            return copy
        }
        return cover
    }

    /** HTML bundles referenced by 'html' items (from the backend's `bundle` field). */
    private fun bundlesOf(items: JSONArray): List<BundleSpec> {
        val out = ArrayList<BundleSpec>()
        for (i in 0 until items.length()) {
            val it = items.optJSONObject(i) ?: continue
            if (it.optString("kind") != "html") continue
            val b = it.optJSONObject("bundle") ?: continue
            val folder = b.optString("folder")
            val base = b.optString("base")
            val files = jsonArrToList(b.optJSONArray("files"))
            if (folder.isNotBlank() && base.isNotBlank() && files.isNotEmpty()) {
                out.add(BundleSpec(folder, base, files))
            }
        }
        return out
    }

    /**
     * Return a copy of [items] where cached content is rewritten to its LOCAL
     * asset-loader address. Media items point at /media/<hash>; 'html' design
     * items point at the locally-served bundle index.html. Anything not yet
     * fully cached keeps its server URL so it still streams until the next poll.
     *
     * For a FULL (wall) html design, this screen's slice is injected into the URL
     * as `?col=&row=&cols=&rows=`: grid (cols/rows) from the DESIGN, position
     * (col/row) from this device's [tile]. The bundle reads these and shows only
     * its slice. No tile configured ⇒ defaults to col=0,row=0 (top-left slice).
     */
    private fun rewriteToLocal(items: JSONArray, tile: JSONObject?): JSONArray {
        if (!USE_LOCAL_CACHE) return items
        val out = JSONArray()
        for (i in 0 until items.length()) {
            val it = items.optJSONObject(i) ?: continue
            val copy = JSONObject(it.toString())
            val kind = it.optString("kind")
            if (kind == "html") {
                // 1) pick local (offline) URL if the bundle is fully cached, else
                //    keep the server URL so it streams until cached.
                var url = it.optString("url")
                val b = it.optJSONObject("bundle")
                if (b != null) {
                    val folder = b.optString("folder")
                    val files = jsonArrToList(b.optJSONArray("files"))
                    if (folder.isNotBlank() && cache.isBundleComplete(folder, files)) {
                        url = cache.bundleIndexUrl(folder)
                    }
                }
                // 2) full design → append this screen's slice params.
                if (it.optString("screen_type", "single") == "full") {
                    val cols = it.optInt("cols", 1)
                    val rows = it.optInt("rows", 1)
                    val col = tile?.optInt("col", 0) ?: 0
                    val row = tile?.optInt("row", 0) ?: 0
                    if (cols > 1 || rows > 1) {
                        url = appendQuery(url, "col=$col&row=$row&cols=$cols&rows=$rows")
                    }
                }
                if (url.isNotBlank()) copy.put("url", url)
            } else {
                val url = it.optString("url")
                if (url.startsWith("http")) {
                    val f = cache.localFileFor(url)
                    if (f != null) copy.put("url", LOCAL_PREFIX + cache.fileNameFor(url))
                }
            }
            out.put(copy)
        }
        return out
    }

    /** Append a query string, choosing ? or & correctly. */
    private fun appendQuery(url: String, query: String): String {
        if (url.isBlank()) return url
        val sep = if (url.contains("?")) "&" else "?"
        return url + sep + query
    }

    private fun showPairing(code: String?) {
        pairingOverlay.visibility = View.VISIBLE
        pairingCodeView.text = code ?: "------"
    }

    private fun hideSystemBars() {
        window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        or View.SYSTEM_UI_FLAG_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onDestroy() {
        io.shutdownNow()
        super.onDestroy()
    }
}