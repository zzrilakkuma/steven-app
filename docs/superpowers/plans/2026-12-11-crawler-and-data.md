# 找房爬蟲與資料 Implementation Plan（計畫 1／2）

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 每小時在 GitHub Actions 上抓 591、照 Steven 的條件篩選、認出重複刊登與降價、寫進 Neon，並算出要推播的內容（推播的實際送出與畫面在計畫 2）。

**Architecture:** 一個 Next.js（TypeScript）repo；本計畫只做 `lib/`（純函式：591 解析、篩選、指紋、推播排程）、`db/`（Drizzle schema）、`scripts/crawl.ts`（爬蟲入口）與 `.github/workflows/crawl.yml`。爬蟲以注入的 `fetch` 與時鐘執行，所以全部能用 fixture 測。

**Tech Stack:** Node 22、TypeScript、Next.js 15（App Router，本計畫只建骨架）、Drizzle ORM + `postgres`（postgres.js，本機 Postgres 與 Neon 共用）、Vitest、tsx、GitHub Actions。

**Spec:** `docs/superpowers/specs/2026-12-11-steven-app-rental-design.md`（篩選規則的權威定義在 `product-design/PRODUCT_BRIEF.md` › Search Criteria）

## Global Constraints

- 時區一律 `Asia/Taipei`；夜間 23:00–07:59 不即時推播，08:00 整合；一個「找房日」從 08:00 開始。
- 591 請求間隔 2–4 秒隨機；一般瀏覽器 User-Agent；遇 403、429 或驗證頁本輪立即停止，不重試；每組最多翻 10 頁。
- 寧可漏推，不可錯推；寧可少合併（當兩間），不可錯合併。
- 物件從不刪除：「不要」只改 mark，下架只寫 `delisted_at`。
- 密碼、`DATABASE_URL`、VAPID 金鑰只放 GitHub Secrets／Vercel 環境變數／本機 `.env.local`（git ignore），絕不進 repo（repo 為公開）。
- 每個不符合條件的物件存一個中文 `reject_reason`。
- 推給 Steven 的文字平鋪直敘、不用驚嘆號（設計原則 4）。

## Review Focus

1. **591 改版、payload 解析不到資料：** 不能當成「0 間新的」安靜過去；`crawl_runs.status = 'error'` 並寫錯誤訊息（Task 3、Task 9 測試）。
2. **一輪跑到一半失敗（網路斷、被擋）後重跑：** 已推過的不再推，沒推到的下一輪補推（Task 9 測試 `does not re-notify after partial failure`）。
3. **夜間邊界：** 07:59 與 08:00、22:59 與 23:00 的台灣時間判斷，Actions 跑在 UTC（Task 7 測試）。
4. **租金字串異常：** `"18,000"`、`"18000"`、空字串、`"面議"`；解析不了就拒絕並寫原因，不當成 0 元（Task 3、Task 5 測試）。
5. **同一筆在兩組搜尋或同一頁重複出現：** 只算一次、只推一次（Task 3、Task 9 測試）。

---

## File Structure

```
.github/workflows/spike-591.yml   Task 0（之後刪）
.github/workflows/crawl.yml       Task 10
.env.example                      Task 1
package.json, tsconfig.json, vitest.config.ts, drizzle.config.ts   Task 1
lib/591/nuxtPayload.ts            解 window.__NUXT__ → 物件
lib/591/listPage.ts               列表頁 → { total, items: ListItem[] }
lib/591/detailPage.ts             詳細頁 → ListingDetail
lib/591/search.ts                 搜尋網址、翻頁、禮貌抓取
lib/591/types.ts                  ListItem、ListingDetail
lib/criteria.ts                   列表／詳細階段判斷、距離、顯示用計算
lib/fingerprint.ts                同一間房的指紋與比對
lib/notify/plan.ts                推播排程（夜間、合併、08:00 整合）
lib/time.ts                       台灣時間工具
lib/crawl/runCrawl.ts             一輪爬蟲流程（注入 fetch、db、now）
db/schema.ts                      Drizzle schema
db/client.ts                      建立連線
drizzle/                          migrations（drizzle-kit 產生）
scripts/crawl.ts                  CLI 入口
scripts/fetch-fixture.ts          從本機抓 fixture
tests/fixtures/591/*.html         真實頁面（不含個資）
tests/**/*.test.ts
```

