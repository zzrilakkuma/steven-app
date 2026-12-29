// 清空並寫入「測試資料庫」，讓本機畫面有各種狀態的假資料可看。
// 只寫 DATABASE_URL_TEST：freshTestDb 內建防呆（名稱要含 test、不可等於 DATABASE_URL），
// 絕不讀 DATABASE_URL 來寫入。資料全是虛構的，不含真人姓名或電話。
import { freshTestDb } from '../tests/db/setup'
import { huntDayStart, taipeiDate, taipeiMonth } from '@/lib/time'
import type { Db } from '@/db/client'
import { crawlRuns, ledgerChargeMails, ledgerCharges, mailSync, ledgerAccounts, ledgerBalances, ledgerRecurring, ledgerSnapshots, listingMarks, listings, places, priceHistory } from '@/db/schema'

const HOUR = 3600_000
const DAY = 24 * HOUR

type Seed = {
  sourceId: string
  title: string
  price: number
  extraFee?: number
  extraFeeText?: string
  floorText: string
  areaPing: string
  layoutText: string
  address: string
  sectionId: number
  posterText: string
  posterRole: 'owner' | 'agent'
  metroName: string
  metroMeters: number
  elevator: boolean
  tags: string[]
  /** 0 = 今天（找房日內），1 = 前一天… */
  daysAgo: number
  outsideWindow?: 'stated' | 'unknown'
  /** 地圖上的位置，都在南港車站 2 公里內；null = 591 沒給座標。 */
  at: [lat: number, lng: number] | null
  isRepost?: boolean
  delisted?: boolean
  mark?: { status: 'favorite' | 'dismissed'; stars?: number; note?: string }
}

const SEEDS: Seed[] = [
  { sourceId: 'seed-1001', at: [25.0601, 121.6165], title: '松山近捷運採光套房', price: 16500, floorText: '3F/7F', areaPing: '10.2', layoutText: '1房1廳1衛', address: '松山區八德路四段', sectionId: 4, posterText: '屋主', posterRole: 'owner', metroName: '松山機場站', metroMeters: 420, elevator: true, tags: ['近捷運', '可開伙'], outsideWindow: 'unknown', daysAgo: 0 },
  { sourceId: 'seed-1002', at: [25.0572, 121.5949], title: '松山安靜小宅 重新刊登', price: 15800, floorText: '5F/9F', areaPing: '11.5', layoutText: '1房1廳1衛', address: '松山區南京東路五段', sectionId: 4, posterText: '仲介林先生', posterRole: 'agent', metroName: '南京三民站', metroMeters: 300, elevator: true, tags: ['近捷運'], daysAgo: 0, isRepost: true },
  { sourceId: 'seed-1003', at: [25.0471, 121.6172], title: '頂樓加蓋獨立出入口', price: 13800, floorText: '頂樓加蓋/5F', areaPing: '12.0', layoutText: '1房1廳1衛', address: '松山區民生東路五段', sectionId: 4, posterText: '屋主', posterRole: 'owner', metroName: '松山站', metroMeters: 650, elevator: true, tags: ['可養寵物'], daysAgo: 0 },
  { sourceId: 'seed-2001', at: [25.0632, 121.6049], title: '信義區景觀兩房', price: 17200, extraFee: 1500, extraFeeText: '管理費 1,500 元/月', floorText: '8F/12F', areaPing: '18.6', layoutText: '2房1廳1衛', address: '信義區松山路', sectionId: 7, posterText: '仲介王小姐', posterRole: 'agent', metroName: '市政府站', metroMeters: 780, elevator: true, tags: ['近捷運', '有陽台'], daysAgo: 0 },
  { sourceId: 'seed-2002', at: [25.0455, 121.6021], title: '信義區溫馨兩房', price: 17800, floorText: '4F/6F', areaPing: '17.0', layoutText: '2房1廳1衛', address: '信義區虎林街', sectionId: 7, posterText: '屋主', posterRole: 'owner', metroName: '永春站', metroMeters: 500, elevator: false, tags: ['可開伙'], daysAgo: 2, mark: { status: 'favorite', stars: 4, note: '房東看起來好溝通，週六可以看' } },
  { sourceId: 'seed-3001', at: [25.0589, 121.6152], title: '南港軟體園區旁套房', price: 14500, floorText: '6F/14F', areaPing: '10.8', layoutText: '1房1廳1衛', address: '南港區經貿二路', sectionId: 11, posterText: '屋主', posterRole: 'owner', metroName: '南港軟體園區站', metroMeters: 350, elevator: true, tags: ['近捷運'], daysAgo: 1, delisted: true, mark: { status: 'favorite', stars: 5, note: '這間最喜歡，已下架' } },
  { sourceId: 'seed-3002', at: [25.0438, 121.6143], title: '南港老公寓整理過', price: 12000, floorText: '2F/5F', areaPing: '10.5', layoutText: '1房1廳1衛', address: '南港區研究院路', sectionId: 11, posterText: '仲介陳先生', posterRole: 'agent', metroName: '昆陽站', metroMeters: 900, elevator: false, tags: [], daysAgo: 3, mark: { status: 'dismissed' } },
  // 同一棟的兩間：591 給的座標一模一樣，地圖上是一個寫著 2 的點
  { sourceId: 'seed-4001', at: [25.0539, 121.6213], title: '同棟高樓層兩房', price: 21000, floorText: '11F/14F', areaPing: '19.4', layoutText: '2房1廳1衛', address: '汐止區大同路一段', sectionId: 27, posterText: '屋主', posterRole: 'owner', metroName: '南港展覽館站', metroMeters: 820, elevator: true, tags: ['可開伙'], daysAgo: 2 },
  { sourceId: 'seed-4002', at: [25.0539, 121.6213], title: '同棟低樓層一房', price: 16800, floorText: '4F/14F', areaPing: '13.1', layoutText: '1房1廳1衛', address: '汐止區大同路一段', sectionId: 27, posterText: '仲介張先生', posterRole: 'agent', metroName: '南港展覽館站', metroMeters: 820, elevator: true, tags: [], daysAgo: 4 },
]

