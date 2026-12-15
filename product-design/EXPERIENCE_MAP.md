# Experience Map（體驗地圖）

## Navigation Model（導覽模型）

| Item | Answer | Confirmation |
| --- | --- | --- |
| Entry screen | 找房小報（找房清單；推播點開也到這裡） | confirmed |
| Pattern | 底部導覽列（bottom tabs） | confirmed |
| Top-level items | 找房、記帳（2026-12-15 記帳「這個月」做好，記帳入口出現；之後加投資；不放即將推出的空格子）。底部導覽只放在兩個功能的頂層畫面（找房小報三個分頁、記帳）；詳細頁、比較頁、設定沒有 | confirmed |
| Top-level item limit | 5 | confirmed |

## Depth Thresholds（深度門檻）

| Tier | Default maximum steps | This product | Reason for override | Confirmation |
| --- | --- | --- | --- | --- |
| core | 2 | 2 | | confirmed |
| secondary | 3 | 3 | | confirmed |
| occasional | no limit | no limit | | confirmed |

## Core Tasks（核心任務）

| # | Task | Entry point | Counted path from entry screen | Current steps | Target steps | Result | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 看新物件並決定收藏或不要 | 每一列上的「收藏」「不要」 | 找房小報（列上的收藏／不要可見） | 0 | 2 | built 2026-12-15：0 步 | confirmed |
| 2 | 記錄看房：1–5 星與備註 | 收藏後該列展開；或點列進詳細頁 | 找房小報 → 點物件列（詳細頁，星等與備註可見）；已收藏的列在小報上直接展開（0 步） | 1 | 2 | built 2026-12-15：已收藏的列在小報上直接展開（0 步）；詳細頁（星等與備註永遠展開）1 步 | confirmed |
| 3 | 從收藏裡勾 2–3 間並排比較 | 小報頂端的「收藏」切換 | 找房小報 → 點「收藏」切換（勾選框與「比較」按鈕可見） | 1 | 2 | built 2026-12-15：1 步（收藏切換 → 每列勾選框，勾 2–3 間後底部「比較 N 間」）；點「比較」進比較頁是第 2 步 | confirmed |

## Feature Registry（功能清單）

| Feature | Tier | Status | Entry location | Depth | Added | Last change | Notes | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 找房 | core | built | 底部導覽「找房」 | 0 | 2026-12-11 | 2026-12-15 | 第一個模組 | confirmed |
| 之前（前幾天沒處理的物件） | secondary | built | 找房小報頂端「之前」切換 | 1 | 2026-12-11 | 2026-12-15 | 一天從 08:00 算起 | confirmed |
| 收藏與比較 | core | built | 找房小報頂端「收藏」切換 | 1 | 2026-12-11 | 2026-12-15 | 從收藏勾 2–3 間比較；詳細頁在小報點列進入（1 步） | confirmed |
| 設定（暫停找房、推播開關、看條件） | secondary | built | 找房小報右上角 | 1 | 2026-12-11 | 2026-12-15 | 另有「上次抓 591」與「重新看開始用說明」 | confirmed |
| 首次開啟引導（加入主畫面 → 開推播） | occasional | built | 第一次開啟自動出現；之後在設定裡 | — | 2026-12-11 | 2026-12-15 | iPhone 推播必須先加入主畫面且由使用者親手按（WebKit） | confirmed |
| 登入 | occasional | built | 未登入時的入口畫面 | — | 2026-12-11 | 2026-12-15 | 只有 Steven 一人；用 passkey 解鎖，不再輸入密碼 | confirmed |
| 登出 | occasional | built | 設定頁最下面 | 2 | 2026-12-15 | 2026-12-15 | 只清這台的登入，passkey 留著；按了直接登出、回登入頁，不跳確認 | unconfirmed |
| 設定 passkey | occasional | built | 登入畫面下方「這台還沒有 passkey？去設定」 | — | 2026-12-15 | 2026-12-15 | 從登入畫面 1 步；用設定密碼把關，建好就直接登入；`APP_PASSWORD_HASH` 拿掉後不開放 | unconfirmed |
| 記帳：月結（每月更新資產與負債餘額） | secondary | built | 底部導覽「記帳」 | 1 | 2026-12-11 | 2026-12-15 | 只做每月快照；逐筆記帳之後再考慮；「這個月」做好了，入口放進底部導覽（找房、記帳兩項）。行為見 `docs/superpowers/specs/2026-12-11-steven-app-bookkeeping-design.md`。路徑：找房小報 → 點「記帳」（帳戶列可點開改金額） | confirmed |
| 記帳：走勢 | secondary | planned | 記帳頂端「走勢」切換 | 2 | 2026-12-11 | | 點月份進該月快照是第 3 步 | unconfirmed |
| 記帳：固定支出 | secondary | planned | 記帳頂端「固定支出」切換 | 2 | 2026-12-11 | | 「每月共還」由 app 加總 | unconfirmed |
| 投資 | — | planned | 底部導覽（之後） | — | 2026-12-11 | | 之後再做，不放空入口 | confirmed |

