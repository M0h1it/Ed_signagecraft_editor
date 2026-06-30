-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Jun 30, 2026 at 11:50 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `signage`
--

-- --------------------------------------------------------

--
-- Table structure for table `bundles`
--

CREATE TABLE `bundles` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `screen_type` enum('single','full') NOT NULL DEFAULT 'single',
  `cols` int(11) NOT NULL DEFAULT 1,
  `rows` int(11) NOT NULL DEFAULT 1,
  `video_sec` int(11) NOT NULL DEFAULT 0,
  `folder` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `bundles`
--

INSERT INTO `bundles` (`id`, `user_id`, `name`, `screen_type`, `cols`, `rows`, `video_sec`, `folder`, `created_at`) VALUES
(26, 1, 'single_screen', 'single', 1, 1, 11, '91430ac0cc708b9c', '2026-06-04 09:33:39'),
(27, 1, 'video_wall', 'full', 2, 1, 34, '7b7df117f3136e1b', '2026-06-04 09:39:04'),
(28, 1, 'video_all_2', 'single', 1, 1, 34, '7edd22ff9c0fe102', '2026-06-04 11:29:32'),
(38, 1, 'test_4', 'single', 1, 1, 34, '46548aec5f53c4bf', '2026-06-08 09:56:54'),
(39, 1, 'Videoll', 'single', 1, 1, 20, '36eca328c53cbdb9', '2026-06-08 10:05:21'),
(40, 1, 'Video_test', 'full', 2, 1, 20, 'b414c1cbb7066bc4', '2026-06-08 10:43:03'),
(41, 1, 'Wall', 'full', 2, 1, 20, 'fda30b22628f3eea', '2026-06-08 11:02:32'),
(42, 1, 'kfdjgdsfg', 'full', 2, 1, 20, 'a084a084d8dc8267', '2026-06-08 11:51:48'),
(43, 1, 'jiuj', 'full', 2, 1, 34, 'c1f8f5ac91c1c5a4', '2026-06-11 08:46:24');

-- --------------------------------------------------------

--
-- Table structure for table `devices`
--

CREATE TABLE `devices` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) DEFAULT NULL,
  `name` varchar(255) DEFAULT NULL,
  `pairing_code` char(6) DEFAULT NULL,
  `api_token` varchar(64) NOT NULL,
  `paired` tinyint(1) NOT NULL DEFAULT 0,
  `playlist_id` bigint(20) DEFAULT NULL,
  `group_id` bigint(20) DEFAULT NULL,
  `sync_anchor` bigint(20) DEFAULT NULL,
  `last_seen` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `tile_cols` int(11) DEFAULT NULL,
  `tile_rows` int(11) DEFAULT NULL,
  `tile_col` int(11) DEFAULT NULL,
  `tile_row` int(11) DEFAULT NULL,
  `refresh_at` bigint(20) DEFAULT NULL,
  `fit_mode` varchar(10) NOT NULL DEFAULT 'cover',
  `applied_refresh_at` bigint(20) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `devices`
--

INSERT INTO `devices` (`id`, `user_id`, `name`, `pairing_code`, `api_token`, `paired`, `playlist_id`, `group_id`, `sync_anchor`, `last_seen`, `created_at`, `tile_cols`, `tile_rows`, `tile_col`, `tile_row`, `refresh_at`, `fit_mode`, `applied_refresh_at`) VALUES
(46, NULL, 'RMX3867', '479562', 'acf127fdd1acd4f4218419a2cbb1623eea571d1390fe19d22831b7f6c28aec76', 0, NULL, NULL, NULL, '2026-06-11 07:08:55', '2026-06-11 06:55:57', NULL, NULL, NULL, NULL, NULL, 'cover', 0),
(47, NULL, 'Lenovo TB-X505F', '066650', 'f20a38e6398d5a8decea296ff5b17d38c7d62cab33ee3826193d39c201e180e5', 0, NULL, NULL, NULL, '2026-06-11 06:57:00', '2026-06-11 06:56:31', NULL, NULL, NULL, NULL, NULL, 'cover', 0),
(49, 1, 'Lenovo TB-X505F', NULL, '8687a55f12625854fbc349ded46adf31d24d23f94b67b30f46fd0f06bb11462f', 1, NULL, NULL, 1781162708908, '2026-06-12 11:02:01', '2026-06-11 07:11:43', NULL, NULL, NULL, NULL, 1781181910701, 'cover', 0),
(51, 1, 'SM-T505', NULL, '88d04d82f2328ae1dd7ab44aa65ffa5e430f91aced099310684392fd3d43cbfa', 1, NULL, 3, 1781165879767, '2026-06-11 09:09:28', '2026-06-11 07:18:26', NULL, NULL, NULL, NULL, 1781181899612, 'cover', 0),
(53, 1, 'mobile', NULL, 'fd724668b18fc44a8b18d7b80212734c62d36a3c0259eb5f7d830ee79b6ebe50', 1, 40, NULL, 1781244313052, '2026-06-12 04:34:06', '2026-06-11 08:57:08', NULL, NULL, NULL, NULL, 1781238805048, 'fill', 1781238805048),
(54, 1, 'mohit_mobile', NULL, '65775b3a32840c5827c893e9455a98844ce201e90dbc9f7a819c9aaae67cb6b0', 1, 40, NULL, 1781248851736, '2026-06-12 07:27:03', '2026-06-12 06:46:35', NULL, NULL, NULL, NULL, 1781248851736, 'cover', 1781248851736);

