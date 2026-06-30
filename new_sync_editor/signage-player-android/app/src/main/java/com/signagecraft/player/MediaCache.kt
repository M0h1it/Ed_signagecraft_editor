package com.signagecraft.player

import android.webkit.WebResourceResponse
import android.content.Context
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

/**
 * Persistent, RANGE-AWARE local cache for offline playback.
 *
 * Why range support matters: HTML5 <video> in a WebView issues HTTP byte-range
 * requests ("Range: bytes=...") to start playback and to SEEK. If the cache
 * serves the whole file with no range support, the video can only render its
 * first frame and then freezes. This class reads the Range header and replies
 * with HTTP 206 + Content-Range so video plays and seeks correctly.
 *
 * INTEGRITY (the important part): a download is only accepted if the number of
 * bytes received matches the server's Content-Length. A verified size is
 * written to a ".len" sidecar next to the file. A cached file is treated as
 * usable ONLY if that sidecar exists and matches the file's real size. This
 * means:
 *   - A truncated / interrupted download is discarded, never served.
 *   - A file cached by an older (buggy) build has no sidecar, so it is treated
 *     as incomplete and re-downloaded the first time it's needed (self-healing).
 *   - If a complete copy still can't be produced, intercept() returns null so
 *     the WebView streams straight from the server instead of erroring out.
 *
 * Files live in persistent app data (filesDir/media), not cache.
 */
class MediaCache(context: Context) {

    private val dir = File(context.filesDir, "media").apply { mkdirs() }
    private val inFlight = ConcurrentHashMap<String, Boolean>()

    private fun keyFor(url: String): String {
        val md = MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
        val hex = md.joinToString("") { "%02x".format(it) }
        val ext = url.substringBefore('?').substringAfterLast('.', "").take(5)
        return if (ext.isNotEmpty() && ext.length <= 5) "$hex.$ext" else hex
    }

    private fun mimeFor(url: String): String {
        val u = url.substringBefore('?').lowercase()
        return when {
            u.endsWith(".mp4") || u.endsWith(".m4v") -> "video/mp4"
            u.endsWith(".webm") -> "video/webm"
            u.endsWith(".mov") -> "video/quicktime"
            u.endsWith(".png") -> "image/png"
            u.endsWith(".jpg") || u.endsWith(".jpeg") -> "image/jpeg"
            u.endsWith(".gif") -> "image/gif"
            u.endsWith(".webp") -> "image/webp"
            u.endsWith(".html") || u.endsWith("/") -> "text/html"
            u.endsWith(".css") -> "text/css"
            u.endsWith(".js") -> "application/javascript"
            u.endsWith(".woff2") -> "font/woff2"
            u.endsWith(".woff") -> "font/woff"
            u.endsWith(".ttf") -> "font/ttf"
            else -> "application/octet-stream"
        }
    }

    private fun lenSidecar(dest: File) = File(dest.absolutePath + ".len")

    /** The verified size recorded for a cached file, or -1 if none. */
    private fun expectedLen(dest: File): Long =
        try { lenSidecar(dest).readText().trim().toLong() } catch (e: Exception) { -1L }

    /**
     * A cached file is usable only if it exists AND a verified-size sidecar
     * exists AND the file's real size matches it. No sidecar (legacy file) or a
     * size mismatch (truncated) both count as "not complete" -> re-download.
     */
    private fun isComplete(dest: File): Boolean {
        if (!dest.exists() || dest.length() == 0L) return false
        val exp = expectedLen(dest)
        return exp > 0 && dest.length() == exp
    }

    /**
     * @param url       the requested resource
     * @param rangeHdr  the value of the request's "Range" header (or null)
     */
    fun intercept(url: String, rangeHdr: String?): WebResourceResponse? {
        if (!url.startsWith("http")) return null
        if (url.contains("/api/")) return null

        val file = File(dir, keyFor(url))
        val mime = mimeFor(url)

        // Ensure a COMPLETE, verified file is on disk. If what we have is missing
        // or incomplete (truncated, or cached by an older build with no sidecar),
        // drop it and download once. If we still can't get a clean copy, return
        // null so the WebView streams from the server instead of choking on bytes.
        if (!isComplete(file)) {
            if (file.exists()) file.delete()
            lenSidecar(file).delete()
            try { download(url, file) } catch (e: Exception) { return null }
            if (!isComplete(file)) return null
        }

        return try {
            serve(file, mime, rangeHdr)
        } catch (e: Exception) { null }
    }

