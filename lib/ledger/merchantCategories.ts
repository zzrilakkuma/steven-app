import { eq } from 'drizzle-orm'
import type { Db } from '@/db/client'
import { ledgerMerchantCategories } from '@/db/schema'
import { CATEGORY_MAX } from './limits'

// The owner's shop → category rules (ledger_merchant_categories). Keys come from readMerchant().

export async function loadMerchantCategories(db: Db): Promise<Map<string, string>> {
  const rows = await db.select().from(ledgerMerchantCategories)
  return new Map(rows.map((r) => [r.merchantKey, r.category]))
}

function cleanCategory(v: string): string {
  const t = v.trim()
  if (t === '') throw new Error('category is required')
  if ([...t].length > CATEGORY_MAX) throw new Error(`category longer than ${CATEGORY_MAX} characters`)
  return t
}

/** Moves a shop to `category`; null puts it back where the bank had it. Returns what it was before (null = the bank's), which is exactly what undo passes back in. */
export async function setMerchantCategory(db: Db, key: string, category: string | null, now: Date): Promise<string | null> {
  const next = category === null ? null : cleanCategory(category)
  const sameShop = eq(ledgerMerchantCategories.merchantKey, key)
  return db.transaction(async (tx) => {
    const [prev] = await tx.select({ category: ledgerMerchantCategories.category }).from(ledgerMerchantCategories).where(sameShop).for('update')
    if (next === null) {
      await tx.delete(ledgerMerchantCategories).where(sameShop)
    } else {
      await tx
        .insert(ledgerMerchantCategories)
        .values({ merchantKey: key, category: next, updatedAt: now })
        .onConflictDoUpdate({ target: ledgerMerchantCategories.merchantKey, set: { category: next, updatedAt: now } })
    }
    return prev?.category ?? null
  })
}
