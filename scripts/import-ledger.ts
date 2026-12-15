import { existsSync, readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { createDb } from '@/db/client'
import { parseRecords } from '@/lib/ledger/csv'
import {
  buildImportPlan,
  formatReport,
  verifyTotals,
  type AssetCsvRow,
  type LiabilityCsvRow,
} from '@/lib/ledger/import'
import { writePlan } from '@/lib/ledger/write'

const USAGE = 'usage: import-ledger --assets <資產.csv> --liabilities <負債.csv> [--dry-run]'

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      assets: { type: 'string' },
      liabilities: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
  })
  if (!values.assets || !values.liabilities) {
    console.error(USAGE)
    return 2
  }
  const assetRows = parseRecords(readFileSync(values.assets, 'utf8')) as AssetCsvRow[]
  const liabilityRows = parseRecords(readFileSync(values.liabilities, 'utf8')) as LiabilityCsvRow[]
  const plan = buildImportPlan(assetRows, liabilityRows)
  const mismatches = verifyTotals(plan, assetRows, liabilityRows)
  console.log(formatReport(plan, mismatches))
  if (mismatches.length > 0) {
    console.error(`\n${mismatches.length} total(s) do not match the CSV. Nothing was written.`)
    return 1
  }
  if (values['dry-run']) {
    console.log('\ndry run: nothing was written')
    return 0
  }

  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const target = new URL(url)
  console.log(`\nwriting to ${target.host}${target.pathname}`)
  const db = createDb(url)
  try {
    await writePlan(db, plan)
  } finally {
    await db.$client.end()
  }
  const c = plan.report.counts
  console.log(`wrote ${c.accounts} accounts, ${c.snapshots} months, ${c.balances} balances, ${c.recurring} recurring rows`)
  return 0
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(e instanceof Error ? `${e.name}: ${e.message}` : 'unknown error')
    process.exit(1)
  },
)