---

### Task 0: 小測試——GitHub Actions 抓得到 591 嗎

**Files:**
- Create: `.github/workflows/spike-591.yml`, `.gitignore`

- [ ] **Step 1:** 建 `.gitignore`（`node_modules/`、`.env*` 但保留 `.env.example`、`.next/`、`coverage/`）。
- [ ] **Step 2:** 寫 `spike-591.yml`：`on: workflow_dispatch`；一個 job 在 `ubuntu-latest` 執行 `curl -sS -A "<Chrome UA>" -w "\nHTTP %{http_code}\n" "https://rent.591.com.tw/list?region=1&section=4,7,11&kind=1&layout=1,2,3,4&price=0_18000&acreage=10_&other=rental-subsidy&sort=posttime_desc"`，輸出 HTTP 狀態、`grep -c "window.__NUXT__"`、以及 `grep -o 'total:"\?[0-9]*' | head -1`。
- [ ] **Step 3:** commit：`chore: add 591 reachability spike workflow`。
- [ ] **Step 4（停下來問 Steven）：** 「要在你的 GitHub 建一個**公開** repo `steven-app` 並推上去嗎？」得到明確的好才繼續。用 `gh repo create steven-app --public --source . --push`。
- [ ] **Step 5:** `gh workflow run spike-591.yml`，`gh run watch`，讀 log。
  - 通過：HTTP 200、`__NUXT__` 次數 ≥ 1、total 有數字 → 繼續 Task 1。順便記下 `layout=1,2,3,4` 與 `other=rental-subsidy` 同時用時 total 是否合理（與只用 `layout=1` 比較，再跑一次）。
  - 不通過（403、驗證頁、無 `__NUXT__`）→ **停止整份計畫**，回報 Steven，討論改主機。
- [ ] **Step 6:** 把結果寫進 spec 第 13 節（layout 多值是否有效），刪除 `spike-591.yml`，commit `docs: record 591 reachability from GitHub Actions`。

### Task 1: 專案骨架

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `drizzle.config.ts`, `.env.example`, `app/page.tsx`（Next.js 預設頁暫留）, `tests/smoke.test.ts`

- [ ] **Step 1:** `npx create-next-app@15 . --ts --app --eslint --no-tailwind --no-src-dir --import-alias "@/*" --use-npm`（目錄已有檔案時保留既有檔案）；加 devDeps `vitest tsx drizzle-kit`，deps `drizzle-orm postgres web-push`。
- [ ] **Step 2:** `package.json` scripts：`"test": "vitest run"`, `"crawl": "tsx scripts/crawl.ts"`, `"db:generate": "drizzle-kit generate"`, `"db:migrate": "drizzle-kit migrate"`。
- [ ] **Step 3:** `.env.example` 列出 `DATABASE_URL=`、`DATABASE_URL_TEST=`、`VAPID_PUBLIC_KEY=`、`VAPID_PRIVATE_KEY=`、`VAPID_SUBJECT=mailto:`（值留空）。
- [ ] **Step 4:** `tests/smoke.test.ts`：`expect(1 + 1).toBe(2)`；`npm test` → PASS。
- [ ] **Step 5:** commit `chore: scaffold Next.js app with vitest and drizzle`。

### Task 2: 抓 fixture

**Files:**
- Create: `scripts/fetch-fixture.ts`, `tests/fixtures/591/`（HTML 檔）

