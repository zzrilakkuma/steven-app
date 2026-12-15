import { appIcon, ICON_SIZES } from '@/lib/ui/appIcon'

// /icons/96（通知 badge）、/icons/192、/icons/512（manifest）；build 時產生，其他尺寸 404。
export const dynamicParams = false

export function generateStaticParams() {
  return ICON_SIZES.map((size) => ({ size: String(size) }))
}

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const { size } = await params
  const n = ICON_SIZES.find((s) => String(s) === size)
  if (!n) return new Response('Not found', { status: 404 })
  return appIcon(n)
}
