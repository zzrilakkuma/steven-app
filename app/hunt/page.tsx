import { redirect } from 'next/navigation'
import { getBoard, HUNT_SORTS, locateListing, type HuntSort } from '@/lib/hunt/board'
import { huntHref } from '@/lib/hunt/href'
import { COMPARE_MAX } from '@/lib/hunt/limits'
import { dateStamp } from '@/lib/hunt/stamp'
import { statusLine } from '@/lib/hunt/statusLine'
import type { HuntTab } from '@/lib/hunt/view'
import { getDb } from '@/lib/server/db'
import { getSettings } from '@/lib/settings'
import { CompareProvider } from './_components/CompareBar'
import FocusScroll from './_components/FocusScroll'
import List from './_components/List'
import Masthead from './_components/Masthead'
import PushResync from './_components/PushResync'
import SortBar from './_components/SortBar'
import TabSwitch from './_components/TabSwitch'
import BottomNav from '../_ui/BottomNav'
import { UndoProvider } from '../_ui/UndoBar'
import WelcomeGate from './_components/WelcomeGate'
import styles from './hunt.module.css'

export const metadata = { title: '找房' }

const TABS: readonly HuntTab[] = ['today', 'before', 'favorites']
const EMPTY_TEXT: Record<Exclude<HuntTab, 'today'>, string> = {
  before: '前幾天的都處理完了',
  favorites: '還沒有收藏，在小報上按收藏',
}

type Search = { tab?: string | string[]; sort?: string | string[]; focus?: string | string[]; pick?: string | string[] }
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** 網址 ?pick=a,b,c：不是數字、不在收藏裡、重複的都靜靜丟掉，最多 3 個。 */
function initialPick(raw: string | undefined, favoriteIds: number[]): number[] {
  if (!raw) return []
  const ids = raw.split(',').filter((p) => /^\d{1,9}$/.test(p)).map(Number)
  return [...new Set(ids)].filter((id) => favoriteIds.includes(id)).slice(0, COMPARE_MAX)
}

export default async function HuntPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams
  const rawTab = first(sp.tab)
  const tab: HuntTab = TABS.find((t) => t === rawTab) ?? 'today'
  const rawSort = first(sp.sort)
  const sort: HuntSort = HUNT_SORTS.find((s) => s === rawSort) ?? 'newest'
  const focusRaw = first(sp.focus)
  const focusId = focusRaw && /^\d{1,9}$/.test(focusRaw) ? Number(focusRaw) : null

  const db = getDb()
  const now = new Date()

  // 推播帶的可能是舊刊登的 id：先找到它的 place 在哪個分頁，不在這頁就換過去
  let focusPlaceId: number | null = null
  if (focusId !== null) {
    const found = await locateListing(db, focusId, now)
    if (found && found.tab !== tab) redirect(huntHref({ tab: found.tab, sort, focus: focusId }))
    focusPlaceId = found?.placeId ?? null
  }

  const [board, settings] = await Promise.all([getBoard(db, tab, now, sort), getSettings(db)])
  const { rows } = board
  const favoriteIds = rows.map((r) => r.placeId)
  // 換分頁或換排序就重掛：清單記著第一次看到的順序（見 List.tsx）
  const list = <List key={`${tab}-${sort}`} rows={rows} />

  return (
    <UndoProvider>
      <WelcomeGate />
      <PushResync />
      <div className={`${styles.page} ${tab === 'favorites' ? styles.pageWithBar : ''}`}>
        <Masthead
          tab={tab}
          stamp={dateStamp(now)}
          newToday={board.newToday}
          status={statusLine(settings.searchPaused, board.lastRun?.ok === false)}
          nav={<TabSwitch current={tab} sort={sort} />}
        />
        {/* 一間以下沒有東西可排 */}
        {rows.length > 1 && <SortBar tab={tab} current={sort} />}
        {rows.length === 0 ? (
          // 今天沒有新的：開頭句已經說了，下面不再放東西
          tab !== 'today' && <p className={`brand ${styles.empty}`}>{EMPTY_TEXT[tab]}</p>
        ) : tab === 'favorites' ? (
          // 收藏分頁：每列有勾選框，勾 2–3 間後底部出現「比較」
          <CompareProvider placeIds={favoriteIds} initial={initialPick(first(sp.pick), favoriteIds)}>
            {list}
          </CompareProvider>
        ) : (
          list
        )}
      </div>
      <BottomNav current="hunt" />
      {focusPlaceId !== null && <FocusScroll placeId={focusPlaceId} />}
    </UndoProvider>
  )
}
