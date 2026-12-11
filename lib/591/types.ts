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
