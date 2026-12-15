import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { freshTestDb } from '../db/setup'
import { findPasskey, listPasskeys, savePasskey, touchPasskey, type NewPasskey } from '@/lib/auth/passkey'
import type { Db } from '@/db/client'

let ctx: Awaited<ReturnType<typeof freshTestDb>>
let db: Db
const T1 = new Date(Date.UTC(2026, 11, 15, 1, 0))
const T2 = new Date(Date.UTC(2026, 11, 15, 2, 0))

beforeEach(async () => {
  if (ctx) await ctx.close()
  ctx = await freshTestDb()
  db = ctx.db as unknown as Db
})
afterAll(async () => {
  if (ctx) await ctx.close()
})

const PK: NewPasskey = {
  credentialId: 'cred-1',
  publicKey: 'pubkey',
  counter: 0,
  transports: ['internal'],
  rpId: 'app.example.com',
  deviceName: 'iPhone',
}

describe('passkey storage', () => {
  it('saves a passkey and finds it by credentialId and rpId', async () => {
    await savePasskey(db, PK, T1)
    const row = await findPasskey(db, 'cred-1', 'app.example.com')
    expect(row).toMatchObject({ ...PK, lastUsedAt: null })
    expect(row?.createdAt.getTime()).toBe(T1.getTime())
  })

  it('does not match the same credential under another rpId, or another credential', async () => {
    await savePasskey(db, PK, T1)
    expect(await findPasskey(db, 'cred-1', 'localhost')).toBeNull()
    expect(await findPasskey(db, 'cred-2', 'app.example.com')).toBeNull()
  })

  it('lists only the passkeys of one rpId', async () => {
    await savePasskey(db, PK, T1)
    await savePasskey(db, { ...PK, credentialId: 'cred-2', rpId: 'localhost' }, T1)
    expect((await listPasskeys(db, 'localhost')).map((r) => r.credentialId)).toEqual(['cred-2'])
  })

  it('touch updates counter and lastUsedAt', async () => {
    await savePasskey(db, PK, T1)
    const row = await findPasskey(db, 'cred-1', 'app.example.com')
    await touchPasskey(db, row!.id, 7, T2)
    const after = await findPasskey(db, 'cred-1', 'app.example.com')
    expect(after?.counter).toBe(7)
    expect(after?.lastUsedAt?.getTime()).toBe(T2.getTime())
  })

  it('rejects a duplicate credentialId', async () => {
    await savePasskey(db, PK, T1)
    await expect(savePasskey(db, { ...PK, rpId: 'localhost' }, T2)).rejects.toThrow()
    expect(await db.query.passkeys.findMany()).toHaveLength(1)
  })
})
