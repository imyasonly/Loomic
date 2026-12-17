-- =============================================================================
-- RiffWave Studio (即浪工坊) — Complete MySQL 8.0 Schema
-- Replaces Supabase (PostgreSQL + Auth + Storage + PGMQ)
-- Database: riffwave_studio (coexists on existing rock-mysql instance)
-- =============================================================================

CREATE DATABASE IF NOT EXISTS `riffwave_studio`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `riffwave_studio`;

-- 1. Self-hosted Auth Users ---------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` CHAR(36) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `display_name` VARCHAR(120) DEFAULT NULL,
  `avatar_url` TEXT DEFAULT NULL,
  `user_metadata` JSON DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Profiles -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `profiles` (
  `id` CHAR(36) NOT NULL,
  `email` VARCHAR(255) DEFAULT NULL,
  `display_name` VARCHAR(120) DEFAULT NULL,
  `avatar_url` TEXT DEFAULT NULL,
  `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  `suspended_reason` TEXT DEFAULT NULL,
  `suspended_at` DATETIME(3) DEFAULT NULL,
  `last_seen_at` DATETIME(3) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_profiles_email` (`email`),
  KEY `idx_profiles_status` (`status`),
  CONSTRAINT `fk_profiles_user` FOREIGN KEY (`id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Workspaces & Members & Settings ------------------------------------------
CREATE TABLE IF NOT EXISTS `workspaces` (
  `id` CHAR(36) NOT NULL,
  `type` ENUM('personal', 'team') NOT NULL DEFAULT 'personal',
  `name` VARCHAR(120) NOT NULL,
  `owner_user_id` CHAR(36) NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_workspaces_owner` (`owner_user_id`),
  CONSTRAINT `fk_workspaces_owner` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `workspace_members` (
  `workspace_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `role` ENUM('owner', 'admin', 'member') NOT NULL DEFAULT 'member',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`workspace_id`, `user_id`),
  KEY `idx_wm_user` (`user_id`),
  CONSTRAINT `fk_wm_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wm_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `workspace_settings` (
  `workspace_id` CHAR(36) NOT NULL,
  `default_model` VARCHAR(120) NOT NULL DEFAULT 'google:gemini-3-flash-preview',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`workspace_id`),
  CONSTRAINT `fk_ws_settings_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Brand Kits & Assets & Official Templates ---------------------------------