-- --------------------------------------------------------

--
-- Table structure for table `device_groups`
--

CREATE TABLE `device_groups` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `playlist_id` bigint(20) DEFAULT NULL,
  `sync_anchor` bigint(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `refresh_at` bigint(20) DEFAULT NULL,
  `fit_mode` varchar(10) NOT NULL DEFAULT 'cover'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `device_groups`
--

INSERT INTO `device_groups` (`id`, `user_id`, `name`, `playlist_id`, `sync_anchor`, `created_at`, `refresh_at`, `fit_mode`) VALUES
(3, 1, 'mobiles', 40, 1781238732749, '2026-06-03 01:12:13', 1781238732749, 'cover'),
(7, 1, 'tabs', NULL, NULL, '2026-06-11 08:55:15', NULL, 'cover'),
(8, 1, 'qert', NULL, NULL, '2026-06-11 09:01:41', NULL, 'cover'),
(9, 1, 'lobby', 42, 1781247287645, '2026-06-12 06:54:32', 1781248459357, 'cover');

-- --------------------------------------------------------

--
-- Table structure for table `media`
--

CREATE TABLE `media` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `filename` varchar(255) NOT NULL,
  `original` varchar(255) DEFAULT NULL,
  `type` enum('image','video') NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `duration` int(11) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `media`
--

INSERT INTO `media` (`id`, `user_id`, `filename`, `original`, `type`, `created_at`, `duration`) VALUES
(19, 1, '3864f9bd0ffad23fc61e0694.mp4', 'video-1.mp4', 'video', '2026-06-03 05:40:11', 11),
(21, 1, '987404a022d2be3b4ffbffc9.mp4', 'video-5.mp4', 'video', '2026-06-04 12:07:23', 21),
(22, 1, '5873930c2120752b89e06010.mp4', 'jjj.mp4', 'video', '2026-06-04 14:57:13', 17);

-- --------------------------------------------------------

--
-- Table structure for table `playlists`
--

CREATE TABLE `playlists` (
  `id` bigint(20) NOT NULL,
  `user_id` bigint(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `layout` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`layout`)),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `screen_type` varchar(20) DEFAULT 'single'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `playlists`
--

INSERT INTO `playlists` (`id`, `user_id`, `name`, `layout`, `updated_at`, `created_at`, `screen_type`) VALUES
(38, 1, 'tabs', NULL, '2026-06-04 15:13:04', '2026-06-04 11:20:16', 'single'),
(39, 1, 'mobile', NULL, '2026-06-11 08:47:55', '2026-06-08 07:27:53', 'single'),
(40, 1, 'mobile_2', NULL, '2026-06-12 04:31:53', '2026-06-12 04:31:13', 'single'),
(41, 1, 'kksdk', NULL, '2026-06-12 06:40:05', '2026-06-12 06:40:05', 'video_wall'),
(42, 1, 'mobile_lobby', NULL, '2026-06-12 07:14:19', '2026-06-12 06:54:47', 'video_wall');

-- --------------------------------------------------------

--
-- Table structure for table `playlist_items`
--

CREATE TABLE `playlist_items` (
  `id` bigint(20) NOT NULL,
  `playlist_id` bigint(20) NOT NULL,
  `kind` enum('media','html') NOT NULL DEFAULT 'media',
  `media_id` bigint(20) DEFAULT NULL,
  `html_url` varchar(512) DEFAULT NULL,
  `position` int(11) NOT NULL DEFAULT 0,
  `duration` int(11) NOT NULL DEFAULT 10
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `playlist_items`
--

INSERT INTO `playlist_items` (`id`, `playlist_id`, `kind`, `media_id`, `html_url`, `position`, `duration`) VALUES
(90, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/b2b69ace045c26b7/index.html', 4, 11),
(91, 38, 'media', 21, NULL, 2, 21),
(92, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/7edd22ff9c0fe102/index.html', 2, 34),
(93, 38, 'media', 22, NULL, 3, 17),
(94, 38, 'media', 19, NULL, 4, 11),
(95, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/cc9ad963fdc97c3e/index.html', 5, 18),
(96, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/91430ac0cc708b9c/index.html', 6, 11),
(97, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/7b7df117f3136e1b/index.html', 7, 34),
(98, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/34dd98c1feb0e06f/index.html', 8, 20),
(99, 38, 'html', NULL, 'http://localhost:3000/uploads/bundles/d54df55c2d5a24f2/index.html', 9, 15),
(102, 39, 'media', 19, NULL, 1, 11),
(103, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/46548aec5f53c4bf/index.html', 2, 34),
(104, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/36eca328c53cbdb9/index.html', 2, 20),
(105, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/b414c1cbb7066bc4/index.html', 3, 20),
(106, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/fda30b22628f3eea/index.html', 4, 20),
(107, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/a084a084d8dc8267/index.html', 5, 20),
(108, 39, 'html', NULL, 'http://localhost:3000/uploads/bundles/c1f8f5ac91c1c5a4/index.html', 6, 34),
(109, 40, 'media', 19, NULL, 0, 11),
(110, 40, 'html', NULL, 'http://localhost:3000/uploads/bundles/91430ac0cc708b9c/index.html', 1, 11),
(111, 42, 'media', 22, NULL, 0, 17),
(112, 42, 'html', NULL, 'http://localhost:3000/uploads/bundles/c1f8f5ac91c1c5a4/index.html', 1, 34),
(113, 42, 'media', 21, NULL, 2, 21);

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `sync_media_id` bigint(20) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `email`, `password_hash`, `name`, `sync_media_id`, `created_at`) VALUES
(1, 'test@gmail.com', '$2a$10$HBWIFMHj6.j3.lfEc4vGT.CZ5ZUYx.RJCVv9EA2T1SSRIKr0Avxqq', 'test', NULL, '2026-06-01 15:47:25'),
(2, 'mohit@gmail.com', '$2a$10$oOEpesS06hIoj0luK5oX8.bt2oajPFxbtgvPlMJwYNkLR4lL7rIJK', 'mohit', NULL, '2026-06-12 07:16:41');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `bundles`
--
ALTER TABLE `bundles`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `devices`
--
ALTER TABLE `devices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `api_token` (`api_token`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `playlist_id` (`playlist_id`),
  ADD KEY `group_id` (`group_id`);

--
-- Indexes for table `device_groups`
--
ALTER TABLE `device_groups`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`),
  ADD KEY `playlist_id` (`playlist_id`);

--
-- Indexes for table `media`
--
ALTER TABLE `media`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `playlists`
--
ALTER TABLE `playlists`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `playlist_items`
--
ALTER TABLE `playlist_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `playlist_id` (`playlist_id`),
  ADD KEY `media_id` (`media_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `bundles`
--
ALTER TABLE `bundles`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=44;

--
-- AUTO_INCREMENT for table `devices`
--
ALTER TABLE `devices`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=55;

--
-- AUTO_INCREMENT for table `device_groups`
--
ALTER TABLE `device_groups`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `media`
--
ALTER TABLE `media`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=23;

--
-- AUTO_INCREMENT for table `playlists`
--
ALTER TABLE `playlists`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=43;

--
-- AUTO_INCREMENT for table `playlist_items`
--
ALTER TABLE `playlist_items`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=114;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `bundles`
--
ALTER TABLE `bundles`
  ADD CONSTRAINT `bundles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `devices`
--
ALTER TABLE `devices`
  ADD CONSTRAINT `devices_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `devices_ibfk_2` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `devices_ibfk_3` FOREIGN KEY (`group_id`) REFERENCES `device_groups` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `device_groups`
--
ALTER TABLE `device_groups`
  ADD CONSTRAINT `device_groups_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `device_groups_ibfk_2` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `media`
--
ALTER TABLE `media`
  ADD CONSTRAINT `media_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `playlists`
--
ALTER TABLE `playlists`
  ADD CONSTRAINT `playlists_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `playlist_items`
--
ALTER TABLE `playlist_items`
  ADD CONSTRAINT `playlist_items_ibfk_1` FOREIGN KEY (`playlist_id`) REFERENCES `playlists` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `playlist_items_ibfk_2` FOREIGN KEY (`media_id`) REFERENCES `media` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