- [ ] **Step 1:** `scripts/fetch-fixture.ts <url> <name>`：用瀏覽器 UA 抓網頁存到 `tests/fixtures/591/<name>.html`，每次執行只抓一頁。
- [ ] **Step 2:** 從本機抓以下 fixture（每個請求間隔 ≥ 3 秒，總數 ≤ 10）：
  - `list-taipei-p1.html`、`list-taipei-p2.html`（台北組第 1、2 頁）、`list-xizhi-p1.html`（汐止組）
  - 從列表挑出並抓詳細頁：`detail-normal.html`（一般樓層）、`detail-rooftop.html`（`floor_name` 以「頂樓加蓋」開頭；找不到就從不加條件的汐止列表找一筆）、`detail-xizhi.html`（汐止任一筆）、`detail-gender.html`（標題或內容有「限女」；找不到就略過並在 commit 訊息註明）
  - `blocked.html`：手寫一個沒有 `__NUXT__`、內容為「驗證」的最小頁面
- [ ] **Step 3:** 檢查 fixture 內沒有屋主電話全碼以外的個資需要處理：把電話號碼以 `sed` 改成 `09xx-xxx-xxx`。
- [ ] **Step 4:** commit `test: add 591 page fixtures`。

### Task 3: 列表頁解析

**Files:**
- Create: `lib/591/types.ts`, `lib/591/nuxtPayload.ts`, `lib/591/listPage.ts`
- Test: `tests/591/listPage.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type ListItem = {
    sourceId: string; title: string; url: string;
    price: number | null;            // null = 解析不了
    priceText: string;               // 591 原文
    priceContainText: string | null; extraFee: number | null; extraFeeText: string | null;
    floorText: string; areaPing: number | null; layoutText: string;
    address: string; regionId: number; sectionId: number;
    posterRole: 'owner' | 'agent' | 'other'; posterText: string;
    tags: string[]; photoUrls: string[];
    surrounding: { kind: 'metro' | 'bus' | null; name: string | null; meters: number | null };
  };
  export class ParseError extends Error {}
  export function parseNuxtPayload(html: string): unknown;           // 找不到 __NUXT__ → ParseError
  export function parseListPage(html: string): { total: number; items: ListItem[] };
  export function parsePrice(text: string): number | null;
  ```

- [ ] **Step 1: 寫失敗的測試**
  - `parses taipei page 1`：`items.length` 在 1–30、`total` > 0、每個 `sourceId` 唯一（payload 重複出現的已去重）、所有 `sectionId` ∈ {4,7,11}。
  - `parses xizhi page`：所有 `sectionId === 27`。
  - `extracts surrounding metro`：至少一筆 `surrounding.kind === 'metro'`，`name` 不以「距」開頭、`meters` 為數字。
  - `throws ParseError on blocked page`：`parseListPage(blocked)` 丟 `ParseError`。
  - `parsePrice`：`"18,000"→18000`、`"18000"→18000`、`""→null`、`"面議"→null`。
- [ ] **Step 2:** `npx vitest run tests/591/listPage.test.ts` → FAIL（模組不存在）。
- [ ] **Step 3:** 實作。`parseNuxtPayload` 的作法：取出 `window.__NUXT__=(function(<params>){return <body>}(<args>))`，把 `<args>` 以 `JSON.parse('[' + args + ']')` 解成陣列（非 JSON 的 `void 0` 先換成 `null`），再用 `new Function(...params, 'return ' + body)(...values)` 取得物件。列表資料在 state 裡 key 含 `rent-list` 的物件的 `dataList`。參考 `/Users/zzrilakkuma/Developer/seal-commander-app/app/services/scout/nuxt_payload.rb` 與 `page_parser.rb`。`posterRole`：`role_name` 以「屋主」開頭 → owner，含「仲介」→ agent，其他 → other。
- [ ] **Step 4:** 測試 → PASS。
- [ ] **Step 5:** commit `feat: parse 591 list pages`。

### Task 4: 詳細頁解析

**Files:**
- Create: `lib/591/detailPage.ts`
- Test: `tests/591/detailPage.test.ts`

**Interfaces:**
- Consumes: `parseNuxtPayload`、`ParseError`（Task 3）
- Produces:
  ```ts
  export type ListingDetail = {
    lat: number | null; lng: number | null;
    elevator: 'yes' | 'no' | 'unknown';
    genderRestriction: 'none' | 'female' | 'male' | 'unknown';
    photoUrls: string[];
    nearestMetro: { name: string; meters: number } | null;
    gone: boolean;                    // 頁面顯示已下架／不存在
  };
  export function parseDetailPage(html: string): ListingDetail;
  ```

