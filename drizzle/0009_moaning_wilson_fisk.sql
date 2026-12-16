CREATE TABLE "customer_punch_rewards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"custom_reward" jsonb DEFAULT 'null'::jsonb,
	"awarded_rewards" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customer_punch_rewards" ADD CONSTRAINT "customer_punch_rewards_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_punch_rewards" ADD CONSTRAINT "customer_punch_rewards_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "customer_punch_rewards_customer_uq" ON "customer_punch_rewards" USING btree ("business_id","customer_id");--> statement-breakpoint
ALTER TABLE "customer_punch_rewards" ENABLE ROW LEVEL SECURITY;