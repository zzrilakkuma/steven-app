-- 2026-12-18 找房條件改成只看南港車站一帶、預算 22,000、沒電梯到 4 樓：
-- 沒按過收藏或不要的刊登全部重新判斷。已經推播過的（notified_at 有值）不會再推。
UPDATE "listings" SET "matched" = false, "out_of_criteria" = false, "detail_fail_count" = 0, "reject_reason" = '詳細頁抓不到，下輪重試'
WHERE "place_id" IS NULL OR NOT EXISTS (
  SELECT 1 FROM "listing_marks" m WHERE m."place_id" = "listings"."place_id" AND m."status" IN ('favorite', 'dismissed')
);