// 假照片：畫出來的房間，不連外部圖片
const FAKE_PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88"><path fill="#e9dcc8" d="M0 0h88v62H0z"/><path fill="#b98f5f" d="M0 62h88v26H0z"/><path fill="#cfe6f2" stroke="#fff" stroke-width="3" d="M12 12h30v28H12zM27 12v28"/><path fill="#8b6b4a" d="M48 44h34v26H48z"/><path fill="#f6efe4" d="M51 38h28v14H51z"/></svg>')}`

// 找房的旗標：--hunt-empty 不寫物件；--hunt-unplaced 讓一間沒有座標（看地圖上「另有 1 間」那行）
const huntEmpty = process.argv.includes('--hunt-empty')
const huntUnplaced = process.argv.includes('--hunt-unplaced')

// 記帳假資料：名稱、金額全是虛構的。
// 走勢：十三個月、四個月的空檔（2026/04–07）加九月跳過；淨值從負的慢慢升到正的（2025/11 起），八月高點之後又掉回負的（十月、十一月）。
// 帳戶：一個封存的帳戶（舊證券戶，十一月沒有了）、一個零餘額（零用金）、一個很長的帳戶名稱。十二月沒有資料，「這個月」會從十一月預填。
// 2026/08、10、11 是手寫的金額；更早的月份由八月的金額按固定比例推出（older()），只為了讓走勢有形狀。
// 加 --ledger-empty 就不寫記帳資料，用來看「還沒有帳戶」的畫面；加 --ledger-one 只留最後一個月，用來看走勢只有一個點；
// 加 --ledger-long 把更早的月份換成 47 個（共 50 個月、四個空檔、淨值上下起伏），用來看走勢圖在 50 個點的樣子；
// 加 --ledger-loan-new 讓一筆貸款只記過一個月、--ledger-loans-paid 讓貸款在最後一個月全部還清，用來看貸款走勢圖。
// --ledger-one 也不寫期數和第一期，貸款才會是「資料還不夠」。
// 加 --ledger-no-recurring 不寫固定支出，用來看「這個月沒有固定支出」。
type SeedAccount = { side: 'asset' | 'liability'; category: string; name: string; amounts: [number | null, number | null, number | null]; archived?: boolean; lookupUrl?: string; originalAmount?: number; termMonths?: number; firstPaymentMonth?: string }
const OLDER_FEW = [
  { month: '2025-06-01', asset: 0.45, liability: 1.45 },
  { month: '2025-07-01', asset: 0.5, liability: 1.4 },
  { month: '2025-08-01', asset: 0.55, liability: 1.35 },
  { month: '2025-09-01', asset: 0.6, liability: 1.3 },
  { month: '2025-10-01', asset: 0.7, liability: 1.25 },
  { month: '2025-11-01', asset: 0.75, liability: 1.2 },
  { month: '2025-12-01', asset: 0.8, liability: 1.15 },
  { month: '2026-01-01', asset: 0.85, liability: 1.1 },
  { month: '2026-02-01', asset: 0.9, liability: 1.07 },
  { month: '2026-03-01', asset: 0.95, liability: 1.03 },
] as const
// 50 個月：2022/05–2026/07 裡每第 13 個月跳過（4 個空檔），形狀是慢慢變好加上起伏；淨值會在零附近來回
const OLDER_MANY = Array.from({ length: 51 }, (_, i) => i)
  .filter((i) => i % 13 !== 7)
  .map((i) => ({
    month: shiftMonth('2022-05-01', i),
    asset: 0.5 + i / 70 + 0.25 * Math.sin(i / 5),
    liability: 1.3 - i / 120,
  }))
