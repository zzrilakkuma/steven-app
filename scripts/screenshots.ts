// 390 寬手機截圖：npm run shots -- /hunt /saved
// 記帳的各種狀態：npm run shots -- --ledger（會重寫測試資料庫的假資料，見 seed-dev.ts）
// 只看貸款走勢圖的狀態：npm run shots -- --payoff（也會重寫假資料）
// 只看「固定支出花在哪」的狀態：npm run shots -- --spending（也會重寫假資料）
// 只看「消費」的狀態：npm run shots -- --charges（也會重寫假資料）
// 只看物件地圖的狀態：npm run shots -- --map（也會重寫假資料；會連到 OpenStreetMap 抓圖磚）
// npm run shots 會自己開一個接測試資料庫的 dev server，跑完就關（scripts/with-test-server.ts）。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { chromium, type Page } from 'playwright'
import { SESSION_COOKIE } from '../lib/auth/session'
import { addVirtualAuthenticator, registerPasskey } from './passkeyLogin'

const ENV_LOCAL = path.resolve(__dirname, '../.env.local')
if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)

const BASE = (process.env.SHOTS_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const OUT_DIR = path.resolve(__dirname, '../.superpowers/shots')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'zh-TW', timezoneId: 'Asia/Taipei', hasTouch: true }

const args = process.argv.slice(2)
const fresh = args.includes('--fresh')
const ledger = args.includes('--ledger')
const payoff = args.includes('--payoff')
const map = args.includes('--map')
const spending = args.includes('--spending')
const charges = args.includes('--charges')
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
  if (await page.getByText('待填').count()) throw new Error('負債列不該再有「待填」')
  if (await loanB.getByRole('link').count()) throw new Error('乙信貸不該有連結')
  if (!(await loanB.getByText('原貸 500,000').count())) throw new Error('乙信貸少了「原貸 500,000」')
  // 貸款資料收在每月面板裡，要改才打開
  const openTerms = async (row: typeof loanA, name: RegExp) => {
    await row.getByRole('button', { name }).click()
    await row.getByRole('button', { name: '貸款資料' }).click()
    await page.waitForTimeout(450)
  }
  await openTerms(loanB, /^乙信貸/)
  await shoot(page, 'ledger_loan_expanded')
  // 填期數與第一期：離開輸入框就存，三格跟著換
  await loanB.getByLabel('總共幾期').fill('0')
  await loanB.getByLabel('原貸金額').focus()
  await loanB.getByText('期數要寫 1 到 600 的整數，例如 84').waitFor()
  await shoot(page, 'ledger_loan_term_invalid')
  await loanB.getByRole('button', { name: '好了' }).click()
  if (!(await loanB.getByLabel('總共幾期').isVisible())) throw new Error('有錯的時候「好了」不該收起來')
  await loanB.getByLabel('查詢網址').fill('javascript:alert(1)')
  await loanB.getByLabel('總共幾期').fill('')
  await loanB.getByLabel('原貸金額').focus() // 離開網址框就檢查
  await loanB.getByText('網址要用 https:// 開頭').waitFor()
  if (await loanB.getByRole('link').count()) throw new Error('不合法的網址不該變成連結')
  await shoot(page, 'ledger_loan_invalid')
  await loanB.getByLabel('查詢網址').fill('')
  await loanB.getByRole('button', { name: '好了' }).click()
  await page.waitForTimeout(450)
  if (await loanB.getByLabel('查詢網址').isVisible()) throw new Error('「好了」沒有收起來')

  // 貸款餘額填得比上個月多：列下面問一句，改回比上個月少就不問了
  const amountB = loanB.getByLabel('這個月的金額')
  const riseAsk = loanB.getByText('比上個月多 421,000，確定嗎？')
  await loanB.getByRole('button', { name: /^乙信貸/ }).click()
  await amountB.fill('841000')
  await amountB.blur()
  await riseAsk.waitFor()
  await page.getByRole('status').getByText('已改金額').waitFor()
  await shoot(page, 'ledger_loan_rise_expanded')
  await loanB.getByRole('button', { name: /^乙信貸/ }).click()
  await page.waitForTimeout(5600) // 復原小條 5 秒後收起
  await shoot(page, 'ledger_loan_rise')
  await page.reload({ waitUntil: 'networkidle' })
  await riseAsk.waitFor() // 重新整理後還在：是從存好的金額算的
  await loanB.getByRole('button', { name: /^乙信貸/ }).click()
  await amountB.fill('410000')
  await amountB.blur()
  await riseAsk.waitFor({ state: 'detached' })
  await loanB.getByRole('button', { name: /^乙信貸/ }).click()
  await page.waitForTimeout(450)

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
  const loanC = page.locator('li', { has: page.getByRole('button', { name: /^丙學貸/ }) }).filter({ has: page.getByLabel('這個月的金額') })
  await openTerms(loanC, /^丙學貸/)
  await loanC.getByLabel('總共幾期').click({ trial: true }) // 真的看得到、點得到
  await loanC.getByRole('button', { name: '好了' }).click()

  // 走勢：十三個月、有空檔、淨值正負都有；點一個月進那個月（左上有返回），再返回走勢
  await open(page, '/ledger/trend')
  await shoot(page, 'ledger_trend')
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(300)
  await shoot(page, 'ledger_trend_bottom')
  await page.getByRole('link', { name: /^2026\/10/ }).click()
  await page.getByRole('heading', { name: '2026/10', exact: true }).waitFor()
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

