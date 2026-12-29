// 開一個只接測試資料庫的 dev server，跑完後面的指令就關掉自己開的那一個：
//   tsx scripts/with-test-server.ts tsx scripts/screenshots.ts /hunt
// npm run shots 和 npm run e2e:passkey 都走這裡，所以不用自己開 server、挑 port，
// 也不用（也不要）用 pkill 之類照名字砍 process：同一台機器上還有別人的 server。
// 第一個參數是 --build 時先 next build 再 next start：跑的是會上線的那一份，沒有開發模式的重新編譯和整頁重載
// （npm run check:webkit 用這個）。build 寫在 .next，同一個資料夾有開著的 next dev 要先關。
// 已經設了 SHOTS_BASE_URL 就當作你自己有 server，這裡只跑指令。
// 沒有 SESSION_SECRET（CI）就當場產生一把，server 和後面的指令用同一把。
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import path from 'node:path'
import { assertTestDatabaseUrl } from '../tests/db/setup'

const ROOT = path.resolve(__dirname, '..')
const ENV_LOCAL = path.join(ROOT, '.env.local')
const READY_TIMEOUT_MS = 90_000

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.once('error', reject)
    s.listen(0, () => {
      const { port } = s.address() as { port: number }
      s.close(() => resolve(port))
    })
  })
}

async function waitUntilUp(base: string, server: ChildProcess): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`dev server 自己結束了（exit ${server.exitCode}）`)
    try {
      await fetch(`${base}/login`, { redirect: 'manual' })
      return
    } catch {
      await new Promise((r) => setTimeout(r, 300))
    }
  }
  throw new Error(`dev server 等了 ${READY_TIMEOUT_MS / 1000} 秒還沒起來`)
}

function run(cmd: string[], env: NodeJS.ProcessEnv): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd[0], cmd.slice(1), { cwd: ROOT, stdio: 'inherit', env })
    child.once('error', reject)
    child.once('exit', (code, signal) => resolve(code ?? (signal ? 1 : 0)))
  })
}

async function main(): Promise<number> {
  const built = process.argv[2] === '--build'
  const cmd = process.argv.slice(built ? 3 : 2)
  if (!cmd.length) throw new Error('用法：tsx scripts/with-test-server.ts [--build] <指令…>')
  if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)
  if (process.env.SHOTS_BASE_URL) return run(cmd, process.env)

  process.env.SESSION_SECRET ??= randomBytes(32).toString('hex')
  const testUrl = assertTestDatabaseUrl(process.env.DATABASE_URL_TEST, process.env.DATABASE_URL)
  const port = await freePort()
  const base = `http://localhost:${port}`
  const env = { ...process.env, DATABASE_URL: testUrl, DATABASE_URL_UNPOOLED: testUrl }
  if (built && (await run(['npx', 'next', 'build'], env)) !== 0) throw new Error('next build 沒過')
  // detached：server 自成一個 process group，結束時只收這一組
  const server = spawn('npx', ['next', built ? 'start' : 'dev', '-p', String(port)], { cwd: ROOT, detached: true, stdio: ['ignore', 'ignore', 'inherit'], env })
  const stop = () => {
    if (server.pid && server.exitCode === null) {
      try {
        process.kill(-server.pid, 'SIGTERM')
      } catch {
        // 已經不在了
      }
    }
  }
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.once(sig, () => {
      stop()
      process.exit(1)
    })
  }
  try {
    await waitUntilUp(base, server)
    console.log(`測試用 ${built ? '正式 build 的' : 'dev'} server：${base}（測試資料庫）`)
    return await run(cmd, { ...process.env, SHOTS_BASE_URL: base })
  } finally {
    stop()
  }
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  },
)
