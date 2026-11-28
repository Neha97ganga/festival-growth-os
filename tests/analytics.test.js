import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import crypto from 'node:crypto'

import { loadDataset } from '../server/app.js'
import {
  prepare, snapshot, campaignTable, targetProgress, targetsAsOf, diagnose, trends, simulateReallocation, dataQuality
} from '../server/analytics/engine.js'
import { computePlan, DEFAULT_PLAN, minimumDetectableEffect } from '../server/strategy/model.js'
import { importWorkbook } from '../scripts/import-data.mjs'

const ds = loadDataset()
const raw = JSON.parse(fs.readFileSync(new URL('../src/data/historicalData.json', import.meta.url)))

// These benchmarks live only in tests; the application computes them.
test('final snapshot reproduces the audited benchmarks', () => {
  const { metrics, rates } = snapshot(ds)
  assert.equal(metrics.identifiedPeople, 3625)
  assert.equal(metrics.registeredPeople, 2800)
  assert.equal(metrics.verifiedAttendees, 2050)
  assert.equal(metrics.registeredAttendees, 1925)
  assert.equal(metrics.walkIns, 125)
  assert.equal(rates.showRate, 68.75)
  assert.equal(metrics.spend, 274000)
  const progress = targetProgress(ds, snapshot(ds))
  assert.equal(progress.target.marketing_budget_inr, 300000)
  assert.equal(progress.target.unique_external_visitors_goal, 2200)
  assert.equal(progress.target.registration_goal, 3200)
  assert.equal(progress.items.find((i) => i.key === 'attendance').gap, 150)
})

test('campaign benchmarks and totals reconcile', () => {
  const rows = campaignTable(ds)
  const expected = {
    'Campus Ambassadors': [520, 390, 42000], 'Paid Social': [680, 340, 93000], 'Creator Partners': [350, 175, 59000],
    'College Partnerships': [450, 385, 31000], 'Student Referrals': [350, 275, 19000], 'Organic Search': [250, 195, 14000],
    'Community Groups': [200, 165, 16000]
  }
  for (const r of rows) assert.deepEqual([r.registeredPeople, r.registeredAttendees, r.spend], expected[r.name], r.name)
  assert.equal(rows.reduce((s, r) => s + r.spend, 0), 274000)
  assert.equal(rows.reduce((s, r) => s + r.registeredAttendees, 0) + snapshot(ds).metrics.walkIns, 2050)
})

test('duplicate source IDs are removed and do not change results', () => {
  assert.deepEqual(dataQuality(ds).duplicateRowsRemoved, {
    'Daily Marketing': 2, 'Registration History': 4, 'Check-ins': 20, People: 0, Registrations: 0, 'Interest and Engagement': 0
  })
  const doubled = Object.fromEntries(Object.entries(raw).map(([k, v]) =>
    [k, ['Daily Marketing', 'People', 'Registrations', 'Registration History', 'Check-ins'].includes(k) ? [...v, ...v] : v]))
  assert.deepEqual(snapshot(prepare(doubled)).metrics, snapshot(ds).metrics)
})

test('internal, staff and test identities never count as external', () => {
  assert.deepEqual(dataQuality(ds).excludedIdentities, { internal: 40, staff: 10, test: 10 })
  const nonExternalAdmits = ds.checkins.filter((c) => !ds.external.has(c.person_id) && c.result === 'admitted' && c.verification === 'verified')
  assert.ok(nonExternalAdmits.length > 0)
  const ids = new Set(ds.checkins.filter((c) => ds.external.has(c.person_id) && c.result === 'admitted' && c.verification === 'verified').map((c) => c.person_id))
  assert.equal(snapshot(ds).metrics.verifiedAttendees, ids.size)
})

test('unverified or denied admission attempts are not attendance', () => {
  assert.equal(snapshot(ds).metrics.unverifiedOnly, 60)
})

