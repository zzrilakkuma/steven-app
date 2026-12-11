# 找房網頁 app Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Steven 在 iPhone 上把 steven-app 加入主畫面、登入、開推播，收到新物件通知後在「找房小報」上收藏或不要、打星寫備註、並排比較；同時修掉爬蟲留下的兩個風險。

**Architecture:** Next.js App Router（server components 直接用 Drizzle 讀 Neon，寫入走 Server Actions），單人密碼登入用簽章 cookie＋middleware。畫面只用 CSS 變數 token（從 `product-design/direction-comparison.html` 方向 C 移植），不引入 UI 或動畫套件。PWA 用 Next 的 `app/manifest.ts`、`public/sw.js` 收推播；推播仍由 GitHub Actions 上的爬蟲送。

**Tech Stack:** Next.js 15.5、React 19、Drizzle + postgres.js、Vitest、web-push；新增 devDependency：`subset-font`（粉圓切子集）、`playwright`（390 寬截圖驗收）。

**Spec:** `docs/superpowers/specs/2026-12-11-steven-app-rental-design.md`（第 8–11 節）；畫面與動效以 `product-design/DESIGN_DIRECTION.md`、`product-design/EXPERIENCE_MAP.md`、`CLAUDE.md` 為準。

## Global Constraints

- 寧可漏推，不可錯推；同一間不推兩次；物件從不刪除，「不要」只改 `listing_marks.status`，下架只寫 `delisted_at`。
- 畫面只用 `--md-sys-*` / `--md-comp-*` token，含時間與 easing；不寫裸色碼、裸 px 間距、裸 ms。
- 不引入 UI 元件庫、動畫套件、字型服務；新增套件只限本計畫列出的 `subset-font`、`playwright`。
- 只有淺色主題；`body` 白底＋疏落蜂蜜黃圓點（`dot` #FFD392），圓點不鋪到組與列底下（原則 2）。
- 字：brand stack `"jf-openhuninn", "PingFang TC", "Microsoft JhengHei", sans-serif` 只用在開頭句、空狀態句、頁標題；plain stack `system-ui, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif`；字重只有 400、600；租金、坪數、距離 `font-variant-numeric: tabular-nums`。
- 寫法照 591：`17,200 元/月`、`10.2坪`、`3F/7F`、`頂樓加蓋/5F`（原則 5）。
- 語氣平鋪直敘、不用驚嘆號、不催促；不做未讀紅點、徽章、回訪提醒（原則 4）。
- 觸控目標至少 48×48；版面邊距 16px；寬螢幕內容 480px 置中。
- 動效：按下回饋 `short3`；展開 `medium2` + `standard-decelerate`；收合 `short4` + `standard-accelerate`；`prefers-reduced-motion: reduce` 時直接切換；開頭句、組數量、租金、導覽不做動畫。
- 復原小條顯示 5 秒（原則 3）。
- 找房日從台灣時間 08:00 開始（`lib/time.ts` › `huntDayStart`）。
- 推播點開的網址是 `/hunt?focus=<listingId>`（已寫在 `lib/notify/plan.ts`），不可改。
- 祕密（密碼雜湊、session secret、VAPID 私鑰、DATABASE_URL）只放 `.env.local`、GitHub Secrets、Vercel 環境變數；repo 是公開的，絕不 commit、不印出。
- 每個畫面做完都要用 390 寬實際截圖並看過（`CLAUDE.md`），回報時寫明動效是「看到播放」還是「只讀原始碼」。

## Review Focus

1. 推播點開時 `focus` 指到的物件不在當前分頁（例如已收藏或已是前幾天的）→ 應自動切到該物件所在的分頁並捲到它，不能停在空白頁。（Task 6 測 `locateListing`）
2. 一間 place 有多筆刊登（重新刊登）→ 小報、收藏、比較都只出現一列，用最新那筆的資料，星等與備註跟著 place。（Task 5 測試）
3. 收藏的物件下架後 → 仍在「收藏」裡，列上標「已下架」，詳細頁顯示「這間在 591 上找不到了」，星等備註都在。（Task 5、Task 7）
4. 打星或寫備註時網路失敗 → 畫面不能假裝存好了；輸入的備註要留在框裡並顯示「沒存到，再試一次」。（Task 6）
5. 被 middleware 擋下的未登入請求打到 Server Action 或 `/sw.js`、`/manifest.webmanifest` → action 一律拒絕；manifest 與 service worker 不用登入就拿得到，否則 iOS 加入主畫面與推播會失效。（Task 4）

---

## File Structure

