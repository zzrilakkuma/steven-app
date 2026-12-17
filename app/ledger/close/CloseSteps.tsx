'use client'

import Link from 'next/link'
import GroupShell from '../../_ui/Group'
import { carriedRows, STEP_SIDE, type FlowStep } from '@/lib/ledger/closeFlow'
import { formatAmount, formatDelta, monthLabel } from '@/lib/ledger/format'
import type { MonthGroup, MonthView } from '@/lib/ledger/monthView'
import BalanceGroups from '../_components/BalanceGroups'
import Figures from '../_components/Figures'
import { useMonthEdits, type MonthEdits } from '../_components/useMonthEdits'
import ledger from '../ledger.module.css'
import styles from './close.module.css'
import FlowFooter, { nextClass } from './FlowFooter'

type Props = {
  view: MonthView
  step: Exclude<FlowStep, 'monthly'>
  /** 這個月的固定支出合計（只有總結用）。 */
  monthlyTotal: number
  top: React.ReactNode
}

const SIDE_TEXT = { assets: { label: '資產', key: 'assets' }, liabilities: { label: '負債', key: 'liabilities' } } as const
// 這一步整頁都是同一邊，組標題只寫類別
const categoryTitle = (g: MonthGroup) => g.category

/** 月結流程的資產、負債、總結三步（固定支出那一步是 MonthlyScreen）。改動跟「這個月」用同一套，當下就存。 */
export default function CloseSteps({ view: saved, step, monthlyTotal, top }: Props) {
  const edits = useMonthEdits(saved)
  return (
    <div className={ledger.page}>
      {top}
      {step === 'summary' ? <Summary edits={edits} monthlyTotal={monthlyTotal} /> : <SideStep edits={edits} step={step} />}
    </div>
  )
}

function SideStep({ edits, step }: { edits: MonthEdits; step: 'assets' | 'liabilities' }) {
  const { view } = edits
  const { label, key } = SIDE_TEXT[step]
  const side = STEP_SIDE[step]
  return (
    <>
      <section className={ledger.summary} aria-label={label}>
        <header className={`${ledger.head} ${styles.stepHead}`}>
          <h1 className={ledger.month}>
            {label}共 <span className="num">{formatAmount(view.totals[key])}</span>
          </h1>
          {view.delta && <p className={`${ledger.figureDelta} num`}>比上次 {formatDelta(view.delta[key])}</p>}
        </header>
      </section>

      {view.empty && step === 'assets' && <p className={`brand ${ledger.emptyPanel}`}>還沒有帳戶，先加第一個</p>}

      <BalanceGroups groups={view.groups.filter((g) => g.side === side)} edits={edits} title={categoryTitle} />
      <FlowFooter step={step} />
    </>
  )
}

function Summary({ edits, monthlyTotal }: { edits: MonthEdits; monthlyTotal: number }) {
  const { view, close } = edits
  const carried = carriedRows(view)
  return (
    <>
      <section className={ledger.summary} aria-label="這個月的總結">
        <header className={ledger.head}>
          <h1 className={`${ledger.month} num`}>{monthLabel(view.month)}</h1>
          <p className={ledger.status}>{view.closed ? '結好了' : '還沒結'}</p>
        </header>
        <Figures view={view}>
          <div className={ledger.figure}>
            <dt>固定支出</dt>
            <dd className={`${ledger.figureValue} num`}>{formatAmount(monthlyTotal)}</dd>
            <dd className={ledger.figureDelta}>每個月</dd>
          </div>
        </Figures>
      </section>

      {view.empty && <p className={`brand ${ledger.emptyPanel}`}>還沒有帳戶，先加第一個</p>}

      {carried.length > 0 && (
        <GroupShell id="close-carried" title="沿用上月的" count={`${carried.length} 個`}>
          <p className={`${ledger.hint} ${styles.note}`}>這幾個還是上個月的金額。不改也可以結，照這些數字算。</p>
          <ul className={ledger.rows}>
            {carried.map((r) => (
              <li key={r.accountId} className={`${ledger.row} ${styles.plainRow}`}>
                <span className={ledger.rowMain}>
                  <span className={ledger.name}>{r.name}</span>
                  <span className={ledger.sub}>{r.side === 'liability' ? `負債・${r.category}` : r.category}</span>
                </span>
                <span className={`${ledger.amount} num`}>{formatAmount(r.amount)}</span>
              </li>
            ))}
          </ul>
        </GroupShell>
      )}

      <FlowFooter
        step="summary"
        action={
          view.closed ? (
            <Link href="/ledger" className={nextClass}>
              回這個月
            </Link>
          ) : (
            <button type="button" className={nextClass} onClick={close}>
              結好了
            </button>
          )
        }
      />
    </>
  )
}
