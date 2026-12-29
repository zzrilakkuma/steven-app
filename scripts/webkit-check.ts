// iPhone 的 Safari 用的是 WebKit，Chromium 過了不代表手機上是好的：npm run check:webkit
// 用 Playwright 的 WebKit（iPhone 14 的設定：390 寬、iOS Safari 的 user agent、觸控）走過登入頁、找房清單、
// 找房地圖、記帳月結頁、記帳消費頁。每個畫面都檢查：版面沒有橫向溢出、沒有東西疊在一起或被切掉、點了有反應、主控台沒有錯誤。
// 會重寫測試資料庫的假資料（seed-dev.ts），自己 build、開關 server（scripts/with-test-server.ts --build）：跑的是會上線的那一份。
// 截圖存到 .superpowers/shots/webkit_*.png。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { devices, webkit, type BrowserContext, type Locator, type Page } from 'playwright'
import { SESSION_COOKIE, signSession } from '../lib/auth/session'

const ENV_LOCAL = path.resolve(__dirname, '../.env.local')
if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)

const BASE = (process.env.SHOTS_BASE_URL ?? '').replace(/\/$/, '')
const OUT_DIR = path.resolve(__dirname, '../.superpowers/shots')
const EXPAND_MS = 450 // 展開 300ms、收合 200ms
// 1x1 透明 PNG：地圖的圖磚不連到 OpenStreetMap
const BLANK_TILE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

const failures: string[] = []
let screen = ''
const fail = (what: string) => failures.push(`${screen}：${what}`)
const expect = (ok: unknown, what: string) => {
  if (!ok) fail(what)
}

/** 在頁面裡量版面，回傳看到的問題。規則跟畫面無關，哪個畫面都能用。 */
function layoutProblems(): string[] {
  const problems: string[] = []
  const viewport = document.documentElement.clientWidth
  const name = (el: Element) => {
    const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24)
    return `<${el.tagName.toLowerCase()}>${text ? `「${text}」` : ''}`
  }
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility === 'visible' && !el.closest('[inert]')
  }
  const ancestors = (el: Element) => {
    const list: Element[] = []
    for (let p = el.parentElement; p; p = p.parentElement) list.push(p)
    return list
  }
  // 祖先自己會切掉或捲動的（地圖、照片列），裡面超出去是正常的
  const clippedByAncestor = (el: Element) => ancestors(el).some((p) => p !== document.body && p !== document.documentElement && getComputedStyle(p).overflowX !== 'visible')
  const pinned = (el: Element) => [el, ...ancestors(el)].some((p) => ['fixed', 'sticky'].includes(getComputedStyle(p).position))

  if (document.documentElement.scrollWidth > viewport) problems.push(`頁面可以橫向捲動（內容寬 ${document.documentElement.scrollWidth}，畫面寬 ${viewport}）`)

  const all = [...document.body.querySelectorAll('*')].filter(shown)
  for (const el of all) {
    const r = el.getBoundingClientRect()
    if ((r.right > viewport + 0.5 || r.left < -0.5) && !clippedByAncestor(el)) problems.push(`${name(el)} 超出畫面左右（${Math.round(r.left)}–${Math.round(r.right)}）`)
  }

  // 按鈕和連結自己會切掉內容：裡面比外框大就是字或圖被切了
  for (const el of all) {
    if (!el.matches('button, a') || getComputedStyle(el).overflow === 'visible') continue
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) {
      problems.push(`${name(el)} 的內容被切掉（內容 ${el.scrollWidth}×${el.scrollHeight}，外框 ${el.clientWidth}×${el.clientHeight}）`)
    }
  }

  // 白面（有框線的容器）裡的字要有內距，不能貼著框線
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement
    if (!node.textContent?.trim() || !el || !shown(el)) continue
    const frame = [el, ...ancestors(el)].find((p) => parseFloat(getComputedStyle(p).borderInlineStartWidth) > 0 && parseFloat(getComputedStyle(p).borderInlineEndWidth) > 0)
    if (!frame) continue
    range.selectNodeContents(node)
    const text = range.getBoundingClientRect()
    const box = frame.getBoundingClientRect()
    if (text.width === 0) continue
    const [left, right] = [text.left - box.left, box.right - text.right]
    // 負的是被切掉的字（省略號），不是貼邊
    if ((left >= 0 && left < 4) || (right >= 0 && right < 4)) problems.push(`${name(el)} 的字貼著框線，沒有內距（離左邊 ${Math.round(text.left - box.left)}、右邊 ${Math.round(box.right - text.right)}）`)
  }

  const overlap = (a: Element, b: Element) => {
    const x = a.getBoundingClientRect()
    const y = b.getBoundingClientRect()
    return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1
  }
  // 同一個清單裡的列不該疊在一起
  for (const list of document.body.querySelectorAll('ul, ol')) {
    const items = [...list.children].filter(shown)
    for (let i = 1; i < items.length; i++) {
      if (overlap(items[i - 1], items[i])) problems.push(`清單裡的 ${name(items[i - 1])} 和 ${name(items[i])} 疊在一起`)
    }
  }
  // 能點的東西要點得到：正中間最上面那一層得是它自己。被釘在畫面上的列蓋住的不算（捲一下就出來），
  // 地圖上的點也不算（小卡本來就蓋在地圖上）
  for (const el of all) {
    if (!el.matches('button, a, input, select, textarea') || el.closest('.leaflet-container')) continue
    const r = el.getBoundingClientRect()
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
    if (x < 0 || x >= viewport || y < 0 || y >= window.innerHeight) continue
    const top = document.elementFromPoint(x, y)
    if (!top || el.contains(top) || top.closest('label')?.contains(el) || pinned(top)) continue
    problems.push(`${name(el)} 被 ${name(top)} 蓋住，點不到`)
  }
  return [...new Set(problems)]
}

