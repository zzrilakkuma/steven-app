// Microsoft 登入與 Graph 讀信。只要 Mail.Read（唯讀）；fetch 由呼叫端給，測試不連網。
//
// 登入走 authorization code + PKCE，轉回本機的 http://localhost（scripts/mail-connect.ts），不需要 client secret。
// /consumers：只收個人的 Microsoft 帳號（Hotmail、Outlook.com）。

export type Http = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; json: () => Promise<unknown> }>

const AUTHORITY = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
const GRAPH = 'https://graph.microsoft.com/v1.0'
export const SCOPE = 'offline_access https://graph.microsoft.com/Mail.Read'

/** 授權沒了或被收回：要重新連一次，重試沒有用。 */
export class MailAuthError extends Error {
  name = 'MailAuthError'
}

export type Tokens = { accessToken: string; refreshToken: string }
export type MailSummary = { id: string; messageId: string; subject: string; from: string; receivedAt: Date }

const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

export function authorizeUrl(p: { clientId: string; redirectUri: string; challenge: string; state: string }): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    response_type: 'code',
    redirect_uri: p.redirectUri,
    response_mode: 'query',
    scope: SCOPE,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })
  return `${AUTHORITY}/authorize?${q}`
}

// 這幾種錯誤重試不會好：refresh token 過期或被撤銷、使用者收回同意、應用程式設定不對
const NEEDS_RECONNECT = new Set(['invalid_grant', 'interaction_required', 'consent_required', 'invalid_client', 'unauthorized_client'])

async function token(http: Http, form: Record<string, string>): Promise<Tokens> {
  const res = await http(`${AUTHORITY}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form).toString(),
  })
  const body = record(await res.json().catch(() => null))
  if (res.status !== 200) {
    const code = text(body.error) || `HTTP ${res.status}`
    // error_description 只有錯誤代碼和時間，沒有 token；取第一行就夠
    const message = `Microsoft 登入：${code} ${text(body.error_description).split('\n')[0]}`.trim()
    throw NEEDS_RECONNECT.has(code) ? new MailAuthError(message) : new Error(message)
  }
  const accessToken = text(body.access_token)
  const refreshToken = text(body.refresh_token)
  if (!accessToken || !refreshToken) throw new MailAuthError('Microsoft 登入：回來的資料沒有 refresh token（scope 要有 offline_access）')
  return { accessToken, refreshToken }
}

export function exchangeCode(http: Http, p: { clientId: string; code: string; redirectUri: string; verifier: string }): Promise<Tokens> {
  return token(http, { grant_type: 'authorization_code', client_id: p.clientId, code: p.code, redirect_uri: p.redirectUri, code_verifier: p.verifier, scope: SCOPE })
}

/** 每次都會拿到新的 refresh token：呼叫端要馬上存起來。 */
export function refreshTokens(http: Http, clientId: string, refreshToken: string): Promise<Tokens> {
  return token(http, { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken, scope: SCOPE })
}

async function graphGet(http: Http, accessToken: string, url: string, prefer?: string): Promise<Record<string, unknown>> {
  // 下一頁的網址是 Graph 給的：不是 Graph 的網址就不帶著 token 去
  if (!url.startsWith(`${GRAPH}/`)) throw new Error('Graph 給了不是 Graph 的網址')
  const res = await http(url, { headers: { authorization: `Bearer ${accessToken}`, ...(prefer ? { prefer } : {}) } })
  const body = record(await res.json().catch(() => null))
  if (res.status === 200) return body
  const message = `Graph：HTTP ${res.status} ${text(record(body.error).code)}`.trim()
  throw res.status === 401 || res.status === 403 ? new MailAuthError(message) : new Error(message)
}

/** since 之後收到的信，舊的在前，所有資料夾（包含垃圾郵件）。只拿寄件人、主旨、時間，不拿內文。 */
export async function* listMailSince(http: Http, accessToken: string, since: Date): AsyncGenerator<MailSummary> {
  const q = new URLSearchParams({
    $select: 'id,internetMessageId,subject,from,receivedDateTime',
    $filter: `receivedDateTime ge ${since.toISOString().replace(/\.\d{3}Z$/, 'Z')}`,
    $orderby: 'receivedDateTime asc',
    $top: '100',
  })
  let url: string | null = `${GRAPH}/me/messages?${q}`
  while (url) {
    const page: Record<string, unknown> = await graphGet(http, accessToken, url)
    for (const raw of Array.isArray(page.value) ? page.value : []) {
      const m = record(raw)
      const receivedAt = new Date(text(m.receivedDateTime))
      const id = text(m.id)
      if (!id || Number.isNaN(receivedAt.getTime())) continue
      yield {
        id,
        messageId: text(m.internetMessageId) || id,
        subject: text(m.subject),
        from: text(record(record(m.from).emailAddress).address),
        receivedAt,
      }
    }
    url = text(page['@odata.nextLink']) || null
  }
}

export async function mailHtml(http: Http, accessToken: string, id: string): Promise<string> {
  const mail = await graphGet(http, accessToken, `${GRAPH}/me/messages/${encodeURIComponent(id)}?$select=body`, 'outlook.body-content-type="html"')
  return text(record(mail.body).content)
}
