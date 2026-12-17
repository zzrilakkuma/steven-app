'use client'

import Link from 'next/link'
import controls from '../../_ui/controls.module.css'
import { monthLabel } from '@/lib/ledger/format'
import type { MonthGroup, MonthView } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'
import BalanceGroups from './BalanceGroups'
import Figures from './Figures'
import { useMonthEdits } from './useMonthEdits'

const groupTitle = (g: MonthGroup) => (g.side === 'liability' ? `負債・${g.category}` : g.category)

type Props = {
  view: MonthView
  top: React.ReactNode
  /** 月結流程的入口（只有當月有）；結好了或還沒有帳戶時不放。 */
  flowHref?: string
}

/** 「這個月」整個畫面。只讀 MonthView；改動先套在畫面上（useOptimistic），Server Action 失敗就自動退回。 */
export default function MonthScreen({ view: saved, top, flowHref }: Props) {
  const edits = useMonthEdits(saved)
  const { view } = edits

  return (
    <div className={styles.page}>
      {top}
      <section className={styles.summary} aria-label="這個月">
        <header className={styles.head}>
          <h1 className={`${styles.month} num`}>{monthLabel(view.month)}</h1>
          <p className={styles.status}>{view.closed ? '結好了' : '還沒結'}</p>
        </header>
        {!view.empty && <Figures view={view} />}
        {flowHref && !view.closed && !view.empty && (
          <div className={styles.add}>
            <Link href={flowHref} className={`${controls.textButton} ${controls.press} ${styles.addButton} ${styles.linkButton}`}>
              一步一步結
            </Link>
          </div>
        )}
      </section>

      {view.empty && <p className={`brand ${styles.empty}`}>還沒有帳戶，先加第一個</p>}

      <BalanceGroups groups={view.groups} edits={edits} title={groupTitle} />

      {!view.closed && (
        <button type="button" className={`${controls.primaryButton} ${controls.press} ${styles.close}`} onClick={edits.close}>
          結好了
        </button>
      )}
    </div>
  )
}
