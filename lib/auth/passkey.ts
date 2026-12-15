// Passkey（WebAuthn）的伺服器端邏輯。DB 函式收 db 參數，和 lib/push/subscriptions.ts 一樣。
import { and, eq } from 'drizzle-orm'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { isoBase64URL } from '@simplewebauthn/server/helpers'
import type { Db } from '@/db/client'
import { passkeys } from '@/db/schema'

export type RelyingParty = { id: string; origin: string; name: string }

const RP_NAME = 'steven-app'
const USER_NAME = 'Steven'
const USER_ID = new TextEncoder().encode('steven')
const HOST_RE = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*)(:\d{1,5})?$/i
const IPV4_RE = /^\d+(\.\d+){3}$/
const DEVICE_MAX = 64

/** 由請求的 host header 推出 rpID 與 origin；看不懂的 host 回 null（IP 不能當 rpID）。 */
export function relyingParty(host: string | null): RelyingParty | null {
  if (!host) return null
  const m = HOST_RE.exec(host.trim())
  if (!m) return null
  const hostname = m[1].toLowerCase()
  if (IPV4_RE.test(hostname)) return null
  const port = m[2] ?? ''
  const scheme = hostname === 'localhost' ? 'http' : 'https'
  return { id: hostname, origin: `${scheme}://${hostname}${port}`, name: RP_NAME }
}

export type PasskeyRow = typeof passkeys.$inferSelect
export type NewPasskey = Pick<
  typeof passkeys.$inferInsert,
  'credentialId' | 'publicKey' | 'counter' | 'transports' | 'rpId'
> & { deviceName: string | null }

// ---- DB ----

export async function listPasskeys(db: Db, rpId: string): Promise<PasskeyRow[]> {
  return db.select().from(passkeys).where(eq(passkeys.rpId, rpId))
}

export async function findPasskey(db: Db, credentialId: string, rpId: string): Promise<PasskeyRow | null> {
  const [row] = await db
    .select()
    .from(passkeys)
    .where(and(eq(passkeys.credentialId, credentialId), eq(passkeys.rpId, rpId)))
    .limit(1)
  return row ?? null
}

export async function savePasskey(db: Db, pk: NewPasskey, now: Date): Promise<void> {
  await db.insert(passkeys).values({
    ...pk,
    deviceName: pk.deviceName ? pk.deviceName.slice(0, DEVICE_MAX) : null,
    createdAt: now,
  })
}

export async function touchPasskey(db: Db, id: number, counter: number, now: Date): Promise<void> {
  await db.update(passkeys).set({ counter, lastUsedAt: now }).where(eq(passkeys.id, id))
}

// ---- 註冊 ----

export function registrationOptions(
  rp: RelyingParty,
  existing: Pick<PasskeyRow, 'credentialId' | 'transports'>[],
): Promise<PublicKeyCredentialCreationOptionsJSON> {
  return generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: USER_NAME,
    userDisplayName: USER_NAME,
    userID: USER_ID,
    attestationType: 'none',
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    excludeCredentials: existing.map((c) => ({ id: c.credentialId, transports: c.transports ?? undefined })),
  })
}

/** 驗證通過回要存的那一列，否則 null。 */
export async function verifyRegistration(
  rp: RelyingParty,
  response: RegistrationResponseJSON,
  expectedChallenge: string,
  deviceName: string | null,
): Promise<NewPasskey | null> {
  const v = await verifyRegistrationResponse({
    response,
    expectedChallenge,
    expectedOrigin: rp.origin,
    expectedRPID: rp.id,
    requireUserVerification: true,
  })
  if (!v.verified) return null
  const { credential } = v.registrationInfo
  return {
    credentialId: credential.id,
    publicKey: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    transports: response.response.transports ?? null,
    rpId: rp.id,
    deviceName,
  }
}

// ---- 驗證 ----

export function authenticationOptions(rp: RelyingParty): Promise<PublicKeyCredentialRequestOptionsJSON> {
  return generateAuthenticationOptions({ rpID: rp.id, userVerification: 'required' })
}

/** 簽章對、這個 rpID 下有這把 passkey 才回 true，並更新 counter 與 lastUsedAt。 */
export async function verifyAuthentication(
  db: Db,
  rp: RelyingParty,
  response: AuthenticationResponseJSON,
  expectedChallenge: string,
  now: Date,
): Promise<boolean> {
  const row = await findPasskey(db, response.id, rp.id)
  if (!row) return false
  const v = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: rp.origin,
    expectedRPID: rp.id,
    credential: {
      id: row.credentialId,
      publicKey: isoBase64URL.toBuffer(row.publicKey),
      counter: row.counter,
      transports: row.transports ?? undefined,
    },
    requireUserVerification: true,
  })
  if (!v.verified) return false
  await touchPasskey(db, row.id, v.authenticationInfo.newCounter, now)
  return true
}

// ---- 瀏覽器傳來的 JSON（不可信，只檢查形狀；內容由 verify* 驗）----

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 8192

function parseCredential(input: unknown, responseKeys: string[]): Record<string, unknown> {
  if (!isObj(input) || !isStr(input.id) || !isStr(input.rawId) || input.type !== 'public-key') {
    throw new Error('not a public-key credential')
  }
  const response = input.response
  if (!isObj(response) || !responseKeys.every((k) => isStr(response[k]))) {
    throw new Error('credential response is malformed')
  }
  if (!isObj(input.clientExtensionResults)) throw new Error('clientExtensionResults missing')
  return input
}

export function parseRegistrationResponse(input: unknown): RegistrationResponseJSON {
  const c = parseCredential(input, ['clientDataJSON', 'attestationObject'])
  const t = (c.response as Record<string, unknown>).transports
  if (t !== undefined && !(Array.isArray(t) && t.every((x) => typeof x === 'string'))) throw new Error('bad transports')
  return c as unknown as RegistrationResponseJSON
}

export function parseAuthenticationResponse(input: unknown): AuthenticationResponseJSON {
  const c = parseCredential(input, ['clientDataJSON', 'authenticatorData', 'signature'])
  return c as unknown as AuthenticationResponseJSON
}
