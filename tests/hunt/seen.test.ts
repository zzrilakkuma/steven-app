import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) })
  vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
  return { unsent: () => JSON.parse(data.get('hunt-seen') ?? '[]') as number[] }
}

const ok = () => vi.fn<(ids: number[]) => Promise<{ ok: boolean }>>(async () => ({ ok: true }))
const fail = async () => ({ ok: false })

it('uploads the old device-only list once, then clears it', async () => {
  const storage = fakeStorage({ 'hunt-seen': '[3,4]' })
  const { sendUnsent, readSeen } = await import('@/lib/hunt/seen')
  const send = ok()
  await sendUnsent(send)
  await sendUnsent(send)
  expect(send.mock.calls).toEqual([[[3, 4]]])
  expect(storage.unsent()).toEqual([])
  expect([...readSeen()]).toEqual([3, 4])
})

it('keeps what was not saved across reloads and sends it next time', async () => {
  const storage = fakeStorage()
  const first = await import('@/lib/hunt/seen')
  await first.markSeen(7, fail)
  await first.sendUnsent(async () => { throw new Error('offline') })
  expect(storage.unsent()).toEqual([7])

  vi.resetModules()
  const reloaded = await import('@/lib/hunt/seen')
  expect([...reloaded.readSeen()]).toEqual([7])
  const send = ok()
  await reloaded.sendUnsent(send)
  expect(send).toHaveBeenCalledWith([7])
  expect(storage.unsent()).toEqual([])
})

it('keeps a place opened while a send is in flight', async () => {
  const storage = fakeStorage({ 'hunt-seen': '[1]' })
  const { markSeen, sendUnsent } = await import('@/lib/hunt/seen')
  let finish: (res: { ok: boolean }) => void = () => {}
  const inFlight = sendUnsent(() => new Promise((resolve) => (finish = resolve)))
  await markSeen(2, fail)
  finish({ ok: true })
  await inFlight
  expect(storage.unsent()).toEqual([2])
})

it('does not wait for a send that never answers', async () => {
  const storage = fakeStorage()
  const { markSeen, sendUnsent } = await import('@/lib/hunt/seen')
  void markSeen(1, () => new Promise(() => {}))
  await sendUnsent(ok())
  expect(storage.unsent()).toEqual([])
})

it('tells the map once per new place', async () => {
  fakeStorage()
  const { markSeen, readSeen, subscribeSeen } = await import('@/lib/hunt/seen')
  const onChange = vi.fn()
  subscribeSeen(onChange)
  await markSeen(7, ok())
  await markSeen(7, ok())
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(readSeen()).toBe(readSeen()) // 同一個 Set，React 才不會一直重畫
})

it('treats broken storage as nothing seen', async () => {
  fakeStorage({ 'hunt-seen': '{oops' })
  const { readSeen, parseSeen } = await import('@/lib/hunt/seen')
  expect(readSeen().size).toBe(0)
  expect([...parseSeen('[3,"4",null]')]).toEqual([3])
})

it('still shows and sends for this visit when storage is blocked', async () => {
  const blocked = () => { throw new Error('blocked') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  const { markSeen, sendUnsent, readSeen } = await import('@/lib/hunt/seen')
  await markSeen(5, fail)
  const send = ok()
  await sendUnsent(send)
  expect(send).toHaveBeenCalledWith([5])
  expect(readSeen().has(5)).toBe(true)
})
