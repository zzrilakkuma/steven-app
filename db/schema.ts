import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

const ts = (name: string) => timestamp(name, { withTimezone: true })

export const places = pgTable('places', {
  id: serial('id').primaryKey(),
  fingerprint: text('fingerprint'),
  lat: doublePrecision('lat'),
  lng: doublePrecision('lng'),
  createdAt: ts('created_at').notNull().defaultNow(),
})

export const listings = pgTable(
  'listings',
  {
    id: serial('id').primaryKey(),
    sourceId: text('source_id').notNull().unique(),
    placeId: integer('place_id').references(() => places.id),
    title: text('title'),
    url: text('url'),
    price: integer('price'),
    priceText: text('price_text'),
    extraFee: integer('extra_fee'),
    extraFeeText: text('extra_fee_text'),
    priceContainText: text('price_contain_text'),
    floorText: text('floor_text'),
    areaPing: numeric('area_ping'),
    layoutText: text('layout_text'),
    address: text('address'),
    regionId: integer('region_id'),
    sectionId: integer('section_id'),
    posterRole: text('poster_role'),
    posterText: text('poster_text'),
    tags: text('tags').array(),
    kind: text('kind').notNull().default('whole'),
    outsideWindow: text('outside_window'), // stated | none | unknown；null = 還沒看過詳細頁
    photoUrls: text('photo_urls').array(),
    metroName: text('metro_name'),
    metroMeters: integer('metro_meters'),
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),
    elevator: boolean('elevator'),
    genderRestriction: text('gender_restriction'),
    matched: boolean('matched').notNull().default(false),
    rejectReason: text('reject_reason'),
    detailFailCount: integer('detail_fail_count').notNull().default(0),
    goneStrikes: integer('gone_strikes').notNull().default(0),
    outOfCriteria: boolean('out_of_criteria').notNull().default(false),
    isRepost: boolean('is_repost').notNull().default(false),
    firstSeenAt: ts('first_seen_at').notNull().defaultNow(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    matchedAt: ts('matched_at'),
    notifiedAt: ts('notified_at'),
    rematchNotifiedAt: ts('rematch_notified_at'),
    delistedAt: ts('delisted_at'),
    delistedNotifiedAt: ts('delisted_notified_at'),
  },
  (t) => [
    index('listings_place_id_idx').on(t.placeId),
    index('listings_matched_notified_idx').on(t.matched, t.notifiedAt),
  ],
)

export const priceHistory = pgTable(
  'price_history',
  {
    id: serial('id').primaryKey(),
    listingId: integer('listing_id')
      .notNull()
      .references(() => listings.id),
    price: integer('price'),
    observedAt: ts('observed_at').notNull().defaultNow(),
  },
  (t) => [index('price_history_listing_id_idx').on(t.listingId)],
)

export const listingMarks = pgTable(
  'listing_marks',
  {
    placeId: integer('place_id')
      .primaryKey()
      .references(() => places.id),
    status: text('status').notNull().default('none'),
    stars: integer('stars'),
    note: text('note'),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('listing_marks_status_check', sql`${t.status} in ('none','favorite','dismissed')`),
    check('listing_marks_stars_check', sql`${t.stars} is null or ${t.stars} between 1 and 5`),
  ],
)

/** 在任一台裝置上看過的 place。另開一張表：頁面查詢會選 listing_marks 的全部欄位，加欄位會讓部署到跑 migration 之間壞掉。 */
export const seenPlaces = pgTable('seen_places', {
  placeId: integer('place_id')
    .primaryKey()
    .references(() => places.id),
  seenAt: ts('seen_at').notNull(),
})

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: serial('id').primaryKey(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  deviceName: text('device_name'),
  createdAt: ts('created_at').notNull().defaultNow(),
  lastSuccessAt: ts('last_success_at'),
  failedCount: integer('failed_count').notNull().default(0),
})