test('snapshots do not leak future information', () => {
  // Truncating every later record must give the same snapshot.
  for (const date of ['2025-02-15', '2025-03-14', '2025-03-15', '2025-04-12']) {
    const cut = `${date}T23:59:59+05:30`
    const column = { People: 'first_seen_at', Registrations: 'registered_at', 'Registration History': 'effective_at', 'Check-ins': 'occurred_at', 'Interest and Engagement': 'occurred_at', Targets: 'effective_at' }
    const truncated = { ...raw }
    for (const [sheet, key] of Object.entries(column)) truncated[sheet] = raw[sheet].filter((r) => r[key] <= cut)
    truncated['Daily Marketing'] = raw['Daily Marketing'].filter((r) => r.activity_date <= date)
    assert.deepEqual(snapshot(prepare(truncated), { asOf: date }).metrics, snapshot(ds, { asOf: date }).metrics, date)
  }
})

test('end of day in Asia/Kolkata and latest status version are used', () => {
  assert.equal(targetsAsOf(ds, '2025-03-14').unique_external_visitors_goal, 1800)
  assert.equal(targetsAsOf(ds, '2025-03-15').unique_external_visitors_goal, 2200)
  assert.equal(targetsAsOf(ds, '2025-01-14'), null)
  const early = snapshot(ds, { asOf: '2025-02-15' }).metrics
  assert.deepEqual([early.registeredPeople, early.confirmed, early.cancelled], [587, 426, 30])
  const eventDay = snapshot(ds, { asOf: '2025-04-12' }).metrics
  assert.equal(eventDay.verifiedAttendees, 1430)
  // Vendor credits posted after the event change spend only from that date.
  assert.equal(eventDay.spend, 276500)
})

test('show-up is unknown, not zero, before the event', () => {
  assert.equal(snapshot(ds, { asOf: '2025-03-31' }).rates.showRate, null)
  assert.equal(diagnose(ds, { asOf: '2025-03-31' }).attendanceKnown, false)
})

test('campaign and date filters', () => {
  const paid = snapshot(ds, { campaignIds: ['C02'] })
  assert.deepEqual([paid.metrics.registeredPeople, paid.metrics.verifiedAttendees, paid.metrics.walkIns], [680, 340, 0])
  assert.equal(targetProgress(ds, paid).comparable, false)
  const first = snapshot(ds, { asOf: '2025-02-28' }).metrics
  const second = snapshot(ds, { from: '2025-03-01' }).metrics
  assert.equal(first.registeredPeople + second.registeredPeople, 2800)
  assert.equal(first.spend + second.spend, 274000)
  assert.throws(() => snapshot(ds, { asOf: '2025-02-30' }), RangeError)
  assert.throws(() => snapshot(ds, { from: '2025-04-10', asOf: '2025-04-01' }), RangeError)
  assert.throws(() => snapshot(ds, { campaignIds: ['C99'] }), RangeError)
})

test('trend series ends at the snapshot totals', () => {
  const last = trends(ds).at(-1)
  assert.deepEqual([last.identified, last.registrations, last.attendees, last.spend], [3625, 2800, 2050, 274000])
})

test('diagnosis flags the expensive campaigns', () => {
  const d = diagnose(ds)
  assert.equal(d.worst.name, 'Creator Partners')
  assert.equal(d.best.name, 'Student Referrals')
  assert.equal(d.campaigns.find((c) => c.name === 'Paid Social').verdict, 'reduce and fix')
})

test('reallocation validates input and orders scenarios', () => {
  const sim = simulateReallocation(ds, { fromId: 'C03', toId: 'C04', amount: 10000 })
  assert.ok(sim.scenarios.downside.net < sim.scenarios.base.net && sim.scenarios.base.net < sim.scenarios.upside.net)
  assert.throws(() => simulateReallocation(ds, { fromId: 'C03', toId: 'C04', amount: 999999 }), RangeError)
  assert.throws(() => simulateReallocation(ds, { fromId: 'C03', toId: 'C03', amount: 100 }), RangeError)
  assert.throws(() => simulateReallocation(ds, { fromId: 'C03', toId: 'C04', amount: -5 }), RangeError)
})

