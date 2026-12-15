// node 專用（Server Action）。格式 scrypt$<saltB64>$<hashB64>
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const PARAMS = { N: 16384, r: 8, p: 1 }
const KEYLEN = 32

function derive(pw: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scrypt(pw, salt, KEYLEN, PARAMS, (err, key) => (err ? reject(err) : resolve(key))),
  )
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(pw, salt)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  try {
    const [tag, saltB64, hashB64, ...rest] = stored.split('$')
    if (tag !== 'scrypt' || rest.length > 0 || !saltB64 || !hashB64) return false
    const salt = Buffer.from(saltB64, 'base64')
    const expected = Buffer.from(hashB64, 'base64')
    if (salt.length === 0 || expected.length !== KEYLEN) return false
    return timingSafeEqual(await derive(pw, salt), expected)
  } catch {
    return false
  }
}