async function checkLayout(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready)
  for (const problem of await page.evaluate(layoutProblems)) fail(`[${shot}] ${problem}`)
  await page.screenshot({ path: path.join(OUT_DIR, `webkit_${shot}.png`) })
}

/** 主控台錯誤、沒接住的例外、本站回 4xx/5xx 或載不到的請求，都算這個畫面的問題。 */
function watch(page: Page) {
  page.on('console', (m) => {
    if (m.type() === 'error') fail(`主控台錯誤：${m.text().slice(0, 300)}`)
  })
  page.on('pageerror', (e) => fail(`沒接住的例外：${e.message}`))
  page.on('response', (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 400) fail(`${r.request().method()} ${new URL(r.url()).pathname} 回 ${r.status()}`)
  })
}

async function open(page: Page, p: string) {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
}

/** 點一個連結，等網址換成它指的那一頁。 */
async function follow(page: Page, link: Locator) {
  const href = await link.getAttribute('href')
  await link.tap()
  await page.waitForURL(`${BASE}${href}`).catch(() => {
    throw new Error(`點了 ${href} 的連結，網址沒有換`)
  })
}

const height = async (l: Locator) => (await l.boundingBox())?.height ?? 0

async function loginScreen(context: BrowserContext) {
  screen = '登入頁'
  console.log(screen)
  const page = await context.newPage()
  watch(page)
  await open(page, '/login')
  const unlock = page.getByRole('button', { name: '用 passkey 解鎖' })
  expect((await unlock.isVisible()) && (await unlock.isEnabled()), '「用 passkey 解鎖」不能按')
  await checkLayout(page, 'login')
  await page.getByRole('link', { name: '這台還沒有 passkey？去設定' }).tap()
  await page.waitForURL(/\/login\/setup/)
  expect(await page.getByLabel('設定密碼').isVisible(), '點「去設定」之後沒有看到設定密碼的欄位')
  await checkLayout(page, 'login_setup')
  await page.close()
}

async function huntList(page: Page) {
  screen = '找房清單'
  console.log(screen)
  await open(page, '/hunt')
  const row = page.locator('li[id^="place-"]').first()
  expect(await row.count(), '清單沒有物件')
  await checkLayout(page, 'hunt')

  // 收藏：愛心變成按下的樣子，星等和備註在原地展開；再點一次收起來
  const heart = row.getByRole('button', { name: '收藏' })
  const panel = row.locator('[inert], [data-open]').last()
  await heart.tap()
  await page.waitForTimeout(EXPAND_MS)
  expect((await heart.getAttribute('aria-pressed')) === 'true', '點了收藏，愛心沒有變')
  expect((await height(panel)) > 0, '點了收藏，星等和備註沒有展開')
  await checkLayout(page, 'hunt_favorite')
  await heart.tap()
  await page.waitForTimeout(EXPAND_MS)
  expect((await heart.getAttribute('aria-pressed')) === 'false', '再點一次收藏，愛心沒有變回來')
  expect((await height(panel)) === 0, '再點一次收藏，星等和備註沒有收起來')
}

