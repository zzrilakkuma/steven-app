# Product Brief（產品摘要）

## Product Summary（產品概述）

steven-app 是 Steven 自己用的手機 web app（加入主畫面使用）。第一個功能是「找房」：每小時自動抓 591，篩出符合條件的一房一廳，有新物件就推播，並在 app 裡收藏、評分、寫備註、並排比較。之後會再加記帳與投資。

Confirmation: confirmed

## Target Users（目標使用者）

| User | Who they are | Context of use | Primary device | Domain expertise | Confirmation |
| --- | --- | --- | --- | --- | --- |
| Primary | Steven 本人，唯一使用者 | 收到推播時在通勤或空檔用一兩分鐘看新物件；晚上或週末慢慢比較、約看房；看房現場補備註和星等 | 手機（加入主畫面） | 熟悉 591 與台北租屋；做過公司用的 591 爬蟲 | confirmed |

## Product Purpose（產品目的）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Problem | 要自己一直刷 591 才不會漏掉符合條件的一房一廳，看過的房子也散在腦中、截圖和筆記裡 | confirmed |
| Why it matters now | Steven 要找自己的租屋；時程不急，可以慢慢看 | confirmed |
| Outcome for the user | 不用再刷 591，新物件自動送到手機；看過的房子集中記錄、能並排比較後做決定 | confirmed |

## Search Criteria（找房條件）

找房模組的篩選規則。技術設計文件寫好後，行為細節以該文件為準，這裡只留摘要。

| Item | Rule | Confirmation |
| --- | --- | --- |
| 類型與格局 | 整層住家；1房1廳，或 2房以上（卡片標「2房」）；1房0廳、套房、雅房、分租不收 | confirmed |
| 租補 | 必須有 591「租金補貼」標記 | confirmed |
| 租金 | 租金本身 ≤ 18,000；照 591 原文顯示費用說明，租金＋額外費用超過 18,000 時標小提醒 | confirmed |
| 坪數 | ≥ 10 坪 | confirmed |
| 地區 | 台北市南港、松山、信義；新北汐止只收汐科站 1.2 公里內 | confirmed |
| 頂樓加蓋 | 確定有電梯才推；電梯不明也不推 | confirmed |
| 租客限制 | 限女（限制性別）不推；寵物、入籍不篩 | confirmed |
| 仲介 | 推，卡片標「仲介・可能有服務費」 | confirmed |
| 加分顯示 | 🍳 可開伙；最近捷運站（汐止物件顯示離汐科站距離）；第一張照片當封面 | confirmed |
| 抓取頻率 | 每小時一次，每次翻頁抓完，不只第一頁 | confirmed |
| 推播 | 白天即時推；23:00–08:00 的新物件於 08:00 整合成一則；收藏的物件下架時另外推播 | confirmed |

## Core Tasks（核心任務）

| # | Task | User | Frequency | Confirmation |
| --- | --- | --- | --- | --- |
| 1 | 看新物件並決定收藏或不要 | Primary | 每天數次（收到推播時） | confirmed |
| 2 | 記錄看房：1–5 星與備註（任何物件都可，打星自動收藏） | Primary | 每次看房 | confirmed |
| 3 | 從收藏裡勾 2–3 間並排比較 | Primary | 要做決定時 | confirmed |

## Success Measures（成功指標）

| Measure | How it is observed | Confirmation |
| --- | --- | --- |
| 符合條件的新物件 1 小時內通知到手機（夜間整合時段除外） | 物件首次出現時間與推播時間的差 | confirmed |
| Steven 不再自己刷 591 | Steven 自述 | confirmed |
| 最後租的那間是從這個 app 找到、在 app 裡比較過的 | 該物件在 app 裡有收藏與紀錄 | confirmed |

## Non-Goals（不做的事）

- 不給別人用：只有 Steven 一個使用者，不做多人帳號、權限或分享。
- 不做社群分享。
- 不幫忙聯絡屋主：聯絡一律回 591 自己來。
- 第一版不能手動加入其他網站（樂屋網、社團、朋友介紹）的物件。
- 記帳、投資之後再做；這次不放「即將推出」的空入口。

## Related Documents（相關文件）

| Document or folder | What it holds | Who keeps it current |
| --- | --- | --- |
| docs/superpowers/specs/（之後建立） | 技術設計：抓取、篩選、推播、資料保存的行為 | engineering（Steven） |

## PM References（PM 提供的參考）

### Brand Materials（品牌素材）

none：沒有品牌色、logo 或規範，配色與 logo 從零開始。Confirmation: confirmed

### Liked References（喜歡的參考）

| Source | What the PM likes | Borrow | Not borrow | Decisions informed | Confirmation |
| --- | --- | --- | --- | --- | --- |
| 拉拉熊（San-X 角色）整體氛圍 | 懶洋洋、可愛、日式放鬆；白色底搭配黃色圓點；許多可愛的小細節 | 暖色調（奶茶、焦糖、蜂蜜黃）、圓潤柔軟的形狀、慢慢來的語氣、手繪感小圖示與小細節 | 角色本身、官方圖、角色名字、任何看起來像拉拉熊的熊 | Color, Shape, Tone of voice, Iconography, Motion | confirmed |

### Reference Study（參考研究）

none

## Research Summary（研究摘要）

尚未進行，下一步（設計方向前）補上。
