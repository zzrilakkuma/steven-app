import { readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { parseRecords } from '@/lib/ledger/csv'
import {
  buildImportPlan,
  formatReport,
  parseMonthlyPayment,
  parsePageTitle,
  UNNAMED,
  verifyTotals,
  type AssetCsvRow,
  type ImportPlan,
  type LiabilityCsvRow,
} from '@/lib/ledger/import'

const dir = path.resolve(__dirname, '../fixtures/ledger')
const read = (f: string) => readFileSync(path.join(dir, f), 'utf8')

let assets: AssetCsvRow[]
let liabilities: LiabilityCsvRow[]
let plan: ImportPlan

beforeAll(() => {
  assets = parseRecords(read('assets.csv')) as AssetCsvRow[]
  liabilities = parseRecords(read('liabilities.csv')) as LiabilityCsvRow[]
  plan = buildImportPlan(assets, liabilities)
})

const balance = (month: string, side: 'asset' | 'liability', name: string) =>
  plan.balances.find((b) => b.month === month && b.side === side && b.name === name)
const run = (name: string, startMonth: string) => plan.recurring.find((r) => r.name === name && r.startMonth === startMonth)

describe('parsePageTitle', () => {
  it('reads year and month from the title', () => {
    expect(parsePageTitle('2025個人帳務三月').month).toBe('2025-03-01')
    expect(parsePageTitle('2024個人帳務十二月').month).toBe('2024-12-01')
    expect(parsePageTitle('2024個人帳務十一月').month).toBe('2024-11-01')
    expect(parsePageTitle('2024個人帳務十月').month).toBe('2024-10-01')
  })

  it('reads a title without a year as 2021', () => {
    expect(parsePageTitle('個人帳務十月')).toEqual({ month: '2021-10-01', undated: true, shifted: false })
  })

  it('reads (A) in place and (B) one year later', () => {
    expect(parsePageTitle('2025個人帳務二月(A)').month).toBe('2025-02-01')
    expect(parsePageTitle('2025個人帳務二月(B)')).toMatchObject({ month: '2026-02-01', shifted: true })
  })

  it('rejects other titles', () => {
    expect(() => parsePageTitle('隨便一頁')).toThrow(/unrecognised/)
  })
})

describe('parseMonthlyPayment', () => {
  it.each([
    ['每月 5,417', 5417],
    ['每月6號 8,000', 8000],
    ['原貸300000 每月4311 7號', 4311],
    ['7.8% 原 100000 每月17號 1595', 1595],
    ['2025/10/14<br />7.12% 原 950000 每月 號 14394', 14394],
    ['每月 4311 有租補的情況下', 4311],
  ])('%s -> %i', (note, amount) => {
    expect(parseMonthlyPayment(note)).toBe(amount)
  })

  it.each([[''], ['原貸300000'], ['原貸300000 每月'], ['11/6 還一萬']])('finds nothing in "%s"', (note) => {
    expect(parseMonthlyPayment(note)).toBeNull()
  })
})

describe('months', () => {
  it('maps every page, including the undated and the (B) page', () => {
    expect(plan.snapshots.map((s) => s.month)).toEqual([
      '2021-10-01',
      '2021-11-01',
      '2022-01-01',
      '2025-02-01',
      '2026-02-01',
      '2026-03-01',
    ])
    expect(plan.report.undatedPages.map((p) => p.month)).toEqual(['2021-10-01', '2021-11-01'])
    expect(plan.report.shiftedPages).toEqual([{ page: '2025個人帳務二月(B)', month: '2026-02-01' }])
  })

  it('refuses two pages that land on the same month', () => {
    const dup = [...assets, { ...assets[0], page_title: '2021個人帳務十月' }]
    expect(() => buildImportPlan(dup, liabilities)).toThrow(/both map/)
  })
})

describe('assets', () => {
  it('keeps a comma inside a quoted note', () => {
    expect(balance('2021-11-01', 'asset', '基金甲')?.note).toBe('留著,不動')
  })

  it('names the unnamed row, files it under 其他 and reports it', () => {
    expect(balance('2021-10-01', 'asset', UNNAMED)).toMatchObject({ amount: 0 })
    expect(plan.accounts.find((a) => a.name === UNNAMED)?.category).toBe('其他')
    expect(plan.report.unnamedAssets).toEqual([{ month: '2021-10-01' }])
  })

  it('reads a blank amount as 0 and reports it', () => {
    expect(balance('2025-02-01', 'asset', '基金甲')?.amount).toBe(0)
    expect(plan.report.blankAmounts).toEqual([
      { month: '2021-10-01', side: 'asset', name: UNNAMED },
      { month: '2025-02-01', side: 'asset', name: '基金甲' },
    ])
  })

  it('uses the last category of an account and reports the change', () => {
    expect(plan.accounts.find((a) => a.side === 'asset' && a.name === '共同帳')?.category).toBe('投資')
    expect(plan.report.categoryChanges).toContainEqual({ side: 'asset', name: '共同帳', categories: ['其他', '投資'] })
  })

  it('archives accounts that the last month no longer lists', () => {
    const archived = plan.accounts.filter((a) => a.archived).map((a) => a.name)
    expect(archived).toContain('基金甲')
    expect(archived).not.toContain('錢包')
  })

  it('rejects a negative or non-numeric amount', () => {
    expect(() => buildImportPlan([{ ...assets[0], amount: '-5' }], [])).toThrow(/non-negative/)
    expect(() => buildImportPlan([{ ...assets[0], amount: '1.5' }], [])).toThrow(/non-negative/)
  })

  it('rejects a name twice on one page', () => {
    expect(() => buildImportPlan([assets[0], { ...assets[0] }], [])).toThrow(/twice/)
  })
})

describe('liabilities', () => {
  it('keeps rows with a name and an amount as balances, categorised by type', () => {
    expect(balance('2021-10-01', 'liability', '甲信貸')?.amount).toBe(1000)
    const category = (name: string) => plan.accounts.find((a) => a.side === 'liability' && a.name === name)?.category
    expect(category('甲信貸')).toBe('貸款')
    expect(category('筆電')).toBe('分期')
    expect(category('朋友借款')).toBe('借款')
  })

  it('keeps the note of a balance whose payment cannot be read', () => {
    expect(balance('2021-10-01', 'liability', '甲信貸')?.note).toBe('原貸1200')
    expect(plan.report.unparsedPayments.map((p) => p.name).sort()).toEqual(['乙信貸（未標原貸 1）', '甲信貸', '筆電'])
  })

  it('tells same-named loans on one page apart by original amount', () => {
    expect(balance('2025-02-01', 'liability', '乙信貸（原貸 900）')?.amount).toBe(850)
    expect(balance('2025-02-01', 'liability', '乙信貸（原貸 500）')?.amount).toBe(300)
    expect(plan.report.duplicateLoans).toContainEqual({
      month: '2025-02-01',
      title: '乙信貸',
      names: [
        { name: '乙信貸（原貸 900）', basis: 'original' },
        { name: '乙信貸（原貸 500）', basis: 'original' },
      ],
    })
  })

  it('numbers loans that share an original amount or have none, in page order', () => {
    expect(balance('2026-03-01', 'liability', '乙信貸（原貸 500）')?.amount).toBe(200)
    expect(balance('2026-03-01', 'liability', '乙信貸（原貸 500 #2）')?.amount).toBe(190)
    expect(balance('2026-03-01', 'liability', '乙信貸（未標原貸 1）')?.amount).toBe(50)
    const bases = plan.report.duplicateLoans.find((d) => d.month === '2026-03-01')?.names.map((n) => n.basis)
    expect(bases).toEqual(['original', 'repeated original', 'repeated original', 'missing original'])
  })

  it('keeps a loan that lost its original-amount note on the account it had the month before', () => {
    const row = (page: string, amount: string, note: string): LiabilityCsvRow =>
      ({ page_title: page, date_label: '', amount, type: '貸款', title: '丙貸', note, account: '', text_col: '', url: '' }) as LiabilityCsvRow
    const p = buildImportPlan([], [
      row('2030個人帳務一月', '300', '原貸 800'),
      row('2030個人帳務一月', '90', '原貸 100'),
      row('2030個人帳務二月', '0', '已清償'),
      row('2030個人帳務二月', '80', '原貸 100'),
    ])
    expect(p.accounts.map((a) => a.name).sort()).toEqual(['丙貸（原貸 100）', '丙貸（原貸 800）'])
    expect(p.balances.find((b) => b.month === '2030-02-01' && b.name === '丙貸（原貸 800）')?.amount).toBe(0)
    expect(p.report.duplicateLoans.find((d) => d.month === '2030-02-01')?.names[0].basis).toBe('same as previous month')
  })

  it('names a lone row by its original amount once the name is repeated elsewhere', () => {
    expect(balance('2022-01-01', 'liability', '乙信貸（原貸 900）')?.amount).toBe(80)
  })

  it('keeps one account per loan across months', () => {
    const loans = plan.accounts.filter((a) => a.name.startsWith('乙信貸'))
    expect(loans.map((a) => a.name).sort()).toEqual([
      '乙信貸（原貸 500 #2）',
      '乙信貸（原貸 500）',
      '乙信貸（原貸 900）',
      '乙信貸（未標原貸 1）',
    ])
  })
})

describe('recurring payments', () => {
  it('turns a balance row with a monthly payment into a payment linked to the loan', () => {
    expect(run('甲信貸', '2021-11-01')).toMatchObject({
      category: '貸款還款',
      amount: 50,
      payFrom: '銀行乙',
      accountName: '甲信貸',
      endMonth: '2022-01-01',
    })
  })

  it('merges consecutive months of an unchanged amount and ends the run on the last month', () => {
    expect(run('影音', '2021-10-01')).toMatchObject({ amount: 99, endMonth: '2021-11-01', category: '訂閱', payFrom: '銀行甲', accountName: null })
    expect(run('保費', '2021-10-01')).toMatchObject({ amount: 500, endMonth: '2022-01-01' })
  })

  it('splits a payment into two rows when the amount changes once', () => {
    const rows = plan.recurring.filter((r) => r.name === '影音')
    expect(rows.map((r) => [r.amount, r.startMonth, r.endMonth])).toEqual([
      [99, '2021-10-01', '2021-11-01'],
      [120, '2022-01-01', '2025-02-01'],
    ])
  })

  it('leaves the end month empty for a payment still listed in the last month', () => {
    expect(run('乙信貸（原貸 900）', '2022-01-01')).toMatchObject({ amount: 40, endMonth: null })
    expect(run('朋友借款', '2026-03-01')).toMatchObject({ amount: 7, endMonth: null })
  })

  it('does not bridge a month where the payment was missing', () => {
    const row = (page: string, title: string): LiabilityCsvRow =>
      ({ page_title: page, date_label: '', amount: '', type: '訂閱', title, note: '每月 10', account: '', text_col: '', url: '' }) as LiabilityCsvRow
    const p = buildImportPlan([], [
      row('2030個人帳務一月', '雜誌'),
      row('2030個人帳務二月', '別的'),
      row('2030個人帳務三月', '雜誌'),
    ])
    const runs = p.recurring.filter((r) => r.name === '雜誌').map((r) => [r.startMonth, r.endMonth])
    expect(runs).toEqual([
      ['2030-01-01', '2030-01-01'],
      ['2030-03-01', null],
    ])
  })

  it('refuses a recurring row whose amount cannot be read', () => {
    const bad = [{ ...liabilities[2], note: '看狀況' }]
    expect(() => buildImportPlan(assets, bad)).toThrow(/monthly amount/)
  })
})

describe('untitled rows', () => {
  it('are not data: subtotals feed the report, statements go to the snapshot note', () => {
    expect(plan.report.counts).toMatchObject({ untitledRows: 3, untitledSubtotals: 1, untitledStatements: 1, untitledOther: 1 })
    expect(plan.snapshots.find((s) => s.month === '2021-11-01')?.note).toBe('本期信用卡<br />甲卡 100<br />——')
    expect(plan.snapshots.find((s) => s.month === '2021-10-01')?.note).toBeNull()
    expect(plan.accounts.some((a) => a.side === 'liability' && a.name === '')).toBe(false)
    const oct = plan.report.months[0]
    expect(oct).toMatchObject({ typedRecurring: 1000, computedRecurring: 599 })
  })
})

describe('totals check', () => {
  it('matches a direct CSV sum for every month', () => {
    expect(verifyTotals(plan, assets, liabilities)).toEqual([])
    const totals = Object.fromEntries(plan.report.months.map((m) => [m.month, [m.assets, m.liabilities, m.net]]))
    expect(totals['2021-10-01']).toEqual([600, 1300, -700])
    expect(totals['2026-03-01']).toEqual([230, 1210, -980])
  })

  it('reports a month whose planned balance drifts from the CSV', () => {
    const drifted = { ...plan, balances: plan.balances.map((b) => (b.name === '錢包' && b.month === '2021-11-01' ? { ...b, amount: b.amount + 1 } : b)) }
    expect(verifyTotals(drifted, assets, liabilities)).toEqual([{ month: '2021-11-01', side: 'asset', csv: 620, plan: 621 }])
  })

  it('reports a CSV row the plan dropped', () => {
    const dropped = { ...plan, balances: plan.balances.filter((b) => b.name !== '筆電') }
    expect(verifyTotals(dropped, assets, liabilities)).toEqual([{ month: '2021-10-01', side: 'liability', csv: 1300, plan: 1000 }])
  })
})

describe('formatReport', () => {
  it('states that all months match and lists the items to review', () => {
    const text = formatReport(plan, [])
    expect(text).toContain('all 6 months match')
    expect(text).toContain('same name twice in 2026-03')
    expect(text).toContain('category changed over time')
  })

  it('prints each mismatch', () => {
    expect(formatReport(plan, [{ month: '2021-10-01', side: 'asset', csv: 1, plan: 2 }])).toContain('MISMATCH 2021-10 asset')
  })
})