const HAND_MONTHS = ['2026-08-01', '2026-10-01', '2026-11-01']
type Older = readonly { month: string; asset: number; liability: number }[]
const LEDGER_ACCOUNTS: SeedAccount[] = [
  { side: 'asset', category: '現金', name: '錢包', amounts: [2900, 3100, 3200] },
  { side: 'asset', category: '現金', name: '甲銀行活存', amounts: [118000, 131000, 126400] },
  { side: 'asset', category: '現金', name: '乙銀行薪轉戶', amounts: [64000, 52000, 58900] },
  { side: 'asset', category: '現金', name: '零用金', amounts: [500, 0, 0] },
  { side: 'asset', category: '現金', name: '丙銀行外幣綜合存款帳戶（美元與日圓合併計算，不含定存）', amounts: [7600, 8000, 8150] },
  { side: 'asset', category: '投資', name: '乙證券帳戶', amounts: [190000, 205000, 214000] },
  { side: 'asset', category: '投資', name: '退休基金', amounts: [150000, 160000, 168500] },
  { side: 'asset', category: '投資', name: '舊證券戶', amounts: [310000, 40000, null], archived: true },
  { side: 'asset', category: '應收帳款', name: '借朋友', amounts: [20000, 20000, 20000] },
  { side: 'asset', category: '加密貨幣', name: '錢包乙', amounts: [28000, 31000, 35780] },
  { side: 'asset', category: '其他', name: '預付交通卡', amounts: [null, 450, 600] },
  { side: 'liability', category: '貸款', name: '甲信貸（原貸 600,000）', amounts: [400000, 392000, 380000], lookupUrl: 'https://example.com/loan-a', originalAmount: 600000, termMonths: 84, firstPaymentMonth: '2024-03-01' },
  { side: 'liability', category: '貸款', name: '乙信貸', amounts: [445000, 430000, 420000], originalAmount: 500000 },
  { side: 'liability', category: '貸款', name: '丙學貸', amounts: [104000, 100000, 96000] }, // 原貸、期數、第一期、每月還款都沒填：只能從餘額推
  { side: 'liability', category: '分期', name: '手機分期', amounts: [24000, 21300, 18600], termMonths: 24, firstPaymentMonth: '2025-09-01' },
  { side: 'liability', category: '借款', name: '跟家人借', amounts: [90000, 85000, 80000] },
]

