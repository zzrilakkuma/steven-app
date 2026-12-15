CREATE TABLE "ledger_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"side" text NOT NULL,
	"category" text NOT NULL,
	"name" text NOT NULL,
	"note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_accounts_side_name_key" UNIQUE("side","name"),
	CONSTRAINT "ledger_accounts_side_check" CHECK ("ledger_accounts"."side" in ('asset','liability'))
);
--> statement-breakpoint
CREATE TABLE "ledger_balances" (
	"snapshot_id" integer NOT NULL,
	"account_id" integer NOT NULL,
	"amount" integer NOT NULL,
	"note" text,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "ledger_balances_snapshot_id_account_id_pk" PRIMARY KEY("snapshot_id","account_id"),
	CONSTRAINT "ledger_balances_amount_check" CHECK ("ledger_balances"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_recurring" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"amount" integer NOT NULL,
	"pay_from" text,
	"account_id" integer,
	"start_month" date NOT NULL,
	"end_month" date,
	"note" text,
	CONSTRAINT "ledger_recurring_name_start_key" UNIQUE("name","start_month"),
	CONSTRAINT "ledger_recurring_amount_check" CHECK ("ledger_recurring"."amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE "ledger_snapshots" (
	"id" serial PRIMARY KEY NOT NULL,
	"month" date NOT NULL,
	"note" text,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_snapshots_month_unique" UNIQUE("month")
);
--> statement-breakpoint
ALTER TABLE "ledger_balances" ADD CONSTRAINT "ledger_balances_snapshot_id_ledger_snapshots_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."ledger_snapshots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_balances" ADD CONSTRAINT "ledger_balances_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_recurring" ADD CONSTRAINT "ledger_recurring_account_id_ledger_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ledger_accounts"("id") ON DELETE no action ON UPDATE no action;