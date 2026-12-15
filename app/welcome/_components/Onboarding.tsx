'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { isStandalone, pushSupported, subscribe } from '@/lib/push/client'
import styles from '../welcome.module.css'

type Step = 'checking' | 'install' | 'ask' | 'denied' | 'unsupported' | 'nokey'

// 手繪感：線條故意有一點歪（不用截圖，也不用圖示套件）
const ShareArt = () => (
  <svg className={styles.art} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <path d="M24.5 27.6 C21.8 27.7 20.2 28 20.1 30.4 C19.7 37.6 20.4 45.2 20.2 50.1 C20.3 52.1 21.5 52.6 23.4 52.4 C30.2 52.9 36.8 51.9 41.2 52.5 C43.3 52.5 44.1 51.5 44 49.6 C44.4 43.4 43.6 36.2 43.9 30.6 C43.9 28.4 42.6 27.8 39.6 27.9" />
    <path d="M32.1 40.4 C31.6 31.2 32.4 20.6 32 11.2" />
    <path d="M25.4 17.6 C28 15.2 30.2 13.1 32 11.2 C34 13.2 36.4 15.4 38.8 17.9" />
  </svg>
)

const AddHomeArt = () => (
  <svg className={styles.art} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <path d="M16.3 19 C16.1 14.6 18.2 12.3 22.4 12.4 C29 12.1 35.6 12.7 41.8 12.3 C46.1 12.4 48.1 14.6 47.8 19.1 C48.2 26.4 47.7 34.6 48 41.4 C48.1 45.8 45.9 48.1 41.6 47.8 C35.2 48.2 28.4 47.5 22.3 47.7 C18.1 47.9 15.9 45.6 16.2 41.3 C15.8 33.8 16.5 26.2 16.3 19 Z" />
    <path d="M32.2 22.6 C31.8 27.8 32.3 32.8 31.9 37.6" />
    <path d="M24.6 30.3 C29.2 29.9 34.4 30.4 39.5 30" />
  </svg>
)

/** 第一次開啟：照 iOS 的規則，先加入主畫面，再從主畫面按「開啟通知」。 */
export default function Onboarding({ vapidPublicKey }: { vapidPublicKey: string }) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('checking')
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!vapidPublicKey) setStep('nokey')
    else if (!isStandalone()) setStep('install')
    else if (!pushSupported()) setStep('unsupported')
    else if (Notification.permission === 'denied') setStep('denied')
    else setStep('ask')
  }, [vapidPublicKey])

  const finish = () => {
    try {
      localStorage.setItem('welcome-done', '1')
    } catch {
      // 私密模式寫不進去也沒關係，WelcomeGate 讀不到時當作看過
    }
    router.replace('/hunt')
  }

  // subscribe() 的第一個 await 就是 requestPermission：iOS 只在按下的這一下肯問
  const enable = async () => {
    setFailed(false)
    setPending(true)
    const r = await subscribe(vapidPublicKey)
    setPending(false)
    if (r.ok) return finish()
    if (r.reason === 'denied') setStep('denied')
    else if (r.reason === 'unsupported') setStep('unsupported')
    else if (r.reason === 'failed') setFailed(true)
  }

  const skip = (
    <button type="button" className={styles.text} onClick={finish}>
      先不用，直接看
    </button>
  )
  const toBoard = (
    <button type="button" className={styles.primary} onClick={finish}>
      去看小報
    </button>
  )

  return (
    <div className={styles.page}>
      <h1 className={`brand ${styles.title}`}>開始用</h1>

      {step === 'install' && (
        <>
          <section className={styles.sheet}>
            <div className={styles.intro}>
              <p className={styles.lead}>要收到新物件的通知，先把 steven-app 加到 iPhone 主畫面。</p>
            </div>
            <ol className={styles.steps}>
              <li className={styles.step}>
                <ShareArt />
                <p className={styles.stepText}>1. 在 Safari 按分享</p>
              </li>
              <li className={styles.step}>
                <AddHomeArt />
                <p className={styles.stepText}>2. 加入主畫面，再從主畫面打開</p>
              </li>
            </ol>
          </section>
          <div className={styles.actions}>{skip}</div>
        </>
      )}

      {step === 'ask' && (
        <>
          <section className={styles.sheet}>
            <div className={styles.intro}>
              <p className={styles.lead}>有新物件時，用通知告訴你。</p>
              <p className={styles.hint} role="status">
                {failed
                  ? '沒開成，再按一次試試'
                  : '晚上 11 點到早上 8 點出現的，早上 8 點再一起說。收藏的物件下架時也會說一聲。'}
              </p>
            </div>
          </section>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={enable} disabled={pending}>
              開啟通知
            </button>
            {skip}
          </div>
        </>
      )}

      {step === 'denied' && (
        <>
          <section className={styles.sheet}>
            <div className={styles.intro}>
              <p className={styles.lead}>沒關係，之後可以在設定裡打開。</p>
            </div>
          </section>
          <div className={styles.actions}>{toBoard}</div>
        </>
      )}

      {step === 'unsupported' && (
        <>
          <section className={styles.sheet}>
            <div className={styles.intro}>
              <p className={styles.lead}>這台現在收不到通知。</p>
              <p className={styles.hint}>需要 iOS 16.4 以上，並從主畫面打開 steven-app。</p>
            </div>
          </section>
          <div className={styles.actions}>{toBoard}</div>
        </>
      )}

      {step === 'nokey' && (
        <>
          <section className={styles.sheet}>
            <div className={styles.intro}>
              <p className={styles.lead}>通知還沒設定好（缺少金鑰）</p>
            </div>
          </section>
          <div className={styles.actions}>{toBoard}</div>
        </>
      )}
    </div>
  )
}