- [ ] **Step 1: 寫失敗的測試**：`detail-normal` 有座標（台北範圍 lat 24.9–25.2、lng 121.4–121.7）、`elevator` 不是 `'unknown'`、`photoUrls.length > 0`；`detail-rooftop` 的 `elevator` 與 fixture 頁面上的「電梯」欄位一致；`detail-gender`（若有）為 `'female'`；`gone` 對一個 404 內容的 fixture（手寫）為 true。
- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。電梯與座標參考洋人窟 `page_parser.rb:62-98`；性別限制先在 `detail-gender.html` 裡找出欄位位置（例如「性別要求」「限女」），找不到欄位一律 `'unknown'`。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** 把找到的性別欄位位置寫進 spec 第 13 節；commit `feat: parse 591 detail pages`。

### Task 5: 篩選規則

**Files:**
- Create: `lib/criteria.ts`
- Test: `tests/criteria.test.ts`

**Interfaces:**
- Consumes: `ListItem`、`ListingDetail`
- Produces:
  ```ts
  export type Verdict = { ok: true } | { ok: false; reason: string };
  export const PRICE_MAX = 18_000; export const AREA_MIN = 10;
  export const XIKE_STATION = { lat: 25.0624, lng: 121.6469 };  // 實作時以地圖確認
  export const XIZHI_RADIUS_M = 1_200; export const TAIPEI_SECTIONS = [4, 7, 11]; export const XIZHI_SECTION = 27;
  export function listStage(item: ListItem): Verdict;
  export function detailStage(item: ListItem, d: ListingDetail): Verdict;
  export function distanceMeters(a: {lat:number;lng:number}, b: {lat:number;lng:number}): number; // haversine
  export function walkMinutes(meters: number): number;          // Math.ceil(meters / 80)
  export function overBudget(item: ListItem): boolean;          // price + extraFee > PRICE_MAX
  export function isRooftop(floorText: string): boolean;        // /^頂(樓|層)加蓋/
  ```

- [ ] **Step 1: 寫失敗的測試**（用手做的 `ListItem` builder，不用 fixture）——每個拒絕都斷言 `reason` 的中文：
  - 格局：`'1房1廳'` ok；`'1房0廳'` 拒「格局不是一房一廳」；`'1房2廳'` 拒同上；`'2房1廳'`、`'3房2廳'` ok。
  - 租金：18000 ok；18001 拒「租金超過 18,000」；`null` 拒「看不出租金」。
  - 坪數：10 ok；9.9 拒「不到 10 坪」；`null` 拒「看不出坪數」。
  - 租補：tags 無「租金補貼」拒「沒有租金補貼標記」。
  - 地區：sectionId 5 拒「不在指定地區」。
  - 詳細—汐止：距汐科站 1,150m ok；1,250m 拒「離汐科站超過 1.2 公里」；無座標拒「汐止物件沒有座標」。
  - 詳細—頂加：`'頂樓加蓋/5F'` + elevator `'yes'` ok；`'no'` 拒「頂加沒有電梯」；`'unknown'` 拒「頂加電梯不明」。
  - 詳細—性別：`'female'` 拒「限女」；`'male'` 拒「限男」；`'unknown'` ok。
  - `walkMinutes(688) === 9`；`overBudget({price:17200, extraFee:1200})` true；`isRooftop('頂層加蓋/6F')` true。
- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作上述函式。
- [ ] **Step 4:** 執行 → PASS；再對 Task 2 的真實列表 fixture 跑 `listStage`，印出各拒絕原因的數量，確認沒有全部被拒（人工看一眼）。
- [ ] **Step 5:** commit `feat: add rental criteria`。

### Task 6: 同一間房的指紋

