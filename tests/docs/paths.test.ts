import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

// 設計文件和規格裡用反引號寫的 repo 路徑都要真的存在。
// 功能拿掉、檔案搬走時，文件要在同一個 PR 改掉。
// 還沒做的東西：在那一行後面加 <!-- planned until 2027-01-31, approved by Steven -->，過期就會再失敗。

const ROOT = path.resolve(__dirname, '../..')
const DIRS = ['product-design', 'docs/superpowers/specs']
const PATH_RE = /`((?:app|lib|scripts|tests|db|drizzle|public|worker|product-design|docs)\/[A-Za-z0-9_.\-/[\]]+)`/g
const PLANNED_RE = /<!--\s*planned until (\d{4}-\d{2}-\d{2}), approved by \S.*?-->/

export function missingPaths(file: string, text: string, today: string, exists: (p: string) => boolean): string[] {
  return text.split('\n').flatMap((line, i) => {
    const until = PLANNED_RE.exec(line)?.[1]
    if (until && until >= today) return []
    return [...line.matchAll(PATH_RE)]
      .map((m) => m[1].replace(/[.:]+$/, ''))
      .filter((p) => !exists(p))
      .map((p) => `${file}:${i + 1} 寫了 \`${p}\`，但 repo 裡沒有這個檔案`)
  })
}

const docs = DIRS.flatMap((d) =>
  readdirSync(path.join(ROOT, d))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `${d}/${f}`),
)

describe('文件裡的路徑', () => {
  it('都指到真的存在的檔案', () => {
    const today = new Date().toISOString().slice(0, 10)
    const missing = docs.flatMap((f) =>
      missingPaths(f, readFileSync(path.join(ROOT, f), 'utf8'), today, (p) => existsSync(path.join(ROOT, p))),
    )
    expect(missing, '文件還在講已經不存在的檔案：把那一段改成現在的做法，或整段拿掉').toEqual([])
  })

  it('掃得到文件（不然上面那個測試是空的）', () => {
    expect(docs).toEqual(expect.arrayContaining(['product-design/DECISION_LOG.md', 'docs/superpowers/specs/2026-12-11-steven-app-bookkeeping-design.md']))
  })

  it('planned 註記沒過期才放行', () => {
    const line = '算法在 `lib/ledger/gone.ts` <!-- planned until 2027-01-31, approved by Steven -->'
    expect(missingPaths('a.md', line, '2027-01-31', () => false)).toEqual([])
    expect(missingPaths('a.md', line, '2027-02-01', () => false)).toHaveLength(1)
  })
})
