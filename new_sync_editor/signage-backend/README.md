# Signage Backend (local)

Node + Express + **MySQL**. Handles the three things you asked for:

1. **Content delivery** — devices pull a playlist + download media to play offline.
2. **Sync** — grouped screens share a clock so they loop together.
3. **Remote management** — change a playlist in the dashboard; devices pick it up on their next poll.

Auth is included (JWT for the dashboard, per-device tokens for screens).

---

## 1. Prerequisites
- **Node.js 18+**
- **MySQL 8+** running locally

## 2. Setup
```bash
cp .env.example .env        # then edit .env
npm install
npm run init-db             # creates the `signage` DB + tables from db.sql
npm start                   # http://0.0.0.0:3000
```

In `.env`, set `JWT_SECRET` to anything long, and your MySQL `DB_USER` /
`DB_PASSWORD`. Set `BASE_URL` to your computer's LAN IP (e.g.
`http://192.168.1.50:3000`) so Android devices can download media; leave it
blank while testing on the same machine.

## 3. Find your LAN IP (so devices can reach this machine)
- macOS/Linux: `ipconfig getifaddr en0` or `hostname -I`
- Windows: `ipconfig` → IPv4 Address

Put your phone/TV and this computer on the **same WiFi**, then point the player
at `http://<that-ip>:3000`.

---

## How the pieces talk

**Dashboard (you, logged in)** — `Authorization: Bearer <jwt>`
- `POST /api/auth/register` `{email,password,name}` → `{token}`
- `POST /api/auth/login` `{email,password}` → `{token}`
- `POST /api/media` (multipart, field `file`) → uploads an image/video
- `GET  /api/media`
- `POST /api/playlists` `{name}` · `GET /api/playlists` · `GET /api/playlists/:id`
- `POST /api/playlists/:id/items` `{media_id,duration,position}`
- `DELETE /api/playlists/:id/items/:itemId`
- `POST /api/groups` `{name}` · `GET /api/groups` · `PATCH /api/groups/:id` `{playlist_id}`
- `POST /api/devices/pair` `{pairing_code}` → claim a screen
- `GET  /api/devices` → your screens + online status
- `PATCH /api/devices/:id` `{name,playlist_id,group_id}` → assign content

**Player (the screen)** — `X-Device-Token: <token>`
- `POST /api/devices/register` `{name}` → `{device_id, api_token, pairing_code}`
  (call once on first launch; store the token, show the pairing code)
- `GET  /api/devices/me/playlist` → what to play + sync info (poll this every 5–10s)
- `POST /api/devices/me/heartbeat` → mark the screen online

### The poll response (the important one)
```json
{
  "paired": true,
  "playlist": {
    "id": 1,
    "name": "Lobby loop",
    "updated_at": "2026-06-01T12:00:00.000Z",
    "items": [
      { "url": "http://192.168.1.50:3000/uploads/ab12.mp4", "type": "video", "duration": 15, "position": 0 }
    ]
  },
  "sync": { "anchor_ms": 1780000000000, "server_time_ms": 1780000005000, "loop_duration_ms": 15000 }
}
```
- **Change detection:** the player caches `playlist.updated_at`. If it differs on
  the next poll, re-download and refresh. That's your remote management.
- **Sync math:** `positionInLoop = (server_time_ms - anchor_ms) % loop_duration_ms`.
  Every screen in a group computes the same position, so they stay aligned.
  Correct the device clock against `server_time_ms` each poll.

---

## Quick end-to-end test with curl
```bash
# 1. make an account
TOKEN=$(curl -s -X POST localhost:3000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"me@test.com","password":"pass1234"}' | sed 's/.*"token":"//;s/".*//')

# 2. a device registers itself (note the pairing_code it returns)
curl -s -X POST localhost:3000/api/devices/register \
  -H 'Content-Type: application/json' -d '{"name":"Lobby TV"}'

# 3. claim it from the dashboard
curl -s -X POST localhost:3000/api/devices/pair \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"pairing_code":"123456"}'

# 4. upload media, make a playlist, add the item, assign it to the device...
#    (see the endpoint list above)

# 5. the device polls:
curl -s localhost:3000/api/devices/me/playlist -H 'X-Device-Token: <token-from-step-2>'
```

---

## Notes
- This is **local-first**. When you move to a host later, only `.env` changes
  (DB host + `BASE_URL`); the code stays the same.
- Remote updates use **polling** (every 5–10s) — simple and fully local. Swap in
  WebSockets/FCM later for instant push.
- Next piece is the **Android player** (WebView + cache + boot-on-start +
  the sync math above). Kotlin vs React Native depends on your boxes' RAM.
