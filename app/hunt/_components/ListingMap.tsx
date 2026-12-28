'use client'

import 'leaflet/dist/leaflet.css'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { NANGANG_STATION, STATION_RADIUS_M } from '@/lib/criteria'
import { dotKind, toSpots, type DotKind, type Spot } from '@/lib/hunt/map'
import { markSeen, readSeen, sendUnsent, serverSeen, subscribeSeen } from '@/lib/hunt/seen'
import type { ListingRowView } from '@/lib/hunt/view'
import { attempt } from '../../_ui/attempt'
import { seenAction } from '../actions'
import hunt from '../hunt.module.css'
import styles from './listingMap.module.css'
import MapCard from './MapCard'
import { UNDO_MESSAGE } from './mark'
import { useLeafletMap, type Dot } from './useLeafletMap'
import { useMarkRows } from './useMarkRows'

const KIND_TEXT: Record<DotKind, string> = { unseen: '沒看過', seen: '看過', favorite: '收藏' }
const LEGEND: DotKind[] = ['unseen', 'seen', 'favorite']
const MAP_CLASSES = { dotButton: styles.dotButton, dot: styles.dot, station: styles.station, circle: styles.circle }
// 清單上不要的列沉到最後；地圖上是點不見了
const MAP_UNDO = { ...UNDO_MESSAGE, dismiss: '已從地圖拿掉' }

/** 點開的那一間就是網址的 ?pin=，不另外存一份：從詳細頁返回時小卡還在（replaceState，不多一筆歷史）。 */
function select(placeId: number | null) {
  const url = new URL(window.location.href)
  if (placeId === null) url.searchParams.delete('pin')
  else url.searchParams.set('pin', String(placeId))
  window.history.replaceState(null, '', url) // null：讓 Next 知道網址變了
}

function dotLabel(spot: Spot, kind: DotKind): string {
  const [r] = spot.rows
  const what = spot.rows.length > 1 ? `同一個位置 ${spot.rows.length} 間` : [r.priceText && `${r.priceText} 元/月`, r.areaText].filter(Boolean).join('，')
  return `${what}，${KIND_TEXT[kind]}`
}

export default function ListingMap({ rows: serverRows, seenIds }: { rows: ListingRowView[]; seenIds: number[] }) {
  const { rows, mark } = useMarkRows(serverRows)
  const localSeen = useSyncExternalStore(subscribeSeen, readSeen, serverSeen)
  const seen = useMemo(() => new Set([...seenIds, ...localSeen]), [seenIds, localSeen])
  const pin = Number(useSearchParams().get('pin')) || null
  const cardBox = useRef<HTMLDivElement>(null)

  const { spots, unplaced } = useMemo(() => toSpots(rows), [rows])
  // 選到的那間被按不要、下架或換掉時，小卡自然收起來
  const spot = pin === null ? undefined : spots.find((s) => s.rows.some((r) => r.placeId === pin))
  const index = spot ? spot.rows.findIndex((r) => r.placeId === pin) : -1
  const selectedKey = spot?.key

  const dots = useMemo<Dot[]>(
    () =>
      spots.map((s) => {
        const kind = dotKind(s.rows, seen)
        return { key: s.key, at: s.at, kind, count: s.rows.length, label: dotLabel(s, kind), selected: s.key === selectedKey }
      }),
    [spots, seen, selectedKey],
  )

  const map = useLeafletMap({
    center: NANGANG_STATION,
    centerName: NANGANG_STATION.name,
    radiusM: STATION_RADIUS_M,
    dots,
    classes: MAP_CLASSES,
    onPick: (key) => select(spots.find((s) => s.key === key)?.rows[0].placeId ?? null),
  })

  const shownId = spot ? pin : null
  useEffect(() => {
    if (shownId !== null) void markSeen(shownId, seenAction)
  }, [shownId])

  const router = useRouter()
  useEffect(() => {
    void sendUnsent(seenAction)
    // 從背景回來的 PWA 不會自己重抓：補送，再拿別台看過的。
    // 連不上時 refresh 會變成整頁重載、地圖就沒了（剛喚醒時 navigator.onLine 不準），所以先問到伺服器再重抓。
    const onVisible = async () => {
      if (document.visibilityState !== 'visible') return
      await sendUnsent(seenAction)
      if ((await attempt(() => seenAction([]))).ok) router.refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [router])

  // 換一個點、或地圖剛好了，才推地圖；同一個點換下一間不動
  const { status, reveal } = map
  const revealRef = useRef(reveal)
  useEffect(() => {
    revealRef.current = reveal
  })
  const at = spot?.at
  const lat = at?.lat
  const lng = at?.lng
  useEffect(() => {
    if (status !== 'ready' || lat === undefined || lng === undefined) return
    revealRef.current({ lat, lng }, cardBox.current?.offsetHeight ?? 0)
  }, [status, lat, lng])

  return (
    <section className={styles.frame} aria-label="物件地圖">
      <div className={styles.legend}>
        <ul className={styles.kinds} aria-label="點的意思">
          {LEGEND.map((k) => (
            <li key={k} className={styles.kind}>
              <span className={styles.dot} data-kind={k} aria-hidden="true" />
              {KIND_TEXT[k]}
            </li>
          ))}
        </ul>
        <span className={`${styles.radius} num`}>圈是 {STATION_RADIUS_M / 1000} 公里</span>
      </div>
      {unplaced > 0 && (
        <Link href="/hunt" className={`${styles.unplaced} ${hunt.press} num`}>
          另有 {unplaced} 間 591 沒給位置，在「全部」看
        </Link>
      )}
      <div className={styles.stage}>
        <div ref={map.box} className={styles.map} />
        {map.status === 'ready' && (
          <button type="button" className={`${hunt.textButton} ${hunt.press} ${styles.showAll}`} onClick={map.showAll}>
            看整個圈
          </button>
        )}
        {map.status === 'failed' ? (
          <p className={styles.notice} role="status">
            地圖載不到，先看「全部」，等一下再打開
          </p>
        ) : (
          map.tilesFailed && (
            <p className={styles.notice} role="status">
              底圖載不到，點的位置還是對的
            </p>
          )
        )}
        {spots.length === 0 && map.status !== 'failed' && (
          <div className={styles.empty}>
            <p className="brand">圈裡現在沒有物件</p>
            <p className={styles.emptyNext}>找到符合條件的就會出現在這裡</p>
          </div>
        )}
        <MapCard
          boxRef={cardBox}
          row={spot ? spot.rows[index] : null}
          position={spot && spot.rows.length > 1 ? { index, total: spot.rows.length } : null}
          onNext={() => spot && select(spot.rows[(index + 1) % spot.rows.length].placeId)}
          onClose={() => select(null)}
          onMark={(row, kind) => mark(row, kind, MAP_UNDO)}
        />
      </div>
    </section>
  )
}
