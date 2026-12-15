import { describe, expect, it } from 'vitest'
import { statusLine } from '@/lib/hunt/statusLine'

describe('statusLine', () => {
  it('says nothing when running fine', () => {
    expect(statusLine(false, false)).toBeNull()
  })
  it('reports a failed run', () => {
    expect(statusLine(false, true)).toBe('上次抓 591 失敗，下個整點會再試')
  })
  it('paused wins over a stale failure', () => {
    expect(statusLine(true, true)).toBe('找房暫停中')
    expect(statusLine(true, false)).toBe('找房暫停中')
  })
})
