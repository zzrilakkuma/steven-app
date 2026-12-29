import GroupShell from '../../_ui/Group'
import { formatAmount, formatDelta, monthLabel } from '@/lib/ledger/format'
import { percentLabel, type SpendingRow, type SpendingView } from '@/lib/ledger/spendingView'
import styles from '../spending.module.css'

/** 固定支出花在哪：一句答案，下面每個類別一條橫條，直線是上次的金額。橫條只是示意，數字都是文字。不動畫。 */
export default function SpendingChart({ view }: { view: SpendingView }) {
  const { rows, total, previous } = view
  const longest = Math.max(...rows.flatMap((r) => [r.amount, r.previousAmount ?? 0]))

  return (
    <GroupShell id="fixed-spending" title="固定支出花在哪" count={monthLabel(view.month)}>
      {rows.length === 0 ? (
        <p className={styles.empty}>這個月沒有固定支出</p>
      ) : (
        <>
          <div className={styles.answer}>
            {/* 全部停掉的月份：上次有的類別還列在下面，但沒有占比可說 */}
            <p className={`${styles.headline} num`}>{total === 0 ? '這個月沒有固定支出' : `${percentLabel(rows[0].share)} 在${rows[0].category}`}</p>
            <p className={`${styles.note} num`}>
              共 {formatAmount(total)}・{comparison(total, previous)}
            </p>
          </div>
          <ul className={styles.rows}>
            {rows.map((r) => (
              <Row key={r.category} row={r} longest={longest} />
            ))}
          </ul>
          {rows.some(hasMark) && (
            <p className={styles.legend}>
              <span className={styles.swatch} aria-hidden="true" />
              直線是上次的金額，沒寫的就是沒變
            </p>
          )}
        </>
      )}
      <p className={styles.scope}>只算固定支出。刷卡的紀錄在「消費」，兩邊沒有加在一起。</p>
    </GroupShell>
  )
}

function comparison(total: number, previous: SpendingView['previous']): string {
  if (!previous) return '再記一個月就能比'
  const diff = total - previous.total
  const month = monthLabel(previous.month)
  if (diff === 0) return `跟 ${month} 一樣`
  return `比 ${month} ${diff > 0 ? '多' : '少'} ${formatAmount(Math.abs(diff))}`
}

// 上次是 0 的不畫：小字已經寫「上次沒有」
const hasMark = (r: SpendingRow) => r.previousAmount !== null && r.previousAmount > 0 && r.previousAmount !== r.amount

// 沒變的不寫，有變的才一眼看得到
function change({ amount, delta, previousAmount }: SpendingRow): string | null {
  if (delta === null || previousAmount === null) return null
  if (previousAmount === 0) return '上次沒有'
  if (amount === 0) return `這次沒有了・上次 ${formatAmount(previousAmount)}`
  return delta === 0 ? null : `比上次 ${formatDelta(delta)}`
}

function Row({ row, longest }: { row: SpendingRow; longest: number }) {
  const changed = change(row)
  return (
    <li className={styles.row}>
      <p className={styles.line}>
        <span className={styles.category}>{row.category}</span>
        <span className={`${styles.amount} num`}>
          {formatAmount(row.amount)}
          <span className={styles.share}>{percentLabel(row.share)}</span>
        </span>
      </p>
      <div className={styles.track} aria-hidden="true">
        {row.amount > 0 && <span className={styles.bar} style={{ inlineSize: `${(row.amount / longest) * 100}%` }} />}
        {hasMark(row) && (
          <span
            className={styles.mark}
            // 扣掉線寬，最長的那一條直線才不會超出右邊
            style={{ insetInlineStart: `calc((100% - var(--md-comp-spending-chart-mark-width)) * ${row.previousAmount! / longest})` }}
          />
        )}
      </div>
      {changed && <p className={`${styles.change} num`}>{changed}</p>}
    </li>
  )
}
