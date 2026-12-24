import { beforeEach, expect, it, vi } from 'vitest'

beforeEach(() => vi.resetModules())

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) })
  vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} })
}

it('remembers opened places across reloads and tells the map once per new place', async () => {
  fakeStorage()
  const first = await import('@/lib/hunt/seen')
  const onChange = vi.fn()
  first.subscribeSeen(onChange)
  first.markSeen(7)
  first.markSeen(7)
  expect(onChange).toHaveBeenCalledTimes(1)
  expect(first.readSeen()).toBe(first.readSeen()) // 同一個 Set，React 才不會一直重畫

  vi.resetModules()
  const reloaded = await import('@/lib/hunt/seen')
  expect([...reloaded.readSeen()]).toEqual([7])
})

it('treats broken storage as nothing seen', async () => {
  fakeStorage({ 'hunt-seen': '{oops' })
  const { readSeen, parseSeen } = await import('@/lib/hunt/seen')
  expect(readSeen().size).toBe(0)
  expect([...parseSeen('[3,"4",null]')]).toEqual([3])
})

it('still works for this visit when storage is blocked', async () => {
  const blocked = () => { throw new Error('blocked') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  const { markSeen, readSeen } = await import('@/lib/hunt/seen')
  markSeen(5)
  expect(readSeen().has(5)).toBe(true)
})
