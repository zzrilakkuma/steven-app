// 粉圓字型只裁出這裡用到的字（見 scripts/subset-font.ts）。
// 新增任何用粉圓顯示的句子，都要加進這裡再跑 `npm run font:subset`，
// 否則那幾個字會掉回系統黑體。
export const BRAND_TEXT: readonly string[] = [
  '找房',
  '之前',
  '收藏',
  '設定',
  '比較',
  '地圖',
  '圈裡現在沒有物件',
  '開始用',
  '登入',
  '前幾天的都處理完了',
  '還沒有收藏，在小報上按收藏',
  '今天有新的，慢慢看',
  '今天 0 間新的，慢慢等',
]

export function summaryLine(newCount: number): string {
  return newCount > 0 ? `今天有 ${newCount} 間新的，慢慢看` : '今天 0 間新的，慢慢等'
}
