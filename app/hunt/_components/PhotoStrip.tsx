import styles from './photoStrip.module.css'

/** 全部照片，橫向 scroll-snap。591 的圖要 no-referrer 才拿得到；next/image 需要遠端白名單，這裡用原生 img。 */
export default function PhotoStrip({ photos }: { photos: string[] }) {
  if (photos.length === 0) return null
  return (
    <ul className={styles.strip} aria-label={`照片 ${photos.length} 張`}>
      {photos.map((src, i) => (
        <li key={`${i}-${src}`} className={styles.item}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={styles.photo}
            src={src}
            alt={`照片 ${i + 1}／${photos.length}`}
            referrerPolicy="no-referrer"
            loading={i === 0 ? 'eager' : 'lazy'}
          />
        </li>
      ))}
    </ul>
  )
}
