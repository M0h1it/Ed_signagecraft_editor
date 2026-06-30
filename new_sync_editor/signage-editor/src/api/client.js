// src/api/client.js
// One place for all backend calls. Stores the dashboard JWT in localStorage.

const BASE = import.meta.env.VITE_API_URL || "http://localhost:3000";

const TOKEN_KEY = "signage_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

async function req(path, { method = "GET", body, isForm } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload = body;
  if (body && !isForm) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status} error`);
  return data;
}

export const api = {
  base: BASE,

  // ---- auth ----
  register: (email, password, name) =>
    req("/api/auth/register", { method: "POST", body: { email, password, name } }),
  login: (email, password) =>
    req("/api/auth/login", { method: "POST", body: { email, password } }),

  // ---- media ----
  listMedia: () => req("/api/media"),
  uploadMedia: (file, duration) => {
    const fd = new FormData();
    fd.append("file", file);
    if (duration && duration > 0) fd.append("duration", String(Math.round(duration)));
    return req("/api/media", { method: "POST", body: fd, isForm: true });
  },
  mediaUrl: (filename) => `${BASE}/uploads/${filename}`,

  // ---- playlists ----
  listPlaylists: () => req("/api/playlists"),
  getPlaylist: (id) => req(`/api/playlists/${id}`),
  createPlaylist: (name, layout, screen_type) =>
    req("/api/playlists", { method: "POST", body: { name, layout, screen_type } }),
  addItem: (playlistId, media_id, duration, position) =>
    req(`/api/playlists/${playlistId}/items`, {
      method: "POST",
      body: { media_id, duration, position },
    }),
  addHtmlItem: (playlistId, html_url, duration, position) =>
    req(`/api/playlists/${playlistId}/items`, {
      method: "POST",
      body: { kind: "html", html_url, duration, position },
    }),
  removeItem: (playlistId, itemId) =>
    req(`/api/playlists/${playlistId}/items/${itemId}`, { method: "DELETE" }),
  renamePlaylist: (id, name) =>
    req(`/api/playlists/${id}`, { method: "PATCH", body: { name } }),
  deletePlaylist: (id) => req(`/api/playlists/${id}`, { method: "DELETE" }),

  // ---- groups ----
  listGroups: () => req("/api/groups"),
  createGroup: (name) => req("/api/groups", { method: "POST", body: { name } }),
  updateGroup: (id, patch) =>
    req(`/api/groups/${id}`, { method: "PATCH", body: patch }),
  deleteGroup: (id) => req(`/api/groups/${id}`, { method: "DELETE" }),
  resyncGroup: (id) => req(`/api/groups/${id}/resync`, { method: "POST" }),
  updateGroupNow: (id) => req(`/api/groups/${id}/update`, { method: "POST" }),
  resyncAll: () => req(`/api/groups/resync-all`, { method: "POST" }),
  updateAll: () => req(`/api/groups/update-all`, { method: "POST" }),

  // ---- bundles / designs (templates) ----
  listBundles: () => req("/api/bundles"),
  assignBundle: (bundleId, target) =>
    req(`/api/bundles/${bundleId}/assign`, { method: "POST", body: target }), // { deviceId } or { groupId }
  renameBundle: (id, name) =>
    req(`/api/bundles/${id}`, { method: "PATCH", body: { name } }),
  deleteBundle: (id) => req(`/api/bundles/${id}`, { method: "DELETE" }),

  // ---- devices ----
  listDevices: () => req("/api/devices"),
  pairDevice: (pairing_code) =>
    req("/api/devices/pair", { method: "POST", body: { pairing_code } }),
  updateDevice: (id, patch) =>
    req(`/api/devices/${id}`, { method: "PATCH", body: patch }),
  updateDeviceNow: (id) => req(`/api/devices/${id}/update`, { method: "POST" }),
  resyncDevice: (id) => req(`/api/devices/${id}/resync`, { method: "POST" }),
  deleteDevice: (id) => req(`/api/devices/${id}`, { method: "DELETE" }),
  deleteMedia: (id) => req(`/api/media/${id}`, { method: "DELETE" }),

  // ---- misc ----
  syncAsset: () => req("/api/media/sync-asset"),
  bundleFiles: (id) => req(`/api/bundles/${id}/files`),
};