    /** Build a 200 (full) or 206 (partial) response with proper headers. */
    private fun serve(file: File, mime: String, rangeHdr: String?): WebResourceResponse {
        val total = file.length()

        // No Range header -> full body, but advertise range support + length.
        if (rangeHdr == null || !rangeHdr.startsWith("bytes=")) {
            val headers = linkedMapOf(
                "Accept-Ranges" to "bytes",
                "Content-Length" to total.toString(),
                "Cache-Control" to "public, max-age=31536000"
            )
            return WebResourceResponse(mime, null, 200, "OK", headers, FileInputStream(file))
        }

        // Parse "bytes=start-end"
        val spec = rangeHdr.substring(6)
        val dash = spec.indexOf('-')
        val startStr = spec.substring(0, dash)
        val endStr = spec.substring(dash + 1)
        var start = if (startStr.isNotEmpty()) startStr.toLong() else 0L
        var end = if (endStr.isNotEmpty()) endStr.toLong() else total - 1
        if (start < 0) start = 0
        if (end > total - 1) end = total - 1
        if (start > end) start = 0
        val length = end - start + 1

        // RandomAccessFile.seek() positions EXACTLY (InputStream.skip() may skip
        // fewer bytes, handing the decoder misaligned data).
        val raf = java.io.RandomAccessFile(file, "r")
        raf.seek(start)
        val bounded = RafBoundedStream(raf, length)

        val headers = linkedMapOf(
            "Accept-Ranges" to "bytes",
            "Content-Range" to "bytes $start-$end/$total",
            "Content-Length" to length.toString(),
            "Cache-Control" to "public, max-age=31536000"
        )
        return WebResourceResponse(mime, null, 206, "Partial Content", headers, bounded)
    }

