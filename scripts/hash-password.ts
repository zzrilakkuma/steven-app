// 用法：npm run hash-password --silent | vercel env add APP_PASSWORD_HASH production
// 密碼從 TTY 隱藏輸入；提示走 stderr，stdout 只有雜湊。
import { hashPassword } from '../lib/auth/password'

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    if (!stdin.isTTY) return reject(new Error('需要在終端機裡執行（要能隱藏輸入）'))
    process.stderr.write(prompt)
    let buf = ''
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === '\r' || c === '\n' || c === '\u0004') {
          stdin.setRawMode(false)
          stdin.pause()
          stdin.off('data', onData)
          process.stderr.write('\n')
          return resolve(buf)
        }
        if (c === '\u0003') {
          stdin.setRawMode(false)
          process.stderr.write('\n')
          return process.exit(130)
        }
        if (c === '\u007f' || c === '\b') buf = buf.slice(0, -1)
        else buf += c
      }
    }
    stdin.on('data', onData)
  })
}

async function main() {
  const pw = await readHidden('密碼：')
  if (!pw) throw new Error('密碼不能是空的')
  const again = await readHidden('再輸入一次：')
  if (pw !== again) throw new Error('兩次不一樣')
  process.stdout.write((await hashPassword(pw)) + '\n')
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