**Files:**
- Create: `lib/fingerprint.ts`
- Test: `tests/fingerprint.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export function fingerprint(i: Pick<ListItem,'sectionId'|'address'|'floorText'|'areaPing'|'layoutText'>): string;
  export function samePlace(a: {fp: string; lat: number|null; lng: number|null},
                            b: {fp: string; lat: number|null; lng: number|null}): boolean;
  ```
  指紋＝`sectionId|正規化地址|樓層文字|坪數四捨五入到 0.5|格局`；正規化地址：去空白、全形轉半形、只保留到「巷」或「路／街／段」為止（去掉弄、號以後）。`samePlace`：指紋相同，且兩邊都有座標時相距 ≤ 30m（任一邊沒座標時只看指紋）。

- [ ] **Step 1: 寫失敗的測試**：`"信義區-吳興街284巷"` 與 `"信義區－吳興街２８４巷"` 同指紋；坪數 12.3 與 12.4 同（皆 12.5），12.3 與 13.0 不同；樓層 `3F/7F` 與 `4F/7F` 不同；同指紋但相距 100m → `samePlace` false；同指紋一邊無座標 → true。
- [ ] **Step 2:** 執行 → FAIL。　**Step 3:** 實作。　**Step 4:** 執行 → PASS。
- [ ] **Step 5:** commit `feat: add listing fingerprint for reposts`。

### Task 7: 台灣時間與推播排程

**Files:**
- Create: `lib/time.ts`, `lib/notify/plan.ts`
- Test: `tests/notify/plan.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // lib/time.ts
  export function taipeiHour(now: Date): number;
  export function huntDayStart(now: Date): Date;   // 最近一個台灣 08:00（now 在 08:00 前 → 前一天 08:00）
  export function isQuiet(now: Date, quietStart = 23, quietEnd = 8): boolean;
  // lib/notify/plan.ts
  export type NotifyEvent =
    | { kind: 'new'; listingId: number; summary: string }
    | { kind: 'rematch'; listingId: number; summary: string }    // 降價後符合
    | { kind: 'delisted'; listingId: number; summary: string };  // 收藏下架
  export type PushMessage = { title: string; body: string; url: string; listingIds: number[] };
  export function planPushes(now: Date, fresh: NotifyEvent[], held: NotifyEvent[],
                             quiet: { start: number; end: number }): { send: PushMessage[]; hold: NotifyEvent[] };
  export function listingSummary(i: { sectionName: string; price: number; areaPing: number; floorText: string }): string;
  ```
  `held` 是之前夜間扣住、尚未送出的事件（Task 9 從資料庫取：`matched` 且 `notified_at IS NULL`）。

- [ ] **Step 1: 寫失敗的測試**（`now` 用 UTC 建構）：
  - `isQuiet`：台灣 22:59 false、23:00 true、07:59 true、08:00 false。
  - `huntDayStart`：台灣 07:30 → 前一天台灣 08:00；台灣 09:00 → 當天 08:00。
  - 白天 2 個 new → 2 則，title「新物件」、body 為各自 `listingSummary`、url `/hunt?focus=<id>`。
  - 白天 4 個 new → 1 則，title「這小時有 4 間新的」、url `/hunt`、`listingIds` 4 個。
  - 夜間 3 個 new → `send` 空、`hold` 3 個。
  - 08:00、`held` 5 個、`fresh` 1 個 → 第一則 title「昨晚有 5 間新的」，第二則為 fresh 那一則。
  - rematch 的 title「降價後符合」；delisted 的 title「收藏的物件下架了」。
  - `listingSummary({sectionName:'松山區',price:17200,areaPing:10.2,floorText:'3F/7F'})` === `'松山區 17,200 元/月・10.2坪，3F/7F'`。
  - 所有 title 與 body 不含「！」或「!」。
- [ ] **Step 2:** 執行 → FAIL。　**Step 3:** 實作（`Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',hour:'numeric',hourCycle:'h23'})` 取小時）。　**Step 4:** 執行 → PASS。
- [ ] **Step 5:** commit `feat: plan push notifications with quiet hours`。

### Task 8: 資料庫 schema

