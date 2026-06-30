-- Signage backend schema (MySQL 8+)
-- Run with: npm run init-db   (or import this file manually)

CREATE DATABASE IF NOT EXISTS signage
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE signage;

-- Dashboard users
CREATE TABLE IF NOT EXISTS users (
  id            BIGINT AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(255),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Uploaded images / videos
CREATE TABLE IF NOT EXISTS media (
  id         BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id    BIGINT NOT NULL,
  filename   VARCHAR(255) NOT NULL,   -- stored filename on disk
  original   VARCHAR(255),            -- original upload name
  type       ENUM('image','video') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- A playlist = an ordered set of media items
CREATE TABLE IF NOT EXISTS playlists (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  name        VARCHAR(255) NOT NULL,
  screen_type VARCHAR(20) DEFAULT 'single',  -- 'single' | 'video_wall'
  layout      JSON,                    -- optional: your editor's layout JSON
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS playlist_items (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  playlist_id BIGINT NOT NULL,
  kind        ENUM('media','html') NOT NULL DEFAULT 'media',
  media_id    BIGINT NULL,             -- set when kind='media'
  html_url    VARCHAR(512) NULL,       -- set when kind='html' (editor bundle)
  position    INT NOT NULL DEFAULT 0,  -- play order
  duration    INT NOT NULL DEFAULT 10, -- seconds to show this item (0 = forever)
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
  FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
);

-- Editor bundles: a composed index.html + its asset files live on disk under
-- uploads/bundles/<id>/. This table just records them.
CREATE TABLE IF NOT EXISTS bundles (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  name        VARCHAR(255),
  folder      VARCHAR(255) NOT NULL,    -- folder name under uploads/bundles/
  screen_type VARCHAR(20) NOT NULL DEFAULT 'single', -- 'single' | 'full' (video wall)
  `cols`      INT NOT NULL DEFAULT 1,   -- video-wall grid columns (1 = single)
  `rows`      INT NOT NULL DEFAULT 1,   -- video-wall grid rows
  video_sec   INT NOT NULL DEFAULT 0,   -- first-video length; 0 = static design
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- For databases created before these columns existed, run once (safe to skip if
-- the columns already exist):
--   ALTER TABLE bundles
--     ADD COLUMN screen_type VARCHAR(20) NOT NULL DEFAULT 'single',
--     ADD COLUMN `cols` INT NOT NULL DEFAULT 1,
--     ADD COLUMN `rows` INT NOT NULL DEFAULT 1,
--     ADD COLUMN video_sec INT NOT NULL DEFAULT 0;

-- A group of screens that should play in sync
CREATE TABLE IF NOT EXISTS device_groups (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     BIGINT NOT NULL,
  name        VARCHAR(255) NOT NULL,
  playlist_id BIGINT,
  sync_anchor BIGINT,                  -- epoch ms; the shared "loop start" time
  refresh_at  BIGINT NULL,             -- content version (epoch ms) for the group
  fit_mode    VARCHAR(10) DEFAULT 'cover',
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE SET NULL
);

-- A physical screen / player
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
  tile_cols    INT,                    -- video-wall: grid columns (null = no wall)
  tile_rows    INT,                    -- video-wall: grid rows
  tile_col     INT,                    -- this screen's column (0-based)
  tile_row     INT,                    -- this screen's row (0-based)
  last_seen    TIMESTAMP NULL,
  refresh_at         BIGINT NULL,            -- content version (epoch ms); bumps on any content change
  applied_refresh_at BIGINT NULL DEFAULT 0,  -- version the device reports it has downloaded + applied
  fit_mode     VARCHAR(10) DEFAULT 'cover',  -- 'cover' | 'contain' | 'fill'
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE SET NULL,
  FOREIGN KEY (group_id) REFERENCES device_groups(id) ON DELETE SET NULL
);
-- Run this once on your EXISTING database to add video-wall tile support.
-- (New installs get these columns automatically from db.sql.)
--
--   mysql -u signage_app -p signage < migrate-add-tiles.sql
-- or paste into the mysql> prompt after USE signage;

USE signage;

ALTER TABLE devices
  ADD COLUMN tile_cols INT NULL,   -- grid columns (null = no wall, show full content)
  ADD COLUMN tile_rows INT NULL,   -- grid rows
  ADD COLUMN tile_col  INT NULL,   -- this screen's column (0-based, left→right)
  ADD COLUMN tile_row  INT NULL;   -- this screen's row (0-based, top→bottom)

-- Content-delivery confirmation (run once on existing databases):
--   ALTER TABLE devices ADD COLUMN applied_refresh_at BIGINT NULL DEFAULT 0;
--   ALTER TABLE playlists ADD COLUMN screen_type VARCHAR(20) DEFAULT 'single';
-- (refresh_at / fit_mode already exist on running installs; add them only if missing.)
