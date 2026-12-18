import { expect, it } from 'vitest'
import { CRITERIA_ROWS } from '@/lib/ui/criteriaText'

it('找房條件的數字照 591 寫法、來自 lib/criteria.ts', () => {
  const byLabel = Object.fromEntries(CRITERIA_ROWS)
  expect(byLabel['租金']).toBe('加管理費 ≤ 22,000 元/月')
  expect(byLabel['坪數']).toBe('整層 ≥ 10坪；套房 ≥ 12坪')
  expect(byLabel['位置']).toBe('離南港車站 1.5 公里內')
  expect(byLabel['樓層']).toBe('有電梯，或 4 樓以下')
})
