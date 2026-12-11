CREATE TABLE "crawl_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text NOT NULL,
	"seen" integer DEFAULT 0 NOT NULL,
	"new_count" integer DEFAULT 0 NOT NULL,
	"matched_count" integer DEFAULT 0 NOT NULL,
	"pushed_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	CONSTRAINT "crawl_runs_status_check" CHECK ("crawl_runs"."status" in ('ok','blocked','error','paused'))
);
--> statement-breakpoint
CREATE TABLE "listing_marks" (
	"place_id" integer PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'none' NOT NULL,
	"stars" integer,
	"note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_marks_status_check" CHECK ("listing_marks"."status" in ('none','favorite','dismissed')),
	CONSTRAINT "listing_marks_stars_check" CHECK ("listing_marks"."stars" is null or "listing_marks"."stars" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" text NOT NULL,
	"place_id" integer,
	"price" integer,
	"price_text" text,
	"extra_fee" integer,
	"extra_fee_text" text,
	"price_contain_text" text,
	"floor_text" text,
	"area_ping" numeric,
	"layout_text" text,
	"address" text,
	"region_id" integer,
	"section_id" integer,
	"poster_role" text,
	"poster_text" text,
	"tags" text[],
	"photo_urls" text[],
	"metro_name" text,
	"metro_meters" integer,
	"lat" double precision,
	"lng" double precision,
	"elevator" boolean,
	"gender_restriction" text,
	"matched" boolean DEFAULT false NOT NULL,
	"reject_reason" text,
	"out_of_criteria" boolean DEFAULT false NOT NULL,
	"is_repost" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"matched_at" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"rematch_notified_at" timestamp with time zone,
	"delisted_at" timestamp with time zone,
	"delisted_notified_at" timestamp with time zone,
	CONSTRAINT "listings_source_id_unique" UNIQUE("source_id")
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" serial PRIMARY KEY NOT NULL,
	"fingerprint" text,
	"lat" double precision,
	"lng" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "price_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"listing_id" integer NOT NULL,
	"price" integer,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_success_at" timestamp with time zone,
	"failed_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"search_paused" boolean DEFAULT false NOT NULL,
	"quiet_start" integer DEFAULT 23 NOT NULL,
	"quiet_end" integer DEFAULT 8 NOT NULL,
	CONSTRAINT "settings_singleton_check" CHECK ("settings"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "listing_marks" ADD CONSTRAINT "listing_marks_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_history" ADD CONSTRAINT "price_history_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listings_place_id_idx" ON "listings" USING btree ("place_id");--> statement-breakpoint
CREATE INDEX "listings_matched_notified_idx" ON "listings" USING btree ("matched","notified_at");--> statement-breakpoint
CREATE INDEX "price_history_listing_id_idx" ON "price_history" USING btree ("listing_id");