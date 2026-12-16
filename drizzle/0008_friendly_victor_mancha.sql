ALTER TABLE "customer_accounts" ADD COLUMN "anniversary" date;--> statement-breakpoint
ALTER TABLE "customer_accounts" ADD COLUMN "special_occasions" jsonb DEFAULT '[]'::jsonb NOT NULL;