**Files:**
- Create: `db/schema.ts`, `db/client.ts`, `drizzle/`（產生）, `tests/db/setup.ts`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Produces（Drizzle table 物件名稱與主要欄位；snake_case 欄位）：
  - `places`：`id serial pk`, `fingerprint text`, `lat`, `lng`, `created_at`
  - `listings`：`id serial pk`, `source_id text unique`, `place_id → places`, ListItem 各欄位（`price int null`, `price_text`, `extra_fee`, `extra_fee_text`, `price_contain_text`, `floor_text`, `area_ping numeric`, `layout_text`, `address`, `region_id`, `section_id`, `poster_role`, `poster_text`, `tags text[]`, `photo_urls text[]`, `metro_name`, `metro_meters`, `lat`, `lng`, `elevator`, `gender_restriction`），`matched bool`, `reject_reason text null`, `out_of_criteria bool default false`, `is_repost bool default false`, `first_seen_at`, `last_seen_at`, `matched_at timestamptz null`, `notified_at null`, `rematch_notified_at null`, `delisted_at null`, `delisted_notified_at null`
  - `price_history`：`listing_id`, `price`, `observed_at`
  - `listing_marks`：`place_id pk → places`, `status text check in ('none','favorite','dismissed') default 'none'`, `stars int null check 1–5`, `note text null`, `updated_at`
  - `push_subscriptions`：`id`, `endpoint text unique`, `p256dh`, `auth`, `device_name`, `created_at`, `last_success_at`, `failed_count int default 0`
  - `crawl_runs`：`id`, `started_at`, `finished_at`, `status text check in ('ok','blocked','error','paused')`, `seen`, `new_count`, `matched_count`, `pushed_count`, `error text null`
  - `settings`：`id int pk check = 1`, `search_paused bool default false`, `quiet_start int default 23`, `quiet_end int default 8`
  - `db/client.ts`：`export function createDb(url: string)` 回傳 drizzle 實例（postgres.js driver）。
  - `tests/db/setup.ts`：`export async function freshTestDb()`：連 `DATABASE_URL_TEST`、跑 migrations、清空所有表、插入 `settings` 一列。

- [ ] **Step 1:** 本機建測試資料庫 `createdb steven_app_test`；`.env.local` 設 `DATABASE_URL_TEST=postgres://localhost/steven_app_test`。
- [ ] **Step 2: 寫失敗的測試**：`freshTestDb()` 後可插入一筆 place＋listing＋mark 再讀回；`listing_marks.stars = 6` 違反 check；`settings` 只能有 id=1。
- [ ] **Step 3:** 執行 → FAIL。　**Step 4:** 寫 schema，`npm run db:generate` 產生 migration。　**Step 5:** 執行 → PASS。
- [ ] **Step 6:** commit `feat: add database schema`。

### Task 9: 一輪爬蟲流程

**Files:**
- Create: `lib/591/search.ts`, `lib/crawl/runCrawl.ts`
- Test: `tests/591/search.test.ts`, `tests/crawl/runCrawl.test.ts`

