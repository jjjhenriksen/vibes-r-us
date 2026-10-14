CREATE TABLE `queue_settings` (
	`user_id` text NOT NULL,
	`queue_id` text NOT NULL,
	`payload` text NOT NULL,
	PRIMARY KEY(`user_id`, `queue_id`)
);
