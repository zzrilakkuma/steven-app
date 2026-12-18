'use client'

import Link from 'next/link'
import { OVER_BUDGET_TEXT, type ListingRowView, type RowTag } from '@/lib/hunt/view'
import styles from '../hunt.module.css'
import cb from './compareBar.module.css'
import { CheckIcon, CloseIcon, HeartIcon, InfoIcon } from './icons'
import type { MarkKind } from './mark'
import MarkPanel from './MarkPanel'

function tagClass(tag: RowTag): string {
  if (tag === '新') return `${styles.tag} ${styles.tagNew}`
  if (tag === '已下架') return `${styles.tag} ${styles.tagDelisted}`
  return styles.tag
}

export type RowSelect = { checked: boolean; disabled: boolean; onToggle: () => void }

export default function Row({
  row,
  onMark,
  select,
}: {
  row: ListingRowView
  onMark: (kind: MarkKind) => void
  select?: RowSelect
}) {
  const favorite = row.status === 'favorite'
  const dismissed = row.status === 'dismissed'
  // 「仲介」已經寫在第二行的 posterText，不再重複成標籤
  const tags = row.tags.filter((t) => !(t === '仲介' && row.posterText))
  const line2 = [row.layoutText, row.whereText, row.posterText].filter(Boolean).join('・')

  return (
    <li id={`place-${row.placeId}`} className={styles.row} data-status={row.status} data-selectable={select ? '' : undefined}>
      {select && (
        <label className={`${cb.check} ${styles.press}`}>
          <input
            type="checkbox"
            className={cb.input}
            checked={select.checked}
            disabled={select.disabled}
            aria-label={`選「${row.title}」來比較`}
            onChange={select.onToggle}
          />
          <span className={cb.box}>
            <CheckIcon className={cb.tick} />
          </span>
        </label>
      )}
      <Link href={`/hunt/l/${row.listingId}`} prefetch={false} className={styles.rowLink}>
        {row.photo ? (
          // 591 的圖要 no-referrer 才拿得到；next/image 需要遠端白名單，這裡用原生 img
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.photo} src={row.photo} alt="" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <span className={styles.photo} aria-hidden="true" />
        )}
        <span className={styles.body}>
          <span className={styles.line1}>
            {row.priceText && (
              <span className={`${styles.rent} num`}>
                {row.priceText}
                <span className={styles.unit}> 元/月</span>
              </span>
            )}
            {row.areaText && <span className={`${styles.fact} num`}>{row.areaText}</span>}
            {row.floorText && <span className={styles.fact}>{row.floorText}</span>}
          </span>
          {line2 && <span className={styles.line2}>{line2}</span>}
          {(tags.length > 0 || row.foundText) && (
            <span className={styles.tags}>
              {row.foundText && <span className={`${styles.tag} num`}>{row.foundText} 找到</span>}
              {tags.map((t) => (
                <span key={t} className={tagClass(t)}>
                  {t}
                </span>
              ))}
            </span>
          )}
          {row.overBudget && (
            <span className={styles.over}>
              <InfoIcon className={styles.iconSmall} />
              {OVER_BUDGET_TEXT}
            </span>
          )}
        </span>
      </Link>

      <div className={styles.actions}>
        <button
          type="button"
          className={`${styles.iconButton} ${styles.press} ${styles.favorite}`}
          aria-pressed={favorite}
          aria-label="收藏"
          onClick={() => onMark(favorite ? 'unfavorite' : 'favorite')}
        >
          <HeartIcon className={styles.heart} />
        </button>
        {dismissed ? (
          <button
            type="button"
            className={`${styles.textButton} ${styles.rowTextButton} ${styles.press}`}
            onClick={() => onMark('restore')}
          >
            復原
          </button>
        ) : (
          <button
            type="button"
            className={`${styles.iconButton} ${styles.press}`}
            aria-label="不要"
            onClick={() => onMark('dismiss')}
          >
            <CloseIcon />
          </button>
        )}
      </div>

      <div className={styles.expand} data-open={favorite ? '' : undefined} inert={!favorite}>
        <div className={styles.expandClip}>
          <MarkPanel placeId={row.placeId} stars={row.stars} note={row.note} />
        </div>
      </div>
    </li>
  )
}
