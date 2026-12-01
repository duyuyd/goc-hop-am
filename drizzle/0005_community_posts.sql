CREATE TABLE `community_posts` (
	`id` text PRIMARY KEY NOT NULL,
	`account_id` text NOT NULL,
	`song_ref` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`state` text DEFAULT 'published' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `community_posts_by_song` ON `community_posts` (`song_ref`,`created_at`,`id`);