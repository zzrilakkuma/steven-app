// 390 寬手機截圖：npm run shots -- /hunt /saved
// 記帳的各種狀態：npm run shots -- --ledger（會重寫測試資料庫的假資料，見 seed-dev.ts）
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

// 記帳的畫面狀態：全部沿用上月、一列展開、加一個、改完金額（復原小條）、頁尾、結好了（復原小條）、過去的月份（結好了、淨值為負）、還沒有帳戶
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

  await open(page, '/ledger?month=2026-10')
  await shoot(page, 'ledger_past_negative')

  seed('--ledger-empty')
  await open(page, '/ledger')
  await shoot(page, 'ledger_empty')

  seed() // 留一份完整的假資料給之後看畫面
}

async function main() {
  if (targets.length === 0 && !ledger) {
    console.error('usage: npm run shots -- /path [/path2 ...] [--fresh]   或   npm run shots -- --ledger')
    process.exit(1)
  }
  mkdirSync(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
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
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
