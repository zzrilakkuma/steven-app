// 「看過」：在地圖上點開過、或進過詳細頁的 place。存在伺服器（seenPlaces.ts）；
// 這台的 localStorage 只放「點開了、還沒送到」的 id，送到就拿掉。舊版只記在手機的清單也走同一條路上傳。
const KEY = 'hunt-seen'

type Send = (placeIds: number[]) => Promise<{ ok: boolean }>

const EMPTY: ReadonlySet<number> = new Set()
const listeners = new Set<() => void>()
/** 這次開著的期間知道看過的，只增不減：送到、從 localStorage 拿掉之後，點不會變回沒看過。 */
let knownSeen = EMPTY
/** 儲存被封鎖時，待送的只剩這份。 */
const unsentHere = new Set<number>()

export function parseSeen(raw: string | null): ReadonlySet<number> {
  if (!raw) return EMPTY
  try {
    const ids: unknown = JSON.parse(raw)
    return Array.isArray(ids) ? new Set(ids.filter((v): v is number => Number.isSafeInteger(v))) : EMPTY
  } catch {
    return EMPTY
  }
}

function stored(): number[] {
  try {
    return [...parseSeen(localStorage.getItem(KEY))]
  } catch {
    return []
  }
}

function store(ids: number[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    // 寫不進去（例如封鎖儲存）就只靠記憶體
  }
}

/** 內容沒變就回同一個 Set（useSyncExternalStore 靠這個判斷要不要重畫）。 */
export function readSeen(): ReadonlySet<number> {
  const ids = stored()
  if (ids.some((id) => !knownSeen.has(id))) knownSeen = new Set([...knownSeen, ...ids])
  return knownSeen
}

export const serverSeen = () => EMPTY

/** 把還沒送到的送出去；沒送到就留著，下次再送。不擋重複送：換頁可能讓上一次永遠沒有回應。 */
export async function sendUnsent(send: Send): Promise<void> {
  readSeen() // 拿掉之前先記進記憶體
  const ids = [...new Set([...stored(), ...unsentHere])]
  if (ids.length === 0) return
  try {
    if ((await send(ids)).ok !== true) return
  } catch {
    return // 斷網、登入過期
  }
  const sent = new Set(ids)
  sent.forEach((id) => unsentHere.delete(id))
  store(stored().filter((id) => !sent.has(id))) // 重讀：送的途中新增的要留著
}

export function markSeen(placeId: number, send: Send): Promise<void> {
  if (!readSeen().has(placeId)) {
    knownSeen = new Set(knownSeen).add(placeId)
    unsentHere.add(placeId)
    store([...stored(), placeId])
    listeners.forEach((l) => l())
  }
  return sendUnsent(send)
}

export function subscribeSeen(onChange: () => void): () => void {
  listeners.add(onChange)
  window.addEventListener('storage', onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener('storage', onChange)
  }
}
