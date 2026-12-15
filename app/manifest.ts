import type { MetadataRoute } from 'next'

// 白色背景與主題色：--md-sys-color-surface（manifest 讀不到 CSS 變數）
const SURFACE = '#FFFFFF'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'steven-app',
    short_name: 'steven',
    start_url: '/hunt',
    scope: '/',
    display: 'standalone',
    background_color: SURFACE,
    theme_color: SURFACE,
    lang: 'zh-Hant',
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