export const passkeys = pgTable('passkeys', {
  id: serial('id').primaryKey(),
  credentialId: text('credential_id').notNull().unique(),
  publicKey: text('public_key').notNull(),
  counter: integer('counter').notNull().default(0),
  transports: text('transports').array(),
  rpId: text('rp_id').notNull(),
  deviceName: text('device_name'),
  createdAt: ts('created_at').notNull().defaultNow(),
  lastUsedAt: ts('last_used_at'),
})

export const crawlRuns = pgTable(
  'crawl_runs',
  {
    id: serial('id').primaryKey(),
    startedAt: ts('started_at').notNull().defaultNow(),
    finishedAt: ts('finished_at'),
    status: text('status').notNull(),
    seen: integer('seen').notNull().default(0),
    newCount: integer('new_count').notNull().default(0),
    matchedCount: integer('matched_count').notNull().default(0),
    pushedCount: integer('pushed_count').notNull().default(0),
    error: text('error'),
  },
  (t) => [check('crawl_runs_status_check', sql`${t.status} in ('ok','blocked','error','paused')`)],
)

export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey(),
    searchPaused: boolean('search_paused').notNull().default(false),
    quietStart: integer('quiet_start').notNull().default(23),
    quietEnd: integer('quiet_end').notNull().default(8),
  },
  (t) => [check('settings_singleton_check', sql`${t.id} = 1`)],
)

export const ledgerAccounts = pgTable(
  'ledger_accounts',
  {
    id: serial('id').primaryKey(),
    side: text('side', { enum: ['asset', 'liability'] }).notNull(),
    category: text('category').notNull(),
    name: text('name').notNull(),
    note: text('note'),
    /** Where Steven looks up this account's balance (a loan's bank page). */
    lookupUrl: text('lookup_url'),
    /** What a loan started at (原貸). */
    originalAmount: integer('original_amount'),
    /** How many monthly installments a loan has in total (期數). */
    termMonths: integer('term_months'),
    /** The month of a loan's first installment, 'YYYY-MM-01'. */
    firstPaymentMonth: date('first_payment_month'),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: ts('archived_at'),
    createdAt: ts('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('ledger_accounts_side_name_key').on(t.side, t.name),
    check('ledger_accounts_side_check', sql`${t.side} in ('asset','liability')`),
    check('ledger_accounts_term_months_check', sql`${t.termMonths} between 1 and 600`),
    check('ledger_accounts_first_payment_month_check', sql`extract(day from ${t.firstPaymentMonth}) = 1`),
  ],
)

export const ledgerSnapshots = pgTable('ledger_snapshots', {
  id: serial('id').primaryKey(),
  month: date('month').notNull().unique(),
  note: text('note'),
  closedAt: ts('closed_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
})

/** Days a month-close reminder went out (Taipei calendar day). The key is what stops a second one the same day. */
export const ledgerReminders = pgTable('ledger_reminders', {
  day: date('day').primaryKey(),
  sentAt: ts('sent_at').notNull(),
})

export const ledgerBalances = pgTable(
  'ledger_balances',
  {
    snapshotId: integer('snapshot_id')
      .notNull()
      .references(() => ledgerSnapshots.id),
    accountId: integer('account_id')
      .notNull()
      .references(() => ledgerAccounts.id),
    amount: integer('amount').notNull(),
    note: text('note'),
    confirmedAt: ts('confirmed_at'),
  },
  (t) => [
    primaryKey({ columns: [t.snapshotId, t.accountId] }),
    check('ledger_balances_amount_check', sql`${t.amount} >= 0`),
  ],
)

export const ledgerRecurring = pgTable(
  'ledger_recurring',
  {
    id: serial('id').primaryKey(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    amount: integer('amount').notNull(),
    payFrom: text('pay_from'),
    accountId: integer('account_id').references(() => ledgerAccounts.id),
    startMonth: date('start_month').notNull(),
    endMonth: date('end_month'),
    note: text('note'),
  },
  (t) => [
    check('ledger_recurring_amount_check', sql`${t.amount} >= 0`),
    unique('ledger_recurring_name_start_key').on(t.name, t.startMonth),
  ],
)