```
lib/crawl/runCrawl.ts           (改) 詳細頁失敗上限、下架兩次確認
db/schema.ts                    (改) listings.detail_fail_count、listings.gone_strikes
app/tokens.css                  token（ref / sys / comp）
app/globals.css                 reset、body 圓點底、字型 @font-face
app/layout.tsx                  html lang=zh-Hant、metadata、viewport、apple web app
lib/ui/brandText.ts             所有用粉圓的固定句子（唯一來源）
scripts/subset-font.ts          從 product-design/fonts 的 ttf 切子集 → public/fonts/
public/fonts/huninn-subset.woff2, huninn-subset.chars.txt, OFL.txt
lib/auth/session.ts             cookie 簽章與驗證（Web Crypto，middleware 與 server 共用）
lib/auth/password.ts            scrypt 雜湊與比對（node）
middleware.ts                   未登入導去 /login
app/login/                      登入頁＋action
scripts/hash-password.ts        Steven 自己在終端機輸入密碼產生雜湊
lib/server/db.ts                Next 端的 Db 單例
lib/hunt/view.ts                列的顯示資料（純函式）
lib/hunt/board.ts               小報、收藏、詳細、比較的查詢
lib/hunt/marks.ts               收藏／不要／星等／備註／復原 的寫入
app/hunt/page.tsx + components  找房小報（今天／之前／收藏）
app/hunt/actions.ts             Server Actions
app/hunt/l/[id]/page.tsx        詳細頁
app/hunt/compare/page.tsx       比較頁
app/settings/                   設定
app/welcome/                    首次引導
app/manifest.ts, app/apple-icon.tsx, app/icons/[size]/route.tsx
public/sw.js                    push / notificationclick
lib/push/subscriptions.ts       存、刪 subscription
scripts/seed-dev.ts             本機假資料（寫進測試資料庫）
scripts/screenshots.ts          playwright 390 寬截圖
scripts/test-push.ts            對所有訂閱送一則「測試通知」
```

`/` 導到 `/hunt`。底部導覽只在模組 ≥ 2 個時出現（現在只有找房，所以不顯示）。

---

### Task 1: 某些物件詳細頁一直抓不到，不再讓爬蟲每小時誤判被擋

**Files:**
- Modify: `db/schema.ts`（`listings` 加 `detailFailCount: integer('detail_fail_count').notNull().default(0)`）
- Generate: `drizzle/0002_*.sql`（`npm run db:generate`）
- Modify: `lib/crawl/runCrawl.ts`（`judgeDetail`、`processNew`、`processKnown`）
- Test: `tests/crawl/runCrawl.test.ts`

**Interfaces:**
- Produces: `export const DETAIL_GIVE_UP_REASON = '詳細頁一直抓不到，不再重試'`、`export const DETAIL_GIVE_UP_AFTER = 3`（`lib/crawl/runCrawl.ts`）

規則：
- 詳細頁失敗（非 BlockedError）時 `detail_fail_count + 1`；成功時歸零。
- 只有「這間之前從沒失敗過」（`detail_fail_count` 為 0）的失敗，才計入本輪的被擋判斷（`detailFailures`、`detailStreak`）。重試中的老問題物件不算，真的被擋時新物件或列表頁一樣會先觸發。
- 失敗累積到 `DETAIL_GIVE_UP_AFTER` 次 → `rejectReason = DETAIL_GIVE_UP_REASON`，之後列表階段即使通過也不再抓詳細頁（它不是 rematch 候選）。只有列表資料變了、重新過列表階段時（`listStage(rowAsItem(existing))` 沒過、這次過）才再給一次機會，並把計數歸零。

- [ ] **Step 1: 寫失敗的測試**

```ts
it('a listing whose detail page keeps failing does not mark later runs as blocked', async () => {
  // 同一筆 A 的詳細頁永遠回沒有 __NUXT__ 的空白頁；B、C 正常
  // 跑 4 輪：第 1 輪 A 第一次失敗（算入被擋判斷，但只有 1 次 → 不擋）
  // 第 2、3 輪 A 重試失敗，不計入；status 都是 'ok'
  // 第 3 輪後 A.rejectReason === DETAIL_GIVE_UP_REASON、detailFailCount === 3
  // 第 4 輪不再請求 A 的詳細頁（fetch log 裡沒有 A 的 url）
})
it('two brand-new listings failing back to back still stop the run as blocked', async () => {
  // 回歸：新物件連續 2 次失敗 → status 'blocked'
})
it('a successful detail fetch resets detail_fail_count to 0', async () => {})
```

- [ ] **Step 2:** `npx vitest run tests/crawl/runCrawl.test.ts` → 新測試 FAIL。
- [ ] **Step 3:** 改 schema、`npm run db:generate`，實作上面的規則。
- [ ] **Step 4:** `npm test` 全過。
- [ ] **Step 5:** Commit `fix(crawl): cap per-listing detail retries so one bad page cannot trip the blocked stop`

---

### Task 2: 收藏下架要連續兩輪都確認才算

**Files:**
- Modify: `db/schema.ts`（`listings` 加 `goneStrikes: integer('gone_strikes').notNull().default(0)`）
- Generate: `drizzle/0003_*.sql`
- Modify: `lib/crawl/runCrawl.ts`（`checkFavorites`）
- Test: `tests/crawl/runCrawl.test.ts`

規則（理由：沒有 `__NUXT__` 的頁面只要可見文字有「找不到」就判下架，591 維護頁或暫時性錯誤頁可能誤判，收藏被錯標下架又推播是反目標）：
- `parseDetailPage(...).gone` 為真 → `gone_strikes + 1`；為假 → 歸零。
- `gone_strikes` 到 2 才寫 `delisted_at` 並產生 `delisted` 事件。下架通知因此最多晚 1 小時，可以接受。
- 抓取例外照舊：記 note、略過、不改 strikes。

- [ ] **Step 1: 寫失敗的測試**

