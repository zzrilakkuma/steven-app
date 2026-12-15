// 清空並寫入「測試資料庫」，讓本機畫面有各種狀態的假資料可看。
// 只寫 DATABASE_URL_TEST：freshTestDb 內建防呆（名稱要含 test、不可等於 DATABASE_URL），
// 絕不讀 DATABASE_URL 來寫入。資料全是虛構的，不含真人姓名或電話。
import { freshTestDb } from '../tests/db/setup'
import { huntDayStart } from '@/lib/time'
import type { Db } from '@/db/client'
import { crawlRuns, ledgerAccounts, ledgerBalances, ledgerSnapshots, listingMarks, listings, places, priceHistory } from '@/db/schema'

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
  isRepost?: boolean
  delisted?: boolean
  mark?: { status: 'favorite' | 'dismissed'; stars?: number; note?: string }
}

const SEEDS: Seed[] = [
  { sourceId: 'seed-1001', title: '松山近捷運採光套房', price: 16500, floorText: '3F/7F', areaPing: '10.2', layoutText: '1房1廳1衛', address: '松山區八德路四段', sectionId: 4, posterText: '屋主', posterRole: 'owner', metroName: '松山機場站', metroMeters: 420, elevator: true, tags: ['近捷運', '可開伙'], daysAgo: 0 },
  { sourceId: 'seed-1002', title: '松山安靜小宅 重新刊登', price: 15800, floorText: '5F/9F', areaPing: '11.5', layoutText: '1房1廳1衛', address: '松山區南京東路五段', sectionId: 4, posterText: '仲介林先生', posterRole: 'agent', metroName: '南京三民站', metroMeters: 300, elevator: true, tags: ['近捷運'], daysAgo: 0, isRepost: true },
  { sourceId: 'seed-1003', title: '頂樓加蓋獨立出入口', price: 13800, floorText: '頂樓加蓋/5F', areaPing: '12.0', layoutText: '1房1廳1衛', address: '松山區民生東路五段', sectionId: 4, posterText: '屋主', posterRole: 'owner', metroName: '松山站', metroMeters: 650, elevator: true, tags: ['可養寵物'], daysAgo: 0 },
  { sourceId: 'seed-2001', title: '信義區景觀兩房', price: 17200, extraFee: 1500, extraFeeText: '管理費 1,500 元/月', floorText: '8F/12F', areaPing: '18.6', layoutText: '2房1廳1衛', address: '信義區松山路', sectionId: 7, posterText: '仲介王小姐', posterRole: 'agent', metroName: '市政府站', metroMeters: 780, elevator: true, tags: ['近捷運', '有陽台'], daysAgo: 0 },
  { sourceId: 'seed-2002', title: '信義區溫馨兩房', price: 17800, floorText: '4F/6F', areaPing: '17.0', layoutText: '2房1廳1衛', address: '信義區虎林街', sectionId: 7, posterText: '屋主', posterRole: 'owner', metroName: '永春站', metroMeters: 500, elevator: false, tags: ['可開伙'], daysAgo: 2, mark: { status: 'favorite', stars: 4, note: '房東看起來好溝通，週六可以看' } },
  { sourceId: 'seed-3001', title: '南港軟體園區旁套房', price: 14500, floorText: '6F/14F', areaPing: '10.8', layoutText: '1房1廳1衛', address: '南港區經貿二路', sectionId: 11, posterText: '屋主', posterRole: 'owner', metroName: '南港軟體園區站', metroMeters: 350, elevator: true, tags: ['近捷運'], daysAgo: 1, delisted: true, mark: { status: 'favorite', stars: 5, note: '這間最喜歡，已下架' } },
  { sourceId: 'seed-3002', title: '南港老公寓整理過', price: 12000, floorText: '2F/5F', areaPing: '10.5', layoutText: '1房1廳1衛', address: '南港區研究院路', sectionId: 11, posterText: '仲介陳先生', posterRole: 'agent', metroName: '昆陽站', metroMeters: 900, elevator: false, tags: [], daysAgo: 3, mark: { status: 'dismissed' } },
]

// 記帳假資料：名稱、金額全是虛構的。三個月（2026/08、10、11），九月跳過；一個封存的帳戶（舊證券戶，十一月沒有了）；
// 十月、十一月淨值是負的；一個零餘額（零用金）；一個很長的帳戶名稱。十二月沒有資料，「這個月」會從十一月預填。
// 加 --ledger-empty 就不寫記帳資料，用來看「還沒有帳戶」的畫面。
type SeedAccount = { side: 'asset' | 'liability'; category: string; name: string; amounts: [number | null, number | null, number | null]; archived?: boolean }
const LEDGER_MONTHS = ['2026-08-01', '2026-10-01', '2026-11-01'] as const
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
  { side: 'liability', category: '貸款', name: '甲信貸（原貸 600,000）', amounts: [400000, 392000, 380000] },
  { side: 'liability', category: '貸款', name: '乙信貸', amounts: [null, 430000, 420000] },
  { side: 'liability', category: '分期', name: '手機分期', amounts: [24000, 21300, 18600] },
  { side: 'liability', category: '借款', name: '跟家人借', amounts: [90000, 85000, 80000] },
]

async function seedLedger(db: Db) {
  const accounts = await db
    .insert(ledgerAccounts)
    .values(LEDGER_ACCOUNTS.map((a, i) => ({ side: a.side, category: a.category, name: a.name, sortOrder: i, archivedAt: a.archived ? new Date('2026-11-02T04:00:00Z') : null })))
    .returning({ id: ledgerAccounts.id })
  const snapshots = await db
    .insert(ledgerSnapshots)
    .values(LEDGER_MONTHS.map((month) => ({ month, closedAt: new Date(`${month.slice(0, 8)}28T10:00:00Z`) })))
    .returning({ id: ledgerSnapshots.id, month: ledgerSnapshots.month })
  const rows = LEDGER_MONTHS.flatMap((month, m) => {
    const snapshotId = snapshots.find((s) => s.month === month)!.id
    return LEDGER_ACCOUNTS.flatMap((a, i) => {
      const amount = a.amounts[m]
      return amount === null ? [] : [{ snapshotId, accountId: accounts[i].id, amount, confirmedAt: new Date(`${month.slice(0, 8)}27T10:00:00Z`) }]
    })
  })
  await db.insert(ledgerBalances).values(rows)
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

  for (const [i, s] of SEEDS.entries()) {
    const at = timeFor(s.daysAgo, i)
    const [place] = await db.insert(places).values({ fingerprint: `seed-fp-${s.sourceId}`, lat: 25.05, lng: 121.58 }).returning()
    const [row] = await db
      .insert(listings)
      .values({
        sourceId: s.sourceId,
        placeId: place.id,
        title: s.title,
        url: `https://rent.591.com.tw/seed/${s.sourceId}`,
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
        photoUrls: [], // 不連外部圖片，畫面一律走照片佔位
        metroName: s.metroName,
        metroMeters: s.metroMeters,
        lat: 25.05,
        lng: 121.58,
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
  if (!ledgerEmpty) await seedLedger(db)

  await close()
  console.log(`seeded ${SEEDS.length} listings${ledgerEmpty ? '' : ` and ${LEDGER_ACCOUNTS.length} ledger accounts`} into DATABASE_URL_TEST`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
