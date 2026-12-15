/** 只存「哪一類裝置」，不存整串 user-agent。 */
export function deviceName(ua: string | null): string | null {
  if (!ua) return null
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua)) return 'iPad'
  if (/Android/.test(ua)) return 'Android'
  if (/Macintosh/.test(ua)) return 'Mac'
  if (/Windows/.test(ua)) return 'Windows'
  return null
}
