// 圖示都是 inline SVG（不引入圖示套件）；路徑沿用 direction-comparison.html 的 symbol。
import styles from '../hunt.module.css'

type P = { className?: string }
const cls = (extra?: string) => [styles.icon, extra].filter(Boolean).join(' ')

export const HeartIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z" />
  </svg>
)

export const CloseIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
)

export const ChevronDownIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M6 9.5l6 6 6-6" />
  </svg>
)

export const StarIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m12 4.5 2.3 4.7 5.2.7-3.8 3.6.9 5.1L12 16.2l-4.6 2.4.9-5.1-3.8-3.6 5.2-.7z" />
  </svg>
)

export const InfoIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="8" />
    <path d="M12 11v5M12 8h.01" />
  </svg>
)

export const GearIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </svg>
)

export const BackIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M15 5l-7 7 7 7" />
  </svg>
)

export const CheckIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M6 12.5l4 4 8-9" />
  </svg>
)

export const ExternalLinkIcon = ({ className }: P) => (
  <svg className={cls(className)} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" />
  </svg>
)
