import { notFound, redirect } from 'next/navigation'
import { isRooftop } from '@/lib/criteria'
import { getListingDetail } from '@/lib/hunt/board'
import { OVER_BUDGET_TEXT, priceDropText } from '@/lib/hunt/view'
import { getDb } from '@/lib/server/db'
import BackButton from '../../_components/BackButton'
import DetailActions from '../../_components/DetailActions'
import { InfoIcon } from '../../_components/icons'
import MarkSeen from '../../_components/MarkSeen'
import MarkPanel from '../../_components/MarkPanel'
import PhotoStrip from '../../_components/PhotoStrip'
import { UndoProvider } from '../../../_ui/UndoBar'
import hunt from '../../hunt.module.css'
import styles from './detail.module.css'

export const metadata = { title: '物件' }

const elevatorText = (e: boolean | null) => (e === true ? '有' : e === false ? '無' : '不明')

export default async function ListingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^\d{1,9}$/.test(id)) notFound()
  const d = await getListingDetail(getDb(), Number(id), new Date())
  if (!d) notFound()
  // 舊的推播帶舊刊登的 id：網址換成這個 place 最新的一筆
  if (d.listingId !== Number(id)) redirect(`/hunt/l/${d.listingId}`)

  const specs: [string, string][] = [
    ['坪數', d.areaText],
    ['樓層', d.floorText],
    ['格局', d.layoutText],
    ['地址', d.address],
    ['位置', d.whereText ?? ''],
    // 電梯只有頂樓加蓋才會抓（其他樓層列表頁已經看得到）
    ...(isRooftop(d.floorText) ? ([['電梯', elevatorText(d.elevator)]] as [string, string][]) : []),
    ['刊登者', d.posterText],
  ]
  const shownSpecs = specs.filter(([, v]) => v)
  const tags = d.tags.filter((t) => !(t === '仲介' && d.posterText))

  return (
    <UndoProvider>
      <MarkSeen placeId={d.placeId} />
      <div className={styles.page}>
        {d.delisted && (
          <p className={styles.delisted} role="status">
            這間在 591 上找不到了
          </p>
        )}
        <header className={styles.top}>
          <BackButton fallback="/hunt" />
          <h1 className={styles.title}>{d.title}</h1>
        </header>

        <PhotoStrip photos={d.allPhotos} />

        <div className={styles.sheet}>
          <section className={styles.section} aria-label="租金">
            {d.priceText && (
              <p className={`${styles.rent} num`}>
                {d.priceText}
                <span className={styles.unit}> 元/月</span>
              </p>
            )}
            {d.priceContainText && <p className={styles.quote}>{d.priceContainText}</p>}
            {d.extraFeeText && <p className={styles.quote}>{d.extraFeeText}</p>}
            {d.overBudget && (
              <p className={styles.over}>
                <InfoIcon className={hunt.iconSmall} />
                {OVER_BUDGET_TEXT}
              </p>
            )}
          </section>

          {d.priceDrops.length > 0 && (
            <section className={styles.section} aria-labelledby="drops">
              <h2 id="drops" className={styles.heading}>
                降價紀錄
              </h2>
              <ul className={styles.drops}>
                {d.priceDrops.map((p, i) => (
                  <li key={i} className="num">
                    {priceDropText(p)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={styles.section} aria-label="規格">
            <dl className={styles.specs}>
              {shownSpecs.map(([k, v]) => (
                <div key={k} className={styles.spec}>
                  <dt>{k}</dt>
                  <dd className={k === '坪數' ? 'num' : undefined}>{v}</dd>
                </div>
              ))}
            </dl>
            {tags.length > 0 && (
              <ul className={styles.tags}>
                {tags.map((t) => (
                  <li key={t} className={t === '新' ? `${hunt.tag} ${hunt.tagNew}` : t === '已下架' ? `${hunt.tag} ${hunt.tagDelisted}` : hunt.tag}>
                    {t}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.markSection} aria-label="看房紀錄">
            <MarkPanel placeId={d.placeId} stars={d.stars} note={d.note} />
          </section>

          <section className={styles.section}>
            <DetailActions placeId={d.placeId} status={d.status} stars={d.stars} note={d.note} />
            {/^https?:\/\//.test(d.url) && (
              <a
                href={d.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.pill} ${styles.pillLink} ${hunt.press}`}
              >
                到 591 看
              </a>
            )}
          </section>
        </div>
      </div>
    </UndoProvider>
  )
}
