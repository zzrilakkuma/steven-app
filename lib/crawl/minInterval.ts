// 排程有兩個來源（Cloudflare Worker 每小時觸發、GitHub 自己的 schedule 當備援），
// 兩邊偶爾會幾乎同時觸發；剛跑完就不要再打一次 591。
export const MIN_RUN_GAP_MS = 10 * 60_000

export function ranTooRecently(lastStartedAt: Date | null, now: Date): boolean {
  return lastStartedAt !== null && now.getTime() - lastStartedAt.getTime() < MIN_RUN_GAP_MS
}