async function huntMap(page: Page) {
  screen = '找房地圖'
  console.log(screen)
  await page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: BLANK_TILE }))
  await open(page, '/hunt')
  await follow(page, page.getByRole('navigation', { name: '找房分頁' }).getByRole('link', { name: '地圖' }))
  await page.getByRole('button', { name: '看整個圈' }).waitFor()
  const dots = page.locator('button[aria-pressed][aria-label*="看過"], button[aria-pressed][aria-label*="，收藏"]')
  expect(await dots.count(), '地圖上沒有點')
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight), '地圖那一頁會上下捲動，單指拖地圖會被搶走')
  const frame = await page.getByRole('region', { name: '物件地圖' }).boundingBox()
  const nav = await page.locator('[data-bottom-nav]').boundingBox()
  expect(frame && nav && frame.y + frame.height <= nav.y, '地圖被底部導覽蓋住')
  await checkLayout(page, 'map')

  // 點一個點：小卡出現，那個點變成看過
  await page.getByRole('button', { name: /，沒看過$/ }).first().tap()
  const card = page.locator('[data-map-card]')
  await card.waitFor().catch(() => fail('點了地圖上的點，小卡沒有出現'))
  await page.waitForURL(/pin=/)
  await page.waitForTimeout(EXPAND_MS)
  expect(await card.getByRole('link', { name: '到 591 看' }).isVisible(), '小卡上沒有「到 591 看」')
  await checkLayout(page, 'map_card')
  await page.unroute('https://tile.openstreetmap.org/**')
}

async function monthClose(page: Page) {
  screen = '記帳月結頁'
  console.log(screen)
  await open(page, '/ledger')
  const account = page.getByRole('button', { name: /^甲銀行活存/ })
  await account.waitFor().catch(() => fail('月結頁沒有帳戶'))
  await checkLayout(page, 'ledger')

  // 帳戶列：點一下在原地展開金額和備註，再點一次收起來
  const panel = page.locator(`[id="${await account.getAttribute('aria-controls')}"]`)
  await account.tap()
  await page.waitForTimeout(EXPAND_MS)
  expect((await account.getAttribute('aria-expanded')) === 'true', '點了帳戶列沒有展開')
  expect((await height(panel)) > 0 && (await panel.getByRole('textbox').first().isVisible()), '帳戶列展開了但看不到金額欄位')
  await checkLayout(page, 'ledger_expanded')
  await account.tap()
  await page.waitForTimeout(EXPAND_MS)
  expect((await account.getAttribute('aria-expanded')) === 'false', '再點一次帳戶列沒有收起來')
  expect((await height(panel)) === 0, '帳戶列收起來之後面板還占著位置')

  await open(page, '/ledger?step=review')
  await page.getByRole('button', { name: '結好了' }).waitFor().catch(() => fail('第 3 步沒有「結好了」'))
  const card = page.getByRole('region', { name: '固定支出花在哪' })
  await card.evaluate((el) => el.scrollIntoView())
  expect((await card.getByRole('listitem').count()) > 1, '固定支出的圖沒有類別')
  await checkLayout(page, 'ledger_review')
}

/** 「花在哪」現在畫著的每一類和金額，照畫面上的順序。 */
const categoryTotals = (card: Locator) =>
  card.locator(':scope > ul > li > button').evaluateAll((buttons) =>
    buttons.map((b) => {
      const [name, amount] = b.firstElementChild!.firstElementChild!.children
      return { name: name.textContent!, amount: Number(amount.firstChild!.textContent!.replaceAll(',', '')) }
    }),
  )