/** 某個帳戶在第 i 個月的金額：八月以前由八月的金額乘上固定比例（取到百位）；八月沒有的帳戶更早也沒有。 */
function amountAt(a: SeedAccount, i: number, older: Older): number | null {
  if (i >= older.length) return a.amounts[i - older.length]
  const aug = a.amounts[0]
  if (aug === null) return null
  const f = older[i][a.side]
  return Math.round((aug * f) / 100) * 100
}

/** 'YYYY-MM-01' 往前（負）或往後（正）幾個月 */
function shiftMonth(month: string, n: number): string {
  const idx = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + n
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}-01`
}

type Loans = 'usual' | 'new' | 'paid'

async function seedLedger(db: Db, onlyLast: boolean, long: boolean, loans: Loans, recurring: boolean) {
  const older: Older = long ? OLDER_MANY : OLDER_FEW
  const allMonths = [...older.map((o) => o.month), ...HAND_MONTHS]
  const months = onlyLast ? allMonths.slice(-1) : allMonths
  const offset = allMonths.length - months.length
  const accounts = await db
    .insert(ledgerAccounts)
    .values(LEDGER_ACCOUNTS.map((a, i) => ({ side: a.side, category: a.category, name: a.name, sortOrder: i, lookupUrl: a.lookupUrl ?? null, originalAmount: a.originalAmount ?? null, termMonths: onlyLast ? null : (a.termMonths ?? null), firstPaymentMonth: onlyLast ? null : (a.firstPaymentMonth ?? null), archivedAt: a.archived ? new Date('2026-11-02T04:00:00Z') : null })))
    .returning({ id: ledgerAccounts.id })
  const snapshots = await db
    .insert(ledgerSnapshots)
    .values(months.map((month) => ({ month, closedAt: new Date(`${month.slice(0, 8)}28T10:00:00Z`) })))
    .returning({ id: ledgerSnapshots.id, month: ledgerSnapshots.month })
  const rows = months.flatMap((month, m) => {
    const snapshotId = snapshots.find((s) => s.month === month)!.id
    return LEDGER_ACCOUNTS.flatMap((a, i) => {
      const latest = m === months.length - 1
      if (loans === 'new' && a.name === '丙學貸' && !latest) return []
      const amount = loans === 'paid' && a.category === '貸款' && latest ? 0 : amountAt(a, m + offset, older)
      return amount === null ? [] : [{ snapshotId, accountId: accounts[i].id, amount, confirmedAt: new Date(`${month.slice(0, 8)}27T10:00:00Z`) }]
    })
  })
  await db.insert(ledgerBalances).values(rows)
  if (recurring) await seedRecurring(db, accounts.map((a) => a.id))
}

// 固定支出假資料，月份都相對於「現在」（台灣時間的當月），不管哪天跑，畫面上都有現行、剛開始、改過金額、已結束的列。
// 六個類別都有；一個很長的名稱；一列影音串流的金額改過一次（舊的 99 到 M-4，新的 120 從 M-3）；一列這個月才開始；
// 兩列連到貸款帳戶；一列到 M+6 結束；兩列已結束。房租（這個月從 6000 改成 5500）和牙套分期記在「訂閱」，「固定支出花在哪」的圖會另外分類。
async function seedRecurring(db: Db, accountIds: number[]) {
  const M = taipeiMonth(new Date())
  const loanA = accountIds[LEDGER_ACCOUNTS.findIndex((a) => a.name === '甲信貸（原貸 600,000）')]
  const loanB = accountIds[LEDGER_ACCOUNTS.findIndex((a) => a.name === '乙信貸')]
  const phone = accountIds[LEDGER_ACCOUNTS.findIndex((a) => a.name === '手機分期')]
  type R = { name: string; category: string; amount: number; payFrom: string | null; accountId?: number; start: number; end?: number }
  const rows: R[] = [
    { name: '影音串流', category: '訂閱', amount: 99, payFrom: '乙銀行信用卡', start: -14, end: -4 },
    { name: '影音串流', category: '訂閱', amount: 120, payFrom: '乙銀行信用卡', start: -3 },
    { name: '音樂串流', category: '訂閱', amount: 149, payFrom: '乙銀行信用卡', start: -20 },
    { name: '雲端空間', category: '訂閱', amount: 90, payFrom: '甲銀行活存', start: 0 },
    { name: '年度會員制線上雜誌與電子書閱讀平台（含附贈的週刊電子版與音訊專欄）', category: '訂閱', amount: 250, payFrom: '乙銀行信用卡', start: -8 },
    { name: '房租', category: '訂閱', amount: 6000, payFrom: '甲銀行活存', start: -24, end: -1 },
    { name: '房租', category: '訂閱', amount: 5500, payFrom: '甲銀行活存', start: 0 },
    { name: '牙套分期', category: '訂閱', amount: 3000, payFrom: '乙銀行信用卡', start: -10 },
    { name: '兒童基金會', category: '公益', amount: 500, payFrom: '甲銀行活存', start: -30 },
    { name: '動物保護協會', category: '公益', amount: 300, payFrom: '甲銀行活存', start: -12 },
    { name: '醫療險', category: '保險', amount: 2480, payFrom: '乙銀行薪轉戶', start: -26 },
    { name: '壽險', category: '保險', amount: 1950, payFrom: '乙銀行薪轉戶', start: -26 },
    { name: '網域與主機', category: '生產要素', amount: 380, payFrom: '乙銀行信用卡', start: -18 },
    { name: '語言課程', category: '學習', amount: 1200, payFrom: null, start: -5 },
    { name: '甲信貸（原貸 600,000）', category: '貸款還款', amount: 8000, payFrom: '甲銀行活存', accountId: loanA, start: -22 },
    { name: '乙信貸', category: '貸款還款', amount: 7500, payFrom: '乙銀行薪轉戶', accountId: loanB, start: -9 },
    { name: '手機分期', category: '貸款還款', amount: 2300, payFrom: '乙銀行信用卡', accountId: phone, start: -15, end: 6 },
    { name: '健身房', category: '學習', amount: 1800, payFrom: '乙銀行信用卡', start: -24, end: -5 },
    { name: '紙本報紙', category: '訂閱', amount: 420, payFrom: '甲銀行活存', start: -40, end: -9 },
  ]
  await db.insert(ledgerRecurring).values(
    rows.map((r) => ({
      name: r.name,
      category: r.category,
      amount: r.amount,
      payFrom: r.payFrom,
      accountId: r.accountId ?? null,
      startMonth: shiftMonth(M, r.start),
      endMonth: r.end === undefined ? null : shiftMonth(M, r.end),
    })),
  )
}

// 消費（刷卡）假資料：店名、卡號、金額全是虛構的。日期相對於今天，哪天跑都有「這個月」和「上個月」。
// --charges-unconnected 不寫連線也不寫刷卡（看「還沒連上信箱」）；--charges-none 連上了但沒有刷卡；
// --charges-trouble 授權過期、有一封信讀不懂、多一張卡和一筆外幣。
// 這個月一定要有的排在前面，daysAgo 是 0（CI 可能在 1 號跑）：超市有 6 家店加 2 筆沒寫店名；TUNELY 三種寫法併成一家；
// 假想大賣場分在銀行的 3 類；捐款整類沒寫店名；一個很長的店名；一家在國外。
const CHARGES: [daysAgo: number, time: string, amount: number, merchant: string | null, category: string, region?: string][] = [
  [0, '00:01', 1580, '虛構生鮮超市', '超市∕量販'],
  [0, '00:02', 1200, '假想大賣場', '超市∕量販'],
  [0, '00:03', 640, '假想大賣場', '百貨'],
  [0, '00:04', 350, '假想大賣場', '線上購物'],
  [0, '00:05', 980, '示範量販店', '超市∕量販'],
  [0, '00:06', 420, '範例便利商店', '超市∕量販'],
  [0, '00:07', 260, '樣品雜貨行', '超市∕量販'],
  [0, '00:08', 130, '測試蔬果攤', '超市∕量販'],
  [0, '00:09', 300, null, '超市∕量販'],
  [0, '00:10', 75, null, '超市∕量販'],
  [0, '00:11', 149, 'TUNELY P1A2B3C4D5', '線上付款'],
  [0, '00:12', 149, 'TUNELY P9F8E7D6C5', '線上付款'],
  [0, '00:13', 149, 'ＴＵＮＥＬＹ', '線上付款'],
  [0, '00:14', 620, 'NIMBUSCLOUD.EXAMPLE', '線上付款', 'US'],
  [0, '00:15', 100, null, '捐款'],
  [0, '00:16', 200, null, '捐款'],
  [0, '00:17', 2480, '範例百貨股份有限公司信義分公司美食街', '百貨'],
  [0, '00:18', 1300, '虛構交通有限公司', '交通∕運輸'],
  [1, '17:28', 190, null, '餐飲'],
  [1, '12:10', 85, null, '餐飲'],
  [2, '20:38', 1309, null, '餐飲'],
  [3, '18:05', 449, '假想購物股份有限公司', '家具家飾裝潢'],
  [5, '20:32', 140, null, '交通∕運輸'],
  [6, '01:31', 15, null, '交通∕運輸'],
  [8, '09:15', 12800, '示範保險代理人', '保險'],
  [33, '19:40', 620, null, '餐飲'],
  [35, '11:20', 3990, '假想購物股份有限公司', '線上購物'],
  [40, '08:05', 45, null, '交通∕運輸'],
]

async function seedCharges(db: Db, mode: 'usual' | 'none' | 'trouble') {
  const now = Date.now()
  // 假的密文：這裡不會真的去連信箱
  await db.insert(mailSync).values({ id: 1, refreshToken: 'v1.seed.seed.seed', connectedAt: new Date(now - 45 * DAY), syncedThrough: new Date(now - HOUR), lastRunAt: new Date(now - HOUR), lastOkAt: new Date(now - (mode === 'trouble' ? 3 * DAY : HOUR)), lastStatus: mode === 'trouble' ? 'auth' : 'ok' })
  if (mode === 'none') return
  const day = (daysAgo: number) => taipeiDate(new Date(now - daysAgo * DAY))
  await db.insert(ledgerCharges).values(
    CHARGES.map(([daysAgo, time, amount, merchant, category, region = 'TW'], position) => ({ source: 'cathay' as const, messageId: `seed-${daysAgo}`, position, cardLast4: '4321', cardKind: '正卡', authorizedOn: day(daysAgo), authorizedTime: time, region, amount, merchant, category })),
  )
  if (mode !== 'trouble') return
  await db.insert(ledgerCharges).values([
    { source: 'cathay', messageId: 'seed-trouble', position: 0, cardLast4: '8765', cardKind: '附卡', authorizedOn: day(2), authorizedTime: '09:00', region: 'US', currency: 'US$', amount: 13, merchant: 'EXAMPLE SHOP', category: null },
    { source: 'cathay', messageId: 'seed-trouble', position: 1, cardLast4: '8765', cardKind: '附卡', authorizedOn: day(2), authorizedTime: '10:00', region: 'JP', amount: 2350, merchant: 'SAMPLE STORE & CAFE', category: '百貨' },
  ])
  await db.insert(ledgerChargeMails).values({ messageId: 'seed-trouble', source: 'cathay', receivedAt: new Date(now - DAY), chargeCount: 2, error: '第 3 筆的金額看不懂' })
}

async function main() {
  const { db, close } = await freshTestDb()
  const now = Date.now()
  const dayStart = huntDayStart(new Date(now)).getTime()
  // 「今天」的物件落在找房日開始到現在之間，避免現在剛過 08:00 時出現未來時間
  const timeFor = (daysAgo: number, i: number) =>
    daysAgo === 0
      ? new Date(dayStart + Math.floor(((now - dayStart) * (i + 1)) / (SEEDS.length + 1)))
      : new Date(dayStart - daysAgo * DAY + 2 * HOUR + i * HOUR)

  for (const [i, s] of (huntEmpty ? [] : SEEDS).entries()) {
    const [lat, lng] = s.at && !(huntUnplaced && s.sourceId === 'seed-1003') ? s.at : [null, null]
    const at = timeFor(s.daysAgo, i)
    const [place] = await db.insert(places).values({ fingerprint: `seed-fp-${s.sourceId}`, lat, lng }).returning()
    const [row] = await db
      .insert(listings)
      .values({
        sourceId: s.sourceId,
        placeId: place.id,
        title: s.title,
        url: `https://rent.591.com.tw/seed/${s.sourceId}`,
        outsideWindow: s.outsideWindow ?? 'stated',
        price: s.price,
        priceText: `${s.price.toLocaleString('en-US')} 元/月`,
        extraFee: s.extraFee ?? null,
        extraFeeText: s.extraFeeText ?? null,
        floorText: s.floorText,
        areaPing: s.areaPing,
        layoutText: s.layoutText,
        address: s.address,
        regionId: 1,
        sectionId: s.sectionId,
        posterRole: s.posterRole,
        posterText: s.posterText,
        tags: s.tags,
        photoUrls: i % 3 === 2 ? [] : [FAKE_PHOTO], // 每三間有一間沒照片，看照片佔位
        metroName: s.metroName,
        metroMeters: s.metroMeters,
        lat,
        lng,
        elevator: s.elevator,
        matched: true,
        isRepost: s.isRepost ?? false,
        firstSeenAt: at,
        lastSeenAt: s.delisted ? new Date(at.getTime() + HOUR) : new Date(now),
        matchedAt: at,
        notifiedAt: at,
        delistedAt: s.delisted ? new Date(now - 6 * HOUR) : null,
      })
      .returning()
    await db.insert(priceHistory).values({ listingId: row.id, price: s.price, observedAt: at })
    if (s.isRepost) {
      await db.insert(priceHistory).values({ listingId: row.id, price: s.price + 700, observedAt: new Date(at.getTime() - 5 * DAY) })
    }
    if (s.mark) {
      await db.insert(listingMarks).values({ placeId: place.id, status: s.mark.status, stars: s.mark.stars ?? null, note: s.mark.note ?? null })
    }
  }

  await db.insert(crawlRuns).values([
    { startedAt: new Date(now - 3 * HOUR), finishedAt: new Date(now - 3 * HOUR + 40_000), status: 'ok', seen: 120, newCount: 4, matchedCount: 4, pushedCount: 4 },
    { startedAt: new Date(now - HOUR), finishedAt: new Date(now - HOUR + 15_000), status: 'error', seen: 0, error: '591 連線逾時（假資料）' },
  ])

  const ledgerEmpty = process.argv.includes('--ledger-empty')
  if (!ledgerEmpty) await seedLedger(db, process.argv.includes('--ledger-one'), process.argv.includes('--ledger-long'), process.argv.includes('--ledger-loan-new') ? 'new' : process.argv.includes('--ledger-loans-paid') ? 'paid' : 'usual', !process.argv.includes('--ledger-no-recurring'))

  if (!process.argv.includes('--charges-unconnected')) await seedCharges(db, process.argv.includes('--charges-none') ? 'none' : process.argv.includes('--charges-trouble') ? 'trouble' : 'usual')

  await close()
  console.log(`seeded ${huntEmpty ? 0 : SEEDS.length} listings${ledgerEmpty ? '' : ` and ${LEDGER_ACCOUNTS.length} ledger accounts`} into DATABASE_URL_TEST`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