## Screens And States（畫面與狀態）

| Screen | Title (matches its entry label) | Way back or out | Empty state next step | Loading | Error state next step | Success next step | Confirmation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 找房小報 | 找房 | 底部導覽 | 開頭句本身「今天 0 間新的，慢慢等」，四組照樣列出「0 間新的」 | 骨架（與列同形），300ms 後才出現 | 開頭句下一行「上次抓 591 失敗，下個整點會再試」（不用 error 紅、不放重試）；舊資料照常顯示 | 收藏後該列展開打星備註；按不要或取消收藏後底部小條「復原」5 秒 | unconfirmed |
| 之前（小報切換） | 之前 | 點「今天」切回 | 「前幾天的都處理完了」 | 同上 | 同上 | 收藏或不要 | unconfirmed |
| 收藏（小報切換） | 收藏 | 點「今天」切回 | 「還沒有收藏，在小報上按收藏」 | 同上 | 同上 | 勾 2–3 間 → 比較 | unconfirmed |
| 物件詳細頁 | 物件標題（591 原文） | 左上返回（有上一頁就回上一頁，直接開啟回找房） | — | 骨架（沿用找房的載入骨架） | 頂端 inverse-surface 條「這間在 591 上找不到了」＝已下架，其他資料與紀錄照常；找不到的 id 顯示找不到頁；舊刊登 id 會換成同一間最新的網址 | 收藏／不要（附復原）、打星、備註、到 591 看（新分頁） | unconfirmed |
| 比較 | 比較 2–3 間 | 左上返回（回收藏，勾選保留在網址 ?pick=） | — | 骨架（`app/hunt/loading.tsx` 的找房骨架涵蓋，300ms 後才出現） | 網址的 places 少於 2、多於 3、不是數字或找不到時回收藏；已下架的欄在標題下標「已下架」 | 返回收藏；點欄頭進詳細頁 | unconfirmed |
| 設定 | 設定 | 左上返回（有上一頁就回上一頁，直接開啟回找房） | — | 無需 | 推播權限被拒：開關停用並說明「到 iPhone 設定 → 通知 → steven-app 打開」；不支援推播：開關停用並說明需要 iOS 16.4 以上、從主畫面打開；開關沒存到：說明句換成「沒存到，再試一次」並切回原狀 | 開關立即切換（原則 3）；按「登出」回登入頁 | unconfirmed |
| 首次開啟引導 | 開始用 | 完成後到找房小報；每個狀態都有「先不用，直接看」或「去看小報」 | — | 無需 | 推播被拒：「沒關係，之後可以在設定裡打開」＋「去看小報」；不支援推播：說明需要 iOS 16.4 以上＋「去看小報」；訂閱沒成功：說明句換成「沒開成，再按一次試試」 | 開啟通知成功後到找房小報 | unconfirmed |
| 登入 | 登入 | — | — | 無需（等系統的 passkey 視窗時按鈕停用） | 取消或沒過：「沒解開，再試一次」；瀏覽器不支援：「這個瀏覽器不支援 passkey」 | 到找房小報（或原本要去的頁） | unconfirmed |
| 設定 passkey | 設定 passkey | 「回登入」 | — | 無需（同上） | 密碼錯：「密碼不對」；沒開放：「現在不開放設定」；取消或沒建成：「沒建成，再試一次」；瀏覽器不支援：同登入 | 建好後直接登入，到找房小報 | unconfirmed |
| 記帳：這個月 | 記帳 | 底部導覽 | 「還沒有帳戶，先加第一個」＋「加一個」 | 骨架（與列同形） | 「這筆沒存到」＋重試；輸入的數字留在框裡 | 按「結好了」→ 頂端狀態換成「結好了」，底部出現復原小條 | unconfirmed |
| 記帳：走勢 | 走勢 | 點「這個月」切回 | 「結過一個月之後，這裡會有走勢」 | 骨架 | 「讀不到資料」＋重試 | 點月份進該月快照 | unconfirmed |
| 記帳：某個月的快照 | 月份（例「2026/10」） | 左上返回走勢 | — | 骨架 | 同「這個月」 | 改金額，返回走勢 | unconfirmed |
| 記帳：固定支出 | 固定支出 | 點「這個月」切回 | 「還沒有固定支出，加第一筆」＋「加一個」 | 骨架 | 同「這個月」 | 改金額或「不付了」，附復原 | unconfirmed |
