CREATE TABLE `ai_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`provider` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_messages_circle_idx` ON `ai_messages` (`circle_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `circle_members` (
	`circle_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`scopes` text NOT NULL,
	`relation` text,
	`invited_at` text NOT NULL,
	PRIMARY KEY(`circle_id`, `user_id`)
);
--> statement-breakpoint
CREATE INDEX `circle_members_user_idx` ON `circle_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `circles` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_user_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `dose_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`medication_id` text NOT NULL,
	`scheduled_at` text NOT NULL,
	`taken_at` text,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dose_logs_med_idx` ON `dose_logs` (`medication_id`,`scheduled_at`);--> statement-breakpoint
CREATE TABLE `invites` (
	`code` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`role` text NOT NULL,
	`created_by` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `labs` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`date` text NOT NULL,
	`day_offset` integer,
	`wbc` real,
	`hb` real,
	`plt` real
);
--> statement-breakpoint
CREATE INDEX `labs_circle_idx` ON `labs` (`circle_id`,`date`);--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`attempted_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_attempts_email_idx` ON `login_attempts` (`email`,`attempted_at`);--> statement-breakpoint
CREATE TABLE `meals` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`plan` text,
	`eaten_pct` integer,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `meals_circle_idx` ON `meals` (`circle_id`,`date`);--> statement-breakpoint
CREATE TABLE `medications` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`name` text NOT NULL,
	`generic` text,
	`dose` text,
	`frequency` text NOT NULL,
	`times_json` text,
	`start_date` text,
	`days` integer,
	`notes` text
);
--> statement-breakpoint
CREATE INDEX `medications_circle_idx` ON `medications` (`circle_id`);--> statement-breakpoint
CREATE TABLE `preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`target_user_id` text NOT NULL,
	`kind` text NOT NULL,
	`due_at` text NOT NULL,
	`payload_json` text,
	`done_at` text
);
--> statement-breakpoint
CREATE INDEX `reminders_target_idx` ON `reminders` (`target_user_id`,`due_at`);--> statement-breakpoint
CREATE INDEX `reminders_circle_idx` ON `reminders` (`circle_id`,`due_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `symptom_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`logged_at` text NOT NULL,
	`kind` text NOT NULL,
	`severity` integer,
	`note` text,
	`photo_key` text
);
--> statement-breakpoint
CREATE INDEX `symptoms_circle_idx` ON `symptom_logs` (`circle_id`,`logged_at`);--> statement-breakpoint
CREATE TABLE `timeline_events` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`date` text NOT NULL,
	`phase` text NOT NULL,
	`title` text NOT NULL,
	`detail` text,
	`created_by` text
);
--> statement-breakpoint
CREATE INDEX `timeline_circle_idx` ON `timeline_events` (`circle_id`,`date`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`password_hash` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text NOT NULL,
	`locale` text DEFAULT 'zh-TW' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `wall_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`author_user_id` text NOT NULL,
	`body` text NOT NULL,
	`kind` text NOT NULL,
	`deliver_on` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `wall_circle_idx` ON `wall_posts` (`circle_id`,`created_at`);