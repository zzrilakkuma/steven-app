CREATE TABLE "ledger_charge_mails" (
	"message_id" text PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"charge_count" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_charges" (
	"id" serial PRIMARY KEY NOT NULL,
	"source" text NOT NULL,
	"message_id" text NOT NULL,
	"position" integer NOT NULL,
	"card_last4" text NOT NULL,
	"card_kind" text,
	"mobile_last4" text,
	"authorized_on" date NOT NULL,
	"authorized_time" text NOT NULL,
	"region" text,
	"currency" text DEFAULT 'TWD' NOT NULL,
	"amount" integer NOT NULL,
	"merchant" text,
	"category" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_charges_source_message_position_key" UNIQUE("source","message_id","position"),
	CONSTRAINT "ledger_charges_source_check" CHECK ("ledger_charges"."source" in ('cathay')),
	CONSTRAINT "ledger_charges_amount_check" CHECK ("ledger_charges"."amount" >= 0),
	CONSTRAINT "ledger_charges_time_check" CHECK ("ledger_charges"."authorized_time" ~ '^[0-2][0-9]:[0-5][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "mail_sync" (
	"id" integer PRIMARY KEY NOT NULL,
	"refresh_token" text NOT NULL,
	"connected_at" timestamp with time zone NOT NULL,
	"synced_through" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"last_ok_at" timestamp with time zone,
	"last_status" text,
	"last_error" text,
	CONSTRAINT "mail_sync_singleton_check" CHECK ("mail_sync"."id" = 1),
	CONSTRAINT "mail_sync_status_check" CHECK ("mail_sync"."last_status" in ('ok','auth','error'))
);
--> statement-breakpoint
CREATE INDEX "ledger_charges_authorized_on_idx" ON "ledger_charges" USING btree ("authorized_on");