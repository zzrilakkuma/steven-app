import { expect, it } from 'vitest'
import { CRITERIA_ROWS } from '@/lib/ui/criteriaText'

it('找房條件的數字照 591 寫法、來自 lib/criteria.ts', () => {
  const byLabel = Object.fromEntries(CRITERIA_ROWS)
  expect(byLabel['租金']).toBe('租金本身 ≤ 18,000 元/月')
  expect(byLabel['坪數']).toBe('≥ 10坪')
  expect(byLabel['地區']).toContain('汐科站 1.2 公里內')
})
