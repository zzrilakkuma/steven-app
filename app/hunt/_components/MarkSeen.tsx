'use client'

import { useEffect } from 'react'
import { markSeen } from '@/lib/hunt/seen'
import { seenAction } from '../actions'

/** 進過詳細頁就算看過：地圖上的點會變成「看過」。 */
export default function MarkSeen({ placeId }: { placeId: number }) {
  useEffect(() => {
    void markSeen(placeId, seenAction)
  }, [placeId])
  return null
}
