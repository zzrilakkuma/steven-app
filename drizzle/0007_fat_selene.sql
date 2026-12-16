ALTER TABLE "listings" ADD COLUMN "outside_window" text;--> statement-breakpoint
-- 2026-12-16 找房條件整份重訂：沒按過收藏或不要的刊登全部重新判斷。
-- 還在 591 列表上的，下一輪照新條件重跑；已經推播過的（notified_at 有值）不會再推。
UPDATE "listings" SET "matched" = false, "out_of_criteria" = false, "detail_fail_count" = 0, "reject_reason" = '詳細頁抓不到，下輪重試'
WHERE "place_id" IS NULL OR NOT EXISTS (
  SELECT 1 FROM "listing_marks" m WHERE m."place_id" = "listings"."place_id" AND m."status" IN ('favorite', 'dismissed')
);
