ALTER TABLE "listings" ADD COLUMN "kind" text DEFAULT 'whole' NOT NULL;--> statement-breakpoint
-- 拿掉「必須有租金補貼標記」：之前只因為這條被擋的刊登從沒看過詳細頁，
-- 改成「下輪重試」，下一輪還在列表上的會重新判斷，符合的當成新物件推播。
UPDATE "listings" SET "reject_reason" = '詳細頁抓不到，下輪重試' WHERE "reject_reason" = '沒有租金補貼標記';
