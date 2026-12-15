import { describe, expect, it } from 'vitest'
import { clockStamp, dateStamp } from '@/lib/hunt/stamp'

// 2026-12-11 是星期五；時間都用 UTC 寫，台灣 = UTC+8
it.each([
  ['2026-12-10T21:00:00Z', '12/11（五）早上'], // 05:00
  ['2026-12-11T02:59:00Z', '12/11（五）早上'], // 10:59
  ['2026-12-11T03:00:00Z', '12/11（五）中午'], // 11:00
  ['2026-12-11T06:00:00Z', '12/11（五）下午'], // 14:00
  ['2026-12-11T10:00:00Z', '12/11（五）晚上'], // 18:00
  ['2026-12-11T20:59:00Z', '12/12（六）晚上'], // 隔天 04:59
  ['2026-12-12T16:30:00Z', '12/13（日）晚上'], // 00:30
])('%s → %s', (iso, text) => {
  expect(dateStamp(new Date(iso))).toBe(text)
})

describe('clockStamp', () => {
  it('台灣時間的「12/15（二）14:03」', () => {
    expect(clockStamp(new Date(Date.UTC(2026, 11, 15, 6, 3)))).toBe('12/15（二）14:03')
    expect(clockStamp(new Date(Date.UTC(2026, 11, 15, 16, 0)))).toBe('12/16（三）00:00')
  })
})
