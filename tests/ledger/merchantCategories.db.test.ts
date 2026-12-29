import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { loadMerchantCategories, setMerchantCategory } from '@/lib/ledger/merchantCategories'
import { freshTestDb } from '../db/setup'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const NOW = new Date('2026-12-30T04:00:00Z')
const set = (key: string, category: string | null) => setMerchantCategory(ctx.db, key, category, NOW)
const all = async () => Object.fromEntries(await loadMerchantCategories(ctx.db))

describe('setMerchantCategory', () => {
  it('換類別，回傳原本的；換回銀行的就沒有這一條', async () => {
    expect(await set('momo', '日用品')).toBeNull()
    expect(await set('momo', '家電')).toBe('日用品')
    expect(await all()).toEqual({ momo: '家電' })
    expect(await set('momo', null)).toBe('家電')
    expect(await all()).toEqual({})
  })

  it('本來就是銀行的，再換回銀行的也沒事', async () => {
    expect(await set('momo', null)).toBeNull()
    expect(await all()).toEqual({})
  })

  it('同樣的參數做兩次，結果一樣', async () => {
    await set('momo', '日用品')
    await set('momo', '日用品')
    expect(await all()).toEqual({ momo: '日用品' })
    await set('momo', null)
    await set('momo', null)
    expect(await all()).toEqual({})
  })

  it('把回傳值傳回去就是復原，別家不受影響', async () => {
    await set('grab', '交通')
    const first = await set('momo', '日用品')
    const second = await set('momo', '家電')
    await set('momo', second)
    expect(await all()).toEqual({ grab: '交通', momo: '日用品' })
    await set('momo', first)
    expect(await all()).toEqual({ grab: '交通' })
  })

  it('空白和超過 20 字的類別不收', async () => {
    await set('momo', '日用品')
    await expect(set('momo', '   ')).rejects.toThrow()
    await expect(set('momo', '長'.repeat(21))).rejects.toThrow()
    expect(await all()).toEqual({ momo: '日用品' })
    await set('momo', '長'.repeat(20))
    expect(await all()).toEqual({ momo: '長'.repeat(20) })
  })
})
