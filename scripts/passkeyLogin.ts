// screenshots.ts 和 passkey-e2e.ts 共用：Chromium 虛擬 authenticator，經 /login/setup 登入。
import type { BrowserContext, Page } from 'playwright'

export type VirtualAuthenticator = { credentialCount: () => Promise<number> }

export async function addVirtualAuthenticator(context: BrowserContext, page: Page): Promise<VirtualAuthenticator> {
  const cdp = await context.newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  })
  return {
    credentialCount: async () => (await cdp.send('WebAuthn.getCredentials', { authenticatorId })).credentials.length,
  }
}

/** 在 /login/setup 輸入密碼建立 passkey；成功會離開 /login。 */
export async function registerPasskey(page: Page, base: string, password: string, next = '/hunt'): Promise<void> {
  await page.goto(`${base}/login/setup?next=${encodeURIComponent(next)}`)
  await page.getByLabel('設定密碼').fill(password)
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15_000 }),
    page.getByRole('button', { name: '建立 passkey' }).click(),
  ])
}
