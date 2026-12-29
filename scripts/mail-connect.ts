// 把 app 連上 Hotmail（只做一次，或授權過期時重做）：npm run mail-connect
// 在自己的電腦上跑：會印一個 Microsoft 的登入網址，用同一台電腦的瀏覽器打開、登入、按同意，
// 瀏覽器轉回這支程式開在 localhost 的小 server，程式把加密過的 refresh token 存進資料庫。
// 產生 MAIL_TOKEN_KEY：npm run mail-connect -- --make-key
// 需要 .env.local 裡的 DATABASE_URL、MS_CLIENT_ID、MAIL_TOKEN_KEY。步驟見記帳規格第 14 節。
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createDb } from '@/db/client'
import { isCathayChargeMail } from '@/lib/mail/cathayMail'
import { authorizeUrl, exchangeCode, listMailSince, type Http } from '@/lib/mail/microsoft'
import { makeKey } from '@/lib/mail/secretBox'
import { saveConnection } from '@/lib/mail/sync'

const WAIT_MS = 10 * 60_000

const http: Http = async (url, init) => {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) })
  return { status: res.status, json: () => res.json() }
}

/** 開一個只聽本機的 server，等 Microsoft 把瀏覽器轉回來，拿到 code。 */
function waitForCode(state: string, onListening: (redirectUri: string) => void): Promise<{ code: string; redirectUri: string }> {
  return new Promise((resolve, reject) => {
    let redirectUri = ''
    const server = createServer((req, res) => {
      const q = new URL(req.url ?? '/', redirectUri).searchParams
      const say = (text: string) => {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        res.end(text)
      }
      if (q.get('state') !== state) return say('這不是這次登入的回應，可以關掉這一頁。')
      const code = q.get('code')
      say(code ? '連好了，可以關掉這一頁，回到終端機。' : `沒有連成：${q.get('error') ?? '不明原因'}`)
      server.close()
      clearTimeout(timer)
      if (code) resolve({ code, redirectUri })
      else reject(new Error(`Microsoft 沒有給授權：${q.get('error') ?? ''} ${q.get('error_description') ?? ''}`.trim()))
    })
    const timer = setTimeout(() => {
      server.close()
      reject(new Error('等了 10 分鐘沒有登入，先停下來。再跑一次就好'))
    }, WAIT_MS)
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      redirectUri = `http://localhost:${(server.address() as AddressInfo).port}`
      onListening(redirectUri)
    })
  })
}

async function main(): Promise<number> {
  if (process.argv.includes('--make-key')) {
    console.log(makeKey())
    return 0
  }
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const clientId = process.env.MS_CLIENT_ID
  const key = process.env.MAIL_TOKEN_KEY
  const url = process.env.DATABASE_URL
  if (!clientId) throw new Error('MS_CLIENT_ID is not set（Microsoft 應用程式註冊的 Application (client) ID）')
  if (!key) throw new Error('MAIL_TOKEN_KEY is not set（npm run mail-connect -- --make-key）')
  if (!url) throw new Error('DATABASE_URL is not set')

  const verifier = randomBytes(48).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const state = randomBytes(16).toString('base64url')
  const { code, redirectUri } = await waitForCode(state, (redirect) => {
    console.log('用這台電腦的瀏覽器打開下面的網址，登入收刷卡通知信的那個 Hotmail，按同意：\n')
    console.log(authorizeUrl({ clientId, redirectUri: redirect, challenge, state }))
    console.log('\n等你登入…')
  })
  const tokens = await exchangeCode(http, { clientId, code, redirectUri, verifier })

  // 先確定真的讀得到信，再存
  let seen = 0
  let cathay = 0
  for await (const mail of listMailSince(http, tokens.accessToken, new Date(Date.now() - 7 * 24 * 3600_000))) {
    seen++
    if (isCathayChargeMail(mail.from, mail.subject)) cathay++
  }
  console.log(`讀得到信箱：最近 7 天 ${seen} 封信，其中 ${cathay} 封是國泰的消費通知。`)
  if (cathay === 0) console.log('（一封都沒有：確認登入的是收通知信的那個信箱。還是會存起來，之後有信就會讀到。）')

  const db = createDb(url)
  try {
    await saveConnection(db, tokens.refreshToken, key, new Date())
  } finally {
    await db.$client.end()
  }
  console.log('連好了。下一個整點的排程會開始把刷卡寫進「消費」；想馬上看：npm run mail-sync')
  return 0
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error')
    process.exit(1)
  },
)