// 貸款走勢圖：還沒結（一行）、結好了、選一筆、有一筆太新、只結過一個月、全部還清
async function payoffStates(page: Page) {
  const closeThisMonth = async () => {
    await open(page, '/ledger?step=review')
    await page.getByRole('button', { name: '結好了' }).click()
    await page.getByRole('region', { name: '貸款' }).first().waitFor()
    await page.waitForTimeout(5600) // 復原小條 5 秒後收起
    await page.evaluate(() => window.scrollTo(0, 0))
  }
  const expectText = async (text: string | RegExp) => {
    if (!(await page.getByText(text).count())) throw new Error(`貸款走勢圖少了「${text}」`)
  }

  seed()
  await open(page, '/ledger')
  if (!(await page.getByText('甲銀行活存').count())) throw new Error('/ledger 沒有假資料：dev server 沒有接在測試資料庫上（見 .env.example）')
  await shoot(page, 'payoff_open_month')
  await page.getByRole('link', { name: /^貸款/ }).click()
  await page.waitForURL(/\/ledger\/trend$/)
  const card = page.getByRole('region', { name: '貸款' })
  await card.waitFor()
  const chart = await card.getByRole('img').boundingBox()
  const nav = await page.getByRole('link', { name: '找房' }).boundingBox()
  if (!chart || !nav || chart.y + chart.height > nav.y) throw new Error('走勢的第一屏看不到整張貸款圖')
  await shoot(page, 'payoff_trend')
  await closeThisMonth()
  await expectText(/^大概 \d{4}\/\d{2} 還完$/)
  await shoot(page, 'payoff_enough')
  await shoot(page, 'payoff_enough_full', true)
  const pick = page.getByRole('button', { name: /^乙信貸還剩|^乙信貸 還剩/ })
  await pick.click()
  await page.evaluate(() => window.scrollTo(0, 330)) // 圖和清單都在畫面裡
  if ((await pick.getAttribute('aria-pressed')) !== 'true') throw new Error('點一筆貸款沒有選到')
  await shoot(page, 'payoff_one_loan')

  seed('--ledger-loan-new')
  await open(page, '/ledger/trend')
  await expectText(/丙學貸再結 2 個月就能估/)
  await page.getByRole('region', { name: '貸款' }).scrollIntoViewIfNeeded()
  await shoot(page, 'payoff_one_too_new', true)

  seed('--ledger-one')
  await open(page, '/ledger/trend')
  await expectText('資料還不夠')
  await shoot(page, 'payoff_too_short', true)

  seed('--ledger-loans-paid')
  await open(page, '/ledger/trend')
  await expectText('貸款都還清了')
  await shoot(page, 'payoff_paid', true)
  seed()
}

