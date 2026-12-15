'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { deviceName } from '@/lib/device'
import { requireSession } from '@/lib/auth/session'
import { parseSubscription, removeSubscription, saveSubscription } from '@/lib/push/subscriptions'
import { setSearchPaused } from '@/lib/settings'
import { getDb } from '@/lib/server/db'

export type ActionResult = { ok: boolean }

// 呼叫端只會看到 ok:false，不把錯誤細節傳回瀏覽器
async function run(label: string, work: () => Promise<void>): Promise<ActionResult> {
  try {
    await work()
    return { ok: true }
  } catch (e) {
    console.error(`${label} failed`, e)
    return { ok: false }
  }
}

export async function subscribeAction(json: unknown): Promise<ActionResult> {
  await requireSession()
  let sub
  try {
    sub = parseSubscription(json)
  } catch {
    return { ok: false }
  }
  const ua = (await headers()).get('user-agent')
  return run('subscribe', () => saveSubscription(getDb(), sub, deviceName(ua), new Date()))
}

export async function unsubscribeAction(endpoint: string): Promise<ActionResult> {
  await requireSession()
  if (typeof endpoint !== 'string' || !endpoint.startsWith('https://')) return { ok: false }
  return run('unsubscribe', () => removeSubscription(getDb(), endpoint))
}

export async function pauseAction(paused: boolean): Promise<ActionResult> {
  await requireSession()
  if (typeof paused !== 'boolean') return { ok: false }
  return run('pause', async () => {
    await setSearchPaused(getDb(), paused)
    revalidatePath('/settings')
  })
}