**Interfaces:**
- Consumes: Task 3–8 的全部輸出。
- Produces:
  ```ts
  // lib/591/search.ts
  export const SEARCH_GROUPS: { name: '台北' | '汐止'; region: number; sections: number[] }[];
  export function listUrl(group: (typeof SEARCH_GROUPS)[number], page: number): string;
  export type Fetcher = (url: string) => Promise<{ status: number; body: string }>;
  export class BlockedError extends Error {}
  export function politeFetcher(inner: Fetcher, sleep: (ms: number) => Promise<void>,
                                rand: () => number): (url: string) => Promise<string>;  // 403/429/驗證頁 → BlockedError
  // lib/crawl/runCrawl.ts
  export type CrawlDeps = { db: Db; fetchHtml: (url: string) => Promise<string>; now: () => Date; maxPages?: number };
  export type CrawlResult = { status: 'ok' | 'blocked' | 'error' | 'paused'; pushes: PushMessage[]; runId: number };
  export async function runCrawl(deps: CrawlDeps): Promise<CrawlResult>;
  export async function markNotified(db: Db, listingIds: number[], kind: NotifyEvent['kind'], at: Date): Promise<void>;
  ```
  `runCrawl` 不送推播，只回傳 `pushes`；呼叫端（Task 10）每送成功一則就呼叫 `markNotified`，所以中途失敗不會重推，下一輪會把 `notified_at IS NULL` 的當 `held` 補送。

  流程：
  1. 讀 `settings.search_paused`；為真 → 寫 `crawl_runs(status='paused')` 回傳。
  2. 對每組逐頁抓（直到 `ceil(total/30)` 或 `maxPages`=10），合併並以 `sourceId` 去重。
  3. 每筆：已知 → 更新欄位與 `last_seen_at`，價格變了寫 `price_history`，重跑 `listStage`；新 → 插入。
  4. 需要詳細頁的：新且列表階段通過的，以及「原本 `matched=false`、這次列表階段通過」的（rematch 候選）。抓詳細頁（抓失敗但非被擋：本輪先存成 `matched=false`、`reject_reason='詳細頁抓不到，下輪重試'`，下一輪視為 rematch 候選再試）→ `detailStage` → 寫入座標、電梯、性別、照片 → 算指紋、找 `samePlace` 的既有 place：找到 → 掛上該 place、`is_repost=true`、不產生事件；找不到 → 新 place。
  5. 事件：新且符合且非重刊 → `new`；rematch 候選符合且 `rematch_notified_at IS NULL` → `rematch`；原本 `matched=true` 這次列表階段不過 → `out_of_criteria=true`（不產生事件）。
  6. 收藏下架：對 `listing_marks.status='favorite'` 的 place 最新一筆刊登、`delisted_at IS NULL` 的抓詳細頁；`gone` → 寫 `delisted_at`，產生 `delisted` 事件。
  7. `held` = `matched AND notified_at IS NULL AND NOT is_repost` 中不屬於本輪 fresh 的。呼叫 `planPushes`。
  8. 寫 `crawl_runs`（seen、new_count、matched_count、pushed_count = send 則數）。`BlockedError` → `status='blocked'`；`ParseError` 或其他 → `status='error'` 與訊息；兩者都已寫入的資料保留。

- [ ] **Step 1: 寫失敗的測試**（`freshTestDb()`；`fetchHtml` 以 URL 對應 fixture 的假 fetcher；`now` 固定台灣 10:00）：
  - `search`：`listUrl(台北,2)` 含 `region=1`、`section=4,7,11`、`layout=1,2,3,4`、`price=0_18000`、`acreage=10_`、`other=rental-subsidy`、`page=2`；`politeFetcher` 每次呼叫前 sleep 2000–4000ms；403 → `BlockedError`；body 不含 `__NUXT__` 且含「驗證」→ `BlockedError`。
  - `first run inserts and plans pushes`：listings 數 = fixture 去重後筆數；每筆非 matched 都有 `reject_reason`；`pushes` 數與 matched 數一致（≤3 時逐則，>3 時 1 則）。
  - `second identical run pushes nothing`：同 fixture 跑兩次，第二次（先對第一次的全部 `markNotified`）`pushes` 為空。
  - `does not re-notify after partial failure`：第一次只 `markNotified` 一半；第二次 `pushes` 只含另一半。
  - `price drop rematch`：fixture 的某筆先以 19,000 存成不符合，再跑 → 產生一則 title「降價後符合」，`price_history` 有兩列；再跑一次不再推。
  - `repost is not pushed`：先插入一筆同指紋的 place；新物件掛到該 place、`is_repost=true`、不推。
  - `favorite delisted`：收藏的物件其詳細頁換成 gone fixture → 寫 `delisted_at`、一則「收藏的物件下架了」。
  - `paused`：`search_paused=true` → `status='paused'`，`fetchHtml` 沒被呼叫。
  - `blocked page stops run`：第 2 頁回 blocked → `status='blocked'`、第 1 頁資料已寫入、沒有抓第 3 頁。
  - `parse error recorded`：列表回一個無 `__NUXT__`、也非驗證頁的 HTML → `status='error'`，`error` 有訊息。
  - `night holds then 08:00 digest`：台灣 02:00 跑 → `pushes` 空；台灣 08:00 再跑（fixture 無新物件）→ 一則「昨晚有 N 間新的」。