```ts
it('a favorite is marked delisted only after two consecutive gone pages', async () => {
  // 第 1 輪 gone → delistedAt null、goneStrikes 1、沒有 delisted 推播
  // 第 2 輪 gone → delistedAt 有值、pushes 有一則 title '收藏的物件下架了'
})
it('a gone page followed by a normal page resets the strike count', async () => {
  // gone → 正常 → gone：delistedAt 仍為 null、goneStrikes 1
})
```

- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** `npm test` 全過。
- [ ] **Step 5:** Commit `fix(crawl): require two consecutive gone pages before marking a favorite delisted`

---

### Task 3: Token、字型、app 外殼與驗收工具

**Files:**
- Create: `app/tokens.css`, `lib/ui/brandText.ts`, `scripts/subset-font.ts`, `public/fonts/huninn-subset.woff2`, `public/fonts/huninn-subset.chars.txt`, `public/fonts/OFL.txt`, `scripts/seed-dev.ts`, `scripts/screenshots.ts`, `.env.example`
- Modify: `app/globals.css`, `app/layout.tsx`, `app/page.tsx`（改成 `redirect('/hunt')`），`package.json`
- Delete: `app/page.module.css`、`public/{file,globe,next,vercel,window}.svg`、Geist 字型
- Test: `tests/ui/brandText.test.ts`

**Interfaces:**
- Produces: `lib/ui/brandText.ts` 匯出 `BRAND_TEXT: readonly string[]`，以及 `summaryLine(newCount: number): string`：
  - `0` → `今天 0 間新的，慢慢等`
  - `n > 0` → `今天有 ${n} 間新的，慢慢看`
  - 另外收錄頁標題與空狀態句：`找房`、`之前`、`收藏`、`設定`、`比較`、`開始用`、`登入`、`前幾天的都處理完了`、`還沒有收藏，在小報上按收藏`。
- Produces: token 名稱沿用 `direction-comparison.html` 方向 C 的 `--md-sys-*` / `--md-comp-*`，值以 `DESIGN_DIRECTION.md` 為準。缺的補上，名稱照 M3：`--md-sys-color-{primary,on-primary,primary-container,on-primary-container,surface,surface-container,on-surface,on-surface-variant,outline-variant,error,inverse-surface,inverse-on-surface,dot,new,on-new}`、`--md-sys-spacing-{2xs,xs,sm,md,lg,xl,2xl}`、`--md-sys-shape-corner-{small,medium,full}`、`--md-sys-motion-duration-{short3,short4,medium2,medium4}`、`--md-sys-motion-easing-{standard,standard-decelerate,standard-accelerate}`、`--md-sys-state-{hover,focus,pressed}-opacity`、`--md-sys-typescale-{brand,plain}-font`。
- Produces: `npm run seed:dev`（清空並寫入**測試資料庫**：四區各 0–3 間、今天與前幾天、1 間重新刊登、1 間收藏已下架、1 間超過預算、1 間頂加有電梯、1 間 2房、1 筆失敗的 crawl_run），以及 `npm run shots -- <path...>`（playwright chromium、390×844、deviceScaleFactor 3，先登入再截圖，存到 `.superpowers/shots/<name>.png`）。

做法：
- 子集字元 = `BRAND_TEXT` 全部字＋`0123456789`＋`，、。：（）/`＋空白。`scripts/subset-font.ts` 用 `subset-font` 讀 `product-design/fonts/jf-openhuninn-2.1.ttf`（git 忽略、只在本機），輸出 woff2 和排序去重後的 `chars.txt`。Vercel 上不跑這支，產物要 commit。
- `OFL.txt` 從 `product-design/fonts/LICENSE-jf-openhuninn.txt` 複製。
- `@font-face { font-family: "jf-openhuninn"; src: url(/fonts/huninn-subset.woff2) format("woff2"); font-display: swap; }`
- 圓點底從 `direction-comparison.html` 的方向 C 移植。
- `layout.tsx`：`lang="zh-Hant"`、`title: 'steven-app'`、`appleWebApp: { capable: true, title: 'steven-app', statusBarStyle: 'default' }`、`viewport.themeColor` 白、`width=device-width, initial-scale=1, viewport-fit=cover`；主內容 `max-width` 480px 置中、左右 16px。
- 截圖時資料庫用 `DATABASE_URL_TEST`。`.env.local` 裡放一組本機測試密碼與雜湊，只寫在這個檔，不寫在聊天裡。

- [ ] **Step 1: 寫失敗的測試**

```ts
import { readFileSync } from 'node:fs'
import { BRAND_TEXT, summaryLine } from '@/lib/ui/brandText'
it('summary line wording', () => {
  expect(summaryLine(0)).toBe('今天 0 間新的，慢慢等')
  expect(summaryLine(3)).toBe('今天有 3 間新的，慢慢看')
})
it('every brand character is in the committed font subset', () => {
  const chars = new Set(readFileSync('public/fonts/huninn-subset.chars.txt', 'utf8'))
  const needed = [...BRAND_TEXT.join(''), ...summaryLine(0), ...summaryLine(12)]
  expect(needed.filter((c) => c.trim() && !chars.has(c))).toEqual([])
})
```

- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作 token、`brandText`、子集腳本，執行 `npm run font:subset`；改外殼、清掉 scaffold；加 `seed:dev`、`shots`、`font:subset` 三個 script。
- [ ] **Step 4:** `npm test`、`npx tsc --noEmit`、`npm run build` 都過；woff2 小於 100 KB。
- [ ] **Step 5:** Commit `feat(ui): tokens, brand font subset, app shell, and screenshot tooling`

---

### Task 4: 單人登入

**Files:**
- Create: `lib/auth/session.ts`, `lib/auth/password.ts`, `middleware.ts`, `app/login/page.tsx`, `app/login/actions.ts`, `scripts/hash-password.ts`
- Test: `tests/auth/session.test.ts`, `tests/auth/password.test.ts`

**Interfaces:**
- `lib/auth/session.ts`（只用 Web Crypto，edge 與 node 都能跑）：
  - `SESSION_COOKIE = 'sa_session'`、`SESSION_MAX_AGE_S = 365 * 24 * 3600`
  - `signSession(secret: string, now: Date): Promise<string>`，格式 `v1.<expiresEpochSec>.<base64url HMAC-SHA256>`
  - `verifySession(token: string | undefined, secret: string, now: Date): Promise<boolean>`
  - `isPublicPath(pathname: string): boolean`：`/login`、`/manifest.webmanifest`、`/sw.js`、`/apple-icon*`、`/icons/*`、`/fonts/*`、`/_next/*`、`/favicon.ico` 為真
  - `requireSession(): Promise<void>`：讀 `cookies()`，驗不過就 throw。每個 Server Action 第一行都要呼叫。
- `lib/auth/password.ts`：
  - `hashPassword(pw: string): Promise<string>`，格式 `scrypt$<saltB64>$<hashB64>`，N=16384, r=8, p=1, keylen 32
  - `verifyPassword(pw: string, stored: string): Promise<boolean>`，用 `timingSafeEqual`
- 環境變數：`APP_PASSWORD_HASH`、`SESSION_SECRET`（至少 32 bytes）。缺任何一個時登入一律失敗，middleware 照擋。
- `scripts/hash-password.ts`：從 TTY 隱藏輸入讀密碼，雜湊只印到 stdout，讓 Steven 自己 pipe 進 `vercel env add`。
- 登入頁：頁標題「登入」（brand），一個密碼欄（`autocomplete="current-password"`）、一顆全圓主要按鈕「登入」。錯誤時顯示「密碼不對」，不清空欄位。成功導到 `?next=` 指定的頁（只接受 `/` 開頭、不接受 `//`），沒有就到 `/hunt`。cookie 設 `httpOnly`、`secure`（production）、`sameSite: 'lax'`、`path: '/'`。

- [ ] **Step 1: 寫失敗的測試**：sign → verify 為真；過期、改一個字元、換 secret、`undefined`、`v2.` 開頭都為假；`isPublicPath('/sw.js')` 為真，`/hunt`、`/hunt/l/3`、`/settings` 為假；`hashPassword` → `verifyPassword` 對錯各一；stored 格式壞掉回 false、不 throw。
- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作上面的介面、middleware（`matcher` 排除 `_next/static`、`_next/image`）和登入頁。
- [ ] **Step 4:** `npm test`、`npm run build` 過；`npm run dev` 時 `curl -sI localhost:3000/hunt` 回 307 導到 `/login?next=%2Fhunt`；`/sw.js` 不導（這時還沒有檔案，預期 404 而不是 307）。截圖 `/login` 並看過。
- [ ] **Step 5:** Commit `feat(auth): single-user password login with signed cookie`

---

### Task 5: 小報的資料：查詢與列的顯示

**Files:**
- Create: `lib/server/db.ts`, `lib/hunt/view.ts`, `lib/hunt/board.ts`
- Test: `tests/hunt/view.test.ts`, `tests/hunt/board.test.ts`（用 `freshTestDb`）

**Interfaces:**
- `lib/server/db.ts`：`getDb(): Db`，模組層單例，讀 `DATABASE_URL`（import `server-only`）。
- `lib/hunt/view.ts`：

```ts
export type HuntTab = 'today' | 'before' | 'favorites'
export type MarkStatus = 'none' | 'favorite' | 'dismissed'
export type RowTag = '新' | '2房' | '已下架' | '重新刊登' | '已超過條件' | '降價後符合' | '可開伙' | '仲介'
export type ListingRowView = {
  listingId: number; placeId: number; sourceId: string; title: string; url: string
  photo: string | null; priceText: string /* "17,200" */; areaText: string /* "10.2坪" */
  floorText: string; layoutText: string; sectionName: string
  whereText: string | null   // "捷運南港站 步行 6 分" | "離汐科站 850 公尺" | null
  posterText: string         // 屋主 → "屋主"，仲介 → "仲介・可能有服務費"
  tags: RowTag[]; overBudget: boolean; status: MarkStatus; stars: number | null; note: string | null
}
export function toRowView(l: ListingRow, mark: MarkRow | null, ctx: { dayStart: Date; isRepost: boolean }): ListingRowView
```

  - `whereText`：汐止（section 27）且有座標 → `離汐科站 ${Math.round(distanceMeters/10)*10} 公尺`；其他有 `metroName` → `${metroName} 步行 ${walkMinutes(metroMeters)} 分`（metroName 不是「站」結尾時補「站」，不是「捷運」開頭時補「捷運」）。
  - tags 順序固定：`新`（`matchedAt >= dayStart` 且非重新刊登）、`降價後符合`（`rematchNotifiedAt` 有值且 ≥ dayStart）、`重新刊登`、`已下架`、`已超過條件`、`2房`（房數 ≥ 2）、`可開伙`（591 tags 有）、`仲介`（posterRole agent）。
  - `overBudget`：`lib/criteria.ts` › `overBudget`。

