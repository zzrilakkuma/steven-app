'use server'

import { revalidatePath } from 'next/cache'
import { requireSession } from '@/lib/auth/session'
import { CATEGORY_MAX } from '@/lib/ledger/limits'
import { readMerchant } from '@/lib/ledger/merchant'
import { setMerchantCategory } from '@/lib/ledger/merchantCategories'
import { getDb } from '@/lib/server/db'

// Same shape as ../monthly/actions.ts: validate at the boundary, return what undo needs, never leak a database error.

export type CategoryResult = { ok: true; prev: string | null } | { ok: false }

const KEY_MAX = 100

/** A key is only what readMerchant() would have produced itself, so a rule can never be stored under a name no charge reads as. */
const isKey = (v: unknown): v is string => typeof v === 'string' && v !== '' && [...v].length <= KEY_MAX && readMerchant(v)?.key === v
const isCategory = (v: unknown): v is string | null =>
  v === null || (typeof v === 'string' && v.trim() !== '' && [...v.trim()].length <= CATEGORY_MAX)

/** category null = back to the bank's. Undo calls this again with `prev`. */
export async function setMerchantCategoryAction(key: string, category: string | null): Promise<CategoryResult> {
  await requireSession()
  if (!isKey(key) || !isCategory(category)) return { ok: false }
  try {
    const prev = await setMerchantCategory(getDb(), key, category, new Date())
    revalidatePath('/ledger/charges')
    return { ok: true, prev }
  } catch (e) {
    console.error('merchant category action failed', e)
    return { ok: false }
  }
}