test('plan contributions reconcile to the totals and the budget', () => {
  const plan = computePlan(ds)
  for (const s of Object.values(plan.scenarios)) {
    const bridge = s.historicalAttendees - s.lostFromSpendCuts + (s.walkIns - s.walkInsHistorical) + s.betAttendees
    assert.ok(Math.abs(bridge - s.attendees) <= 1, `${s.label} bridge ${bridge} vs ${s.attendees}`)
    assert.equal(s.budgetUsed, 300000)
    assert.ok(s.peakDayVisitors <= DEFAULT_PLAN.dailyCapacity)
  }
    // Modelled outcomes with the no-show holdout applied.
  assert.deepEqual(Object.values(plan.scenarios).map((s) => s.attendees), [1994, 2341, 2601])
  assert.equal(plan.scenarios.base.bets.find((b) => b.id === 'B4').netAttendees, 55)
  assert.match(plan.warnings.join(' '), /short of the 2400 target by 59/)
  assert.match(plan.warnings.join(' '), /99 short of the 2700 stretch target/)
  assert.equal(plan.prioritization.length, 5)
  assert.ok(minimumDetectableEffect(0.77, 2000, 500) > 5)
})

test('holdouts and pilots reduce bet impact against full rollout', () => {
  const bets = Object.fromEntries(computePlan(ds).scenarios.base.bets.map((b) => [b.id, b]))
  assert.deepEqual([bets.B2.netAttendees, bets.B2.fullRolloutNet, bets.B3.netAttendees, bets.B3.fullRolloutNet], [118, 152, 52, 67])
  assert.deepEqual([bets.B4.netAttendees, bets.B5.netAttendees], [55, 47])
  assert.equal(bets.B5.reached, 1120) // 2000 x 80% not held out x 70% reach
  assert.equal(bets.B2.exposure, 0.778)
  assert.equal(bets.B1.exposure, 1)
})

test('plan responds to changed budget, capacity and spend', () => {
  const tight = structuredClone(DEFAULT_PLAN)
  tight.budget = 250000
  tight.dailyCapacity = 1500
  const warnings = computePlan(ds, tight).warnings.join(' ')
  assert.match(warnings, /over the INR 250000 budget/)
  assert.match(warnings, /exceeds daily capacity/)
  const cut = structuredClone(DEFAULT_PLAN)
  cut.coreSpend.CORE_PAID = 0
  assert.ok(computePlan(ds, cut).scenarios.base.attendees < computePlan(ds).scenarios.base.attendees)
})

test('importer is timezone-independent, matches the committed JSON and never writes the workbook', () => {
  const workbook = new URL('../Attendee Dataset.xlsx', import.meta.url)
  const hash = () => crypto.createHash('sha256').update(fs.readFileSync(workbook)).digest('hex')
  const before = hash()
  const imported = importWorkbook()
  assert.equal(hash(), before)
  assert.equal(imported._meta.sourceSha256, raw._meta.sourceSha256)
  assert.deepEqual(imported['Daily Marketing'], raw['Daily Marketing'])
  assert.equal(imported['Daily Marketing'][0].activity_date, '2025-01-20')
  assert.equal(imported['Targets'][0].effective_at, '2025-01-15T09:00:00+05:30')
})

test('README quotes the current model numbers', () => {
  const plan = computePlan(ds)
  const fmt = (v) => v.toLocaleString('en-IN')
  for (const file of ['../README.md']) {
    const text = fs.readFileSync(new URL(file, import.meta.url), 'utf-8')
    for (const s of Object.values(plan.scenarios)) assert.ok(text.includes(fmt(s.attendees)), `${file} missing ${s.label} ${s.attendees}`)
    for (const stale of ['2,416', '2,706', '2,031', '2,402', '2,686', '2,024']) assert.ok(!text.includes(stale), `${file} still quotes ${stale}`)
  }
})

test('STRATEGY.md matches the current model', async () => {
  const { buildReport } = await import('../scripts/strategy-report.mjs')
  const written = fs.readFileSync(new URL('../STRATEGY.md', import.meta.url), 'utf-8')
  assert.equal(written.replace(/\r\n/g, '\n'), buildReport(ds))
})
