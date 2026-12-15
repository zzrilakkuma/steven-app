// Cloudflare Worker：每小時請 GitHub 跑一次 crawl.yml。
// GitHub 自己的 schedule 會丟掉大部分觸發（4 天只跑了 5 次），所以改由這裡準時叫它。
// 設定步驟見同資料夾的 wrangler.toml。

export async function dispatchCrawl(env, fetchImpl = fetch) {
  if (!env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN is not set')
  const res = await fetchImpl(`https://api.github.com/repos/${env.GITHUB_REPO}/actions/workflows/crawl.yml/dispatches`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'crawl-trigger',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ref: 'main' }),
  })
  if (res.status !== 204) throw new Error(`GitHub dispatch failed: ${res.status} ${(await res.text()).slice(0, 200)}`)
}

const worker = {
  async scheduled(_controller, env) {
    await dispatchCrawl(env)
  },
}

export default worker
