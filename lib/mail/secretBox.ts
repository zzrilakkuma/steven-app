import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

// 信箱的 refresh token 存進資料庫前先加密（AES-256-GCM）。金鑰在環境變數 MAIL_TOKEN_KEY，不在資料庫裡，
// 所以只拿到資料庫的人讀不了信箱。格式：v1.<iv>.<tag>.<密文>，都是 base64url。

function keyBytes(key: string | undefined): Buffer {
  const bytes = Buffer.from(key ?? '', 'base64')
  if (bytes.length !== 32) throw new Error('MAIL_TOKEN_KEY must be 32 bytes in base64 (npm run mail-connect -- --make-key)')
  return bytes
}

export function makeKey(): string {
  return randomBytes(32).toString('base64')
}

export function seal(plain: string, key: string | undefined): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyBytes(key), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return ['v1', iv, cipher.getAuthTag(), body].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.')
}

export function open(sealed: string, key: string | undefined): string {
  const [version, iv, tag, body] = sealed.split('.')
  if (version !== 'v1' || !iv || !tag || body === undefined) throw new Error('stored mail token is not in the v1 format')
  const decipher = createDecipheriv('aes-256-gcm', keyBytes(key), Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(body, 'base64url')), decipher.final()]).toString('utf8')
}
