// 「看過」：在地圖上點開過、或進過詳細頁的 place。只記在這台手機（localStorage），不進資料庫。
const KEY = 'hunt-seen'

const EMPTY: ReadonlySet<number> = new Set()
const listeners = new Set<() => void>()
let cache: { raw: string | null; seen: ReadonlySet<number> } = { raw: null, seen: EMPTY }

export function parseSeen(raw: string | null): ReadonlySet<number> {
  if (!raw) return EMPTY
  try {
    const ids: unknown = JSON.parse(raw)
    return Array.isArray(ids) ? new Set(ids.filter((v): v is number => Number.isSafeInteger(v))) : EMPTY
  } catch {
    return EMPTY
  }
}

/** 內容沒變就回同一個 Set（useSyncExternalStore 靠這個判斷要不要重畫）。 */
export function readSeen(): ReadonlySet<number> {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw !== cache.raw) cache = { raw, seen: parseSeen(raw) }
  } catch {
    // 讀不到（例如封鎖儲存）就用記憶體裡的
  }
  return cache.seen
}

export const serverSeen = () => EMPTY

export function markSeen(placeId: number): void {
  const seen = readSeen()
  if (seen.has(placeId)) return
  const next = new Set(seen).add(placeId)
  const raw = JSON.stringify([...next])
  try {
    localStorage.setItem(KEY, raw)
    cache = { raw, seen: next }
  } catch {
    cache = { raw: cache.raw, seen: next }
  }
  listeners.forEach((l) => l())
}

export function subscribeSeen(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}
