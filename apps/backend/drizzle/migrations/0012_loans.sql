CREATE TABLE `loan_payments` (
	`id` text PRIMARY KEY NOT NULL,
	`family_id` text NOT NULL,
	`loan_id` text NOT NULL,
	`period` text,
	`principal` integer NOT NULL,
	`interest` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`loan_id`) REFERENCES `loans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_loan_payments_family_loan` ON `loan_payments` (`family_id`,`loan_id`);--> statement-breakpoint
CREATE TABLE `loans` (
	`id` text PRIMARY KEY NOT NULL,
	`family_id` text NOT NULL,
	`original` integer NOT NULL,
	`opening_balance` integer NOT NULL,
	`balance` integer NOT NULL,
	`prior_interest` integer,
	`rate` real NOT NULL,
	`rate_period` text NOT NULL,
	`first_due` text NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `commitments`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "valid_loan_balance" CHECK("loans"."balance" BETWEEN 0 AND "loans"."opening_balance")
);
--> statement-breakpoint
CREATE INDEX `idx_loans_family` ON `loans` (`family_id`);--> statement-breakpoint
ALTER TABLE `commitments` ADD `loan_next_period` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `loan_id` text;