'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** 第一次開啟先去 /welcome。localStorage 讀不到（私密模式等）就當作看過，不擋人。 */
export default function WelcomeGate() {
  const router = useRouter()
  useEffect(() => {
    let done = true
    try {
      done = localStorage.getItem('welcome-done') !== null
    } catch {
      done = true
    }
    if (!done) router.replace('/welcome')
  }, [router])
  return null
}
