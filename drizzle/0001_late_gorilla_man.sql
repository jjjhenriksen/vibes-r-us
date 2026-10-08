CREATE TABLE `printer_queue_deliveries` (
	`user_id` text NOT NULL,
	`source` text NOT NULL,
	`job_id` text NOT NULL,
	`delivered_at` text NOT NULL,
	PRIMARY KEY(`user_id`, `source`, `job_id`)
);
