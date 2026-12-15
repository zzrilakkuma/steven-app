import { appIcon } from '@/lib/ui/appIcon'

// iOS 加入主畫面用的圖示（iOS 自己切圓角）
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return appIcon(180)
}
