// npm run e2e:passkey：用虛擬 authenticator 走一遍 passkey 登入，再走一遍備用的密碼登入。
// 每一步存一張 390 寬截圖到 .superpowers/shots/passkey-e2e/。
// 不負責啟動 server；dev server 必須跑在測試資料庫（見 .env.example），絕不能指向 DATABASE_URL。
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { addVirtualAuthenticator, registerPasskey, type VirtualAuthenticator } from './passkeyLogin'

const ENV_LOCAL = path.resolve(__dirname, '../.env.local')
if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)

const BASE = (process.env.SHOTS_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const PASSWORD = process.env.DEV_LOGIN_PASSWORD
const ALERT = '[role=alert]'
const SHOTS = path.resolve(__dirname, '../.superpowers/shots/passkey-e2e')

async function shot(page: Page, name: string) {
  await page.waitForLoadState('networkidle')
  await page.locator('h1').first().waitFor({ timeout: 15_000 })
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important }' })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}

let failures = 0
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : detail ? `  (${detail})` : ''}`)
  if (!ok) failures++
}

async function newPage(browser: Browser): Promise<{ context: BrowserContext; page: Page; authenticator: VirtualAuthenticator }> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-TW' })
  const page = await context.newPage()
  const authenticator = await addVirtualAuthenticator(context, page)
  return { context, page, authenticator }
}

const path_ = (page: Page) => new URL(page.url()).pathname

async function main() {
  if (!PASSWORD) throw new Error('DEV_LOGIN_PASSWORD is not set (see .env.example)')
  mkdirSync(SHOTS, { recursive: true })
  const browser = await chromium.launch()
  try {
    const { context, page, authenticator } = await newPage(browser)

    // 1. 沒登入開 /hunt 會被送去 /login
    await page.goto(`${BASE}/hunt`)
    check('1 unauthenticated /hunt redirects to /login', path_(page) === '/login', page.url())
    await shot(page, '1-login')

    // 2. 密碼錯：顯示「密碼不對」，不建任何東西
    await page.goto(`${BASE}/login/setup`)
    await page.getByLabel('設定密碼').fill(`${PASSWORD}-wrong`)
    await page.getByRole('button', { name: '建立 passkey' }).click()
    await page.locator(ALERT, { hasText: '密碼不對' }).waitFor({ timeout: 10_000 })
    const invalid = await page.getByLabel('設定密碼').getAttribute('aria-invalid')
    check('2 wrong password shows 密碼不對 and stays on setup', path_(page) === '/login/setup' && invalid === 'true')
    await shot(page, '2-setup-wrong-password')
    const cookiesAfterWrong = (await context.cookies()).map((c) => c.name)
    check('2 wrong password creates no credential', (await authenticator.credentialCount()) === 0)
    check('2 wrong password sets no session or challenge cookie', !cookiesAfterWrong.includes('sa_session') && !cookiesAfterWrong.includes('sa_challenge'), cookiesAfterWrong.join(','))

    // 3. 密碼對：建立 passkey，進到 /hunt
    await registerPasskey(page, BASE, PASSWORD)
    check('3 correct password creates a passkey and lands on /hunt', path_(page) === '/hunt', page.url())
    check('3 the authenticator now holds one credential', (await authenticator.credentialCount()) === 1)
    await shot(page, '3-after-setup')

    // 4. 只清 session cookie，用 passkey 解鎖回到 /hunt
    const keep = (await context.cookies()).filter((c) => c.name !== 'sa_session')
    await context.clearCookies()
    await context.addCookies(keep)
    await page.goto(`${BASE}/hunt`)
    check('4 without the session cookie /hunt asks for login', path_(page) === '/login', page.url())
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/hunt', { timeout: 15_000 }),
      page.getByRole('button', { name: '用 passkey 解鎖' }).click(),
    ]).catch(() => undefined)
    check('4 用 passkey 解鎖 lands back on /hunt', path_(page) === '/hunt', page.url())
    await shot(page, '4-after-unlock')

    // 4b. 設定頁的登出：回到 /login，/hunt 又要登入
    await page.evaluate(() => localStorage.setItem('welcome-done', '1'))
    await page.goto(`${BASE}/settings`)
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/login', { timeout: 15_000 }),
      page.getByRole('button', { name: '登出' }).click(),
    ]).catch(() => undefined)
    check('4b 登出 lands on /login', path_(page) === '/login', page.url())
    await page.goto(`${BASE}/hunt`)
    check('4b after 登出 /hunt asks for login', path_(page) === '/login', page.url())
    await context.close()

    // 5. 全新的瀏覽器環境沒有 credential：解鎖失敗，留在 /login
    const fresh = await newPage(browser)
    await fresh.page.goto(`${BASE}/login`)
    await fresh.page.getByRole('button', { name: '用 passkey 解鎖' }).click()
    const shown = await fresh.page
      .locator(ALERT, { hasText: '沒解開，再試一次' })
      .waitFor({ timeout: 15_000 })
      .then(() => true, () => false)
    check('5 no credential: 沒解開，再試一次 and stays on /login', shown && path_(fresh.page) === '/login', fresh.page.url())
    await shot(fresh.page, '5-unlock-no-credential')

    // 6. 備用：passkey 用不了，從登入畫面改用密碼，不建 passkey
    await fresh.page.getByRole('link', { name: 'passkey 用不了？用密碼登入' }).click()
    await fresh.page.waitForURL((u) => u.pathname === '/login/password', { timeout: 15_000 })
    check('6 the login screen links to /login/password', path_(fresh.page) === '/login/password', fresh.page.url())
    await shot(fresh.page, '6-password')
    await fresh.page.getByLabel('設定密碼').fill(`${PASSWORD}-wrong`)
    await fresh.page.getByRole('button', { name: '登入', exact: true }).click()
    await fresh.page.locator(ALERT, { hasText: '密碼不對' }).waitFor({ timeout: 10_000 })
    const pwCookies = (await fresh.context.cookies()).map((c) => c.name)
    check('6 wrong password shows 密碼不對 and sets no session', path_(fresh.page) === '/login/password' && !pwCookies.includes('sa_session'), pwCookies.join(','))
    await shot(fresh.page, '6-password-wrong')
    await fresh.page.getByLabel('設定密碼').fill(PASSWORD)
    await Promise.all([
      fresh.page.waitForURL((u) => u.pathname === '/hunt', { timeout: 15_000 }),
      fresh.page.getByRole('button', { name: '登入', exact: true }).click(),
    ]).catch(() => undefined)
    check('6 right password lands on /hunt', path_(fresh.page) === '/hunt', fresh.page.url())
    check('6 password login creates no credential', (await fresh.authenticator.credentialCount()) === 0)
    await shot(fresh.page, '6-after-password-login')
    await fresh.context.close()

    // 7. 密碼登入保留原本要去的頁
    const deep = await newPage(browser)
    await deep.page.goto(`${BASE}/ledger`)
    await deep.page.getByRole('link', { name: 'passkey 用不了？用密碼登入' }).click()
    await deep.page.getByLabel('設定密碼').fill(PASSWORD)
    await Promise.all([
      deep.page.waitForURL((u) => u.pathname === '/ledger', { timeout: 15_000 }),
      deep.page.getByRole('button', { name: '登入', exact: true }).click(),
    ]).catch(() => undefined)
    check('7 password login returns to the page it came from', path_(deep.page) === '/ledger', deep.page.url())
    await deep.context.close()
  } finally {
    await browser.close()
  }
  if (failures > 0) {
    console.error(`${failures} assertion(s) failed`)
    process.exit(1)
  }
  console.log('all passkey e2e assertions passed')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
