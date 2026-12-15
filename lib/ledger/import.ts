import { recurringTotal, summarizeMonth, type Side } from './totals'

export type AssetCsvRow = Record<'page_title' | 'date_label' | 'amount' | 'type' | 'title' | 'note' | 'col' | 'url', string>
export type LiabilityCsvRow = Record<
  'page_title' | 'date_label' | 'amount' | 'type' | 'title' | 'note' | 'account' | 'text_col' | 'url',
  string
>

export type PlannedAccount = { side: Side; category: string; name: string; sortOrder: number; archived: boolean }
export type PlannedSnapshot = { month: string; note: string | null }
export type PlannedBalance = { month: string; side: Side; name: string; amount: number; note: string | null }
export type PlannedRecurring = {
  name: string
  category: string
  amount: number
  payFrom: string | null
  accountName: string | null // liability account this payment belongs to
  startMonth: string
  endMonth: string | null
  note: string | null
}

export type MonthReport = {
  month: string
  assets: number
  liabilities: number
  net: number
  computedRecurring: number
  typedRecurring: number | null // the hand-typed 每月共還
  typedBase: number | null // the hand-typed 每月基本
}

export type ImportReport = {
  months: MonthReport[]
  counts: {
    assetRows: number
    liabilityBalanceRows: number
    recurringRows: number
    untitledRows: number
    untitledSubtotals: number
    untitledStatements: number
    untitledOther: number
    paymentsParsed: number
    paymentsUnparsed: number
    accounts: number
    snapshots: number
    balances: number
    recurring: number
  }
  undatedPages: { page: string; month: string }[]
  shiftedPages: { page: string; month: string }[]
  unnamedAssets: { month: string }[]
  blankAmounts: { month: string; side: Side; name: string }[]
  categoryChanges: { side: Side; name: string; categories: string[] }[]
  duplicateLoans: { month: string; title: string; names: { name: string; basis: 'original' | 'repeated original' | 'missing original' | 'same as previous month' }[] }[]
  unparsedPayments: { month: string; name: string }[]
  archived: string[]
}

export type ImportPlan = {
  accounts: PlannedAccount[]
  snapshots: PlannedSnapshot[]
  balances: PlannedBalance[]
  recurring: PlannedRecurring[]
  pageMonths: Record<string, string>
  report: ImportReport
}

export const UNNAMED = '（未命名）'

