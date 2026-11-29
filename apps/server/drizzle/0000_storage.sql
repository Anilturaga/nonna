CREATE TABLE `agent_run_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`status` text NOT NULL,
	`detail` text,
	`transcript` text,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `agent_run_events_run` ON `agent_run_events` (`run_id`);--> statement-breakpoint
CREATE TABLE `agent_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`text` text NOT NULL,
	`request` text NOT NULL,
	`started_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`path` text NOT NULL,
	`mime` text NOT NULL,
	`recipe_id` text,
	`note` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cook_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`plan_id` text NOT NULL,
	`type` text NOT NULL,
	`body` text NOT NULL,
	`at` text NOT NULL,
	`author` text NOT NULL,
	`run_id` text
);
--> statement-breakpoint
CREATE INDEX `cook_events_plan` ON `cook_events` (`plan_id`);--> statement-breakpoint
CREATE INDEX `cook_events_type` ON `cook_events` (`type`);--> statement-breakpoint
CREATE TABLE `doc_versions` (
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`v` integer NOT NULL,
	`body` text NOT NULL,
	`author` text NOT NULL,
	`run_id` text,
	`deleted` integer DEFAULT false NOT NULL,
	`note` text,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `id`, `v`)
);
--> statement-breakpoint
CREATE INDEX `doc_versions_run` ON `doc_versions` (`run_id`);--> statement-breakpoint
CREATE TABLE `docs` (
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`kind`, `id`)
);
--> statement-breakpoint
CREATE TABLE `pantry_events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item` text NOT NULL,
	`qty` real NOT NULL,
	`unit` text NOT NULL,
	`source` text NOT NULL,
	`confidence` real NOT NULL,
	`note` text,
	`at` text NOT NULL,
	`author` text NOT NULL,
	`run_id` text
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` text PRIMARY KEY NOT NULL,
	`path` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`created_at` text NOT NULL
);
