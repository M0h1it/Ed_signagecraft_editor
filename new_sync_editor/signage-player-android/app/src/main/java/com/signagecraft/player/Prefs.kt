package com.signagecraft.player

import android.content.Context

/** Tiny wrapper over SharedPreferences for the values we persist. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("signage", Context.MODE_PRIVATE)

    var serverUrl: String?
        get() = sp.getString("server_url", null)
        set(v) = sp.edit().putString("server_url", v).apply()

    var deviceToken: String?
        get() = sp.getString("device_token", null)
        set(v) = sp.edit().putString("device_token", v).apply()

    var pairingCode: String?
        get() = sp.getString("pairing_code", null)
        set(v) = sp.edit().putString("pairing_code", v).apply()

    var lastUpdatedAt: String?
        get() = sp.getString("last_updated_at", null)
        set(v) = sp.edit().putString("last_updated_at", v).apply()

    // ── Persisted last content, so a cold start (app fully closed → reopened)
    //    can restore what was playing instead of showing a blank screen. ──
    var lastItems: String?
        get() = sp.getString("last_items", null)
        set(v) = sp.edit().putString("last_items", v).apply()

    var lastSync: String?
        get() = sp.getString("last_sync", null)
        set(v) = sp.edit().putString("last_sync", v).apply()

    var lastTile: String?
        get() = sp.getString("last_tile", null)
        set(v) = sp.edit().putString("last_tile", v).apply()

    var lastFit: String?
        get() = sp.getString("last_fit", null)
        set(v) = sp.edit().putString("last_fit", v).apply()

    // Issue 1: last resync-cover descriptor {url,type,seconds} (JSON), for cold restore.
    var lastCover: String?
        get() = sp.getString("last_cover", null)
        set(v) = sp.edit().putString("last_cover", v).apply()

    // v22: last refresh_at we saw, so we can tell an explicit "Update all"
    // (refresh bumped) from a passive edit.
    var lastRefreshAt: Long
        get() = sp.getLong("last_refresh_at", 0L)
        set(v) = sp.edit().putLong("last_refresh_at", v).apply()

    // Content version this device has finished downloading + applying. Reported
    // back on every heartbeat so the dashboard can confirm content was delivered.
    var appliedRefreshAt: Long
        get() = sp.getLong("applied_refresh_at", 0L)
        set(v) = sp.edit().putLong("applied_refresh_at", v).apply()
}