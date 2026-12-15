'use client'

import { useEffect } from 'react'
import { resyncSubscription } from '@/lib/push/client'

/** 開小報時，若這台有推播訂閱就悄悄再存一次到伺服器（被 410 清掉後自己恢復）。不擋畫面、失敗不出聲。 */
export default function PushResync() {
  useEffect(() => {
    void resyncSubscription()
  }, [])
  return null
}
