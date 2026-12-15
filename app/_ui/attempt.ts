/** 斷網、逾時、登入過期時 Server Action 會 throw；畫面一律當成「沒存到」。 */
export async function attempt<R extends { ok: boolean }>(run: () => Promise<R>): Promise<R | { ok: false }> {
  try {
    return await run()
  } catch {
    return { ok: false }
  }
}
