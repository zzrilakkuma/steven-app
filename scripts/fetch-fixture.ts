import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function main() {
  const [url, name] = process.argv.slice(2);
  if (!url || !name) {
    console.error("usage: tsx scripts/fetch-fixture.ts <url> <name>");
    process.exit(1);
  }
  const res = await fetch(url, {
    headers: { "User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9" },
  });
  const html = await res.text();
  const out = join("tests/fixtures/591", `${name}.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`${res.status} ${html.length} chars -> ${out} nuxt=${html.includes("__NUXT__")}`);
}

main();