const ASSET_CATEGORIES = new Set(['現金', '投資', '應收帳款', '加密貨幣'])
const LIABILITY_BY_TYPE: Record<string, string> = { 貸款: '貸款', 自行填寫: '貸款', 學習: '分期', 生產要素: '分期' }
const MONTH_NUMBERS: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12,
}
const UNDATED_YEAR = 2021

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}-01`
const blankToNull = (s: string) => (s.trim() === '' ? null : s)

type PageDate = { month: string; undated: boolean; shifted: boolean }

// 「2025個人帳務三月」 -> 2025-03; no year -> 2021; a "(B)" copy of an existing month -> next year.
export function parsePageTitle(title: string): PageDate {
  const m = /^\s*(\d{4})?\s*個人帳務\s*(十二|十一|十|[一二三四五六七八九])月\s*(?:[(（]([AB])[)）])?\s*$/.exec(title)
  if (!m) throw new Error(`unrecognised page title: ${title}`)
  const undated = m[1] === undefined
  const shifted = m[3] === 'B'
  const year = (undated ? UNDATED_YEAR : Number(m[1])) + (shifted ? 1 : 0)
  return { month: monthKey(year, MONTH_NUMBERS[m[2]]), undated, shifted }
}

// 每月 5,417 / 每月6號 8,000 / 每月4311 7號 / 每月 號 14394 -> the amount; null when none follows.
export function parseMonthlyPayment(note: string): number | null {
  const at = note.indexOf('每月')
  if (at < 0) return null
  const rest = note.slice(at + 2).replace(/\d+(?:\/\d+)*\s*號/g, ' ').replace(/號/g, ' ')
  const m = /\d[\d,]*/.exec(rest)
  return m ? Number(m[0].replace(/,/g, '')) : null
}

function parseAmount(raw: string, where: string): number {
  if (!/^\d+$/.test(raw.trim())) throw new Error(`amount is not a non-negative integer (${where}): "${raw}"`)
  return Number(raw.trim())
}

const originalLoan = (note: string): number | null => {
  const m = /原貸?\s*(\d[\d,]*)/.exec(note)
  return m ? Number(m[1].replace(/,/g, '')) : null
}

type LiabilityBalance = { month: string; title: string; type: string; amount: number; note: string; account: string }
type Candidate = { month: string; name: string; category: string; amount: number; payFrom: string | null; accountName: string | null; note: string | null }

function requireColumns(rows: Record<string, string>[], columns: string[], file: string) {
  if (rows.length === 0) return
  const missing = columns.filter((c) => !(c in rows[0]))
  if (missing.length) throw new Error(`${file} CSV is missing columns: ${missing.join(', ')}`)
}

function groupByPage<T extends { page_title: string }>(rows: T[]): Map<string, T[]> {
  const pages = new Map<string, T[]>()
  for (const r of rows) pages.set(r.page_title, [...(pages.get(r.page_title) ?? []), r])
  return pages
}

export function buildImportPlan(assetRows: AssetCsvRow[], liabilityRows: LiabilityCsvRow[]): ImportPlan {
  requireColumns(assetRows, ['page_title', 'amount', 'type', 'title', 'note'], 'assets')
  requireColumns(liabilityRows, ['page_title', 'amount', 'type', 'title', 'note', 'account'], 'liabilities')

  // 1. Pages -> months.
  const assetPages = groupByPage(assetRows)
  const liabilityPages = groupByPage(liabilityRows)
  const pageMonths: Record<string, string> = {}
  const undatedPages: ImportReport['undatedPages'] = []
  const shiftedPages: ImportReport['shiftedPages'] = []
  const owner = new Map<string, string>()
  for (const page of new Set([...assetPages.keys(), ...liabilityPages.keys()])) {
    const d = parsePageTitle(page)
    const other = owner.get(d.month)
    if (other !== undefined) throw new Error(`pages "${other}" and "${page}" both map to ${d.month}`)
    owner.set(d.month, page)
    pageMonths[page] = d.month
    if (d.undated) undatedPages.push({ page, month: d.month })
    if (d.shifted) shiftedPages.push({ page, month: d.month })
  }
  const months = [...owner.keys()].sort()
  const finalMonth = months[months.length - 1]

  // 2. Assets.
  const balances: PlannedBalance[] = []
  const unnamedAssets: ImportReport['unnamedAssets'] = []
  const blankAmounts: ImportReport['blankAmounts'] = []
  const accountState = new Map<string, { side: Side; name: string; categories: string[]; lastMonth: string; sortOrder: number }>()
  const touch = (side: Side, name: string, category: string, month: string, sortOrder: number) => {
    const key = `${side}\u0000${name}`
    const s = accountState.get(key) ?? { side, name, categories: [], lastMonth: month, sortOrder }
    if (s.categories[s.categories.length - 1] !== category) s.categories.push(category)
    s.lastMonth = month
    s.sortOrder = sortOrder
    accountState.set(key, s)
  }
  for (const month of months) {
    const seen = new Set<string>()
    const rows = assetPages.get(owner.get(month)!) ?? []
    rows.forEach((r, i) => {
      const name = r.title.trim() || UNNAMED
      if (seen.has(name)) throw new Error(`asset "${name}" appears twice in ${month}`)
      seen.add(name)
      if (r.title.trim() === '') unnamedAssets.push({ month })
      let amount = 0
      if (r.amount.trim() === '') blankAmounts.push({ month, side: 'asset', name })
      else amount = parseAmount(r.amount, `assets ${month} ${name}`)
      touch('asset', name, ASSET_CATEGORIES.has(r.type) ? r.type : '其他', month, i)
      balances.push({ month, side: 'asset', name, amount, note: blankToNull(r.note) })
    })
  }

  // 3. Liabilities: balances, recurring payments, and unnamed subtotal / statement rows.
  const balanceRows: LiabilityBalance[] = []
  const candidates: Candidate[] = []
  const typed = new Map<string, { recurring: number | null; base: number | null }>()
  const statements = new Map<string, string[]>()
  const counts = { untitled: 0, subtotals: 0, statements: 0, other: 0, recurringRows: 0 }
  for (const month of months) {
    for (const r of liabilityPages.get(owner.get(month)!) ?? []) {
      const title = r.title.trim()
      if (title && r.amount.trim() !== '') {
        balanceRows.push({ month, title, type: r.type, amount: parseAmount(r.amount, `liabilities ${month} ${title}`), note: r.note, account: r.account })
      } else if (title) {
        const amount = parseMonthlyPayment(r.note)
        if (amount === null) throw new Error(`recurring row "${title}" in ${month} has no monthly amount in its note`)
        counts.recurringRows++
        candidates.push({ month, name: title, category: r.type.trim() || '其他', amount, payFrom: blankToNull(r.account.trim()), accountName: null, note: blankToNull(r.note) })
      } else {
        counts.untitled++
        const note = r.note.trim()
        const sub = /^(每月共還|每月基本|以上)\s*([\d,]*)/.exec(note)
        if (sub) {
          counts.subtotals++
          const t = typed.get(month) ?? { recurring: null, base: null }
          const value = sub[2] ? Number(sub[2].replace(/,/g, '')) : null
          if (sub[1] === '每月共還') t.recurring = value
          if (sub[1] === '每月基本') t.base = value
          typed.set(month, t)
        } else if (note.startsWith('本期信用卡')) {
          counts.statements++
          statements.set(month, [...(statements.get(month) ?? []), note])
        } else counts.other++
      }
    }
  }

  // Name each balance row. A name repeated within one page is told apart by the original loan amount.
  const repeated = new Set<string>()
  const pageGroups = new Map<string, LiabilityBalance[]>()
  for (const r of balanceRows) {
    const k = `${r.month}\u0000${r.title}`
    pageGroups.set(k, [...(pageGroups.get(k) ?? []), r])
  }
  for (const g of pageGroups.values()) if (g.length > 1) repeated.add(g[0].title)
  const fmt = (n: number) => n.toLocaleString('en-US')
  const duplicateLoans: ImportReport['duplicateLoans'] = []
  const named = new Map<LiabilityBalance, string>()
  // Names each repeated title used in its latest earlier month, so a row that lost its
  // 原貸 note (a loan in its payoff month) stays on the account it had before.
  const previousNames = new Map<string, string[]>()
  const groupsByMonth = [...pageGroups.values()].sort((a, b) => a[0].month.localeCompare(b[0].month))
  for (const g of groupsByMonth) {
    const { month, title } = g[0]
    if (!repeated.has(title)) {
      g.forEach((r) => named.set(r, title))
      continue
    }
    const entries: ImportReport['duplicateLoans'][number]['names'] = []
    const originals = g.map((r) => originalLoan(r.note))
    let missing = 0
    const used = new Map<number, number>()
    g.forEach((r, i) => {
      const o = originals[i]
      let label: string
      let basis: (typeof entries)[number]['basis'] = 'original'
      if (o === null) {
        label = g.length === 1 ? '' : `未標原貸 ${++missing}`
        basis = 'missing original'
      } else if (originals.filter((x) => x === o).length > 1) {
        const n = (used.get(o) ?? 0) + 1
        used.set(o, n)
        label = n === 1 ? `原貸 ${fmt(o)}` : `原貸 ${fmt(o)} #${n}`
        basis = 'repeated original'
      } else label = `原貸 ${fmt(o)}`
      const name = label ? `${title}（${label}）` : title
      named.set(r, name)
      entries.push({ name, basis })
    })
    const unlabelled = g.map((r, i) => (originals[i] === null ? i : -1)).filter((i) => i >= 0)
    if (unlabelled.length === 1) {
      const taken = new Set(entries.filter((_, i) => i !== unlabelled[0]).map((e) => e.name))
      const free = (previousNames.get(title) ?? []).filter((n) => !taken.has(n))
      if (free.length === 1) {
        named.set(g[unlabelled[0]], free[0])
        entries[unlabelled[0]] = { name: free[0], basis: 'same as previous month' }
      }
    }
    previousNames.set(title, entries.map((e) => e.name))
    if (g.length > 1) duplicateLoans.push({ month, title, names: entries })
  }

  const unparsedPayments: ImportReport['unparsedPayments'] = []
  const seenBalance = new Set<string>()
  const liabilitySort = new Map<string, number>()
  for (const r of balanceRows) {
    const name = named.get(r)!
    const key = `${r.month}\u0000${name}`
    if (seenBalance.has(key)) throw new Error(`liability "${name}" appears twice in ${r.month}`)
    seenBalance.add(key)
    const index = liabilitySort.get(r.month) ?? 0
    liabilitySort.set(r.month, index + 1)
    touch('liability', name, r.title.includes('借') ? '借款' : (LIABILITY_BY_TYPE[r.type] ?? '其他'), r.month, index)
    balances.push({ month: r.month, side: 'liability', name, amount: r.amount, note: blankToNull(r.note) })
    const pay = parseMonthlyPayment(r.note)
    if (pay === null) unparsedPayments.push({ month: r.month, name })
    else candidates.push({ month: r.month, name, category: '貸款還款', amount: pay, payFrom: blankToNull(r.account.trim()), accountName: name, note: null })
  }

  // 4. Merge consecutive months of the same payment into one start/end row.
  const recurring: PlannedRecurring[] = []
  const open = new Map<string, PlannedRecurring>()
  const byMonth = new Map<string, Candidate[]>()
  for (const c of candidates) byMonth.set(c.month, [...(byMonth.get(c.month) ?? []), c])
  months.forEach((month, i) => {
    const now = new Map<string, Candidate>()
    for (const c of byMonth.get(month) ?? []) {
      const key = `${c.name}\u0000${c.amount}\u0000${c.category}`
      if (now.has(key)) throw new Error(`payment "${c.name}" appears twice in ${month}`)
      now.set(key, c)
    }
    for (const [key, run] of open) {
      const c = now.get(key)
      if (!c) {
        run.endMonth = months[i - 1]
        open.delete(key)
        continue
      }
      run.payFrom = c.payFrom ?? run.payFrom
      run.note = c.note ?? run.note
      now.delete(key)
    }
    for (const [key, c] of now) {
      const run: PlannedRecurring = { name: c.name, category: c.category, amount: c.amount, payFrom: c.payFrom, accountName: c.accountName, startMonth: month, endMonth: null, note: c.note }
      recurring.push(run)
      open.set(key, run)
    }
  })

  // 5. Accounts and snapshots.
  const accounts: PlannedAccount[] = [...accountState.values()].map((s) => ({
    side: s.side,
    category: s.categories[s.categories.length - 1],
    name: s.name,
    sortOrder: s.sortOrder,
    archived: s.lastMonth !== finalMonth,
  }))
  const snapshots: PlannedSnapshot[] = months.map((month) => ({ month, note: statements.get(month)?.join('\n') ?? null }))
  const categoryChanges = [...accountState.values()]
    .filter((s) => s.categories.length > 1)
    .map((s) => ({ side: s.side, name: s.name, categories: s.categories }))

  const monthReports: MonthReport[] = months.map((month) => {
    const t = totalsOf(month, balances, accounts)
    return {
      month,
      ...t,
      computedRecurring: recurringTotal(recurring, month),
      typedRecurring: typed.get(month)?.recurring ?? null,
      typedBase: typed.get(month)?.base ?? null,
    }
  })

  return {
    accounts,
    snapshots,
    balances,
    recurring,
    pageMonths,
    report: {
      months: monthReports,
      counts: {
        assetRows: assetRows.length,
        liabilityBalanceRows: balanceRows.length,
        recurringRows: counts.recurringRows,
        untitledRows: counts.untitled,
        untitledSubtotals: counts.subtotals,
        untitledStatements: counts.statements,
        untitledOther: counts.other,
        paymentsParsed: balanceRows.length - unparsedPayments.length,
        paymentsUnparsed: unparsedPayments.length,
        accounts: accounts.length,
        snapshots: snapshots.length,
        balances: balances.length,
        recurring: recurring.length,
      },
      undatedPages,
      shiftedPages,
      unnamedAssets,
      blankAmounts,
      categoryChanges,
      duplicateLoans,
      unparsedPayments,
      archived: accounts.filter((a) => a.archived).map((a) => a.name),
    },
  }
}

