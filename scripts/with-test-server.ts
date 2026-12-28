// 開一個只接測試資料庫的 dev server，跑完後面的指令就關掉自己開的那一個：
//   tsx scripts/with-test-server.ts tsx scripts/screenshots.ts /hunt
// npm run shots 和 npm run e2e:passkey 都走這裡，所以不用自己開 server、挑 port，
// 也不用（也不要）用 pkill 之類照名字砍 process：同一台機器上還有別人的 server。
// 已經設了 SHOTS_BASE_URL 就當作你自己有 server，這裡只跑指令。
import { spawn, type ChildProcess } from 'node:child_process'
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
  const cmd = process.argv.slice(2)
  if (!cmd.length) throw new Error('用法：tsx scripts/with-test-server.ts <指令…>')
  if (existsSync(ENV_LOCAL)) process.loadEnvFile(ENV_LOCAL)
  if (process.env.SHOTS_BASE_URL) return run(cmd, process.env)

  const testUrl = assertTestDatabaseUrl(process.env.DATABASE_URL_TEST, process.env.DATABASE_URL)
  const port = await freePort()
  const base = `http://localhost:${port}`
  // detached：server 自成一個 process group，結束時只收這一組
  const server = spawn('npx', ['next', 'dev', '-p', String(port)], {
    cwd: ROOT,
    detached: true,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, DATABASE_URL: testUrl, DATABASE_URL_UNPOOLED: testUrl },
  })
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
    console.log(`測試用 dev server：${base}（測試資料庫）`)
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
