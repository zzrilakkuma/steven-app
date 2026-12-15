'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import styles from '../hunt.module.css'
import { BackIcon } from './icons'

/** 有上一頁就 router.back()（回到原本的分頁與捲動位置）；直接開啟（推播）就去 fallback。 */
export default function BackButton({ fallback }: { fallback: string }) {
  const router = useRouter()
  return (
    <Link
      href={fallback}
      aria-label="返回"
      className={`${styles.iconButton} ${styles.press}`}
      onClick={(e) => {
        if (window.history.length > 1) {
          e.preventDefault()
          router.back()
        }
      }}
    >
      <BackIcon />
    </Link>
  )
}
