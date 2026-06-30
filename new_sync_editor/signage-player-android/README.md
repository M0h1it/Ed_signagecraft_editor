# SignageCraft Player (Android)

A lightweight Kotlin player for Android 10+ boxes / TVs / tablets. It loads the
content your backend assigns — your editor's composed HTML bundles render at
native resolution in a fullscreen WebView. Built deliberately small (no heavy
libraries) for reliability on low-end hardware.

## Do you need the APK before anything works?

**No — the management side already works without it.** You can log in, design,
publish, and assign right now in the browser, and you can even open a published
design's URL in any browser (including the TV's built-in browser) to verify it
renders. The APK is the final piece: it's what makes a screen pull content and
play it unattended, survive reboots, and update itself. So: build the rest
first, use the APK when you're ready to put real screens into service.

## What it does
- First launch asks for the **server address** (your backend URL).
- Registers itself and shows a **6-digit pairing code**.
- You enter that code in the dashboard (Screens → Pair) to claim it.
- Then it **polls** every 7s: loads the assigned design/playlist, sends a
  heartbeat (so the dashboard shows it online), and **reloads only when the
  content changes** (no flicker).
- Keeps the screen on, runs fullscreen/immersive, and **relaunches after reboot**.
- If the network drops, it keeps showing the last content.

## Build the APK

> **Recommended: use Android Studio.** It installs the Android SDK + JDK for
> you, syncs Gradle, and builds with one click. Command-line builds only work if
> you've separately installed the Android SDK and set `ANDROID_HOME`, which is
> why most people use the Studio path.

### Option A — Android Studio (easiest, Windows-friendly)
1. Download Android Studio (free) and install it.
2. *Open* → select this `signage-player-android` folder (the one with
   `settings.gradle` in it).
3. Wait for "Gradle sync" to finish (first time downloads the SDK + Gradle 8.9;
   a few minutes).
4. *Build → Build Bundle(s) / APK(s) → Build APK(s)*.
5. Click *locate* in the popup, or find it at
   `app\build\outputs\apk\debug\app-debug.apk`.

### Option B — Command line (Windows PowerShell)
You tried `./gradlew` — two fixes: on Windows it's `.\gradlew.bat` (back-slash,
`.bat`), and the wrapper files are now included. You also need the Android SDK
installed and `ANDROID_HOME` set (Android Studio is the simplest way to get it).
Then:
```powershell
cd signage-player-android
.\gradlew.bat assembleDebug
```
APK output: `app\build\outputs\apk\debug\app-debug.apk`.

> If PowerShell blocks the script, run it via `cmd /c gradlew.bat assembleDebug`,
> or build in Android Studio instead.

The first build creates a `local.properties` pointing at your SDK — Android
Studio writes this automatically. If building purely from CLI, create
`local.properties` with `sdk.dir=C:\\Users\\<you>\\AppData\\Local\\Android\\Sdk`.

## Install on a device
- Copy the APK to the box (USB stick or `adb install app-debug.apk`).
- Enable "install from unknown sources" if prompted.
- Open the app, enter your server URL (e.g. `http://192.168.1.50:3000`), and the
  pairing code appears. Pair it in the dashboard.

## How it maps to the backend
- `POST /api/devices/register` → token + pairing code (first launch).
- `GET /api/devices/me/playlist` (header `X-Device-Token`) → the poll.
- `POST /api/devices/me/heartbeat` → online status.
The player loads `items[0].url`. For an editor design that's the bundle's
`index.html`; for a media item it's the file URL.

## Branding
`branding/logo.svg` is the wordmark. The launcher icon is the lime square-in-
square mark (`res/drawable/ic_launcher_foreground.xml` + adaptive icon).

## Known next steps (intentionally not in v1)
- **Media rotation:** v1 plays the first playlist item. Cycling multiple
  image/video items with per-item durations is a small addition to the poll loop.
- **Frame-accurate group sync:** the backend already sends `anchor_ms` /
  `server_time_ms`; the player can use them to align rotation across a group.
- **Video-wall slices:** assign each screen its own slice design (one per panel),
  which pairs with the editor's existing per-screen wall export.
- **Lock-task / kiosk pinning** for tamper-proof installs.
