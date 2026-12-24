import { OVER_BUDGET_TEXT, type ListingRowView, type RowTag } from '@/lib/hunt/view'
import styles from '../hunt.module.css'
import { InfoIcon } from './icons'

function tagClass(tag: RowTag): string {
  if (tag === '新') return `${styles.tag} ${styles.tagNew}`
  if (tag === '已下架') return `${styles.tag} ${styles.tagDelisted}`
  return styles.tag
}

/** 一間物件的重點：租金、坪數、樓層、格局、位置、標籤。清單的列和地圖的小卡共用。 */
export default function ListingFacts({ row }: { row: ListingRowView }) {
  // 「仲介」已經寫在第二行的 posterText，不再重複成標籤
  const tags = row.tags.filter((t) => !(t === '仲介' && row.posterText))
  const line2 = [row.layoutText, row.whereText, row.posterText].filter(Boolean).join('・')

  return (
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
  )
}
