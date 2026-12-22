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

async function shoot(page: Page, name: string, fullPage = false) {
  await page.evaluate(() => document.fonts.ready)
  const file = path.join(OUT_DIR, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
  console.log(file)
}

async function open(page: Page, p: string) {
  await page.goto(`${BASE}${p}`, { waitUntil: 'networkidle' })
  // Next 開發模式右下角的「N」圖示不是 app 的一部分，截圖時藏起來
  await page.addStyleTag({ content: 'nextjs-portal { display: none !important }' })
}

// 記帳的畫面狀態：這個月（第 1 步全部沿用上月、一列展開、加一個、改完金額、復原小條疊在步驟列上、頁尾、第 2 步、第 3 步、結好了）、走勢（一般、只有一個點、空）、
// 過去的月份（結好了、淨值為負、有返回）、固定支出（一般、展開、改金額、不付了、頁尾、空）、還沒有帳戶
async function ledgerStates(page: Page) {
  seed()
  await open(page, '/ledger')
  // dev server 若接在正式資料庫上，這裡看不到假資料，立刻停下來，不存任何截圖
  if (!(await page.getByText('甲銀行活存').count())) {
    throw new Error('/ledger 沒有假資料：dev server 沒有接在測試資料庫上（見 .env.example）')
  }
  await shoot(page, 'ledger_step_assets')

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

  // 復原小條和步驟列同時在：小條在步驟列上面，兩個都點得到
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_undo_over_stepbar')
  const undoBox = await page.getByRole('status').getByText('已改金額').boundingBox()
  const barBox = await page.getByRole('button', { name: '下一步：負債' }).boundingBox()
  if (!undoBox || !barBox || undoBox.y + undoBox.height > barBox.y) throw new Error('復原小條沒有在步驟列上面')
  await page.waitForTimeout(5600) // 復原小條 5 秒後收起

  // 頁尾：最後一列、步驟列、底部導覽，誰也沒蓋住誰
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'ledger_step_assets_bottom')

  // 換步驟只改網址（?step=），不回伺服器
  await page.getByRole('button', { name: '下一步：負債' }).click()
  await page.waitForURL(/step=liabilities/)
  await shoot(page, 'ledger_step_liabilities')
  await shoot(page, 'ledger_loan_link')

  // 甲信貸有連結（連結在列的按鈕外面）；乙信貸只有「原貸」小字、沒有連結
  const loanA = page.locator('li', { has: page.getByRole('button', { name: /^甲信貸/ }) })
  const link = loanA.getByRole('link', { name: '到銀行查' })
  const attrs = await link.evaluate((a: HTMLAnchorElement) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel, inButton: !!a.closest('button') }))
  if (attrs.href !== 'https://example.com/loan-a' || attrs.target !== '_blank' || attrs.rel !== 'noopener noreferrer' || attrs.inButton) {
    throw new Error(`到銀行查的連結不對：${JSON.stringify(attrs)}`)
  }
  const loanB = page.locator('li', { has: page.getByRole('button', { name: /^乙信貸/ }) })
  // 貸款的三格：填好的寫答案，沒填的寫欄位名稱和「待填」；跟家人借（借款）不顯示
  const loanC = page.locator('li', { has: page.getByRole('button', { name: /^丙學貸/ }) })
  const phone = page.locator('li', { has: page.getByRole('button', { name: /^手機分期/ }) })
  const family = page.locator('li', { has: page.getByRole('button', { name: /^跟家人借/ }) })
  const cell = (row: typeof loanA, name: RegExp) => row.getByRole('button', { name })
  const expected: [typeof loanA, RegExp[]][] = [
    [loanA, [/^已還 \d+%$/, /^剩下 \d+ 期$/, /^還清 2031\/02$/]],
    [loanB, [/^已還 \d+%$/, /^總共幾期 待填$/, /^第一期 待填$/]],
    [loanC, [/^原貸金額 待填$/, /^總共幾期 待填$/, /^第一期 待填$/]],
    [phone, [/^原貸金額 待填$/, /^剩下 \d+ 期$/, /^還清 2027\/08$/]],
  ]
  for (const [row, names] of expected) {
    for (const name of names) if ((await cell(row, name).count()) !== 1) throw new Error(`貸款的三格不對：少了 ${name}`)
  }
  if (await family.getByRole('button', { name: /^(已還|原貸金額)/ }).count()) throw new Error('借款不該有還款進度')
  if (await loanB.getByRole('link').count()) throw new Error('乙信貸不該有連結')
  if (!(await loanB.getByText('原貸 500,000').count())) throw new Error('乙信貸少了「原貸 500,000」')
  await cell(loanB, /^總共幾期/).click() // 點哪一格，游標就在哪一欄
  await page.waitForTimeout(450)
  if (!(await loanB.getByLabel('總共幾期').evaluate((el) => el === document.activeElement))) throw new Error('點「總共幾期」後游標不在那一欄')
  await shoot(page, 'ledger_loan_expanded')
  // 填期數與第一期：離開輸入框就存，三格跟著換
  await loanB.getByLabel('總共幾期').fill('0')
  await loanB.getByLabel('原貸金額').focus()
  await loanB.getByText('期數要寫 1 到 600 的整數，例如 84').waitFor()
  await shoot(page, 'ledger_loan_term_invalid')
  await loanB.getByRole('button', { name: '好了' }).click()
  if (!(await loanB.getByLabel('總共幾期').isVisible())) throw new Error('有錯的時候「好了」不該收起來')
  await loanB.getByLabel('總共幾期').fill('60')
  await loanB.getByLabel('第一期是哪個月').fill('2026-01')
  await loanB.getByLabel('原貸金額').focus()
  await cell(loanB, /^剩下 49 期$/).waitFor()
  await cell(loanB, /^還清 2030\/12$/).waitFor()
  await loanB.evaluate((el) => el.scrollIntoView({ block: 'start' })) // 列頭與進度那行都在畫面裡
  await page.evaluate(() => window.scrollBy(0, -80))
  await shoot(page, 'ledger_loan_progress_filled')
  await page.getByRole('button', { name: '復原' }).click()
  await cell(loanB, /^第一期 待填$/).waitFor()
  await loanB.getByLabel('查詢網址').fill('javascript:alert(1)')
  await loanB.getByLabel('原貸金額').focus() // 離開網址框就檢查
  await loanB.getByText('網址要用 https:// 開頭').waitFor()
  if (await loanB.getByRole('link').count()) throw new Error('不合法的網址不該變成連結')
  await shoot(page, 'ledger_loan_invalid')
  await loanB.getByLabel('查詢網址').fill('')
  await loanB.getByRole('button', { name: '好了' }).click()
  await page.waitForTimeout(450)
  if (await loanB.getByLabel('查詢網址').isVisible()) throw new Error('「好了」沒有收起來')
  await page.getByRole('button', { name: '下一步：看結果' }).click()
  await page.waitForURL(/step=review/)
  await shoot(page, 'ledger_step_review')

  await page.getByRole('button', { name: '結好了' }).click()
  await page.getByRole('status').getByText('這個月結好了').waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(450)
  await shoot(page, 'ledger_closed')
  await shoot(page, 'ledger_closed_full', true)

  // 結好的月份：信貸在所有資產下面，頂端算式的「負債」直接跳過去
  await page.waitForTimeout(5600) // 復原小條 5 秒後收起
  await page.getByRole('link', { name: '負債' }).click()
  const side = await page.getByRole('region', { name: '負債' }).boundingBox()
  if (!side || side.y < 0 || side.y > 48) throw new Error('點「負債」沒有跳到負債那一夾')
  await shoot(page, 'ledger_jump_liabilities')
  await cell(loanC, /^原貸金額/).click()
  await page.waitForTimeout(450)
  const original = loanC.getByLabel('原貸金額')
  if (!(await original.evaluate((el) => el === document.activeElement))) throw new Error('點「原貸金額」後游標不在那一欄')
  await original.click({ trial: true }) // 真的看得到、點得到
  await shoot(page, 'ledger_loan_editing')
  await cell(loanC, /^貸款資料$/).click() // 箭頭收起
  await page.waitForTimeout(450)
  if (await original.isVisible()) throw new Error('箭頭沒有收起貸款資料')
  // 借款沒有三格，從這個月的面板打開貸款資料
  await family.getByRole('button', { name: /^跟家人借/ }).click()
  await family.getByRole('button', { name: '填貸款資料' }).click()
  await page.waitForTimeout(450)
  await family.getByLabel('總共幾期').click({ trial: true })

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