function totalsOf(month: string, balances: PlannedBalance[], accounts: PlannedAccount[]) {
  const ids = new Map(accounts.map((a, i) => [`${a.side}\u0000${a.name}`, i]))
  const { assets, liabilities, net } = summarizeMonth(
    balances.filter((b) => b.month === month).map((b) => ({ accountId: ids.get(`${b.side}\u0000${b.name}`)!, amount: b.amount })),
    accounts.map((a, i) => ({ id: i, side: a.side, category: a.category })),
  )
  return { assets, liabilities, net }
}

export type TotalsMismatch = { month: string; side: Side; csv: number; plan: number }

// Compare each month's planned totals with a direct sum of the CSV amount column.
export function verifyTotals(plan: ImportPlan, assetRows: AssetCsvRow[], liabilityRows: LiabilityCsvRow[]): TotalsMismatch[] {
  const sums = new Map<string, number>()
  const add = (rows: { page_title: string; amount: string }[], side: Side) => {
    for (const r of rows) {
      const month = plan.pageMonths[r.page_title]
      if (month === undefined) throw new Error(`page "${r.page_title}" has no month in the plan`)
      const key = `${month}\u0000${side}`
      sums.set(key, (sums.get(key) ?? 0) + (r.amount.trim() === '' ? 0 : parseAmount(r.amount, `${side} ${month}`)))
    }
  }
  add(assetRows, 'asset')
  add(liabilityRows, 'liability')
  const mismatches: TotalsMismatch[] = []
  for (const month of plan.snapshots.map((x) => x.month)) {
    const planned = totalsOf(month, plan.balances, plan.accounts)
    for (const side of ['asset', 'liability'] as const) {
      const csv = sums.get(`${month}\u0000${side}`) ?? 0
      const value = side === 'asset' ? planned.assets : planned.liabilities
      if (csv !== value) mismatches.push({ month, side, csv, plan: value })
    }
  }
  return mismatches
}

