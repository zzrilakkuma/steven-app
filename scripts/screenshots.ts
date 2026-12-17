// 390 寬手機截圖：npm run shots -- /hunt /saved
// 記帳的各種狀態：npm run shots -- --ledger（會重寫測試資料庫的假資料，見 seed-dev.ts）
// 只看月結流程：npm run shots -- --close（一樣會重寫假資料）
// 不負責啟動 server；dev server 要自己用測試資料庫跑（見 .env.example）。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Page } from 'playwright'
import { addVirtualAuthenticator, registerPasskey } from './passkeyLogin'

const ENV_LOCAL = path.resolve(__dirname, '../.env.local')
if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)

const BASE = (process.env.SHOTS_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const OUT_DIR = path.resolve(__dirname, '../.superpowers/shots')

const args = process.argv.slice(2)
const fresh = args.includes('--fresh')
const ledger = args.includes('--ledger')
const closeFlow = args.includes('--close')
const targets = args.filter((a) => !a.startsWith('--'))

// /hunt?focus=3 -> hunt_focus-3
const nameOf = (p: string) => p.replace(/^\/+/, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'root'

// seed-dev.ts 只寫 DATABASE_URL_TEST（freshTestDb 的防呆）；這裡只負責叫它重寫
function seed(...flags: string[]) {
  execFileSync('npx', ['tsx', path.resolve(__dirname, 'seed-dev.ts'), ...flags], { stdio: 'inherit', env: process.env })
}

async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready)
  const file = path.join(OUT_DIR, `${name}.png`)
  await page.screenshot({ path: file })
  console.log(file)
}

async function open(page: Page, p: string) {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
  // Next 開發模式右下角的「N」圖示不是 app 的一部分，截圖時藏起來
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important }' })
}

// 記帳的畫面狀態：這個月（全部沿用上月、一列展開、加一個、改完金額、頁尾、結好了）、走勢（一般、只有一個點、空）、
// 過去的月份（結好了、淨值為負、有返回）、固定支出（一般、展開、改金額、不付了、頁尾、空）、還沒有帳戶
async function ledgerStates(page: Page) {
  seed()
  await open(page, '/ledger')
  // dev server 若接在正式資料庫上，這裡看不到假資料，立刻停下來，不存任何截圖
  if (!(await page.getByText('甲銀行活存').count())) {
    throw new Error('/ledger 沒有假資料：dev server 沒有接在測試資料庫上（見 .env.example）')
  }
  await shoot(page, 'ledger_carried')

  await page.getByRole('button', { name: /^乙銀行薪轉戶/ }).click()
  await page.waitForTimeout(450) // 展開 300ms
  await shoot(page, 'ledger_expanded')

  await page.getByRole('button', { name: /^乙銀行薪轉戶/ }).click()
  await page.getByRole('button', { name: '加一個' }).nth(3).click() // 加密貨幣那組
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_add')
  await page.getByRole('button', { name: '算了' }).click()

  const bank = page.locator('li', { has: page.getByRole('button', { name: /^甲銀行活存/ }) })
  await bank.getByRole('button', { name: /^甲銀行活存/ }).click()
  await bank.getByLabel('這個月的金額').fill('131500')
  await bank.getByLabel('備註').focus() // 離開金額框就存
  await page.getByRole('status').getByText('已改金額').waitFor()
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_saved')
  await bank.getByRole('button', { name: /^甲銀行活存/ }).click() // 收起
  await page.waitForTimeout(5600) // 復原小條 5 秒後收起，不然它會蓋住頁尾

  // 頁尾：最後一列、「結好了」、底部導覽，誰也沒蓋住誰
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'ledger_bottom')

  await page.getByRole('button', { name: '結好了' }).click()
  await page.getByRole('status').getByText('這個月結好了').waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_closed')

  // 走勢：十三個月、有空檔、淨值正負都有；點一個月進那個月（左上有返回），再返回走勢
  await open(page, '/ledger/trend')
  await shoot(page, 'ledger_trend')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'ledger_trend_bottom')
  await page.getByRole('link', { name: /^2026\/10/ }).click()
  await page.getByRole('heading', { name: '2026/10' }).waitFor()
  await shoot(page, 'ledger_past_negative') // 過去的月份：左上返回、切換標在「走勢」、淨值為負
  await page.getByRole('link', { name: '返回走勢' }).click()
  await page.waitForURL(/\/ledger\/trend$/)
  // 底部導覽進來的當月沒有返回
  await page.getByRole('link', { name: '這個月' }).click()
  await page.waitForURL(/\/ledger$/)
  await page.waitForLoadState('networkidle')
  if (await page.getByRole('link', { name: '返回走勢' }).count()) throw new Error('當月不該有返回走勢')

  // 固定支出：一般、一列展開、改金額（之前的金額留在小字）、不付了
  await open(page, '/ledger/monthly')
  await shoot(page, 'ledger_monthly')
  const stream = page.locator('li', { has: page.getByRole('button', { name: /^影音串流/ }) })
  await stream.getByRole('button', { name: /^影音串流/ }).click()
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_monthly_expanded')
  await stream.getByLabel('每月金額').fill('135')
  await stream.getByLabel('扣款帳戶').focus() // 離開金額框就存
  await page.getByRole('status').getByText('已改金額').waitFor()
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_monthly_saved')
  await page.waitForTimeout(5600)
  await stream.getByRole('button', { name: '不付了' }).click()
  await page.getByRole('status').getByText('已設成不付了').waitFor()
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_monthly_stopped')
  await page.getByRole('button', { name: '復原' }).click()
  await page.waitForTimeout(1500)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'ledger_monthly_bottom') // 頁尾：已結束的一組（變淡）

  seed('--ledger-long') // 50 個點：圖要讀得出來
  await open(page, '/ledger/trend')
  await shoot(page, 'ledger_trend_50')

  seed('--ledger-one')
  await open(page, '/ledger/trend')
  await shoot(page, 'ledger_trend_one')

  seed('--ledger-empty')
  await open(page, '/ledger')
  await shoot(page, 'ledger_empty')
  await open(page, '/ledger/trend')
  await shoot(page, 'ledger_trend_empty')
  await open(page, '/ledger/monthly')
  await shoot(page, 'ledger_monthly_empty')

  await closeStates(page) // 結尾會留一份完整的假資料給之後看畫面
}