CREATE TABLE IF NOT EXISTS `brand_kits` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `name` VARCHAR(120) NOT NULL DEFAULT '未命名',
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `guidance_text` TEXT DEFAULT NULL,
  `cover_url` TEXT DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_brand_kits_user` (`user_id`),
  CONSTRAINT `fk_brand_kits_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `brand_kit_assets` (
  `id` CHAR(36) NOT NULL,
  `kit_id` CHAR(36) NOT NULL,
  `asset_type` ENUM('color', 'font', 'logo', 'image') NOT NULL,
  `display_name` VARCHAR(160) NOT NULL DEFAULT '',
  `role` VARCHAR(64) DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `text_content` TEXT DEFAULT NULL,
  `file_url` TEXT DEFAULT NULL,
  `metadata` JSON DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_brand_kit_assets_kit` (`kit_id`, `asset_type`),
  CONSTRAINT `fk_bka_kit` FOREIGN KEY (`kit_id`) REFERENCES `brand_kits` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `brand_kit_templates` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `description` TEXT NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'general',
  `cover_url` TEXT DEFAULT NULL,
  `guidance_text` TEXT DEFAULT NULL,
  `assets` JSON NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `usage_count` INT NOT NULL DEFAULT 0,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_bkt_active` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Projects, Canvases, Asset Objects ----------------------------------------
CREATE TABLE IF NOT EXISTS `projects` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `slug` VARCHAR(180) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `brand_kit_id` CHAR(36) DEFAULT NULL,
  `thumbnail_path` TEXT DEFAULT NULL,
  `created_by` CHAR(36) DEFAULT NULL,
  `archived_at` DATETIME(3) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_projects_workspace_slug` (`workspace_id`, `slug`),
  KEY `idx_projects_workspace` (`workspace_id`),
  CONSTRAINT `fk_projects_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_projects_brand_kit` FOREIGN KEY (`brand_kit_id`) REFERENCES `brand_kits` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `canvases` (
  `id` CHAR(36) NOT NULL,
  `project_id` CHAR(36) NOT NULL,
  `name` VARCHAR(180) NOT NULL,
  `is_primary` TINYINT(1) NOT NULL DEFAULT 0,
  `content` JSON DEFAULT NULL,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_canvases_project` (`project_id`),
  CONSTRAINT `fk_canvases_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `asset_objects` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `project_id` CHAR(36) DEFAULT NULL,
  `bucket` VARCHAR(64) NOT NULL,
  `object_path` VARCHAR(512) NOT NULL,
  `mime_type` VARCHAR(128) DEFAULT NULL,
  `byte_size` BIGINT DEFAULT NULL,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_asset_bucket_path` (`bucket`, `object_path`(255)),
  KEY `idx_asset_workspace` (`workspace_id`),
  CONSTRAINT `fk_asset_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_asset_project` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Chat Sessions, Messages, Agent Runs --------------------------------------
CREATE TABLE IF NOT EXISTS `chat_sessions` (
  `id` CHAR(36) NOT NULL,
  `canvas_id` CHAR(36) NOT NULL,
  `title` VARCHAR(255) NOT NULL DEFAULT 'New Chat',
  `thread_id` VARCHAR(128) DEFAULT NULL,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_chat_sessions_canvas` (`canvas_id`),
  CONSTRAINT `fk_chat_sessions_canvas` FOREIGN KEY (`canvas_id`) REFERENCES `canvases` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chat_messages` (
  `id` CHAR(36) NOT NULL,
  `session_id` CHAR(36) NOT NULL,
  `role` VARCHAR(32) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `content_blocks` JSON DEFAULT NULL,
  `tool_activities` JSON DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_chat_messages_session` (`session_id`, `created_at`),
  CONSTRAINT `fk_chat_messages_session` FOREIGN KEY (`session_id`) REFERENCES `chat_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `agent_runs` (
  `id` CHAR(36) NOT NULL,
  `session_id` CHAR(36) NOT NULL,
  `thread_id` VARCHAR(128) NOT NULL,
  `model` VARCHAR(120) DEFAULT NULL,
  `status` VARCHAR(32) NOT NULL,
  `error_code` VARCHAR(64) DEFAULT NULL,
  `error_message` TEXT DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `completed_at` DATETIME(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_agent_runs_session` (`session_id`, `created_at`),
  CONSTRAINT `fk_agent_runs_session` FOREIGN KEY (`session_id`) REFERENCES `chat_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Background Jobs ----------------------------------------------------------
CREATE TABLE IF NOT EXISTS `background_jobs` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `project_id` CHAR(36) DEFAULT NULL,
  `canvas_id` CHAR(36) DEFAULT NULL,
  `session_id` CHAR(36) DEFAULT NULL,
  `thread_id` VARCHAR(128) DEFAULT NULL,
  `created_by` CHAR(36) NOT NULL,
  `job_type` VARCHAR(64) NOT NULL,
  `queue_name` VARCHAR(64) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'queued',
  `payload` JSON NOT NULL,
  `result` JSON DEFAULT NULL,
  `attempt_count` INT NOT NULL DEFAULT 0,
  `max_attempts` INT NOT NULL DEFAULT 3,
  `credits_cost` INT DEFAULT NULL,
  `credits_transaction_id` CHAR(36) DEFAULT NULL,
  `error_code` VARCHAR(64) DEFAULT NULL,
  `error_message` TEXT DEFAULT NULL,
  `started_at` DATETIME(3) DEFAULT NULL,
  `completed_at` DATETIME(3) DEFAULT NULL,
  `failed_at` DATETIME(3) DEFAULT NULL,
  `canceled_at` DATETIME(3) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_jobs_workspace_status` (`workspace_id`, `status`),
  KEY `idx_jobs_created` (`created_at` DESC),
  CONSTRAINT `fk_jobs_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Credits, Subscriptions & Payments ----------------------------------------
CREATE TABLE IF NOT EXISTS `subscriptions` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `plan` ENUM('free', 'starter', 'pro', 'ultra', 'business') NOT NULL DEFAULT 'free',
  `billing_period` ENUM('monthly', 'yearly') DEFAULT NULL,
  `stripe_customer_id` VARCHAR(128) DEFAULT NULL,
  `stripe_subscription_id` VARCHAR(128) DEFAULT NULL,
  `lemon_squeezy_subscription_id` VARCHAR(128) DEFAULT NULL,
  `lemon_squeezy_customer_id` VARCHAR(128) DEFAULT NULL,
  `lemon_squeezy_variant_id` VARCHAR(128) DEFAULT NULL,
  `lemon_squeezy_order_id` VARCHAR(128) DEFAULT NULL,
  `current_period_start` DATETIME(3) DEFAULT NULL,
  `current_period_end` DATETIME(3) DEFAULT NULL,
  `canceled_at` DATETIME(3) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_subscriptions_workspace` (`workspace_id`),
  KEY `idx_sub_ls_sub` (`lemon_squeezy_subscription_id`),
  CONSTRAINT `fk_sub_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `credit_balances` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `balance` INT NOT NULL DEFAULT 0,
  `version` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_credit_balances_workspace` (`workspace_id`),
  CONSTRAINT `fk_cb_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `credit_transactions` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) DEFAULT NULL,
  `transaction_type` VARCHAR(48) NOT NULL,
  `amount` INT NOT NULL,
  `balance_after` INT NOT NULL,
  `job_id` CHAR(36) DEFAULT NULL,
  `description` TEXT DEFAULT NULL,
  `metadata` JSON DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_ct_workspace` (`workspace_id`, `created_at` DESC),
  KEY `idx_ct_job` (`job_id`),
  CONSTRAINT `fk_ct_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `daily_credit_claims` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `claim_date` DATE NOT NULL,
  `amount` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_dcc_workspace_date` (`workspace_id`, `claim_date`),
  CONSTRAINT `fk_dcc_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_events` (
  `id` CHAR(36) NOT NULL,
  `event_name` VARCHAR(120) NOT NULL,
  `lemon_squeezy_event_id` VARCHAR(128) DEFAULT NULL,
  `workspace_id` CHAR(36) DEFAULT NULL,
  `payload` JSON NOT NULL,
  `processed` TINYINT(1) NOT NULL DEFAULT 0,
  `error_message` TEXT DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_pe_workspace` (`workspace_id`, `created_at` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Alipay 积分充值订单（RSA2 公钥模式 · 电脑网站支付）
CREATE TABLE IF NOT EXISTS `alipay_orders` (
  `id` CHAR(36) NOT NULL,
  `out_trade_no` VARCHAR(64) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) DEFAULT NULL,
  `package_id` VARCHAR(64) DEFAULT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `credits` INT NOT NULL,
  `amount_cny` DECIMAL(10,2) NOT NULL,
  `status` ENUM('pending', 'paid', 'closed', 'failed') NOT NULL DEFAULT 'pending',
  `trade_no` VARCHAR(64) DEFAULT NULL,
  `buyer_id` VARCHAR(128) DEFAULT NULL,
  `paid_at` DATETIME(3) DEFAULT NULL,
  `raw_notify` JSON DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ao_out_trade_no` (`out_trade_no`),
  KEY `idx_ao_workspace` (`workspace_id`, `created_at` DESC),
  KEY `idx_ao_status` (`status`),
  CONSTRAINT `fk_ao_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Skills Marketplace -------------------------------------------------------
CREATE TABLE IF NOT EXISTS `skills` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(160) NOT NULL,
  `slug` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `author` VARCHAR(120) NOT NULL DEFAULT 'system',
  `version` VARCHAR(32) NOT NULL DEFAULT '1.0',
  `license` VARCHAR(64) DEFAULT NULL,
  `category` VARCHAR(32) NOT NULL DEFAULT 'custom',
  `icon_name` VARCHAR(64) DEFAULT NULL,
  `source` ENUM('system', 'community', 'user') NOT NULL DEFAULT 'system',
  `source_url` TEXT DEFAULT NULL,
  `package_name` VARCHAR(180) DEFAULT NULL,
  `skill_content` LONGTEXT NOT NULL,
  `metadata` JSON DEFAULT NULL,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_skills_slug` (`slug`),
  KEY `idx_skills_category` (`category`),
  KEY `idx_skills_source` (`source`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `workspace_skills` (
  `id` CHAR(36) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `skill_id` CHAR(36) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `config` JSON DEFAULT NULL,
  `installed_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `installed_by` CHAR(36) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_ws_skill` (`workspace_id`, `skill_id`),
  CONSTRAINT `fk_wsk_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_wsk_skill` FOREIGN KEY (`skill_id`) REFERENCES `skills` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `skill_files` (
  `id` CHAR(36) NOT NULL,
  `skill_id` CHAR(36) NOT NULL,
  `file_path` VARCHAR(255) NOT NULL,
  `content` LONGTEXT NOT NULL,
  `mime_type` VARCHAR(128) NOT NULL DEFAULT 'text/plain',
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_skill_file_path` (`skill_id`, `file_path`),
  CONSTRAINT `fk_sf_skill` FOREIGN KEY (`skill_id`) REFERENCES `skills` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Home Examples & Discovery Library ---------------------------------------
CREATE TABLE IF NOT EXISTS `home_example_categories` (
  `key` VARCHAR(64) NOT NULL,
  `label` VARCHAR(120) NOT NULL,
  `data_type` VARCHAR(32) NOT NULL DEFAULT 'image',
  `accent` VARCHAR(32) DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `home_example_examples` (
  `id` CHAR(36) NOT NULL,
  `category_key` VARCHAR(64) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `prompt` TEXT NOT NULL,
  `image_urls` JSON NOT NULL,
  `input_mentions` JSON DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hee_category` (`category_key`, `is_active`, `sort_order`),
  CONSTRAINT `fk_hee_category` FOREIGN KEY (`category_key`) REFERENCES `home_example_categories` (`key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `home_discovery_categories` (
  `key` VARCHAR(64) NOT NULL,
  `label` VARCHAR(120) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `home_discovery_cases` (
  `id` VARCHAR(128) NOT NULL,
  `category_key` VARCHAR(64) NOT NULL,
  `title` VARCHAR(180) NOT NULL,
  `cover_image_url` TEXT NOT NULL,
  `author_name` VARCHAR(120) NOT NULL,
  `author_avatar_url` TEXT NOT NULL,
  `view_count` INT NOT NULL DEFAULT 0,
  `like_count` INT NOT NULL DEFAULT 0,
  `case_url` TEXT NOT NULL,
  `seed_prompt` TEXT DEFAULT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_hdc_category` (`category_key`, `is_active`, `sort_order`),
  CONSTRAINT `fk_hdc_category` FOREIGN KEY (`category_key`) REFERENCES `home_discovery_categories` (`key`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Admin RBAC, Audit, Dynamic Models, Credentials, Promos & System Settings
CREATE TABLE IF NOT EXISTS `platform_roles` (
  `user_id` CHAR(36) NOT NULL,
  `role` ENUM('support', 'operator', 'super_admin') NOT NULL,
  `custom_permissions` JSON NOT NULL,
  `note` TEXT DEFAULT NULL,
  `granted_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_pr_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `id` CHAR(36) NOT NULL,
  `actor_user_id` CHAR(36) NOT NULL,
  `actor_email` VARCHAR(255) DEFAULT NULL,
  `actor_role` VARCHAR(32) NOT NULL,
  `action` VARCHAR(96) NOT NULL,
  `target_type` VARCHAR(64) NOT NULL,
  `target_id` VARCHAR(255) DEFAULT NULL,
  `before_state` JSON DEFAULT NULL,
  `after_state` JSON DEFAULT NULL,
  `reason` TEXT DEFAULT NULL,
  `ip_address` VARCHAR(64) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_aal_created` (`created_at` DESC),
  KEY `idx_aal_actor` (`actor_user_id`, `created_at` DESC),
  KEY `idx_aal_action` (`action`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `model_catalog` (
  `id` VARCHAR(160) NOT NULL,
  `capability` ENUM('llm', 'image', 'video') NOT NULL,
  `provider` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(160) NOT NULL,
  `description` TEXT NOT NULL,
  `credit_cost` INT NOT NULL DEFAULT 0,
  `min_plan` ENUM('free', 'starter', 'pro', 'ultra', 'business') NOT NULL DEFAULT 'free',
  `is_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `config` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_mc_cap` (`capability`, `is_enabled`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `provider_credentials` (
  `id` CHAR(36) NOT NULL,
  `provider` VARCHAR(64) NOT NULL,
  `label` VARCHAR(120) NOT NULL,
  `base_url` TEXT DEFAULT NULL,
  `encrypted_api_key` TEXT NOT NULL,
  `key_hint` VARCHAR(32) NOT NULL DEFAULT '',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `priority` INT NOT NULL DEFAULT 0,
  `extra_config` JSON NOT NULL,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_pc_provider` (`provider`, `is_active`, `priority` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `promo_codes` (
  `code` VARCHAR(64) NOT NULL,
  `credits` INT NOT NULL,
  `max_uses` INT NOT NULL DEFAULT 1,
  `used_count` INT NOT NULL DEFAULT 0,
  `note` VARCHAR(255) DEFAULT NULL,
  `expires_at` DATETIME(3) DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_by` CHAR(36) DEFAULT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `promo_code_redemptions` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(64) NOT NULL,
  `workspace_id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NOT NULL,
  `credits_granted` INT NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_pcr_code_workspace` (`code`, `workspace_id`),
  CONSTRAINT `fk_pcr_code` FOREIGN KEY (`code`) REFERENCES `promo_codes` (`code`) ON DELETE CASCADE,
  CONSTRAINT `fk_pcr_workspace` FOREIGN KEY (`workspace_id`) REFERENCES `workspaces` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_settings` (
  `key` VARCHAR(120) NOT NULL,
  `value` JSON NOT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `updated_by` CHAR(36) DEFAULT NULL,
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. LangGraph Agent Persistence (MySQL 8 Checkpointer & Store) --------------
CREATE TABLE IF NOT EXISTS `agent_checkpoints` (
  `thread_id` VARCHAR(160) NOT NULL,
  `checkpoint_ns` VARCHAR(160) NOT NULL DEFAULT '',
  `checkpoint_id` VARCHAR(160) NOT NULL,
  `parent_checkpoint_id` VARCHAR(160) DEFAULT NULL,
  `checkpoint_type` VARCHAR(64) NOT NULL DEFAULT 'json',
  `checkpoint_data` LONGBLOB NOT NULL,
  `metadata_data` LONGBLOB NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`thread_id`, `checkpoint_ns`, `checkpoint_id`),
  KEY `idx_ac_thread_created` (`thread_id`, `checkpoint_ns`, `created_at` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `agent_checkpoint_writes` (
  `thread_id` VARCHAR(160) NOT NULL,
  `checkpoint_ns` VARCHAR(160) NOT NULL DEFAULT '',
  `checkpoint_id` VARCHAR(160) NOT NULL,
  `task_id` VARCHAR(160) NOT NULL,
  `idx` INT NOT NULL,
  `channel` VARCHAR(160) NOT NULL,
  `write_type` VARCHAR(64) NOT NULL DEFAULT 'json',
  `write_value` LONGBLOB NOT NULL,
  PRIMARY KEY (`thread_id`, `checkpoint_ns`, `checkpoint_id`, `task_id`, `idx`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `agent_store_items` (
  `namespace` VARCHAR(255) NOT NULL,
  `item_key` VARCHAR(255) NOT NULL,
  `value` JSON NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`namespace`, `item_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Initial Seeds
-- =============================================================================
INSERT IGNORE INTO `system_settings` (`key`, `value`, `description`)
VALUES
  ('global_announcement', '{"enabled": false, "message": "", "level": "info", "linkUrl": ""}', '全站顶部公告横幅'),
  ('registration_policy', '{"enabled": true, "defaultSignupCredits": 50, "requireInviteCode": false}', '注册开关与新用户默认赠送积分');

INSERT IGNORE INTO `brand_kit_templates` (
  `id`, `name`, `description`, `category`, `guidance_text`, `assets`, `is_active`, `is_featured`, `sort_order`
)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'RiffWave Studio 官方视觉规范',
  '即浪工坊官方品牌色与字体规范：克制、流畅、先锋的现代工具美学（对标 Linear / Figma）。',
  'tech',
  '整体视觉追求克制、流畅、先锋的现代工具感。以深邃暗夜蓝黑 (#0A0D14) 或纯净留白为底，使用靛紫 (#7366FF) -> 蔚蓝 (#3B82F6) -> 流动青 (#22D3EE) 作为点缀流光，严禁廉价高饱和赛博霓虹或过度堆砌特效。排版清晰利落，强调呼吸感与几何秩序。',
  '[{"assetType":"color","displayName":"Flow Indigo 靛紫","role":"primary","textContent":"#7366FF","metadata":{"hex":"#7366FF"}},{"assetType":"color","displayName":"Wave Azure 蔚蓝","role":"secondary","textContent":"#3B82F6","metadata":{"hex":"#3B82F6"}},{"assetType":"color","displayName":"Riff Cyan 流动青","role":"accent","textContent":"#22D3EE","metadata":{"hex":"#22D3EE"}},{"assetType":"color","displayName":"Canvas Night 深邃画布","role":"background","textContent":"#0A0D14","metadata":{"hex":"#0A0D14"}},{"assetType":"font","displayName":"Geist","role":"heading","textContent":"Geist","metadata":{"family":"Geist"}},{"assetType":"font","displayName":"Noto Sans SC","role":"body","textContent":"Noto Sans SC","metadata":{"family":"Noto Sans SC"}}]',
  1,
  1,
  1
);

INSERT IGNORE INTO `home_example_categories` (`key`, `label`, `data_type`, `sort_order`, `is_active`)
VALUES
  ('brand', '品牌视觉', 'image', 1, 1),
  ('poster', '海报设计', 'image', 2, 1),
  ('video', '创意视频', 'video', 3, 1);

INSERT IGNORE INTO `home_discovery_categories` (`key`, `label`, `sort_order`, `is_active`)
VALUES
  ('brand', '品牌设计', 1, 1),
  ('product', '产品视觉', 2, 1),
  ('motion', '动态影像', 3, 1);
