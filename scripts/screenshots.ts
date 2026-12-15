// 390 寬手機截圖：npm run shots -- /hunt /saved
// 不負責啟動 server；dev server 要自己用測試資料庫跑（見 .env.example）。
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

const ENV_LOCAL = path.resolve(__dirname, '../.env.local')
if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)

const BASE = (process.env.SHOTS_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const OUT_DIR = path.resolve(__dirname, '../.superpowers/shots')

const args = process.argv.slice(2)
const fresh = args.includes('--fresh')
const targets = args.filter((a) => !a.startsWith('--'))

// /hunt?focus=3 -> hunt_focus-3
const nameOf = (p: string) => p.replace(/^\/+/, '').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'root'

async function main() {
  if (targets.length === 0) {
    console.error('usage: npm run shots -- /path [/path2 ...] [--fresh]')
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

  // 登入頁還沒做時直接略過；有了才用 DEV_LOGIN_PASSWORD 登入
  const loginRes = await page.goto(`${BASE}/login`).catch(() => null)
  if (loginRes?.status() === 200 && process.env.DEV_LOGIN_PASSWORD) {
    await page.fill('input[type=password]', process.env.DEV_LOGIN_PASSWORD)
    await Promise.all([page.waitForURL((u) => !u.pathname.startsWith('/login')), page.keyboard.press('Enter')])
  }

  // 預設標記已看過開始用說明（WelcomeGate 才不會轉去 /welcome）；--fresh 保留首次使用的樣子
  if (!fresh) await page.evaluate(() => localStorage.setItem('welcome-done', '1'))

  for (const p of targets) {
    await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    const file = path.join(OUT_DIR, `${nameOf(p)}.png`)
    await page.screenshot({ path: file })
    console.log(file)
  }
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
