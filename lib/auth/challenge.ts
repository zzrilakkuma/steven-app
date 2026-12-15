// 登入／註冊用的一次性 challenge，放在簽章 cookie 裡（不落資料庫）。Web Crypto only。
// 格式 c1.<purpose>.<exp>.<challenge>.<mac>；五段，所以 verifySession（三段）永遠不收。
import { mac, safeEqual, secretOk } from './session'

export const CHALLENGE_COOKIE = 'sa_challenge'
export const CHALLENGE_MAX_AGE_S = 5 * 60

export type ChallengePurpose = 'reg' | 'auth'

export async function signChallenge(
  secret: string,
  purpose: ChallengePurpose,
  challenge: string,
  now: Date,
): Promise<string> {
  if (!secretOk(secret)) throw new Error('SESSION_SECRET must be at least 32 bytes')
  const exp = Math.floor(now.getTime() / 1000) + CHALLENGE_MAX_AGE_S
  const payload = `c1.${purpose}.${exp}.${challenge}`
  return `${payload}.${await mac(secret, payload)}`
}

/** 簽章、期限、用途都對才回 challenge，否則 null。 */
export async function readChallenge(
  token: string | undefined,
  secret: string | undefined,
  purpose: ChallengePurpose,
  now: Date,
): Promise<string | null> {
  if (!token || !secretOk(secret)) return null
  const parts = token.split('.')
  if (parts.length !== 5) return null
  const [version, tokenPurpose, exp, challenge, sig] = parts
  if (version !== 'c1' || tokenPurpose !== purpose || !/^\d+$/.test(exp) || !challenge) return null
  if (Number(exp) <= Math.floor(now.getTime() / 1000)) return null
  return safeEqual(sig, await mac(secret, `${version}.${tokenPurpose}.${exp}.${challenge}`)) ? challenge : null
}