- `lib/hunt/board.ts`：

```ts
export const GROUP_ORDER = [11, 4, 27, 7] as const // 南港、松山、汐止、信義（設計概念的順序）
export type HuntGroup = { sectionId: number; name: string /* "南港" */; newCount: number; favoriteCount: number; rows: ListingRowView[] }
export type HuntBoard = { tab: HuntTab; newToday: number; groups: HuntGroup[]; lastRun: { at: Date; ok: boolean } | null }
export async function getBoard(db: Db, tab: HuntTab, now: Date): Promise<HuntBoard>
export async function locateListing(db: Db, listingId: number, now: Date): Promise<HuntTab | null>
export async function getListingDetail(db: Db, listingId: number, now: Date): Promise<(ListingRowView & { allPhotos: string[]; priceContainText: string | null; extraFeeText: string | null; elevator: boolean | null; priceDrops: { from: number; to: number; at: Date }[]; delisted: boolean }) | null>
export async function getCompare(db: Db, placeIds: number[], now: Date): Promise<ListingRowView[]>
```

規則：
- 只看 `matched = true` 或 `outOfCriteria = true` 的刊登，每個 place 取最新一筆（`firstSeenAt` desc, `id` desc）。沒有 placeId 的跳過。
- `today`：最新刊登的 `matchedAt >= huntDayStart(now)`。
- `before`：`matchedAt < dayStart`，而且 mark 是 `none`，或是 `dismissed` 且 `updatedAt >= dayStart`（今天按的「不要」留到明天 08:00，讓變淡與復原有地方待）。
- `favorites`：mark `favorite`，不論日期，包含已下架。
- 每組內排序：非 dismissed 在前；同一類裡 `matchedAt` 新到舊。
- `newCount` = 該組今天的列數（不含 dismissed）；`favoriteCount` = 該組收藏總數；`newToday` = 所有組的 `newCount` 加總。四組一律回傳，空的也要。
- `lastRun`：最新一列 `crawl_runs`（`paused` 略過、往前找），`ok` = status 為 `ok`。
- `locateListing`：依上面的規則回傳該刊登所在的分頁；它所屬的 place 有更新的刊登時，改看那一筆；都不在就回 null。
- `priceDrops`：該 place 所有刊登的 `price_history`，相鄰兩筆變便宜的才列。

- [ ] **Step 1: 寫失敗的測試**：view 的每個 tag 與 whereText 分支；board 測試：
  - 08:00 邊界：07:59 和 08:00 符合的物件，分別在 before 與 today。
  - 重新刊登只出現一列，資料取新那筆，星等跟著 place。
  - 今天 dismissed 的在組底；昨天 dismissed、`updatedAt` 在今天以前的不在 before。
  - 收藏已下架的在 favorites 且 tags 含 `已下架`。
  - 空的組仍回傳，`newCount` 為 0。
  - `locateListing` 對收藏的舊物件回 `'favorites'`。
  - 最新 crawl_run 是 paused 時，`lastRun` 取前一列。
- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** `npm test` 全過。
- [ ] **Step 5:** Commit `feat(hunt): board, detail, and compare queries with row view model`

---

### Task 6: 找房小報畫面

**Files:**
- Create: `lib/hunt/marks.ts`, `app/hunt/actions.ts`, `app/hunt/page.tsx`, `app/hunt/loading.tsx`, `app/hunt/_components/{Masthead,TabSwitch,Group,Row,MarkPanel,UndoBar,FocusScroll,WelcomeGate}.tsx`, `app/hunt/hunt.module.css`
- Test: `tests/hunt/marks.test.ts`

**Interfaces:**
- `lib/hunt/marks.ts`：
  - `type Mark = { status: MarkStatus; stars: number | null; note: string | null }`
  - `setStatus(db, placeId, status: MarkStatus, now): Promise<Mark /* 改之前的 */>`
  - `setStars(db, placeId, stars: number | null, now): Promise<Mark>`：stars 不是 null 時，status 一併設成 `favorite`；1–5 以外 throw。
  - `setNote(db, placeId, note: string, now): Promise<Mark>`：trim 後空字串存 null，上限 2000 字（超過 throw）。
  - `restoreMark(db, placeId, mark: Mark, now): Promise<void>`
  - 全部用 `insert … on conflict (place_id) do update`。
- `app/hunt/actions.ts`（`'use server'`，每支先 `requireSession()`，成功後 `revalidatePath('/hunt')`）：`favoriteAction(placeId)`、`unfavoriteAction(placeId)`、`dismissAction(placeId)`、`undoAction(placeId, prev: Mark)`、`starsAction(placeId, stars)`、`noteAction(placeId, note)`，回傳 `{ ok: true, prev: Mark } | { ok: false }`。
- 頁面：`/hunt?tab=today|before|favorites&focus=<listingId>`。有 `focus` 時先 `locateListing`，分頁不同就 `redirect` 到正確的 tab（保留 focus）。

