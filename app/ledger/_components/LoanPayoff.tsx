'use client'

import { useState } from 'react'
import GroupShell from '../../_ui/Group'
import controls from '../../_ui/controls.module.css'
import { layoutPayoffChart } from '@/lib/ledger/chart'
import { formatAmount, monthLabel } from '@/lib/ledger/format'
import type { PayoffLine, PayoffView } from '@/lib/ledger/payoffView'
import styles from '../ledger.module.css'
import loan from '../loan.module.css'

const SIZE = { width: 356, height: 180 }
const DOT_RADIUS = 4
const MARK_LENGTH = 4
const LABEL_DROP = 20

/** 貸款大概哪個月還完：一句答案、一張圖（實線是結帳記錄，虛線是估計），下面點一筆就換成那一筆。 */
export default function LoanPayoff({ view }: { view: PayoffView }) {
  const [picked, setPicked] = useState(view.total.key)
  const lines = [view.total, ...view.loans]
  const line = lines.find((l) => l.key === picked) ?? view.total

  return (
    <GroupShell id="loan-payoff" title="貸款" count={`結到 ${monthLabel(line.history[line.history.length - 1].month)}`}>
      <div className={loan.answer} aria-live="polite">
        <p className={`${loan.headline} num`}>{line.headline}</p>
        <p className={`${loan.note} num`}>{line.note}</p>
      </div>
      <PayoffChart line={line} />
      {/* 只有一個月時圖上是一個點，沒有線要說明 */}
      {line.history.length > 1 && (
        <p className={loan.legend}>
          <span className={loan.key}>
            <Swatch className={loan.past} />
            結帳記錄
          </span>
          {line.how && (
            <span className={`${loan.key} num`}>
              <Swatch className={loan.future} />
              {line.how}
            </span>
          )}
        </p>
      )}
      {/* 只有一筆時，全部就是那一筆，不用選 */}
      {view.loans.length > 1 && (
        <ul className={styles.rows} aria-label="看哪一筆">
          {lines.map((l) => (
            <li key={l.key} className={styles.row}>
              <button type="button" className={`${styles.rowButton} ${controls.press} ${loan.pick}`} aria-pressed={l === line} onClick={() => setPicked(l.key)}>
                <span className={styles.rowMain}>
                  <span className={styles.name}>{l.name}</span>
                  <span className={`${styles.sub} num`}>還剩 {formatAmount(l.balance)}</span>
                </span>
                <span className={`${loan.when} num`}>{l.when}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </GroupShell>
  )
}

function Swatch({ className }: { className: string }) {
  return (
    <svg className={loan.swatch} viewBox="0 0 24 8" aria-hidden="true" focusable="false">
      <path className={className} d="M1 4H23" />
    </svg>
  )
}

/** 手寫 SVG，座標全由 layoutPayoffChart 算好；縱軸從 0 開始，線碰到底就是還完。不動畫。 */
function PayoffChart({ line }: { line: PayoffLine }) {
  const l = layoutPayoffChart(line.history, line.forecast, SIZE)
  return (
    <svg className={styles.chart} viewBox={`0 0 ${SIZE.width} ${SIZE.height}`} role="img" aria-label={`${line.name}的貸款餘額走勢，${line.headline}，${line.note}`}>
      {l.pastArea && <path className={loan.area} d={l.pastArea} />}
      {l.yTicks.map((t) => (
        <g key={t.value}>
          <line className={styles.chartGrid} x1={l.plot.left} x2={l.plot.right} y1={t.y} y2={t.y} />
          <text className={`${styles.chartText} num`} x={l.plot.left - 8} y={t.y} dy="0.32em" textAnchor="end">
            {t.label}
          </text>
        </g>
      ))}
      {l.xMarks.map((x) => (
        <line key={x} className={styles.chartGrid} x1={x} x2={x} y1={l.plot.bottom} y2={l.plot.bottom + MARK_LENGTH} />
      ))}
      {l.xLabels.map((t) => (
        <text key={t.text} className={`${styles.chartText} num`} x={t.x} y={l.plot.bottom + LABEL_DROP} textAnchor={t.anchor}>
          {t.text}
        </text>
      ))}
      {l.future && <path className={loan.future} d={l.future} />}
      {l.past && <path className={loan.past} d={l.past} />}
      <circle className={loan.now} cx={l.now.x} cy={l.now.y} r={DOT_RADIUS} />
      {l.end && <circle className={loan.end} cx={l.end.x} cy={l.end.y} r={DOT_RADIUS} />}
    </svg>
  )
}
