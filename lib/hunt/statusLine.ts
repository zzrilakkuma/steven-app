/** 小報頂端的狀態句：暫停中就說暫停（暫停時不抓，上次失敗已不相干）；否則上次失敗才出聲。 */
export function statusLine(searchPaused: boolean, runFailed: boolean): string | null {
  if (searchPaused) return '找房暫停中'
  if (runFailed) return '上次抓 591 失敗，下個整點會再試'
  return null
}
