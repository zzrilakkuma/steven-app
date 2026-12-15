import { layoutChart } from '@/lib/ledger/chart'
import { formatAmount, monthLabel } from '@/lib/ledger/format'
import type { TrendView } from '@/lib/ledger/trendView'
import styles from '../ledger.module.css'

const SIZE = { width: 356, height: 196 }
const DOT_RADIUS = 3
const MARK_LENGTH = 4
const LABEL_DROP = 20

/**
 * 淨值折線圖：手寫 SVG，座標全由 layoutChart 算好。橫軸照實際月份排，沒記的月份沒有點、線直接連過去。
 * 刻度和數字是真的文字（系統字、tabular-nums）。不動畫。
 */
export default function TrendChart({ view }: { view: TrendView }) {
  const l = layoutChart(view.points, SIZE)
  const first = view.points[0]
  const last = view.points[view.points.length - 1]
  const summary =
    view.points.length === 1
      ? `淨值走勢，${monthLabel(first.month)} 一個月，${formatAmount(first.net)}`
      : `淨值走勢，${monthLabel(first.month)} 到 ${monthLabel(last.month)}，共 ${view.points.length} 個月，從 ${formatAmount(first.net)} 到 ${formatAmount(last.net)}`

  return (
    <svg className={styles.chart} viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} role="img" aria-label={summary}>
      {l.yTicks.map((t) => (
        <g key={t.value}>
          <line className={styles.chartGrid} x1={l.plot.left} x2={l.plot.right} y1={t.y} y2={t.y} />
          <text className={`${styles.chartText} num`} x={l.plot.left - 8} y={t.y} dy="0.32em" textAnchor="end">
            {t.label}
          </text>
        </g>
      ))}
      {l.xMarks.map((x, i) => (
        <line key={i} className={styles.chartGrid} x1={x} x2={x} y1={l.plot.bottom} y2={l.plot.bottom + MARK_LENGTH} />
      ))}
      {l.xLabels.map((t) => (
        <text key={t.text} className={`${styles.chartText} num`} x={t.x} y={l.plot.bottom + LABEL_DROP} textAnchor={t.anchor}>
          {t.text}
        </text>
      ))}
      {l.path && <path className={styles.chartLine} d={l.path} />}
      {(l.showDots || l.dots.length === 1 ? l.dots : l.dots.slice(-1)).map((d) => (
        <circle key={d.month} className={styles.chartDot} cx={d.x} cy={d.y} r={DOT_RADIUS} />
      ))}
    </svg>
  )
}