- [ ] **Step 2:** 執行 → FAIL。　**Step 3:** 實作 `search.ts`，跑 search 測試 → PASS。　**Step 4:** 實作 `runCrawl.ts`。　**Step 5:** 全部測試 → PASS。
- [ ] **Step 6:** commit `feat: run a full crawl into the database`。

### Task 10: CLI 與排程

**Files:**
- Create: `scripts/crawl.ts`, `lib/notify/send.ts`, `.github/workflows/crawl.yml`
- Test: `tests/notify/send.test.ts`

**Interfaces:**
- Consumes: `runCrawl`、`markNotified`、`PushMessage`
- Produces:
  ```ts
  // lib/notify/send.ts
  export type SendFn = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) => Promise<{ statusCode: number }>;
  export async function sendPushes(db: Db, pushes: PushMessage[], send: SendFn, now: Date): Promise<{ sent: number; failed: number }>;
  ```
  每則送給所有 subscription；任一台成功即對該則的 `listingIds` 呼叫 `markNotified`；404/410 → 刪該 subscription；其他錯誤 → `failed_count + 1`；成功 → `last_success_at = now`。沒有任何 subscription 時不 `markNotified`（等計畫 2 訂閱後補送）。

- [ ] **Step 1: 寫失敗的測試**：兩個 subscription、一個回 410 → 該筆被刪、另一筆 `last_success_at` 更新、listing 的 `notified_at` 被寫；全部回 500 → `notified_at` 仍 null、`failed_count` +1；零個 subscription → 不寫 `notified_at`。
- [ ] **Step 2:** 執行 → FAIL。　**Step 3:** 實作 `send.ts`（真實環境用 `web-push` 的 `sendNotification`，VAPID 從環境變數讀）。　**Step 4:** 執行 → PASS。
- [ ] **Step 5:** `scripts/crawl.ts`：讀 `DATABASE_URL` 與 VAPID 環境變數 → `runCrawl({ db, fetchHtml: politeFetcher(realFetch, sleep, Math.random), now: () => new Date() })` → `sendPushes` → 印出一行摘要（狀態、看到、新、符合、推播）；`status` 為 `error` 時 exit code 1（Actions 會標紅），`blocked` 時 exit 0 但印警告。
- [ ] **Step 6:** `crawl.yml`：`on: schedule: cron "7 * * * *"`（避開整點尖峰）＋ `workflow_dispatch`；`concurrency: crawl`（不重疊）；Node 22、`npm ci`（cache npm）、`npm run db:migrate`、`npm run crawl`；env 從 secrets 讀 `DATABASE_URL`、`VAPID_PUBLIC_KEY`、`VAPID_PRIVATE_KEY`、`VAPID_SUBJECT`。
- [ ] **Step 7:** commit `feat: schedule hourly crawl on GitHub Actions`。
- [ ] **Step 8（停下來請 Steven 做）：** 請 Steven 自己建 Neon 免費專案（帳號與密碼由他處理），把連線字串用 `gh secret set DATABASE_URL` 設好；VAPID 金鑰由 `npx web-push generate-vapid-keys` 產生後同樣用 `gh secret set` 設定（私鑰不印在對話裡，直接 pipe 進 `gh secret set`）。
- [ ] **Step 9:** `gh workflow run crawl.yml` → `gh run watch`；確認 log 摘要 `status=ok`、符合數量合理（與 591 網站手動同條件搜尋的數量比一下）；用 `psql "$DATABASE_URL"` 查 `select status, seen, new_count, matched_count from crawl_runs order by id desc limit 1`。
- [ ] **Step 10:** 更新 `product-design/` 不需要（無畫面變更）；在 spec 第 13 節記下實際一輪耗時與 Actions 分鐘數。commit `docs: record first production crawl`。

---

計畫 2（網頁 app、PWA、推播訂閱、7 個畫面）在本計畫 Task 10 跑通後撰寫。
