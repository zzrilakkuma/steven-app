ALTER TABLE "ledger_accounts" ADD COLUMN "lookup_url" text;--> statement-breakpoint
ALTER TABLE "ledger_accounts" ADD COLUMN "original_amount" integer;--> statement-breakpoint
-- backfill: carry what Notion kept in names, notes and pay_from into the new columns (idempotent: only fills nulls)
UPDATE "ledger_accounts" SET "original_amount" = CASE
  WHEN length(replace(substring("name" from '原貸\s*(\d[\d,]*)'), ',', '')) <= 9
  THEN replace(substring("name" from '原貸\s*(\d[\d,]*)'), ',', '')::integer END
WHERE "side" = 'liability' AND "original_amount" IS NULL AND "name" ~ '原貸\s*\d';--> statement-breakpoint
UPDATE "ledger_accounts" a SET "original_amount" = s.v
FROM (
  SELECT DISTINCT ON (b."account_id") b."account_id" AS account_id,
    CASE WHEN length(replace(substring(b."note" from '原貸?\s*(\d[\d,]*)'), ',', '')) <= 9
      THEN replace(substring(b."note" from '原貸?\s*(\d[\d,]*)'), ',', '')::integer END AS v
  FROM "ledger_balances" b
  JOIN "ledger_snapshots" sn ON sn."id" = b."snapshot_id"
  WHERE b."note" ~ '原貸?\s*\d'
  ORDER BY b."account_id", sn."month" DESC
) s
WHERE a."id" = s.account_id AND a."side" = 'liability' AND a."original_amount" IS NULL AND s.v IS NOT NULL;--> statement-breakpoint
UPDATE "ledger_accounts" a SET "lookup_url" = s.u
FROM (
  SELECT DISTINCT ON (r."account_id") r."account_id" AS account_id, substring(r."pay_from" from 'https?://[^\s)\]]+') AS u
  FROM "ledger_recurring" r
  WHERE r."account_id" IS NOT NULL AND r."pay_from" ~ 'https?://[^\s)\]]+'
  ORDER BY r."account_id", r."id"
) s
WHERE a."id" = s.account_id AND a."side" = 'liability' AND a."lookup_url" IS NULL;--> statement-breakpoint
UPDATE "ledger_accounts" a SET "lookup_url" = s.u
FROM (
  SELECT DISTINCT ON (b."account_id") b."account_id" AS account_id, substring(b."note" from 'https?://[^\s)\]]+') AS u
  FROM "ledger_balances" b
  JOIN "ledger_snapshots" sn ON sn."id" = b."snapshot_id"
  WHERE b."note" ~ 'https?://[^\s)\]]+'
  ORDER BY b."account_id", sn."month" DESC
) s
WHERE a."id" = s.account_id AND a."side" = 'liability' AND a."lookup_url" IS NULL;--> statement-breakpoint
UPDATE "ledger_accounts" SET "lookup_url" = 'https://www.cathaybk.com.tw/MyBank/Quicklinks/Home'
WHERE "side" = 'liability' AND "lookup_url" IS NULL AND "name" LIKE '國泰信貸%';--> statement-breakpoint
UPDATE "ledger_accounts" SET "lookup_url" = 'https://my.taishinbank.com.tw/TIBNetBank/'
WHERE "side" = 'liability' AND "lookup_url" IS NULL AND "name" LIKE '台新信貸%';
