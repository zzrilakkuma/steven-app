import type { ListingRowView, MarkStatus } from '@/lib/hunt/view'
import { dismissAction, favoriteAction, undoAction, unfavoriteAction, type MarkResult } from '../actions'

export type MarkKind = 'favorite' | 'unfavorite' | 'dismiss' | 'restore'

export const NEXT_STATUS: Record<MarkKind, MarkStatus> = {
  favorite: 'favorite',
  unfavorite: 'none',
  dismiss: 'dismissed',
  restore: 'none',
}

// 只有這兩種會出現「復原」小條（原則 3）
export const UNDO_MESSAGE: Partial<Record<MarkKind, string>> = {
  unfavorite: '已取消收藏',
  dismiss: '已移到組底',
}

type MarkTarget = Pick<ListingRowView, 'placeId' | 'stars' | 'note'>

export function callMark(kind: MarkKind, row: MarkTarget): Promise<MarkResult> {
  switch (kind) {
    case 'favorite':
      return favoriteAction(row.placeId)
    case 'unfavorite':
      return unfavoriteAction(row.placeId)
    case 'dismiss':
      return dismissAction(row.placeId)
    case 'restore':
      return undoAction(row.placeId, { status: 'none', stars: row.stars, note: row.note })
  }
}