畫面（照方向 C 示範與 `DESIGN_DIRECTION.md`）：
- **Masthead：** 日期章「12/11（五）早上」（label-medium，primary 底、on-primary 字，corner-small；台灣時間 05–11 早上、11–14 中午、14–18 下午、18–05 晚上），下面是 `summaryLine(newToday)`（headline-medium，brand）。開頭句只在 today 分頁出現；before、favorites 用頁標題「之前」「收藏」。右上角設定按鈕（48×48，連到 `/settings`，`aria-label="設定"`，圖示用 inline SVG 齒輪）。
- **TabSwitch：** 今天／之前／收藏，三段切換；目前項 primary。用 `<Link>` 換 query，沒有動畫。
- **Group：** 白面、1px outline-variant、corner-medium。標題「南港」＋`N 間新的`，有收藏時加 `・M 間收藏`。組與組間距 12px，開頭句到第一組 24px。
  - 空組：today 分頁照樣顯示標題與「0 間新的」，沒有列；before、favorites 分頁隱藏空組。
  - 整個分頁都空時顯示空狀態句：today 是開頭句本身，before 是「前幾天的都處理完了」，favorites 是「還沒有收藏，在小報上按收藏」。
- **Row：**
  - 左邊 56×56 第一張照片（`referrerPolicy="no-referrer"`、`loading="lazy"`、corner-small）；沒照片時用 surface-container 佔位。
  - 第一行：租金（title-medium 600、tabular-nums）＋`元/月`（supporting）、坪、樓層，右邊是收藏與不要兩顆 48×48 按鈕。
  - 第二行：格局・地區・whereText・posterText，單行截斷。
  - tags 用小標籤：`新` 用 new/on-new；`已下架` 用 inverse-surface；其他用 outline。
  - `overBudget` 顯示 ⓘ「加起來超過 18,000」（on-surface-variant）。
  - 點列的資料區進詳細頁 `/hunt/l/<listingId>`。
  - dismissed：整列 opacity 用 token（新增 `--md-comp-row-dismissed-opacity: 0.45`），沉到組底，不要鈕變成「復原」。
  - favorite：列底 primary-container，下方展開 MarkPanel。
- **MarkPanel：** 1–5 星（每顆 48×48，再按同一顆清除），備註 textarea（14/24，corner-small，blur 時存）。存失敗時保留輸入，顯示「沒存到，再試一次」，並附重試按鈕。
- **UndoBar：** 按不要或取消收藏後，底部出現 inverse-surface 小條「已移到組底」或「已取消收藏」＋「復原」，5 秒後消失。動效照 Motion 表。
- **FocusScroll：** client 元件，`focus` 對應的列 `scrollIntoView({ block: 'center' })`，並加 1 秒 outline 高亮（reduce-motion 時不捲動動畫）。
- **WelcomeGate：** client 元件，`localStorage['welcome-done']` 不存在時 `router.replace('/welcome')`。讀寫 localStorage 包 try/catch，讀不到就當作已完成，不擋人。
- **錯誤狀態：** `lastRun.ok === false` 時，開頭句下面加一行「上次抓 591 失敗，下個整點會再試」（on-surface-variant，不用 error 紅），舊資料照常顯示。這裡改了 `EXPERIENCE_MAP.md` 草稿的「＋重試」：app 端重試需要 GitHub token，不划算。要寫進 DECISION_LOG。
- **載入：** `loading.tsx` 是與列同形的骨架。300ms 內不顯示：用 CSS `animation-delay` 讓骨架晚出現，不用 JS。
- 樂觀更新：收藏、不要用 `useOptimistic`，action 回 `ok:false` 時還原並顯示「沒存到，再試一次」。

- [ ] **Step 1: 寫失敗的測試（marks）**：打星自動收藏；`setStars(null)` 不改 status；`restoreMark` 還原三個欄位；note 空白存 null；stars 6 throw；第一次寫入（沒有 mark 列）回傳的 prev 是 `{status:'none',stars:null,note:null}`。
- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作 marks、actions、畫面。
- [ ] **Step 4:** `npm test`、`npm run build` 過；`npm run seed:dev` 後截圖 `/hunt`、`/hunt?tab=before`、`/hunt?tab=favorites`、`/hunt?focus=<收藏的舊物件 id>`（應落在收藏分頁），以及 today 為 0 間的狀態。逐張對照方向 C 與 Global Constraints。在瀏覽器實際按收藏、不要、復原、打星、寫備註，確認重新整理後還在。動效回報「看到播放」或「只讀原始碼」。
- [ ] **Step 5:** 更新 `EXPERIENCE_MAP.md`：找房、之前、收藏與比較的 Status 改成 built，找房小報錯誤狀態改成新寫法。`DECISION_LOG.md` 加一列。Commit `feat(hunt): daily board with favorite, dismiss, undo, stars, and notes`

---

### Task 7: 詳細頁與比較頁

**Files:**
- Create: `app/hunt/l/[id]/page.tsx`, `app/hunt/compare/page.tsx`, `app/hunt/_components/{PhotoStrip,CompareBar}.tsx`, 對應 CSS module
- Modify: `app/hunt/page.tsx`（favorites 分頁加勾選與比較列）