/** 改分類之後畫面要在 2 秒內跟上（issue #18 那一類的毛病回來時會停 5 秒左右）；等不到就記一個問題。 */
async function until(page: Page, what: string, ok: () => Promise<boolean>) {
  for (let i = 0; i < 20; i++) {
    if (await ok()) return
    await page.waitForTimeout(100)
  }
  fail(what)
}

/** 打開一類、看店家、用抽屜改分類、復原、取新類別、改回照銀行分的。 */
async function chargesDrilldown(page: Page, card: Locator) {
  const category = (name: string) => card.getByRole('button', { name: new RegExp(`^${name}`) })
  // has 裡的 locator 是從 li 往下找的，所以不能從 card 開始
  const row = (name: string) => card.locator(':scope > ul > li').filter({ has: page.getByRole('button', { name: new RegExp(`^${name}`) }) })
  const editButton = (shop: string) => card.getByRole('button', { name: `改 ${shop} 的分類` })
  const dialog = page.getByRole('dialog')
  const status = page.getByRole('status')
  const pause = () => page.waitForTimeout(EXPAND_MS)
  const tap = async (l: Locator) => {
    await l.tap()
    await pause()
  }
  const toTop = (l: Locator) => l.evaluate((el) => el.scrollIntoView())
  const totalOf = async (name: string) => (await categoryTotals(card)).find((c) => c.name === name)?.amount
  const names = async () => (await categoryTotals(card)).map((c) => c.name)

  const market = '超市∕量販'
  const header = category(market)
  const panel = page.locator(`[id="${await header.getAttribute('aria-controls')}"]`)
  const edits = panel.getByRole('button', { name: /^改 / })

  await tap(header)
  expect((await header.getAttribute('aria-expanded')) === 'true' && (await height(panel)) > 0, '點了類別沒有展開')
  expect((await edits.count()) === 3, '超過 4 家店時應該先列 3 家')
  await toTop(row(market))
  await checkLayout(page, 'charges_open')
  await tap(header)
  expect((await height(panel)) === 0, '再點一次類別沒有收起來')
  await tap(header)

  const more = panel.getByRole('button', { name: /^其他 \d+ 家/ })
  await tap(more)
  expect((await edits.count()) === 6 && (await more.count()) === 0, '點了「其他 N 家」沒有列出全部的店')
  const unnamed = panel.getByRole('button', { name: /^銀行沒寫店名/ })
  await tap(unnamed)
  expect(await panel.getByText('銀行沒寫這 2 筆是哪家店，只有日期和金額').isVisible(), '點了「銀行沒寫店名」沒有打開')
  await unnamed.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await checkLayout(page, 'charges_unnamed')

  // 整類都沒寫店名：直接列出來，沒有「改」
  await tap(category('捐款'))
  expect((await height(panel)) === 0, '打開另一類，原來那一類沒有收起來')
  expect(await row('捐款').getByText('銀行沒寫這 2 筆是哪家店，只有日期和金額').isVisible(), '整類沒寫店名時看不到那幾筆')
  expect((await row('捐款').getByRole('button', { name: /^改 / }).count()) === 0, '沒寫店名的不該有「改」')

  await tap(header)
  expect((await edits.count()) === 3, '收起來再打開，「其他 N 家」沒有歸零')

  // 抽屜的三種關法，焦點回到「改」
  const shop = '虛構生鮮超市'
  const scrollY = () => page.evaluate(() => Math.round(window.scrollY))
  const openSheet = async (name = shop) => {
    await editButton(name).scrollIntoViewIfNeeded()
    const y = await scrollY()
    await tap(editButton(name))
    expect((await scrollY()) === y, `打開 ${name} 的抽屜時後面的頁面跳了（${y} → ${await scrollY()}）`)
    expect(await dialog.isVisible(), `點「改」之後沒有看到 ${name} 的抽屜`)
  }
  const closed = async (how: string) => {
    await pause()
    expect(!(await dialog.isVisible()), `${how}之後抽屜沒有關`)
  }
  await toTop(row(market)) // 截圖要看得到抽屜是從哪一類叫出來的
  await openSheet()
  expect(await dialog.evaluate((el) => el.contains(document.activeElement)), '抽屜打開後焦點沒有進去')
  expect(await dialog.getByRole('heading', { name: shop }).isVisible(), '抽屜的標題不是店名')
  expect(await dialog.getByText('改一次，這家店以前和以後的刷卡都照這樣分').isVisible(), '抽屜少了說明')
  expect((await dialog.getByRole('button', { name: /^照銀行分的/ }).count()) === 0, '沒改過的店不該有「照銀行分的」')
  expect(await dialog.getByRole('button', { name: '用這個' }).isDisabled(), '還沒打字，「用這個」應該不能按')
  await checkLayout(page, 'charges_sheet')
  await page.locator('[data-scrim]').tap({ position: { x: 20, y: 20 } })
  await closed('點旁邊暗掉的地方')
  expect(await editButton(shop).evaluate((el) => el === document.activeElement), '抽屜關了之後焦點沒有回到「改」')
  await openSheet()
  await dialog.getByRole('button', { name: '關閉' }).tap()
  await closed('按「關閉」')
  await openSheet()
  await page.keyboard.press('Escape')
  await closed('按 Escape ')
  await openSheet()
  await dialog.getByRole('button', { name: new RegExp(`^${market}`) }).tap()
  await closed('點現在這一類')

  const before = await categoryTotals(card)
  const amountOf = (name: string) => before.find((c) => c.name === name)!.amount
  const unchanged = async () => JSON.stringify(await categoryTotals(card)) === JSON.stringify(before)
  const shopAmount = 1580

  await openSheet()
  await dialog.getByRole('button', { name: '百貨', exact: true }).tap()
  await closed('選了類別')
  await status.getByText(`${shop} 改到「百貨」`).waitFor()
  await until(page, '改分類之後兩類的合計沒有跟著變', async () => (await totalOf(market)) === amountOf(market) - shopAmount && (await totalOf('百貨')) === amountOf('百貨') + shopAmount)
  expect((await names()).join() === before.map((c) => c.name).join(), '改分類之後類別換了位置')
  await toTop(row(market))
  await checkLayout(page, 'charges_changed')
  await status.getByRole('button', { name: '復原' }).tap()
  await until(page, '按「復原」之後合計沒有回來', unchanged)

  await openSheet()
  await dialog.getByLabel('取一個新類別').fill('訂閱')
  await dialog.getByRole('button', { name: '用這個' }).tap()
  await closed('取了新類別')
  await until(page, '新類別沒有出現在「花在哪」', async () => (await totalOf('訂閱')) === shopAmount)
  await openSheet('示範量販店')
  expect((await dialog.getByRole('button', { name: '訂閱', exact: true }).count()) === 1, '下一個抽屜的選項裡沒有新類別')
  await dialog.getByRole('button', { name: '關閉' }).tap()
  await closed('按「關閉」')
  await tap(category('訂閱'))
  await row('訂閱').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await checkLayout(page, 'charges_new_category')

  await openSheet()
  expect((await dialog.getByRole('button', { name: market, exact: true }).count()) === 0, '改過的店，銀行那一類不該在選項裡再列一次')
  await dialog.getByRole('button', { name: `照銀行分的（${market}）` }).tap()
  await closed('改回照銀行分的')
  await status.getByText(`${shop} 改回照銀行分的`).waitFor()
  await until(page, '改回照銀行分的之後合計沒有回來', async () => (await totalOf(market)) === amountOf(market) && (await totalOf('訂閱')) === 0)
  expect(await row('訂閱').getByText('都改到別類了，下次打開就不會再列這一類').isVisible(), '搬空的類別沒有說明')
  await row('訂閱').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await checkLayout(page, 'charges_back_to_bank')

  // 銀行分在 3 類的店：改之前先講；選「現在」這一類是把另外兩類的也收過來
  const spread = '假想大賣場'
  await tap(header)
  await openSheet(spread)
  expect(await dialog.getByText('這家店這個月分在 3 類，改了 3 筆會一起換').isVisible(), '抽屜沒有講這家店分在幾類')
  await checkLayout(page, 'charges_spread')
  await dialog.getByRole('button', { name: new RegExp(`^${market}`) }).tap()
  await closed('選了現在這一類')
  await status.getByText(`${spread} 的 3 筆改到「${market}」`).waitFor()
  await until(page, '分在 3 類的店改完沒有全部收過來', async () => (await totalOf(market)) === amountOf(market) + 640 + 350 && (await totalOf('百貨')) === amountOf('百貨') - 640 && (await totalOf('線上購物')) === 0)
  expect(await row(market).getByText('3 筆・你改過').isVisible(), '改完之後那家店不是 3 筆在同一類')
}

