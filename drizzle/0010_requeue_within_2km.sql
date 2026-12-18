-- 2026-12-18 位置從離南港車站 1.5 公里放寬到 2 公里：
-- 只把先前因為距離被擋、座標落在車站周圍方框（約 2.2 公里）裡的刊登放回去重新判斷，其餘不動。
UPDATE "listings" SET "detail_fail_count" = 0, "reject_reason" = '詳細頁抓不到，下輪重試'
WHERE "matched" = false AND "reject_reason" = '離南港車站超過 1.5 公里'
  AND "lat" BETWEEN 25.0329 AND 25.0729 AND "lng" BETWEEN 121.585 AND 121.629;
