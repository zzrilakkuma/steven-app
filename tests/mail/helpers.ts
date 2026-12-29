import type { Http } from '@/lib/mail/microsoft'

// 假的 Microsoft：登入端點每次換一個新的 refresh token，Graph 照時間回信。完全不連網。

export type FakeMail = { id: string; messageId?: string; subject: string; from: string; receivedAt: string; html?: string }

export const CATHAY_FROM = 'service@pxbillrc01.cathaybk.com.tw'
export const CATHAY_SUBJECT = '國泰世華銀行消費彙整通知（請勿直接回覆）'

export function fakeMicrosoft(mails: FakeMail[], opts: { pageSize?: number; tokenError?: { status: number; error: string }; graphStatus?: number } = {}) {
  const calls = { token: 0, list: 0, body: [] as string[], refreshTokensSeen: [] as string[] }
  const json = (status: number, body: unknown) => ({ status, json: async () => body })
  const pageSize = opts.pageSize ?? 100

  const http: Http = async (url, init) => {
    const u = new URL(url)
    if (u.hostname === 'login.microsoftonline.com') {
      calls.token++
      const form = new URLSearchParams(init?.body ?? '')
      calls.refreshTokensSeen.push(form.get('refresh_token') ?? '')
      if (opts.tokenError) return json(opts.tokenError.status, { error: opts.tokenError.error, error_description: 'AADSTS70000: 假的錯誤\nTrace ID: x' })
      return json(200, { access_token: 'access-假的', refresh_token: `refresh-${calls.token}` })
    }
    if (u.hostname !== 'graph.microsoft.com') throw new Error(`測試不該連到 ${u.hostname}`)
    if (init?.headers?.authorization !== 'Bearer access-假的') return json(401, { error: { code: 'InvalidAuthenticationToken' } })
    if (opts.graphStatus) return json(opts.graphStatus, { error: { code: 'ServiceUnavailable' } })

    const one = /^\/v1\.0\/me\/messages\/(.+)$/.exec(u.pathname)
    if (one) {
      const id = decodeURIComponent(one[1])
      calls.body.push(id)
      const mail = mails.find((m) => m.id === id)
      return mail ? json(200, { body: { contentType: 'html', content: mail.html ?? '' } }) : json(404, { error: { code: 'ErrorItemNotFound' } })
    }

    calls.list++
    const since = /receivedDateTime ge (\S+)/.exec(u.searchParams.get('$filter') ?? '')?.[1] ?? ''
    const skip = Number(u.searchParams.get('$skip') ?? 0)
    const matching = mails.filter((m) => m.receivedAt >= since).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))
    const page = matching.slice(skip, skip + pageSize)
    const next = new URL(url)
    next.searchParams.set('$skip', String(skip + pageSize))
    return json(200, {
      value: page.map((m) => ({ id: m.id, internetMessageId: m.messageId ?? `<${m.id}@example.test>`, subject: m.subject, from: { emailAddress: { address: m.from } }, receivedDateTime: m.receivedAt })),
      ...(skip + pageSize < matching.length ? { '@odata.nextLink': next.toString() } : {}),
    })
  }
  return { http, calls }
}
