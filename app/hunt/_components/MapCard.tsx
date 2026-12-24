'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { ListingRowView } from '@/lib/hunt/view'
import hunt from '../hunt.module.css'
import styles from './listingMap.module.css'
import { CloseIcon, HeartIcon } from './icons'
import ListingFacts from './ListingFacts'
import type { MarkKind } from './mark'

type Props = {
  boxRef: React.Ref<HTMLDivElement>
  /** null 是收起來。 */
  row: ListingRowView | null
  /** 同一個位置有好幾間時：現在是第幾間。 */
  position: { index: number; total: number } | null
  onNext: () => void
  onClose: () => void
  onMark: (row: ListingRowView, kind: MarkKind) => void
}

/** 點開一個點的小卡：重點、收藏與不要（原則 1「卡片上就決定」），點卡片進詳細頁，或直接到 591。 */
export default function MapCard({ boxRef, row, position, onNext, onClose, onMark }: Props) {
  // 收起的動畫播放期間，內容還是原來那間
  const [shown, setShown] = useState({ row, position })
  if (row && (row !== shown.row || position?.index !== shown.position?.index || position?.total !== shown.position?.total)) {
    setShown({ row, position })
  }
  const r = shown.row
  const favorite = r?.status === 'favorite'

  return (
    <div ref={boxRef} className={styles.card} data-open={row ? '' : undefined} data-map-card={row ? '' : undefined} inert={!row}>
      {r && (
        <>
          {shown.position && (
            <div className={styles.position}>
              <span className="num">
                同一個位置有 {shown.position.total} 間，這是第 {shown.position.index + 1} 間
              </span>
              <button type="button" className={`${hunt.textButton} ${hunt.press}`} onClick={onNext}>
                下一間
              </button>
            </div>
          )}
          <div className={styles.main}>
            <Link href={`/hunt/l/${r.listingId}`} prefetch={false} className={`${hunt.rowLink} ${styles.open}`}>
              {r.photo ? (
                // 591 的圖要 no-referrer 才拿得到；next/image 需要遠端白名單，這裡用原生 img
                // eslint-disable-next-line @next/next/no-img-element
                <img key={r.photo} className={hunt.photo} src={r.photo} alt="" referrerPolicy="no-referrer" />
              ) : (
                <span className={hunt.photo} aria-hidden="true" />
              )}
              <ListingFacts row={r} />
            </Link>
            <button type="button" className={`${hunt.iconButton} ${hunt.press} ${styles.close}`} aria-label="關閉小卡" onClick={onClose}>
              <CloseIcon />
            </button>
          </div>
          <div className={styles.cardActions}>
            <button
              type="button"
              className={`${hunt.textButton} ${hunt.press} ${hunt.favorite} ${styles.withIcon}`}
              aria-pressed={favorite}
              onClick={() => onMark(r, favorite ? 'unfavorite' : 'favorite')}
            >
              <HeartIcon className={hunt.heart} />
              {favorite ? '已收藏' : '收藏'}
            </button>
            <button type="button" className={`${hunt.textButton} ${hunt.press}`} onClick={() => onMark(r, 'dismiss')}>
              不要
            </button>
            {/^https?:\/\//.test(r.url) && (
              <a href={r.url} target="_blank" rel="noopener noreferrer" className={`${hunt.textButton} ${hunt.press} ${styles.source}`}>
                到 591 看
              </a>
            )}
          </div>
        </>
      )}
    </div>
  )
}
