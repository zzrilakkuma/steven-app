import { ImageResponse } from 'next/og'

// ImageResponse 讀不到 CSS 變數：色值照 app/tokens.css 抄成常數，名稱寫在旁邊。
const SURFACE = '#FFFFFF' // --md-sys-color-surface
const DOT = '#FFD392' // --md-sys-color-dot
const PRIMARY = '#7D5700' // --md-sys-color-primary
const ON_PRIMARY = '#FFFFFF' // --md-sys-color-on-primary

export const ICON_SIZES = [96, 192, 512] as const

// 100×100 座標。圓點照 body 背景的斜向格子（兩層錯開半格）排，被中間的圓蓋住的就看不到；
// 中間的圓半徑 30，落在 maskable 安全區（中心 80% 圓，半徑 40）內。
const DOTS: [number, number][] = [12.5, 37.5, 62.5, 87.5].flatMap((x, i) =>
  [12.5, 37.5, 62.5, 87.5].filter((_, j) => (i + j) % 2 === 0).map((y): [number, number] => [x, y]),
)

/** 白底、蜂蜜黃小圓點、primary 全圓，裡面一間白色小屋。 */
export function appIcon(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div style={{ display: 'flex', width: '100%', height: '100%', background: SURFACE }}>
        <svg width={size} height={size} viewBox="0 0 100 100">
          {DOTS.map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3.2} fill={DOT} />
          ))}
          <circle cx={50} cy={50} r={30} fill={PRIMARY} />
          {/* 小屋：屋頂三角＋屋身，門挖空成 primary */}
          <path d="M50 35 L64 47 L61 47 L61 63 L39 63 L39 47 L36 47 Z" fill={ON_PRIMARY} stroke={ON_PRIMARY} strokeWidth={3} strokeLinejoin="round" />
          <rect x={46} y={54} width={8} height={10} rx={1.5} fill={PRIMARY} />
        </svg>
      </div>
    ),
    { width: size, height: size },
  )
}
