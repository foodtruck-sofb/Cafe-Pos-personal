CREATE TABLE "kiosk_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"headline" text NOT NULL,
	"subheadline" text,
	"cta_label" text,
	"media_id" uuid,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"status" text DEFAULT 'draft' NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"position" text DEFAULT 'attract' NOT NULL,
	"product_id" uuid,
	"category_id" uuid,
	"coupon_id" uuid,
	"offer_text" text,
	"duration_seconds" integer DEFAULT 8 NOT NULL,
	"published_at" timestamp with time zone,
	"published_by" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kiosk_campaign_window_ck" CHECK ("kiosk_campaigns"."ends_at" is null or "kiosk_campaigns"."starts_at" is null or "kiosk_campaigns"."ends_at" > "kiosk_campaigns"."starts_at"),
	CONSTRAINT "kiosk_campaign_duration_ck" CHECK ("kiosk_campaigns"."duration_seconds" between 3 and 60)
);
--> statement-breakpoint
CREATE TABLE "kiosk_drafts" (
	"business_id" uuid PRIMARY KEY NOT NULL,
	"config" jsonb NOT NULL,
	"base_version" integer,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kiosk_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"type" text NOT NULL,
	"path" text NOT NULL,
	"thumb_path" text,
	"mime" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"name" text NOT NULL,
	"description" text,
	"tags" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"folder" text,
	"live_since" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kiosk_state" (
	"business_id" uuid PRIMARY KEY NOT NULL,
	"live_version_id" uuid,
	"maintenance" boolean DEFAULT false NOT NULL,
	"maintenance_message" text,
	"reopens_at" timestamp with time zone,
	"changed_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kiosk_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"config" jsonb NOT NULL,
	"note" text,
	"published_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_media_id_kiosk_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "public"."kiosk_media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_campaigns" ADD CONSTRAINT "kiosk_campaigns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_drafts" ADD CONSTRAINT "kiosk_drafts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_drafts" ADD CONSTRAINT "kiosk_drafts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_media" ADD CONSTRAINT "kiosk_media_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_media" ADD CONSTRAINT "kiosk_media_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_state" ADD CONSTRAINT "kiosk_state_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_state" ADD CONSTRAINT "kiosk_state_live_version_id_kiosk_versions_id_fk" FOREIGN KEY ("live_version_id") REFERENCES "public"."kiosk_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_state" ADD CONSTRAINT "kiosk_state_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_versions" ADD CONSTRAINT "kiosk_versions_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kiosk_versions" ADD CONSTRAINT "kiosk_versions_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kiosk_campaign_live_idx" ON "kiosk_campaigns" USING btree ("business_id","status","position");--> statement-breakpoint
CREATE UNIQUE INDEX "kiosk_media_path_uq" ON "kiosk_media" USING btree ("path");--> statement-breakpoint
CREATE INDEX "kiosk_media_biz_idx" ON "kiosk_media" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "kiosk_version_uq" ON "kiosk_versions" USING btree ("business_id","version");