async function charges(page: Page) {
  screen = '記帳消費頁'
  console.log(screen)
  await open(page, '/ledger/charges')
  const card = page.getByRole('region', { name: '花在哪' })
  await card.waitFor().catch(() => fail('消費頁沒有「花在哪」'))
  expect(await page.getByText(/^刷了 [\d,]+$/).isVisible(), '消費頁沒有合計')
  await checkLayout(page, 'charges')
  await card.evaluate((el) => el.scrollIntoView())
  expect((await card.getByRole('listitem').count()) > 1, '「花在哪」沒有類別')
  await checkLayout(page, 'charges_categories')
  await chargesDrilldown(page, card)

  // 上個月、再回這個月，來回點 5 趟：只換網址參數的連結以前在正式 build 上常常點了不換頁（issue #18），點一次不一定遇得到
  const months = page.getByRole('navigation', { name: '換月份' })
  const older = months.getByRole('link', { name: /^‹/ })
  const newer = months.getByRole('link', { name: /›$/ })
  expect(await older.count(), '消費頁沒有往上個月的連結')
  for (let trip = 0; trip < 5; trip++) {
    await follow(page, older)
    await newer.waitFor().catch(() => fail('上個月那一頁沒有往下個月的連結'))
    if (trip === 0) await checkLayout(page, 'charges_past')
    await follow(page, newer)
  }
}

