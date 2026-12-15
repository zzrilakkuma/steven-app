// 把 4.9 MB 的粉圓裁成只含開頭句／頁標題用到的字。
// Vercel 上不跑這支（來源 ttf 不進 repo），產物 commit 進 public/fonts。
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import subsetFont from 'subset-font'
import { BRAND_TEXT } from '@/lib/ui/brandText'

const root = path.resolve(__dirname, '..')
const SRC = path.join(root, 'product-design/fonts/jf-openhuninn-2.1.ttf')
const OUT_DIR = path.join(root, 'public/fonts')

// 數字與常用標點：開頭句的間數會變，所以 0-9 全收
const EXTRA = '0123456789，、。：（）/ '

async function main() {
  const chars = [...new Set([...BRAND_TEXT.join(''), ...EXTRA])].filter((c) => c.trim()).sort()
  const text = chars.join('') + ' '
  const out = await subsetFont(readFileSync(SRC), text, { targetFormat: 'woff2' })
  writeFileSync(path.join(OUT_DIR, 'huninn-subset.woff2'), out)
  writeFileSync(path.join(OUT_DIR, 'huninn-subset.chars.txt'), chars.join('') + '\n')
  console.log(`${chars.length} chars, ${out.length} bytes`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
