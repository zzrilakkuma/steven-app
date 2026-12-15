import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCompare } from '@/lib/hunt/board'
import { COMPARE_MAX, COMPARE_MIN } from '@/lib/hunt/limits'
import { OVER_BUDGET_TEXT, type ListingRowView } from '@/lib/hunt/view'
import { getDb } from '@/lib/server/db'
import BackButton from '../_components/BackButton'
import { InfoIcon } from '../_components/icons'
import hunt from '../hunt.module.css'
import styles from './compare.module.css'

export const metadata = { title: '比較' }

const BACK = '/hunt?tab=favorites'
const DASH = '—'

function parsePlaces(raw: string | string[] | undefined): number[] | null {
  const text = Array.isArray(raw) ? raw[0] : raw
  if (!text) return null
  const parts = text.split(',')
  if (!parts.every((p) => /^\d{1,9}$/.test(p))) return null
  return [...new Set(parts.map(Number))]
}

const elevatorText = (e: boolean | null) => (e === true ? '有' : e === false ? '無' : '不明')

type Line = { label: string; cell: (r: ListingRowView) => React.ReactNode; num?: boolean }

const LINES: Line[] = [
  {
    label: '租金',
    num: true,
    cell: (r) =>
      r.priceText ? (
        <span className={styles.rent}>
          {r.priceText}
          <span className={styles.unit}> 元/月</span>
        </span>
      ) : (
        DASH
      ),
  },
  {
    label: '加起來',
    num: true,
    cell: (r) =>
      r.totalText ? (
        <>
          <span className={styles.rent}>
            {r.totalText}
            <span className={styles.unit}> 元/月</span>
          </span>
          {r.overBudget && (
            <span className={styles.over}>
              <InfoIcon className={hunt.iconSmall} />
              {OVER_BUDGET_TEXT}
            </span>
          )}
        </>
      ) : (
        DASH
      ),
  },
  { label: '坪數', num: true, cell: (r) => r.areaText || DASH },
  { label: '樓層', cell: (r) => r.floorText || DASH },
  { label: '格局', cell: (r) => r.layoutText || DASH },
  { label: '地區', cell: (r) => r.sectionName || DASH },
  { label: '位置', cell: (r) => r.whereText ?? DASH },
  { label: '電梯', cell: (r) => elevatorText(r.elevator) },
  { label: '可開伙', cell: (r) => (r.tags.includes('可開伙') ? '可開伙' : '沒標示') },
  { label: '刊登者', cell: (r) => r.posterText || DASH },
  { label: '星', cell: (r) => (r.stars ? `${r.stars} 顆星` : '未打星') },
  { label: '備註', cell: (r) => (r.note ? <span className={styles.note}>{r.note}</span> : DASH) },
]

type Search = { places?: string | string[] }

export default async function ComparePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ids = parsePlaces((await searchParams).places)
  if (!ids || ids.length < COMPARE_MIN || ids.length > COMPARE_MAX) redirect(BACK)
  const rows = await getCompare(getDb(), ids, new Date())
  if (rows.length < COMPARE_MIN) redirect(BACK)

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <BackButton fallback={BACK} />
        <h1 className={`brand ${styles.heading}`}>比較</h1>
      </header>
      <div className={styles.scroll}>
        <table className={styles.table} style={{ '--compare-cols': rows.length } as React.CSSProperties}>
          <colgroup>
            <col className={styles.labelCol} />
            {rows.map((r) => (
              <col key={r.placeId} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <td className={styles.label} />
              {rows.map((r) => (
                <th key={r.placeId} scope="col" className={styles.cell}>
                  <Link href={`/hunt/l/${r.listingId}`} prefetch={false} className={styles.head}>
                    {r.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className={styles.photo} src={r.photo} alt="" referrerPolicy="no-referrer" />
                    ) : (
                      <span className={styles.photo} aria-hidden="true" />
                    )}
                    <span className={styles.title}>{r.title}</span>
                    {r.tags.includes('已下架') && <span className={`${hunt.tag} ${hunt.tagDelisted} ${styles.delisted}`}>已下架</span>}
                  </Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LINES.map((line) => (
              <tr key={line.label} className={styles.line}>
                <th scope="row" className={styles.label}>
                  {line.label}
                </th>
                {rows.map((r) => (
                  <td key={r.placeId} className={`${styles.cell} ${line.num ? 'num' : ''}`}>
                    {line.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
