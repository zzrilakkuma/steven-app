'use client'

import GroupShell from '../../_ui/Group'
import { formatAmount } from '@/lib/ledger/format'
import type { MonthGroup } from '@/lib/ledger/monthView'
import styles from '../ledger.module.css'
import AddAccount from './AddAccount'
import BalanceRow from './BalanceRow'
import type { MonthEdits } from './useMonthEdits'

type Props = {
  /** 要列出來的組（整個月，或月結流程裡的一邊）。 */
  groups: MonthGroup[]
  edits: MonthEdits
  title: (g: MonthGroup) => string
}

/** 按類別分組的帳戶列，每組底下有「加一個」。「這個月」和月結流程共用。 */
export default function BalanceGroups({ groups, edits, title }: Props) {
  const { view, open, toggle, collapse, ops, add } = edits
  return (
    <>
      {groups.map((g) => {
        const key = `${g.side}-${g.category}`
        return (
          <GroupShell key={key} id={`ledger-${key}`} title={title(g)} count={formatAmount(g.subtotal)}>
            {g.rows.length > 0 && (
              <ul className={styles.rows}>
                {g.rows.map((r) => (
                  <BalanceRow
                    key={r.accountId}
                    row={r}
                    open={open === `row-${r.accountId}`}
                    onToggle={() => toggle(`row-${r.accountId}`)}
                    onCollapse={collapse}
                    ops={ops}
                  />
                ))}
              </ul>
            )}
            <AddAccount
              open={open === `add-${key}`}
              onToggle={() => toggle(`add-${key}`)}
              takenNames={view.groups.filter((x) => x.side === g.side).flatMap((x) => x.rows.map((r) => r.name))}
              onAdd={(name, amount) => add(g, name, amount)}
            />
          </GroupShell>
        )
      })}
    </>
  )
}