const n = (x: number | null) => (x === null ? '-' : x.toLocaleString('en-US'))

export function formatReport(plan: ImportPlan, mismatches: TotalsMismatch[]): string {
  const r = plan.report
  const c = r.counts
  const lines: string[] = []
  lines.push('== Monthly totals (month, assets, liabilities, net, recurring computed / typed 每月共還 / typed 每月基本) ==')
  for (const m of r.months) {
    lines.push(`${m.month.slice(0, 7)}  ${n(m.assets)}  ${n(m.liabilities)}  ${n(m.net)}  ${n(m.computedRecurring)} / ${n(m.typedRecurring)} / ${n(m.typedBase)}`)
  }
  lines.push('', '== Total check against direct CSV sums ==')
  if (mismatches.length === 0) lines.push(`all ${r.months.length} months match`)
  for (const x of mismatches) lines.push(`MISMATCH ${x.month.slice(0, 7)} ${x.side}: csv ${n(x.csv)}, plan ${n(x.plan)}`)
  lines.push('', '== Needs a look ==')
  for (const p of r.undatedPages) lines.push(`no year in title, read as ${p.month.slice(0, 7)}: ${p.page}`)
  for (const p of r.shiftedPages) lines.push(`(B) page read as ${p.month.slice(0, 7)}: ${p.page}`)
  for (const u of r.unnamedAssets) lines.push(`asset row without a name in ${u.month.slice(0, 7)}, named ${UNNAMED}`)
  for (const b of r.blankAmounts) lines.push(`blank amount read as 0: ${b.month.slice(0, 7)} ${b.side} ${b.name}`)
  for (const k of r.categoryChanges) lines.push(`category changed over time (${k.side}) ${k.name}: ${k.categories.join(' -> ')}`)
  for (const d of r.duplicateLoans) lines.push(`same name twice in ${d.month.slice(0, 7)}: ${d.names.map((x) => `${x.name} [${x.basis}]`).join(' | ')}`)
  lines.push(`payment amount not found in the note of ${c.paymentsUnparsed} liability balance rows (balance kept, note kept)`)
  lines.push(`accounts archived because the last month does not list them: ${r.archived.length}`)
  lines.push('', '== Counts ==')
  lines.push(`asset rows ${c.assetRows}, liability balance rows ${c.liabilityBalanceRows}, recurring rows ${c.recurringRows}`)
  lines.push(`untitled rows ${c.untitledRows} (subtotals ${c.untitledSubtotals}, card statements ${c.untitledStatements}, other ${c.untitledOther})`)
  lines.push(`balance rows with a parsed monthly payment ${c.paymentsParsed}, without ${c.paymentsUnparsed}`)
  lines.push(`to import: ${c.accounts} accounts, ${c.snapshots} months, ${c.balances} balances, ${c.recurring} recurring rows`)
  return lines.join('\n')
}
