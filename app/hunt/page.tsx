import { redirect } from 'next/navigation'
import { getBoard, locateListing } from '@/lib/hunt/board'
import { COMPARE_MAX } from '@/lib/hunt/limits'
import { dateStamp } from '@/lib/hunt/stamp'
import { statusLine } from '@/lib/hunt/statusLine'
import type { HuntTab } from '@/lib/hunt/view'
import { getDb } from '@/lib/server/db'
import { getSettings } from '@/lib/settings'
import { CompareProvider } from './_components/CompareBar'
import FocusScroll from './_components/FocusScroll'
import Group from './_components/Group'
import Masthead from './_components/Masthead'
import PushResync from './_components/PushResync'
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

type Search = { tab?: string | string[]; focus?: string | string[]; pick?: string | string[] }
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function hrefFor(tab: HuntTab, focus: number): string {
  const q = new URLSearchParams()
  if (tab !== 'today') q.set('tab', tab)
  q.set('focus', String(focus))
  return `/hunt?${q}`
}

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
  const focusRaw = first(sp.focus)
  const focusId = focusRaw && /^\d{1,9}$/.test(focusRaw) ? Number(focusRaw) : null

  const db = getDb()
  const now = new Date()

  // 推播帶的可能是舊刊登的 id：先找到它的 place 在哪個分頁，不在這頁就換過去
  let focusPlaceId: number | null = null
  if (focusId !== null) {
    const found = await locateListing(db, focusId, now)
    if (found && found.tab !== tab) redirect(hrefFor(found.tab, focusId))
    focusPlaceId = found?.placeId ?? null
  }

  const [board, settings] = await Promise.all([getBoard(db, tab, now), getSettings(db)])
  // 今天：每組都留著，0 間也寫；之前、收藏：空組不顯示
  const groups = tab === 'today' ? board.groups : board.groups.filter((g) => g.rows.length > 0)

  const favoriteIds = groups.flatMap((g) => g.rows.map((r) => r.placeId))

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
          nav={<TabSwitch current={tab} />}
        />
        {tab !== 'today' && groups.length === 0 ? (
          <p className={`brand ${styles.empty}`}>{EMPTY_TEXT[tab]}</p>
        ) : tab === 'favorites' ? (
          // 收藏分頁：每列有勾選框，勾 2–3 間後底部出現「比較」
          <CompareProvider placeIds={favoriteIds} initial={initialPick(first(sp.pick), favoriteIds)}>
            {groups.map((g) => (
              <Group key={g.sectionId} group={g} />
            ))}
          </CompareProvider>
        ) : (
          groups.map((g) => <Group key={g.sectionId} group={g} />)
        )}
      </div>
      <BottomNav current="hunt" />
      {focusPlaceId !== null && <FocusScroll placeId={focusPlaceId} />}
    </UndoProvider>
  )
}