// 固定支出花在哪：還沒結的第 3 步、結好了、點開一類（有變的、只有一筆、都沒變）、過去的月份、只結過一個月（沒得比）、沒有固定支出
async function spendingStates(page: Page) {
  const card = page.getByRole('region', { name: '固定支出花在哪' })
  const expectText = async (...texts: (string | RegExp)[]) => {
    await card.waitFor()
    for (const text of texts) {
      if (!(await card.getByText(text, { exact: true }).count())) throw new Error(`固定支出的圖少了「${text}」`)
    }
  }
  const onlyFixed = '只算固定支出。刷卡的紀錄在「消費」，兩邊沒有加在一起。'
  const shootCard = async (name: string) => {
    await card.evaluate((el) => el.scrollIntoView())
    await shoot(page, name)
    await shoot(page, `${name}_full`, true)
  }

  seed()
  await open(page, '/ledger?step=review')
  if (!(await page.getByRole('button', { name: '結好了' }).count())) throw new Error('當月的第 3 步沒有「結好了」')
  // 假資料的固定支出月份相對於當月，當月的合計和占比哪天跑都一樣
  await expectText('53% 在貸款還款', /^共 33,719・/, '居住', '醫療', '比上次 −500', '直線是上次的金額，沒寫的就是沒變', onlyFixed)
  await shootCard('spending_review')
  await page.getByRole('button', { name: '結好了' }).click()
  await page.getByRole('status').getByText('這個月結好了').waitFor()
  await page.waitForTimeout(5600) // 復原小條 5 秒後收起
  await expectText('53% 在貸款還款', onlyFixed)
  await shootCard('spending_closed')

  // 點開一類：一次一類；房租、牙套要出現在圖上的那一類裡
  const category = (name: string) => card.getByRole('button', { name: new RegExp(`^${name}`) })
  const items = (name: string) => card.locator(`[id="spending-items-${name}"]`)
  const openCategory = async (name: string, expected: string[]) => {
    await category(name).click()
    await page.waitForTimeout(450) // 展開 300ms
    if ((await card.locator('button[aria-expanded="true"]').count()) !== 1) throw new Error('一次只該展開一類')
    const seen = await items(name).getByRole('listitem').allInnerTexts()
    if (seen.map((t) => t.replace(/\s+/g, ' ')).join('|') !== expected.join('|')) throw new Error(`「${name}」的明細是 ${JSON.stringify(seen)}`)
  }
  await openCategory('訂閱', [
    '年度會員制線上雜誌與電子書閱讀平台（含附贈的週刊電子版與音訊專欄） 250',
    '音樂串流 149',
    '影音串流 120',
    '雲端空間 上次沒有 90',
    '線上影展 這次沒有了・上次 199 0',
  ])
  await shootCard('spending_items')
  await openCategory('居住', ['房租 比上次 −500 5,500'])
  await shootCard('spending_items_single')
  await openCategory('醫療', ['牙套分期 3,000'])
  await openCategory('保險', ['醫療險 2,480', '壽險 1,950'])
  if (!(await items('保險').getByText('都跟上次一樣').isVisible())) throw new Error('都沒變時要寫「都跟上次一樣」')
  await shootCard('spending_items_same')
  await category('保險').click()
  await page.waitForTimeout(450)
  if (await card.locator('button[aria-expanded="true"]').count()) throw new Error('再點一次要收起來')

  await open(page, '/ledger?month=2026-10')
  await expectText(/^共 [\d,]+・(比 2026\/08 [多少] [\d,]+|跟 2026\/08 一樣)$/, onlyFixed)
  await shootCard('spending_past')

  seed('--ledger-one') // 只有 2026/11 一個月：看那個月才沒有上次可比
  await open(page, '/ledger?month=2026-11')
  await expectText(/^共 [\d,]+・再記一個月就能比$/, onlyFixed)
  if (await card.getByText(/比上次|上次沒有|直線是/).count()) throw new Error('沒有上次的月份不該比較')
  await card.getByRole('button').first().click()
  await page.waitForTimeout(450)
  if (await card.getByText('跟上次一樣').count()) throw new Error('沒有上次的月份不該說跟上次一樣')
  await shootCard('spending_one_month')

  seed('--ledger-no-recurring')
  await open(page, '/ledger?step=review')
  await expectText('這個月沒有固定支出', onlyFixed)
  if (await card.getByRole('listitem').count()) throw new Error('沒有固定支出時不該有橫條')
  await shootCard('spending_none')
  seed()
}

