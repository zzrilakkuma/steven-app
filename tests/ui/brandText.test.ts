import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { BRAND_TEXT, summaryLine } from '@/lib/ui/brandText'

it('summary line wording', () => {
  expect(summaryLine(0)).toBe('今天 0 間新的，慢慢等')
  expect(summaryLine(3)).toBe('今天有 3 間新的，慢慢看')
})

it('every brand character is in the committed font subset', () => {
  const chars = new Set(readFileSync('public/fonts/huninn-subset.chars.txt', 'utf8'))
  const needed = [...BRAND_TEXT.join(''), ...summaryLine(0), ...summaryLine(12)]
  expect(needed.filter((c) => c.trim() && !chars.has(c))).toEqual([])
})
