export type ListingKind = 'whole' | 'suite' | 'other'

export type ListItem = {
  sourceId: string
  title: string
  url: string
  price: number | null // null = 解析不了
  priceText: string // 591 原文
  priceContainText: string | null
  extraFee: number | null
  extraFeeText: string | null
  floorText: string
  areaPing: number | null
  layoutText: string
  /** 591 的 kind：1 整層住家、2 獨立套房；其他（分租、雅房…）都是 other。 */
  kind: ListingKind
  address: string
  regionId: number
  sectionId: number
  posterRole: 'owner' | 'agent' | 'other'
  posterText: string
  tags: string[]
  photoUrls: string[]
  surrounding: { kind: 'metro' | 'bus' | null; name: string | null; meters: number | null }
}

export class ParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ParseError'
  }
}

export type ListingDetail = {
  lat: number | null
  lng: number | null
  elevator: 'yes' | 'no' | 'unknown'
  genderRestriction: 'none' | 'female' | 'male' | 'unknown'
  /** 標題或屋主說明怎麼寫對外窗；591 沒有這個欄位，沒提到就是 unknown。 */
  outsideWindow: 'stated' | 'none' | 'unknown'
  photoUrls: string[]
  nearestMetro: { name: string; meters: number } | null
  gone: boolean // 頁面顯示已下架／不存在
}