// 消費：這個月（有刷卡）、頁尾、上個月、授權過期加讀不懂的信加第二張卡與外幣、連上了但沒有刷卡、還沒連上信箱
async function chargesStates(page: Page) {
  const scope = '只有國泰世華的刷卡，從通知信讀來，通常隔天下午才會出現。金額是刷卡當下授權的，退款、分期、手續費不在裡面，跟帳單會有差。'
  const expectText = async (...texts: (string | RegExp)[]) => {
    for (const text of texts) {
      if (!(await page.getByText(text, { exact: true }).count())) throw new Error(`消費少了「${text}」`)
    }
  }
  seed()
  await open(page, '/ledger')
  await page.getByRole('link', { name: '消費', exact: true }).click()
  await page.waitForURL(/\/ledger\/charges$/)
  await page.getByRole('heading', { name: '花在哪' }).waitFor() // 換頁時先出現的是骨架
  await expectText(/^刷了 [\d,]+$/, /^\d+ 筆$/, '虛構交通有限公司', scope)
  if (await page.getByRole('button').count()) throw new Error('消費是唯讀的，不該有按鈕')
  await shoot(page, 'charges')
  await shoot(page, 'charges_full', true)
  const older = page.getByRole('navigation', { name: '換月份' }).getByRole('link')
  if ((await older.count()) !== 1) throw new Error('當月只能往前翻')
  await older.click()
  await page.waitForURL(/\/ledger\/charges\?month=\d{4}-\d{2}$/)
  await page.getByRole('navigation', { name: '換月份' }).getByRole('link', { name: /›$/ }).waitFor() // 換頁時先出現的是骨架；過去的月份才有往後
  await expectText(/^刷了 [\d,]+$/, scope)
  await shoot(page, 'charges_past')

  seed('--charges-trouble')
  await open(page, '/ledger/charges')
  await expectText('信箱的授權過期了，重新連一次之後才會有新的', '有 1 封通知信裡有讀不懂的消費，沒算進來', /^\d+ 筆・其中 1 筆外幣沒算進來$/, 'US$ 13')
  await shoot(page, 'charges_trouble')
  await shoot(page, 'charges_trouble_full', true)

  seed('--charges-none')
  await open(page, '/ledger/charges')
  await expectText('這個月還沒有刷卡通知', scope)
  await shoot(page, 'charges_none')

  seed('--charges-unconnected')
  await open(page, '/ledger/charges')
  await expectText('還沒連上信箱，連上之後刷卡會自己出現在這裡', scope)
  await shoot(page, 'charges_unconnected')
  seed()
}