// 月結流程（/ledger/close）：入口、資產（改金額後復原小條坐在底部那條上面）、負債、固定支出、總結（結之前、頁尾、結好了）、
// 還沒有帳戶。換步驟要回到頁頂；流程裡沒有底部導覽。
async function closeStates(page: Page) {
  seed()
  await open(page, '/ledger')
  if (!(await page.getByText('甲銀行活存').count())) {
    throw new Error('/ledger 沒有假資料：dev server 沒有接在測試資料庫上（見 .env.example）')
  }
  await shoot(page, 'close_entry')
  await page.getByRole('link', { name: '一步一步結' }).click()
  await page.waitForURL(/\/ledger\/close$/)
  await page.getByRole('heading', { name: /^資產共/ }).waitFor()
  if (await page.getByRole('navigation', { name: '主要導覽' }).count()) throw new Error('月結流程不該有底部導覽')
  await shoot(page, 'close_assets')

  const bank = page.locator('li', { has: page.getByRole('button', { name: /^甲銀行活存/ }) })
  await bank.getByRole('button', { name: /^甲銀行活存/ }).click()
  await bank.getByLabel('這個月的金額').fill('131500')
  await bank.getByLabel('備註').focus() // 離開金額框就存
  await page.getByRole('status').getByText('已改金額').waitFor()
  await page.waitForTimeout(450)
  await shoot(page, 'close_assets_saved')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(5600) // 復原小條收起
  await shoot(page, 'close_assets_bottom') // 頁尾：最後一組沒被底部那條蓋住

  await page.getByRole('link', { name: '下一步：負債' }).click()
  await page.getByRole('heading', { name: /^負債共/ }).waitFor()
  await page.waitForTimeout(300)
  if ((await page.evaluate(() => window.scrollY)) !== 0) throw new Error('換步驟後沒有回到頁頂')
  await shoot(page, 'close_liabilities')

  await page.getByRole('link', { name: '下一步：固定支出' }).click()
  await page.getByRole('heading', { name: /^每月共/ }).waitFor()
  await shoot(page, 'close_monthly')

  await page.getByRole('link', { name: '下一步：總結' }).click()
  await page.getByRole('button', { name: '結好了' }).waitFor()
  await shoot(page, 'close_summary')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'close_summary_bottom')

  await page.getByRole('button', { name: '結好了' }).click()
  await page.getByRole('status').getByText('這個月結好了').waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(450)
  await shoot(page, 'close_closed')
  await page.getByText('回這個月', { exact: true }).click() // 底部那顆（左上的返回也叫這個名字）
  await page.waitForURL(/\/ledger$/)
  await page.waitForLoadState('networkidle')
  if (await page.getByRole('link', { name: '一步一步結' }).count()) throw new Error('結好了之後不該還有流程入口')

  seed('--ledger-empty')
  await open(page, '/ledger/close')
  await shoot(page, 'close_empty')
  await open(page, '/ledger/close?step=summary')
  await shoot(page, 'close_summary_empty')

  seed() // 留一份完整的假資料給之後看畫面
}

async function main() {
  if (targets.length === 0 && !ledger && !closeFlow) {
    console.error('usage: npm run shots -- /path [/path2 ...] [--fresh]   或   npm run shots -- --ledger   或   npm run shots -- --close')
    process.exit(1)
  }
  mkdirSync(OUT_DIR, { recursive: true })
  // SHOTS_CHROMIUM：機器上的 Chromium 跟專案的 Playwright 版本對不上時，指到那個執行檔
  const browser = await chromium.launch({ executablePath: process.env.SHOTS_CHROMIUM || undefined })
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
  })
  const page = await context.newPage()

  // 用虛擬 passkey 經 /login/setup 登入（需要 DEV_LOGIN_PASSWORD）
  const password = process.env.DEV_LOGIN_PASSWORD
  if (!password) throw new Error('DEV_LOGIN_PASSWORD is not set (see .env.example)')
  await addVirtualAuthenticator(context, page)
  await registerPasskey(page, BASE, password)

  // 預設標記已看過開始用說明（WelcomeGate 才不會轉去 /welcome）；--fresh 保留首次使用的樣子
  if (!fresh) await page.evaluate(() => localStorage.setItem('welcome-done', '1'))

  for (const p of targets) {
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
    await shoot(page, nameOf(p))
  }
  if (ledger) await ledgerStates(page)
  else if (closeFlow) await closeStates(page)
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
