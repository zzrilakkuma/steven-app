'use client'

import { useState } from 'react'
import controls from '../../_ui/controls.module.css'
import expand from '../../_ui/expand.module.css'
import { ChevronDownIcon } from '../../hunt/_components/icons'
import type { ChargeCategory, ShopLine, UnnamedLine } from '@/lib/ledger/chargesView'
import { formatAmount } from '@/lib/ledger/format'
import { percentLabel } from '@/lib/ledger/spendingView'
import styles from '../charges.module.css'

/** 一次只打開一類；`rest`（其他 N 家）和 `unnamed`（銀行沒寫店名）是裡面的兩個開關，類別收起來就歸零。 */
export type Open = { category: string; rest: boolean; unnamed: boolean } | null

const SHOPS_FIRST = 3

type Props = {
  panelId: string
  category: ChargeCategory
  /** 金額最大那一類，橫條照它的比例畫 */
  longest: number
  /** 這一類打開著才有值 */
  open: Open
  onOpen: (open: Open) => void
  onEdit: (shop: ShopLine, from: string, button: HTMLButtonElement) => void
}

/** 一類：名稱、金額、占比、橫條；點一下原地展開這一類的錢給了哪些店。 */
export default function CategoryRow({ panelId, category: c, longest, open, onOpen, onEdit }: Props) {
  // 收合的動畫播放期間，裡面維持收起前的樣子
  const [last, setLast] = useState(open)
  if (open && open !== last) setLast(open)
  const { rest, unnamed } = open ?? { rest: last?.rest ?? false, unnamed: last?.unnamed ?? false }

  // 剩一家就不收：「其他 1 家」不比那一家省位置
  const shops = !rest && c.shops.length > SHOPS_FIRST + 1 ? c.shops.slice(0, SHOPS_FIRST) : c.shops
  const others = c.shops.slice(shops.length)

  return (
    <li className={styles.category}>
      <button
        type="button"
        className={`${styles.categoryButton} ${controls.press}`}
        aria-expanded={open !== null}
        aria-controls={panelId}
        onClick={() => onOpen(open ? null : { category: c.category, rest: false, unnamed: false })}
      >
        <span className={styles.categoryBody}>
          <span className={styles.line}>
            <span className={styles.categoryName}>{c.category}</span>
            <span className={`${styles.categoryAmount} num`}>
              {formatAmount(c.amount)}
              <span className={styles.share}>{percentLabel(c.share)}</span>
            </span>
          </span>
          <span className={styles.track} aria-hidden="true">
            {c.amount > 0 && <span className={styles.bar} style={{ inlineSize: `${(c.amount / longest) * 100}%` }} />}
          </span>
        </span>
        <ChevronDownIcon className={styles.chevron} />
      </button>
      <div id={panelId} className={expand.expand} data-open={open ? '' : undefined} inert={!open}>
        <div className={expand.expandClip}>
          {c.shops.length === 0 ? (
            <div className={styles.shops}>
              {c.unnamed ? <UnnamedCharges unnamed={c.unnamed} /> : <p className={styles.caption}>都改到別類了，下次打開就不會再列這一類</p>}
            </div>
          ) : (
            <ul className={styles.shops}>
              {shops.map((shop) => (
                <li key={shop.key} className={styles.shop}>
                  <span>
                    <span className={styles.shopName}>{shop.name}</span>
                    <span className={`${styles.shopSub} num`}>{shop.sub}</span>
                  </span>
                  <span className={`${styles.amount} num`}>{formatAmount(shop.amount)}</span>
                  <button type="button" className={styles.edit} aria-label={`改 ${shop.name} 的分類`} onClick={(e) => onEdit(shop, c.category, e.currentTarget)}>
                    改
                  </button>
                </li>
              ))}
              {others.length > 0 && (
                <li>
                  <button type="button" className={`${styles.more} ${controls.press}`} onClick={() => onOpen({ category: c.category, rest: true, unnamed })}>
                    <span className={styles.moreLabel}>其他 {others.length} 家</span>
                    <span className={`${styles.amount} num`}>{formatAmount(others.reduce((sum, s) => sum + s.amount, 0))}</span>
                  </button>
                </li>
              )}
              {c.unnamed && (
                <li>
                  <button
                    type="button"
                    className={`${styles.unnamed} ${controls.press}`}
                    aria-expanded={unnamed}
                    aria-controls={`${panelId}-unnamed`}
                    onClick={() => onOpen({ category: c.category, rest, unnamed: !unnamed })}
                  >
                    <span>
                      <span className={styles.shopName}>銀行沒寫店名</span>
                      <span className={`${styles.shopSub} num`}>{c.unnamed.count} 筆</span>
                    </span>
                    <span className={`${styles.amount} num`}>{formatAmount(c.unnamed.amount)}</span>
                    <ChevronDownIcon className={styles.chevron} />
                  </button>
                  <div id={`${panelId}-unnamed`} className={expand.expand} data-open={unnamed ? '' : undefined} inert={!unnamed}>
                    <div className={expand.expandClip}>
                      <UnnamedCharges unnamed={c.unnamed} />
                    </div>
                  </div>
                </li>
              )}
            </ul>
          )}
        </div>
      </div>
    </li>
  )
}

/** 銀行沒寫店名的那幾筆：只有日期和金額，沒有東西可以改。 */
function UnnamedCharges({ unnamed }: { unnamed: UnnamedLine }) {
  return (
    <>
      <p className={styles.caption}>銀行沒寫這 {unnamed.count} 筆是哪家店，只有日期和金額</p>
      <ul className={styles.dates}>
        {unnamed.lines.map((l) => (
          <li key={l.id} className="num">
            <span>{l.label}</span>
            <span>{l.amount}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