// 物件地圖：一打開、點開小卡、另一台裝置看得到「看過」、同一個位置兩間、從詳細頁返回、收藏、不要與復原、雙指縮放、有一間沒座標、底圖載不到、沒有物件
async function mapStates(page: Page) {
  page.setDefaultTimeout(8000) // 卡住就早點停
  const check = (ok: unknown, what: string) => {
    if (!ok) throw new Error(`地圖：${what}`)
  }
  const dots = page.locator('button[aria-pressed][aria-label*="看過"], button[aria-pressed][aria-label*="，收藏"]')
  const dot = (label: string | RegExp) => page.getByRole('button', { name: label })
  const card = page.locator('[data-map-card]')
  // 圖磚淡入完才拍
  const tiles = async () => {
    await page.waitForFunction(() => {
      const all = [...document.querySelectorAll<HTMLImageElement>('.leaflet-tile')]
      return all.length > 0 && all.every((t) => t.complete && t.naturalWidth > 0 && getComputedStyle(t).opacity === '1')
    })
  }
  const openMap = async (withTiles = true) => {
    await open(page, '/hunt?tab=map')
    await dot('看整個圈').waitFor()
    if (withTiles) await tiles()
  }

  // 第二台裝置：自己的 localStorage，只帶登入的 cookie
  const otherContext = await page.context().browser()!.newContext(PHONE)
  await otherContext.addCookies((await page.context().cookies()).filter((c) => c.name === SESSION_COOKIE))
  await otherContext.addInitScript(() => localStorage.setItem('welcome-done', '1'))
  const other = await otherContext.newPage()
  other.setDefaultTimeout(8000)
  const otherDot = (label: RegExp) => other.getByRole('button', { name: label })
  const outboxEmpty = (p: Page) => p.waitForFunction(() => (localStorage.getItem('hunt-seen') ?? '[]') === '[]')

  seed()
  await open(page, '/hunt')
  check(await page.getByText('松山近捷運').or(page.getByText('16,500')).count(), '沒有假資料：dev server 沒有接在測試資料庫上（見 .env.example）')
  // 看過的在伺服器上，seed 已經清掉；這裡清的是這台前面沒送出去的
  await page.evaluate(() => localStorage.removeItem('hunt-seen'))
  await page.getByRole('link', { name: '地圖', exact: true }).click()
  await dot('看整個圈').waitFor()
  await tiles()
  // 9 間裡：1 間已下架、1 間不要的不放，兩間同一個位置合成一點
  check((await dots.count()) === 6, `應該有 6 個點，實際 ${await dots.count()}`)
  check(await page.getByText('© OpenStreetMap').isVisible(), '看不到 OpenStreetMap 署名')
  check(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight), '頁面會捲動，單指會搶')
  const frame = await page.getByRole('region', { name: '物件地圖' }).boundingBox()
  const navTop = (await page.locator('[data-bottom-nav]').boundingBox())!.y
  check(frame && frame.y + frame.height <= navTop, '地圖被底部導覽蓋住')
  await shoot(page, 'map')

  await dot(/^16,500 元\/月.*沒看過$/).click()
  await card.waitFor()
  await page.waitForTimeout(450)
  await shoot(page, 'map_card')
  check(await dot(/^16,500 元\/月.*，看過$/).count(), '點開之後沒有變成看過')
  const source = card.getByRole('link', { name: '到 591 看' })
  check((await source.getAttribute('href')) === 'https://rent.591.com.tw/seed/seed-1001', '591 連結不對')

  await outboxEmpty(page)
  await open(other, '/hunt?tab=map')
  await otherDot(/^16,500 元\/月.*，看過$/).waitFor()
  await other.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.leaflet-tile')].every((t) => t.complete && getComputedStyle(t).opacity === '1'))
  await shoot(other, 'map_other_device')

  // 進詳細頁再返回：小卡還開著
  await card.getByRole('link', { name: /16,500/ }).click()
  await page.waitForURL(/\/hunt\/l\/\d+$/)
  await page.getByRole('link', { name: '返回' }).click()
  await page.waitForURL(/tab=map/)
  await card.getByText('16,500').waitFor()

  await card.getByRole('button', { name: '收藏' }).click()
  await dot(/^16,500 元\/月.*，收藏$/).waitFor()
  await card.getByRole('button', { name: '關閉小卡' }).click()
  await page.waitForTimeout(300)
  check((await card.count()) === 0, '小卡沒有收起來')

  // 同一個位置兩間：兩間都看過，點才變成看過
  await dot(/^同一個位置 2 間，沒看過$/).click()
  await page.waitForTimeout(450)
  await card.getByText('這是第 1 間').waitFor()
  check(await dot(/^同一個位置 2 間，沒看過$/).count(), '只看了一間，不該算都看過')
  await shoot(page, 'map_card_same_spot')
  await card.getByRole('button', { name: '下一間' }).click()
  await card.getByText('這是第 2 間').waitFor()
  await dot(/^同一個位置 2 間，看過$/).waitFor()

  // 另一台一直開著：回到前景就更新，不用重開
  await outboxEmpty(page)
  check(await otherDot(/^同一個位置 2 間，沒看過$/).count(), '另一台還沒回到前景，不該先變')
  await other.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await otherDot(/^同一個位置 2 間，看過$/).waitFor()

  // 回到前景時連不上（手機還以為有網路）：地圖要留著
  await other.route(`${BASE}/**`, (r) => r.abort())
  await other.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await other.waitForTimeout(1000)
  check(await otherDot(/^同一個位置 2 間，看過$/).count(), '連不上時地圖不見了')
  await other.unroute(`${BASE}/**`)

  // 不要：點消失、小卡收起、可以復原
  await dot(/^17,200/).click()
  await card.getByText('17,200').waitFor()
  await card.getByRole('button', { name: '不要' }).click()
  await page.getByText('已從地圖拿掉').waitFor()
  await page.waitForTimeout(300)
  check((await dots.count()) === 5, '不要之後點還在')
  await shoot(page, 'map_dismissed')
  await page.getByRole('button', { name: '復原' }).click()
  await dot(/^17,200/).waitFor()

  // 雙指放大：圈變大；「看整個圈」回到原樣
  const box = (await page.getByRole('region', { name: '物件地圖' }).boundingBox())!
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
  const width = async () => (await page.locator('.leaflet-overlay-pane path').boundingBox())!.width
  const before = await width()
  const cdp = await page.context().newCDPSession(page)
  const fingers = (d: number) => [{ x: cx - d, y: cy }, { x: cx + d, y: cy }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(40) })
  for (let d = 50; d <= 100; d += 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(d) })
    await page.waitForTimeout(30)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForTimeout(500)
  check((await page.evaluate(() => window.visualViewport!.scale)) === 1, '雙指放大的是整個頁面，不是地圖')
  check((await width()) > before * 1.5, '雙指沒有放大地圖')
  await dot('看整個圈').click()
  await page.waitForTimeout(600)
  check(Math.abs((await width()) - before) < 4, '「看整個圈」沒有回到整個圈')

  seed('--hunt-unplaced')
  await openMap()
  await page.getByText('另有 1 間 591 沒給位置').waitFor()
  await shoot(page, 'map_unplaced')

  await page.route('https://tile.openstreetmap.org/**', (r) => r.abort())
  await openMap(false)
  await page.getByText('底圖載不到').waitFor()
  await shoot(page, 'map_no_tiles')
  await page.unroute('https://tile.openstreetmap.org/**')

  seed('--hunt-empty')
  await openMap()
  await page.getByText('圈裡現在沒有物件').waitFor()
  await shoot(page, 'map_empty')

  // 舊版只記在手機裡的清單（含已經不存在的 id）：打開地圖就上傳，別台看得到
  seed()
  await openMap()
  check(await dot(/，沒看過$/).count(), '重寫假資料之後應該都還沒看過')
  await other.evaluate(() => localStorage.setItem('hunt-seen', JSON.stringify(Array.from({ length: 50 }, (_, i) => i + 1))))
  await open(other, '/hunt?tab=map')
  await outboxEmpty(other)
  await openMap()
  check((await dot(/，沒看過$/).count()) === 0, '舊清單沒有傳到另一台')
  await otherContext.close()
  seed()
}

async function main() {
  if (targets.length === 0 && !ledger && !payoff && !map && !spending && !charges) {
    console.error('usage: npm run shots -- /path [/path2 ...] [--fresh]   或   npm run shots -- --ledger（或 --payoff、--spending、--charges、--map）')
    process.exit(1)
  }
  mkdirSync(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
  const context = await browser.newContext(PHONE)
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
  if (map) await mapStates(page)
  if (spending) await spendingStates(page)
  if (charges) await chargesStates(page)
  if (payoff || ledger) await payoffStates(page)
  if (ledger) await ledgerStates(page)
  await browser.close()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
