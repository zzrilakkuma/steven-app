import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { isPublicPath } from '@/lib/auth/session'

const APP = path.resolve(__dirname, '../../app')

/** app/ 底下每個 page.tsx 的網址；動態段用 1 代入。 */
function pageRoutes(dir = APP, route = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) {
      if (e.name.startsWith('_')) return []
      const seg = e.name.startsWith('(') ? '' : `/${e.name.replace(/^\[.*\]$/, '1')}`
      return pageRoutes(path.join(dir, e.name), route + seg)
    }
    return e.name === 'page.tsx' ? [route || '/'] : []
  })
}

describe('不用登入就能開的頁面', () => {
  it('只有 passkey 登入和設定 passkey 兩頁', () => {
    const open = pageRoutes().filter(isPublicPath).sort()
    expect(
      open,
      '登入只用 passkey：Steven 2026-12-21 否決了密碼備用登入（PR #1）。' +
        '要多開一個不用登入的頁面，先問他，再改 lib/auth/session.ts 的 PUBLIC_EXACT 和這個清單。',
    ).toEqual(['/login', '/login/setup'])
  })

  it('找得到 app 的頁面（不然上面那個測試是空的）', () => {
    expect(pageRoutes()).toEqual(expect.arrayContaining(['/', '/hunt', '/hunt/l/1', '/ledger', '/settings']))
  })
})
