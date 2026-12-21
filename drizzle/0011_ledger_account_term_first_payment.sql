ALTER TABLE "ledger_accounts" ADD COLUMN "term_months" integer;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD COLUMN "first_payment_month" date;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_term_months_check" CHECK ("ledger_accounts"."term_months" between 1 and 600);--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD CONSTRAINT "ledger_accounts_first_payment_month_check" CHECK (extract(day from "ledger_accounts"."first_payment_month") = 1);