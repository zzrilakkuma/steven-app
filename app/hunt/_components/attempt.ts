import type { MarkResult } from '../actions'

/** 斷網、逾時、登入過期時 Server Action 會 throw；畫面一律當成「沒存到」。 */
export async function attempt(run: () => Promise<MarkResult>): Promise<MarkResult> {
  try {
    return await run()
  } catch {
    return { ok: false }
  }
}
