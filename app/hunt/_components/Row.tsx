'use client'

import Link from 'next/link'
import type { ListingRowView } from '@/lib/hunt/view'
import styles from '../hunt.module.css'
import cb from './compareBar.module.css'
import { CheckIcon, CloseIcon, HeartIcon } from './icons'
import ListingFacts from './ListingFacts'
import type { MarkKind } from './mark'
import MarkPanel from './MarkPanel'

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
        <ListingFacts row={row} />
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