**Interfaces:**
- Consumes: `getListingDetail`、`getCompare`（Task 5），`MarkPanel`、actions（Task 6）。
- 比較網址：`/hunt/compare?places=<placeId>,<placeId>[,<placeId>]`；少於 2 或多於 3 個時 `redirect('/hunt?tab=favorites')`。

詳細頁：
- 左上返回（48×48，回 `/hunt`，有 history 時 `router.back()`）。標題是 591 原文標題（title-medium，兩行截斷，不用 brand）。
- PhotoStrip：橫向 scroll-snap，全部照片，`referrerPolicy="no-referrer"`。
- 租金區：`17,200 元/月`＋591 原文的 `priceContainText` / `extraFeeText`，超過預算時加 ⓘ。
- 規格表：坪、樓層、格局、地址、whereText、電梯（有／無／不明，只在頂加時顯示）、刊登者、tags。
- 降價紀錄：`17,800 → 17,200（-3.4%）・12/09`。
- MarkPanel 永遠展開，加收藏與不要兩顆按鈕。
- 「到 591 看」外連按鈕（`target="_blank" rel="noopener noreferrer"`）。
- 下架時頂部顯示 inverse-surface 條「這間在 591 上找不到了」，其他資料照常顯示。
- 找不到 id → `notFound()`。

比較：
- favorites 分頁每列加勾選框（48×48）。勾滿 3 個後，其他勾選框停用。勾 2–3 個時，底部出現「比較 N 間」主要按鈕。
- 比較頁標題「比較」（brand）。2–3 欄並排，每欄寬度相同。列依序是：照片、租金、加起來（租金＋額外費用）、坪、樓層、格局、地區、whereText、電梯、可開伙、刊登者、星、備註。數字欄位 tabular-nums。390 寬放 3 欄時，字不可小於 label-medium 12px，可以橫向捲動，但不可縮字。

- [ ] **Step 1:** 先寫 `getCompare` 的邊界測試（如果 Task 5 已覆蓋就略過並註明）：不存在的 placeId 略過、順序照輸入。
- [ ] **Step 2:** 實作兩頁與勾選。
- [ ] **Step 3:** `npm run build` 過；seed 後截圖：一般詳細頁、已下架詳細頁、頂加詳細頁、比較 2 間、比較 3 間、favorites 勾選 2 間時的底部按鈕。逐張看過；確認 591 圖片在 `no-referrer` 下能顯示。顯示不出來就停下來回報（規格第 13 節：改存縮圖要先問 Steven）。
- [ ] **Step 4:** 更新 `EXPERIENCE_MAP.md` Status 與 Core Tasks 的 Result，然後 commit `feat(hunt): listing detail and side-by-side compare`

---

### Task 8: PWA、推播訂閱、首次引導、設定

**Files:**
- Create: `app/manifest.ts`, `app/apple-icon.tsx`, `app/icons/[size]/route.tsx`, `public/sw.js`, `lib/push/subscriptions.ts`, `app/welcome/page.tsx`, `app/welcome/_components/Onboarding.tsx`, `app/settings/page.tsx`, `app/settings/actions.ts`, `app/settings/_components/{PushToggle,PauseToggle}.tsx`, `lib/push/client.ts`, `scripts/test-push.ts`
- Test: `tests/push/subscriptions.test.ts`, `tests/settings.test.ts`

**Interfaces:**
- `lib/push/subscriptions.ts`：
  - `saveSubscription(db, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, deviceName: string | null, now): Promise<void>`：依 endpoint upsert，並把 `failedCount` 歸零。
  - `removeSubscription(db, endpoint: string): Promise<void>`
  - `parseSubscription(input: unknown)`：endpoint 必須是 `https://` 開頭，keys 兩個都是非空字串；不合格 throw。
- `lib/settings.ts`：`getSettings(db)`、`setSearchPaused(db, paused: boolean)`（id=1 upsert）。
- Actions（每支先 `requireSession()`）：`subscribeAction(json: unknown)`、`unsubscribeAction(endpoint: string)`、`pauseAction(paused: boolean)`。
- `lib/push/client.ts`（client）：
  - `isStandalone()`：`matchMedia('(display-mode: standalone)')` 或 `navigator.standalone`
  - `pushSupported()`
  - `subscribe(vapidPublicKey)`：註冊 `/sw.js`，用 `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`，再呼叫 action
  - `unsubscribe()`
  - `currentSubscription()`
- 環境變數 `NEXT_PUBLIC_VAPID_PUBLIC_KEY`（值與 GitHub Secret `VAPID_PUBLIC_KEY` 相同）。
- `public/sw.js`：
  - `push`：讀 `event.data.json()` 的 `{title, body, url}`，`showNotification(title, { body, data: { url }, icon: '/icons/192', badge: '/icons/96', lang: 'zh-Hant' })`。
  - `notificationclick`：關掉通知；有 app 視窗就 `focus()` 並 `navigate(url)`，沒有就 `openWindow(url)`。
  - 不做 fetch 快取。
