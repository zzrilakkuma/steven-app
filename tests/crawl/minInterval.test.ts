import { describe, expect, it } from 'vitest'
import { MIN_RUN_GAP_MS, ranTooRecently } from '@/lib/crawl/minInterval'

const now = new Date('2026-12-15T08:07:00Z')
const ago = (ms: number) => new Date(now.getTime() - ms)

describe('ranTooRecently', () => {
  it('lets the first ever run through', () => {
    expect(ranTooRecently(null, now)).toBe(false)
  })
  it('skips a run that starts right after another one', () => {
    expect(ranTooRecently(ago(2 * 60_000), now)).toBe(true)
  })
  it('lets the next hourly run through', () => {
    expect(ranTooRecently(ago(60 * 60_000), now)).toBe(false)
    expect(ranTooRecently(ago(MIN_RUN_GAP_MS), now)).toBe(false)
  })
})