    /** Serves exactly [remaining] bytes from a positioned RandomAccessFile,
     *  then closes it. Exact positioning avoids the skip() truncation bug. */
    private class RafBoundedStream(val raf: java.io.RandomAccessFile, var remaining: Long) : InputStream() {
        override fun read(): Int {
            if (remaining <= 0) return -1
            val b = raf.read()
            if (b >= 0) remaining--
            return b
        }
        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (remaining <= 0) return -1
            val toRead = if (len.toLong() > remaining) remaining.toInt() else len
            val n = raf.read(b, off, toRead)
            if (n > 0) remaining -= n
            return n
        }
        override fun close() { try { raf.close() } catch (e: Exception) {} }
    }

    private fun download(url: String, dest: File) {
        if (inFlight.putIfAbsent(url, true) != null) {
            // another thread is fetching; wait briefly for a COMPLETE result
            var waited = 0
            while (!isComplete(dest) && waited < 60000) {
                Thread.sleep(200); waited += 200
            }
            return
        }
        val tmp = File(dest.absolutePath + ".part")
        try {
            val c = URL(url).openConnection() as HttpURLConnection
            c.connectTimeout = 10000; c.readTimeout = 60000; c.requestMethod = "GET"
            c.useCaches = false
            // Ask for an unencoded body so Content-Length matches the bytes we
            // actually write (HttpURLConnection's transparent gzip would not).
            c.setRequestProperty("Accept-Encoding", "identity")
            if (c.responseCode !in 200..299) { c.disconnect(); return }

            val expected = c.contentLengthLong   // -1 if the server didn't say
            var written = 0L
            c.inputStream.use { input ->
                FileOutputStream(tmp).use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n < 0) break
                        out.write(buf, 0, n)
                        written += n
                    }
                    out.flush()
                }
            }
            c.disconnect()

            // Reject anything that isn't a complete file.
            if (written <= 0L) { tmp.delete(); return }
            if (expected > 0 && written != expected) { tmp.delete(); return }

            if (tmp.renameTo(dest)) {
                // Record the verified size so we can detect corruption later.
                val verified = if (expected > 0) expected else written
                try { lenSidecar(dest).writeText(verified.toString()) }
                catch (e: Exception) { /* no sidecar -> treated as incomplete next time */ }
            } else {
                tmp.delete()
            }
        } catch (e: Exception) {
            tmp.delete()
        } finally {
            inFlight.remove(url)
        }
    }

    /** True only if every content URL is fully (and verifiably) on disk. */
    fun allCached(urls: List<String>): Boolean {
        for (u in urls) {
            if (!u.startsWith("http") || u.contains("/api/")) continue
            if (!isComplete(File(dir, keyFor(u)))) return false
        }
        return true
    }

    /**
     * Download all URLs, reporting progress as (doneCount, total) after each.
     * Returns true if every file ended up complete on disk. Blocking.
     */
    fun downloadAll(urls: List<String>, onProgress: ((Int, Int) -> Unit)?): Boolean {
        val real = urls.filter { it.startsWith("http") && !it.contains("/api/") }
        val total = real.size
        var done = 0
        onProgress?.invoke(0, total)
        for (u in real) {
            val f = File(dir, keyFor(u))
            if (!isComplete(f)) {
                try { download(u, f) } catch (e: Exception) { /* keep going */ }
            }
            done++
            onProgress?.invoke(done, total)
        }
        return allCached(real)
    }

    fun prefetch(urls: List<String>) {
        for (u in urls) {
            if (!u.startsWith("http") || u.contains("/api/")) continue
            val f = File(dir, keyFor(u))
            if (!isComplete(f)) {
                try { download(u, f) } catch (e: Exception) { }
            }
        }
    }

    /**
     * FIX 3 — reference-counted eviction (parity with the digital-menu app).
     * Delete every cached file (and its .len sidecar) whose URL is NOT in the
     * current "keep" set, so on-disk storage stays exactly "what's currently
     * assigned." Call this after downloadAll() with the active item URLs.
     */
    fun evictExcept(keepUrls: List<String>) {
        val keep = HashSet<String>()
        for (u in keepUrls) {
            if (!u.startsWith("http") || u.contains("/api/")) continue
            keep.add(keyFor(u))            // the on-disk filename for this URL
        }
        val files = dir.listFiles() ?: return
        for (f in files) {
            val name = f.name
            if (name.endsWith(".len") || name.endsWith(".part")) continue
            if (!keep.contains(name)) {
                try { f.delete() } catch (e: Exception) {}
                try { File(f.absolutePath + ".len").delete() } catch (e: Exception) {}
            }
        }
    }

    // ── v23: expose cached files so they can be served via WebViewAssetLoader ──
    // (We do NOT reuse intercept()'s hand-rolled range server for video — that
    //  was the decode-corruption bug. WebViewAssetLoader serves files with
    //  correct native range handling.)

    /** The cache directory (filesDir/media). */
    fun directory(): File = dir

    /** The on-disk file for a URL, or null if it isn't fully/verifiably cached. */
    fun localFileFor(url: String): File? {
        if (!url.startsWith("http") || url.contains("/api/")) return null
        val f = File(dir, keyFor(url))
        return if (isComplete(f)) f else null
    }

    /** The bare cache filename (hash.ext) for a URL — used to build the
     *  asset-loader path: https://appassets.androidplatform.net/media/<name>. */
    fun fileNameFor(url: String): String = keyFor(url)

    // ══ HTML BUNDLES (Phase 6) ═════════════════════════════════════════════════
    // A "design" item is an HTML bundle: index.html + assets/*. We download the
    // whole folder into  dir/bundles/<folder>/  preserving relative paths. Because
    // WebViewAssetLoader maps /media/ -> dir, the bundle is then served at
    //   https://appassets.androidplatform.net/media/bundles/<folder>/index.html
    // and its relative "assets/..." references resolve under the same path — so
    // the design plays fully offline, decode-safe (native asset-loader ranges).

    private val bundlesRoot = File(dir, "bundles").apply { mkdirs() }

    private fun bundleDir(folder: String): File = File(bundlesRoot, folder)

    /** Local asset-loader URL for a cached bundle's index.html (no completeness
     *  check here; use isBundleComplete first). */
    fun bundleIndexUrl(folder: String): String =
        "https://appassets.androidplatform.net/media/bundles/$folder/index.html"

    /** True only if every listed bundle file is fully (verifiably) on disk. */
    fun isBundleComplete(folder: String, files: List<String>): Boolean {
        if (files.isEmpty()) return false
        val root = bundleDir(folder)
        for (rel in files) {
            if (!isComplete(File(root, rel))) return false
        }
        // index.html must exist (the entry point)
        return File(root, "index.html").exists()
    }

    /**
     * Download an entire bundle (base + relative file list) into dir/bundles/<folder>/.
     * Reports progress as (doneFiles, totalFiles). Returns true if complete.
     * Blocking — call off the main thread.
     */
    fun downloadBundle(
        folder: String,
        base: String,
        files: List<String>,
        onProgress: ((Int, Int) -> Unit)?
    ): Boolean {
        val root = bundleDir(folder)
        root.mkdirs()
        val total = files.size
        var done = 0
        onProgress?.invoke(0, total)
        val b = if (base.endsWith("/")) base else "$base/"
        for (rel in files) {
            val dest = File(root, rel)
            dest.parentFile?.mkdirs()
            if (!isComplete(dest)) {
                val url = b + rel
                try { download(url, dest) } catch (e: Exception) { /* keep going */ }
            }
            done++
            onProgress?.invoke(done, total)
        }
        return isBundleComplete(folder, files)
    }

    /** Delete bundle folders whose name is NOT in the keep set. */
    fun evictBundlesExcept(keepFolders: Collection<String>) {
        val keep = HashSet(keepFolders)
        val dirs = bundlesRoot.listFiles() ?: return
        for (d in dirs) {
            if (d.isDirectory && !keep.contains(d.name)) {
                try { d.deleteRecursively() } catch (e: Exception) {}
            }
        }
    }
}