- `app/manifest.ts`：`name: 'steven-app'`、`short_name: 'steven'`、`start_url: '/hunt'`、`display: 'standalone'`、`background_color` 與 `theme_color` 都是 `#FFFFFF`、`lang: 'zh-Hant'`、icons 192 與 512（`/icons/192`、`/icons/512`，`purpose: 'any'`，512 另一份 `maskable`）。
- 圖示：`ImageResponse` 畫白底、疏落的 dot 色圓點，中間一個 primary（#7D5700）全圓、裡面白色小屋形狀。`ImageResponse` 讀不到 CSS 變數，色值從 `app/tokens.css` 對應的 ref 值寫成常數，旁邊註明 token 名稱。

首次引導 `/welcome`（頁標題「開始用」，brand）：
1. 不是 standalone：說明「在 Safari 按分享 → 加入主畫面，再從主畫面打開」，附兩張手繪感 inline SVG 步驟圖示（不用截圖），以及「先不用，直接看」連結（設 `welcome-done` 後到 `/hunt`）。
2. standalone 且支援推播：一顆「開啟通知」主要按鈕，按下才請求權限（iOS 規定）。拿到權限就訂閱，設 `welcome-done`，到 `/hunt`。
3. 被拒：「沒關係，之後可以在設定裡打開」＋「去看小報」。
4. 不支援推播（iOS < 16.4 或非 Safari）：說明需要 iOS 16.4 以上、從主畫面打開，並附「去看小報」。

設定 `/settings`（頁標題「設定」，左上返回）：
- 「暫停找房」開關：寫 `settings.search_paused`，說明「暫停時不抓 591，也不會有通知」。
- 「這台的通知」開關：開＝訂閱，關＝`unsubscribe` 並刪除這台的訂閱。權限被拒時開關停用，並說明「到 iPhone 設定 → 通知 → steven-app 打開」。
- 「上次抓 591」：時間與結果（成功、失敗、暫停中）。
- 「找房條件」：唯讀清單，數字從 `lib/criteria.ts` 的常數組出來（`PRICE_MAX`、`AREA_MIN`、`XIZHI_RADIUS_M`），其他條件照 `PRODUCT_BRIEF.md` › Search Criteria 的寫法。
- 「重新看開始用說明」連到 `/welcome`。

`scripts/test-push.ts`：讀 `DATABASE_URL` 與 VAPID 環境變數，對所有訂閱送 `{title:'測試通知', body:'看得到這則就設定好了', url:'/hunt'}`，印出每台的狀態碼（不印 endpoint 全文，只印前 32 字）。

- [ ] **Step 1: 寫失敗的測試**：
  - `parseSubscription` 拒絕 http、缺 keys、非物件。
  - `saveSubscription` 同一 endpoint 存兩次只有一列，第二次 `failedCount` 歸零。
  - `removeSubscription` 刪除。
  - `setSearchPaused` 在沒有 settings 列時也能用。
- [ ] **Step 2:** 跑測試 → FAIL。
- [ ] **Step 3:** 實作全部。
- [ ] **Step 4:** 驗證：
  - `npm test`、`npm run build` 過。
  - `curl -s localhost:3000/manifest.webmanifest` 未登入也回 JSON，`/sw.js` 未登入回 200。
  - 截圖 `/welcome`（非 standalone）、`/settings`。
  - 用 playwright 模擬 `display-mode: standalone`，截圖「開啟通知」畫面。
  - 在桌面 Chrome（localhost 允許推播）實際訂閱一次，跑 `npm run test-push` 收到通知，點通知回到 `/hunt`。
- [ ] **Step 5:** 更新 `EXPERIENCE_MAP.md`（設定、首次引導、登入改成 built），`DECISION_LOG.md` 加一列。Commit `feat(pwa): manifest, service worker, onboarding, push subscription, and settings`

---

### Task 9: 部署到 Vercel 並在 iPhone 上驗收（要先問 Steven）

**這一步是對外動作，執行前停下來問 Steven，拿到同意才做。** 帳號與密碼由 Steven 自己處理。

- [ ] **Step 1:** 跟 Steven 確認以下三件事：
  - 用他的 Vercel 帳號建 project，連到 GitHub repo `zzrilakkuma/steven-app`、Production 分支 main。
  - 他要自己在終端機執行 `npx vercel login`、`npx vercel link`。
  - 登入密碼由他自己輸入，例如：`npm run -s hash-password | npx vercel env add APP_PASSWORD_HASH production`。
- [ ] **Step 2:** 其他環境變數由我用 pipe 設定，不印出值：
  - `DATABASE_URL`：從 `.env.local` 取 Neon pooled URL。
  - `SESSION_SECRET`：`openssl rand -base64 48` 直接 pipe。
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`：從 `.env.local` 的 `VAPID_PUBLIC_KEY` 取。
- [ ] **Step 3:** 推 main，等 Vercel 部署完成。用 `curl -sI https://<domain>/hunt` 確認導到 `/login`；`/manifest.webmanifest`、`/sw.js` 回 200。
- [ ] **Step 4:** Steven 手動驗收：
  1. 用 iPhone Safari 開網址並登入。
  2. 加入主畫面，從主畫面打開，按「開啟通知」。
  3. 我跑 `npm run test-push`，他確認收到通知，點了會回到小報。
  4. 隔天確認收到真實的新物件推播，或 08:00 的整合通知。
- [ ] **Step 5:** 更新 `PRODUCT_BRIEF.md` › Success Measures 的觀察起點日期，並在 `DECISION_LOG.md` 記錄上線，然後 commit。
