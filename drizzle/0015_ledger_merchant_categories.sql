CREATE TABLE "ledger_merchant_categories" (
	"merchant_key" text PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_merchant_categories_category_check" CHECK (btrim("ledger_merchant_categories"."category") <> '')
);
