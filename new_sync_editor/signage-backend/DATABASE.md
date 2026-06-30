# Database Setup — Signage Platform (MySQL)

This is the complete, copy-paste guide to stand up the database locally. Every
command is here, in order. Engine: **MySQL 8.0+**.

---

## 1. Install MySQL

**Windows** — download the MySQL Installer from dev.mysql.com, pick "Server only"
or "Developer Default", and set a root password you'll remember.

**macOS** — `brew install mysql` then `brew services start mysql`.

**Ubuntu/Debian** — `sudo apt update && sudo apt install mysql-server` then
`sudo systemctl start mysql`.

Verify it's running:
```bash
mysql --version
```

---

## 2. Log in to MySQL

```bash
mysql -u root -p
```
Enter your root password. You're now at the `mysql>` prompt.

---

## 3. Create a dedicated database user (recommended)

Don't run the app as root. Create an app user:

```sql
CREATE USER 'signage_app'@'localhost' IDENTIFIED BY 'choose_a_strong_password';
```

You'll grant it rights on the `signage` database in the next step.

---

## 4. Create the database and tables

You can either run the provided `db.sql` (easiest):

```bash
# from the backend folder, with the server's .env filled in:
npm run init-db
```

…**or** paste the SQL below manually at the `mysql>` prompt. Both do the same thing.

```sql
-- 4.1  Create the database
CREATE DATABASE IF NOT EXISTS signage
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 4.2  Grant the app user access to it
GRANT ALL PRIVILEGES ON signage.* TO 'signage_app'@'localhost';
FLUSH PRIVILEGES;

-- 4.3  Use it
USE signage;

-- 4.4  Dashboard users (people who log in to manage screens)
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(255),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4.5  Uploaded images / videos
CREATE TABLE IF NOT EXISTS media (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  filename   VARCHAR(255) NOT NULL,   -- stored filename on disk
  original   VARCHAR(255),            -- original upload name
  type       ENUM('image','video') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4.6  Playlists (an ordered set of media; can also hold editor layout JSON)
CREATE TABLE IF NOT EXISTS playlists (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  name       VARCHAR(255) NOT NULL,
  layout     JSON,                    -- optional: your editor's layout/HTML ref
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4.7  Items inside a playlist (a media file OR an editor HTML bundle)
CREATE TABLE IF NOT EXISTS playlist_items (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  playlist_id BIGINT NOT NULL,
  kind        ENUM('media','html') NOT NULL DEFAULT 'media',
  media_id    BIGINT NULL,             -- set when kind='media'
  html_url    VARCHAR(512) NULL,       -- set when kind='html' (editor bundle)
  position    INT NOT NULL DEFAULT 0,  -- play order
  duration    INT NOT NULL DEFAULT 10, -- seconds (0 = show forever)
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
  FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
);

-- 4.7b  Editor bundles: a composed index.html + asset files on disk under
--       uploads/bundles/<folder>/. This row just records the folder.
CREATE TABLE IF NOT EXISTS bundles (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  name       VARCHAR(255),
  folder     VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 4.8  Groups of screens that play in sync
CREATE TABLE IF NOT EXISTS device_groups (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  name        VARCHAR(255) NOT NULL,
  playlist_id BIGINT,
  sync_anchor BIGINT,                  -- epoch ms; shared "loop start" time
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE SET NULL
);

-- 4.9  Physical screens / players
CREATE TABLE IF NOT EXISTS devices (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT,                 -- null until paired
  name         VARCHAR(255),
  pairing_code CHAR(6),                -- shown on screen until paired
  api_token    VARCHAR(64) NOT NULL UNIQUE, -- device uses this to poll
  paired       TINYINT(1) NOT NULL DEFAULT 0,
  playlist_id  BIGINT,                 -- solo assignment (ignored if in a group)
  group_id     BIGINT,
  sync_anchor  BIGINT,                 -- epoch ms for solo devices
  last_seen    TIMESTAMP NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE SET NULL,
  FOREIGN KEY (group_id) REFERENCES device_groups(id) ON DELETE SET NULL
);
```

---

## 5. How the tables relate

```
users ──< media
users ──< playlists ──< playlist_items >── media
users ──< device_groups ──(playlist_id)── playlists
users ──< devices ──(playlist_id)── playlists
                   └─(group_id)──── device_groups
```

In words:
- A **user** owns everything they create.
- **media** are the raw image/video files.
- A **playlist** is an ordered list of **playlist_items**. Each item is either a
  **media** file (image/video shown for `duration` seconds — PosterBooking-style
  rotation) or an **html bundle** (a composed page your editor exported, shown
  full-screen; `duration` 0 = forever). A published editor design is stored as a
  one-item playlist of kind `html`.
- **bundles** record an editor export (index.html + assets) saved under
  `uploads/bundles/<folder>/`. The device loads that index.html in a WebView.
- A **device** is one screen. It can be assigned a playlist directly (solo) or
  put in a **device_group** that shares one playlist — that's how screens sync.
- `sync_anchor` is the shared "loop started at" timestamp. Every screen computes
  `(server_time − anchor) % loop_duration` to land on the same frame.
- `updated_at` on a playlist is the change signal: when it changes, devices
  re-download on their next poll. That's the whole remote-management mechanism.

---

## 6. Verify it worked

```sql
USE signage;
SHOW TABLES;
-- expect: devices, device_groups, media, playlist_items, playlists, users

DESCRIBE devices;     -- inspect any table's columns
```

---

## 7. Point the backend at this database

In the backend's `.env`:
```
DB_HOST=localhost
DB_PORT=3306
DB_USER=signage_app          # or root while testing
DB_PASSWORD=your_password
DB_NAME=signage
```

That's it — the database is ready. When you move to the cloud later, only these
five values change; the schema and code stay identical.

---

## 8. Handy reset (development only)

To wipe and start fresh:
```sql
DROP DATABASE signage;
```
Then re-run step 4.