async function main() {
  if (!BASE) throw new Error('SHOTS_BASE_URL 沒有設：用 npm run check:webkit 跑，它會自己開 server')
  const secret = process.env.SESSION_SECRET
  if (!secret) throw new Error('SESSION_SECRET 沒有設（scripts/with-test-server.ts 會給一個）')
  mkdirSync(OUT_DIR, { recursive: true })
  execFileSync('npx', ['tsx', path.resolve(__dirname, 'seed-dev.ts')], { stdio: 'inherit', env: process.env })

  const browser = await webkit.launch()
  const newContext = async () => {
    const c = await browser.newContext({ ...devices['iPhone 14'], locale: 'zh-TW', timezoneId: 'Asia/Taipei' })
    // tsx 會把函式包一層 __name()，送進頁面執行的 layoutProblems 也是；頁面裡沒有這個函式，補一個
    await c.addInitScript('globalThis.__name = (f) => f')
    return c
  }

  await loginScreen(await newContext())

  // WebKit 沒有虛擬 passkey：用 server 同一把 SESSION_SECRET 簽一張 session，只對這個測試用的 server 有效
  const context = await newContext()
  await context.addCookies([{ name: SESSION_COOKIE, value: await signSession(secret, new Date()), url: BASE }])
  await context.addInitScript(() => localStorage.setItem('welcome-done', '1'))
  for (const run of [huntList, huntMap, monthClose, charges]) {
    const page = await context.newPage()
    page.setDefaultTimeout(10_000)
    watch(page)
    const before = failures.length
    await run(page).catch((e) => fail(`走到一半停了：${e instanceof Error ? e.message.split('\n')[0] : e}`))
    // 出問題時留下當時停在哪、畫面上有什麼，才分得出是畫面壞了還是資料不對
    if (failures.length > before) {
      const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 200)).catch(() => '（讀不到畫面）')
      console.log(`  ${screen} 出問題時停在 ${page.url().replace(BASE, '')}，畫面開頭：${text}`)
      await page.screenshot({ path: path.join(OUT_DIR, `webkit_failed_${run.name}.png`), fullPage: true }).catch(() => {})
    }
    await page.close()
  }
  await browser.close()

  if (failures.length) {
    console.error(`\ncheck:webkit：WebKit（iPhone）上有 ${failures.length} 個問題`)
    for (const f of failures) console.error(`  ✗ ${f}`)
    console.error(`截圖在 ${OUT_DIR}/webkit_*.png`)
    process.exit(1)
  }
  console.log(`\ncheck:webkit：WebKit（iPhone）上 5 個畫面都過了。截圖在 ${OUT_DIR}/webkit_*.png`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
