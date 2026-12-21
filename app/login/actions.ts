'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/server'
import { CHALLENGE_COOKIE, CHALLENGE_MAX_AGE_S, readChallenge, signChallenge, type ChallengePurpose } from '@/lib/auth/challenge'
import { safeNext } from '@/lib/auth/next'
import {
  authenticationOptions,
  listPasskeys,
  parseAuthenticationResponse,
  parseRegistrationResponse,
  registrationOptions,
  relyingParty,
  savePasskey,
  verifyAuthentication,
  verifyRegistration,
} from '@/lib/auth/passkey'
import { verifyPassword } from '@/lib/auth/password'
import { SESSION_COOKIE, SESSION_MAX_AGE_S, secretOk, signSession } from '@/lib/auth/session'
import { deviceName } from '@/lib/device'
import { getDb } from '@/lib/server/db'

// 這五個 Server Action 是登入本身，所以不呼叫 requireSession()（其他的都要）。
// 失敗一律回值、不傳錯誤細節；細節只進 console.error。

type Failed = { ok: false }
const FAILED: Failed = { ok: false }

async function setCookie(name: string, value: string, maxAge: number) {
  ;(await cookies()).set(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge,
  })
}

async function setSession(secret: string) {
  await setCookie(SESSION_COOKIE, await signSession(secret, new Date()), SESSION_MAX_AGE_S)
}

async function issueChallenge(purpose: ChallengePurpose, challenge: string, secret: string) {
  await setCookie(CHALLENGE_COOKIE, await signChallenge(secret, purpose, challenge, new Date()), CHALLENGE_MAX_AGE_S)
}

/** 取出 challenge 並立刻刪掉 cookie：成功失敗都只能用一次。 */
async function takeChallenge(purpose: ChallengePurpose, secret: string | undefined): Promise<string | null> {
  const jar = await cookies()
  const token = jar.get(CHALLENGE_COOKIE)?.value
  jar.delete(CHALLENGE_COOKIE)
  return readChallenge(token, secret, purpose, new Date())
}

async function currentRp() {
  return relyingParty((await headers()).get('host'))
}

function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET
  return secretOk(s) ? s : null
}

export async function startUnlock(): Promise<{ ok: true; options: PublicKeyCredentialRequestOptionsJSON } | Failed> {
  try {
    const secret = sessionSecret()
    const rp = await currentRp()
    if (!secret || !rp) return FAILED
    const options = await authenticationOptions(rp)
    await issueChallenge('auth', options.challenge, secret)
    return { ok: true, options }
  } catch (e) {
    console.error('startUnlock failed', e)
    return FAILED
  }
}

export async function finishUnlock(response: unknown, next: unknown): Promise<Failed> {
  const secret = sessionSecret()
  const challenge = await takeChallenge('auth', secret ?? undefined)
  let ok = false
  try {
    const rp = await currentRp()
    if (secret && rp && challenge) {
      ok = await verifyAuthentication(getDb(), rp, parseAuthenticationResponse(response), challenge, new Date())
    }
  } catch (e) {
    console.error('finishUnlock failed', e)
  }
  if (!ok || !secret) return FAILED
  await setSession(secret)
  redirect(safeNext(next))
}

type PasswordFailed = { ok: false; reason: 'password' | 'closed' }
const CLOSED: PasswordFailed = { ok: false, reason: 'closed' }

/** 設定密碼：`APP_PASSWORD_HASH` 沒設就是 closed（不開放），對不上就是 password。 */
async function checkPassword(password: unknown): Promise<PasswordFailed | null> {
  const hash = process.env.APP_PASSWORD_HASH
  if (!hash) return CLOSED
  if (typeof password !== 'string' || password.length > 1024 || !(await verifyPassword(password, hash))) {
    return { ok: false, reason: 'password' }
  }
  return null
}

/** passkey 用不了時的備用：輸入設定密碼直接登入，不建 passkey。 */
export async function passwordLogin(password: unknown, next: unknown): Promise<PasswordFailed> {
  const secret = sessionSecret()
  if (!secret) return CLOSED
  let failed: PasswordFailed | null
  try {
    failed = await checkPassword(password)
  } catch (e) {
    console.error('passwordLogin failed', e)
    failed = CLOSED
  }
  if (failed) return failed
  await setSession(secret)
  redirect(safeNext(next))
}

export async function startSetup(
  password: unknown,
): Promise<{ ok: true; options: PublicKeyCredentialCreationOptionsJSON } | PasswordFailed> {
  try {
    const secret = sessionSecret()
    const rp = await currentRp()
    if (!secret || !rp) return CLOSED
    const failed = await checkPassword(password)
    if (failed) return failed
    const options = await registrationOptions(rp, await listPasskeys(getDb(), rp.id))
    await issueChallenge('reg', options.challenge, secret)
    return { ok: true, options }
  } catch (e) {
    console.error('startSetup failed', e)
    return CLOSED
  }
}

export async function finishSetup(response: unknown, next: unknown): Promise<Failed> {
  const secret = sessionSecret()
  // 沒有有效的 reg challenge cookie（= 沒過 startSetup 的密碼關）就一律拒絕
  const challenge = await takeChallenge('reg', secret ?? undefined)
  let ok = false
  try {
    const rp = await currentRp()
    if (secret && rp && challenge) {
      const ua = (await headers()).get('user-agent')
      const row = await verifyRegistration(rp, parseRegistrationResponse(response), challenge, deviceName(ua))
      if (row) {
        await savePasskey(getDb(), row, new Date())
        ok = true
      }
    }
  } catch (e) {
    console.error('finishSetup failed', e)
  }
  if (!ok || !secret) return FAILED
  await setSession(secret)
  redirect(safeNext(next))
}
