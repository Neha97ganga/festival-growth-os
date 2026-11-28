// Deterministic analytics over the historical dataset. Pure functions only: no I/O,
// no clock, no randomness. Every number shown in the UI or quoted by the AI analyst
// comes from here (or from planning.js / strategy/model.js).

const OFFSET = '+05:30'
const endOfDay = (date) => `${date}T23:59:59${OFFSET}`
const startOfDay = (date) => `${date}T00:00:00${OFFSET}`

export const round = (value, places = 2) =>
  value === null || value === undefined || !Number.isFinite(value) ? null : Number(value.toFixed(places))
export const pct = (num, den) => (den ? round((num / den) * 100) : null)
export const ratio = (num, den) => (den ? round(num / den) : null)

export function dedupeById(rows, key) {
  const seen = new Map()
  for (const row of rows) {
    if (row[key] !== null && row[key] !== undefined && !seen.has(row[key])) seen.set(row[key], row)
  }
  return [...seen.values()]
}

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

/** Deduplicate stable source IDs once and build indexes. */
export function prepare(raw) {
  const people = dedupeById(raw['People'], 'person_id')
  const registrations = dedupeById(raw['Registrations'], 'registration_id')
  const history = dedupeById(raw['Registration History'], 'history_id').sort(
    (a, b) => a.effective_at.localeCompare(b.effective_at) || a.history_id.localeCompare(b.history_id)
  )
  const checkins = dedupeById(raw['Check-ins'], 'event_id')
  const marketing = dedupeById(raw['Daily Marketing'], 'activity_id')
  const interactions = dedupeById(raw['Interest and Engagement'], 'interaction_id')
  const campaigns = dedupeById(raw['Campaigns'], 'campaign_id')
  const targets = [...raw['Targets']].sort((a, b) => a.effective_at.localeCompare(b.effective_at))
  const event = raw['Event'][0]

  const external = new Set(people.filter((p) => p.person_type === 'external').map((p) => p.person_id))
  const duplicates = {
    'Daily Marketing': raw['Daily Marketing'].length - marketing.length,
    'Registration History': raw['Registration History'].length - history.length,
    'Check-ins': raw['Check-ins'].length - checkins.length,
    People: raw['People'].length - people.length,
    Registrations: raw['Registrations'].length - registrations.length,
    'Interest and Engagement': raw['Interest and Engagement'].length - interactions.length
  }
  const excludedIdentities = {}
  for (const p of people) {
    if (p.person_type !== 'external') excludedIdentities[p.person_type] = (excludedIdentities[p.person_type] || 0) + 1
  }

  return {
    people, registrations, history, checkins, marketing, interactions, campaigns, targets, event,
    external, duplicates, excludedIdentities, meta: raw._meta || {}
  }
}

export function targetsAsOf(ds, asOf) {
  const cut = endOfDay(asOf)
  const eligible = ds.targets.filter((t) => t.effective_at <= cut)
  return eligible.length ? eligible[eligible.length - 1] : null
}

export function resolveFilters(ds, filters = {}) {
  const asOf = filters.asOf || ds.event.history_end
  const from = filters.from || null
  const campaignIds = filters.campaignIds?.length ? filters.campaignIds : null
  if (!isValidDate(asOf)) throw new RangeError('asOf must be a valid YYYY-MM-DD date')
  if (from && !isValidDate(from)) throw new RangeError('from must be a valid YYYY-MM-DD date')
  if (from && from > asOf) throw new RangeError('from must be on or before asOf')
  if (campaignIds) {
    const known = new Set(ds.campaigns.map((c) => c.campaign_id))
    const unknown = campaignIds.filter((id) => !known.has(id))
    if (unknown.length) throw new RangeError(`Unknown campaign id: ${unknown.join(', ')}`)
  }
  return { asOf, from, campaignIds }
}

/** Latest eligible full-state version per registration. history is sorted ascending. */
function statusAsOf(ds, cut) {
  const latest = new Map()
  for (const h of ds.history) {
    if (h.effective_at > cut) break
    latest.set(h.registration_id, h.status)
  }
  return latest
}

const isVerifiedAdmission = (c) => c.result === 'admitted' && c.verification === 'verified'

/** Core snapshot. All sets are built from records at or before the end of `asOf`. */
export function snapshot(ds, filters = {}) {
  const { asOf, from, campaignIds } = resolveFilters(ds, filters)
  const cut = endOfDay(asOf)
  const lower = from ? startOfDay(from) : ''
  const inCampaign = (id) => !campaignIds || campaignIds.includes(id)

  // Registrations existing by the snapshot (external only)
  const regsToDate = ds.registrations.filter((r) => r.registered_at <= cut && ds.external.has(r.person_id))
  const campaignOfPerson = new Map()
  for (const r of regsToDate) campaignOfPerson.set(r.person_id, r.campaign_id)

  const cohort = regsToDate.filter((r) => r.registered_at >= lower && inCampaign(r.campaign_id))
  const registeredPeople = new Set(cohort.map((r) => r.person_id))

  const status = statusAsOf(ds, cut)
  const statusCounts = { confirmed: 0, cancelled: 0, waitlisted: 0, interested: 0, unknown: 0 }
  for (const r of cohort) statusCounts[status.get(r.registration_id) ?? 'unknown'] += 1

  const identified = ds.people.filter(
    (p) => ds.external.has(p.person_id) && p.first_seen_at <= cut && p.first_seen_at >= lower &&
      inCampaign(p.first_campaign_id)
  )

  const attendedToDate = new Set()
  const attendedInWindow = new Set()
  const attempted = new Set()
  const byDay = new Map()
  for (const c of ds.checkins) {
    if (c.occurred_at > cut || !ds.external.has(c.person_id)) continue
    if (c.occurred_at >= lower) attempted.add(c.person_id)
    if (!isVerifiedAdmission(c)) continue
    attendedToDate.add(c.person_id)
    if (c.occurred_at >= lower) {
      attendedInWindow.add(c.person_id)
      const day = c.occurred_at.slice(0, 10)
      if (!byDay.has(day)) byDay.set(day, new Set())
      byDay.get(day).add(c.person_id)
    }
  }
  // Attendee attribution follows the registration; people without one are unattributed.
  const attributed = (id) => !campaignIds || campaignIds.includes(campaignOfPerson.get(id))
  const attendees = [...attendedInWindow].filter(attributed)
  const walkIns = attendees.filter((id) => !campaignOfPerson.has(id)).length
  const registeredAttendees = [...registeredPeople].filter((id) => attendedToDate.has(id)).length
  const unverifiedOnly = [...attempted].filter((id) => !attendedToDate.has(id) && attributed(id)).length

  const media = ds.marketing.filter(
    (m) => m.activity_date <= asOf && (!from || m.activity_date >= from) && inCampaign(m.campaign_id)
  )
  const sum = (key) => media.reduce((total, m) => total + (Number(m[key]) || 0), 0)

  const identifiedStarts = new Set(
    ds.interactions
      .filter((i) => i.event_type === 'registration_start' && i.occurred_at <= cut && i.occurred_at >= lower &&
        ds.external.has(i.person_id) && inCampaign(i.campaign_id))
      .map((i) => i.person_id)
  ).size

  const metrics = {
    identifiedPeople: identified.length,
    registrationRecords: cohort.length,
    registeredPeople: registeredPeople.size,
    confirmed: statusCounts.confirmed,
    cancelled: statusCounts.cancelled,
    waitlisted: statusCounts.waitlisted,
    interested: statusCounts.interested,
    verifiedAttendees: attendees.length,
    registeredAttendees,
    walkIns,
    unverifiedOnly,
    spend: sum('marketing_spend_inr'),
    reachDays: sum('reported_reach'),
    impressions: sum('impressions'),
    clicks: sum('clicks'),
    sessions: sum('landing_page_sessions'),
    registrationStarts: sum('registration_starts'),
    identifiedStarts
  }

  const rates = {
    ctr: pct(metrics.clicks, metrics.impressions),
    sessionRate: pct(metrics.sessions, metrics.clicks),
    startRate: pct(metrics.registrationStarts, metrics.sessions),
    completionRate: pct(metrics.registeredPeople, metrics.registrationStarts),
    confirmationRate: pct(metrics.confirmed, metrics.registrationRecords),
    showRate: null,
    confirmedShowRate: null,
    costPerRegistration: ratio(metrics.spend, metrics.registeredPeople),
    costPerAttendee: ratio(metrics.spend, metrics.verifiedAttendees)
  }
  const confirmedPeople = cohort.filter((r) => status.get(r.registration_id) === 'confirmed')
  // Before the doors open, show-up is unknown rather than zero.
  const eventOccurred = cut >= ds.event.event_starts_at
  if (eventOccurred) {
    rates.showRate = pct(metrics.registeredAttendees, metrics.registeredPeople)
    rates.confirmedShowRate = pct(
      confirmedPeople.filter((r) => attendedToDate.has(r.person_id)).length, confirmedPeople.length
    )
  }

  const dailyAttendance = [...byDay.entries()].sort().map(([date, set]) => ({
    date, uniqueVisitors: [...set].filter(attributed).length
  }))

  return { filters: { asOf, from, campaignIds }, metrics, rates, dailyAttendance, eventOccurred }
}

/**
 * Targets versus actuals. Targets are event-wide and cumulative, so progress is
 * only comparable when no campaign or start-date filter is applied.
 */
export function targetProgress(ds, snap) {
  const target = targetsAsOf(ds, snap.filters.asOf)
  const comparable = !snap.filters.from && !snap.filters.campaignIds
  if (!target) return { target: null, comparable, items: [], budget: null, revisions: [] }
  const item = (key, label, actual, goal) => ({
    key, label, actual, target: goal,
    progress: pct(actual, goal),
    gap: Math.max(0, goal - actual),
    met: actual >= goal
  })
  const items = comparable
    ? [
        item('identified', 'Identified external people', snap.metrics.identifiedPeople, target.identified_external_people_goal),
        item('registrations', 'Registered external people', snap.metrics.registeredPeople, target.registration_goal),
        item('attendance', 'Verified external attendees', snap.metrics.verifiedAttendees, target.unique_external_visitors_goal)
      ]
    : []
  const budget = comparable
    ? {
        budget: target.marketing_budget_inr,
        spend: snap.metrics.spend,
        remaining: target.marketing_budget_inr - snap.metrics.spend,
        utilization: pct(snap.metrics.spend, target.marketing_budget_inr),
        overBudget: snap.metrics.spend > target.marketing_budget_inr
      }
    : null
  const cut = endOfDay(snap.filters.asOf)
  return {
    target,
    comparable,
    items,
    budget,
    revisions: ds.targets.filter((t) => t.effective_at <= cut)
  }
}

export function campaignTable(ds, filters = {}) {
  const { asOf, from, campaignIds } = resolveFilters(ds, filters)
  return ds.campaigns
    .filter((c) => !campaignIds || campaignIds.includes(c.campaign_id))
    .map((c) => {
      const s = snapshot(ds, { asOf, from, campaignIds: [c.campaign_id] })
      return {
        campaignId: c.campaign_id,
        name: c.campaign_name,
        channel: c.channel,
        owner: c.owner_name,
        audience: c.target_audience,
        objective: c.objective,
        plannedStart: c.planned_start_at?.slice(0, 10),
        plannedEnd: c.planned_end_at?.slice(0, 10),
        ...s.metrics,
        ...s.rates
      }
    })
    .sort((a, b) => a.campaignId.localeCompare(b.campaignId))
}

const STAGES = [
  { key: 'ctr', label: 'Click-through (clicks / impressions)', needs: 'impressions' },
  { key: 'sessionRate', label: 'Landing (sessions / clicks)', needs: 'clicks' },
  { key: 'startRate', label: 'Form start (starts / sessions)', needs: 'sessions' },
  { key: 'completionRate', label: 'Completion (registrations / starts)', needs: 'registrationStarts' },
  { key: 'confirmationRate', label: 'Confirmation (confirmed / registrations)', needs: 'registrationRecords' },
  { key: 'showRate', label: 'Show-up (attended / registered)', needs: 'registeredPeople' }
]

/** Compare every campaign with the pooled portfolio rate at each funnel stage. */
export function diagnose(ds, filters = {}) {
  const { asOf, from } = resolveFilters(ds, filters)
  const rows = campaignTable(ds, { asOf, from })
  const total = (key) => rows.reduce((s, r) => s + (r[key] || 0), 0)
  const portfolio = {
    ctr: pct(total('clicks'), total('impressions')),
    sessionRate: pct(total('sessions'), total('clicks')),
    startRate: pct(total('registrationStarts'), total('sessions')),
    completionRate: pct(total('registeredPeople'), total('registrationStarts')),
    confirmationRate: pct(total('confirmed'), total('registrationRecords')),
    showRate: total('registeredAttendees') ? pct(total('registeredAttendees'), total('registeredPeople')) : null,
    costPerRegistration: ratio(total('spend'), total('registeredPeople')),
    costPerAttendee: ratio(total('spend'), total('registeredAttendees'))
  }
  const attendanceKnown = total('registeredAttendees') > 0

  const campaigns = rows.map((r) => {
    const stages = STAGES.filter((s) => r[s.needs] > 0 && r[s.key] !== null && portfolio[s.key])
      .filter((s) => s.key !== 'showRate' || attendanceKnown)
      .map((s) => ({
        key: s.key, label: s.label, value: r[s.key], benchmark: portfolio[s.key],
        index: round(r[s.key] / portfolio[s.key])
      }))
    const weak = stages.filter((s) => s.index < 0.9).sort((a, b) => a.index - b.index)
    const cpa = attendanceKnown ? r.costPerAttendee : r.costPerRegistration
    const benchmarkCost = attendanceKnown ? portfolio.costPerAttendee : portfolio.costPerRegistration
    const costIndex = cpa && benchmarkCost ? round(cpa / benchmarkCost) : null
    const lostAttendeesVsPortfolio = attendanceKnown
      ? Math.max(0, Math.round((r.registeredPeople * portfolio.showRate) / 100 - r.registeredAttendees))
      : null

    let verdict = 'maintain'
    if (costIndex === null) verdict = 'insufficient data'
    else if (costIndex >= 1.25) verdict = weak.length ? 'reduce and fix' : 'reduce'
    else if (weak.some((s) => s.key === 'showRate')) verdict = 'fix attendance conversion'
    else if (costIndex <= 0.8) verdict = 'scale (test)'

    return {
      campaignId: r.campaignId, name: r.name, verdict,
      costPerAttendee: r.costPerAttendee, costPerRegistration: r.costPerRegistration, costIndex,
      weakestStage: weak[0] || null, weakStages: weak, stages, lostAttendeesVsPortfolio
    }
  })

  const ranked = [...campaigns].filter((c) => c.costIndex !== null).sort((a, b) => b.costIndex - a.costIndex)
  return {
    asOf, from, attendanceKnown, portfolio, campaigns,
    worst: ranked[0] || null,
    best: ranked[ranked.length - 1] || null,
    notes: [
      attendanceKnown
        ? 'Cost verdicts use average cost per verified attendee.'
        : 'The event had not happened at this snapshot, so verdicts use cost per registration; attendance is unknown.',
      DIAGNOSIS_CAVEAT
    ]
  }
}

const DIAGNOSIS_CAVEAT =
  'Stage gaps are associations from single-source attribution. They show where a campaign differs, not why; audience mix and intent are possible confounders.'

/** Daily or weekly cumulative series as they would have appeared on each date. */
export function trends(ds, filters = {}) {
  const { asOf, from, campaignIds } = resolveFilters(ds, filters)
  const inCampaign = (id) => !campaignIds || campaignIds.includes(id)
  const step = filters.granularity === 'day' ? 1 : 7
  const start = from || ds.marketing.map((m) => m.activity_date).sort()[0]
  const dates = []
  for (let d = start; d < asOf; d = addDays(d, step)) dates.push(d)
  dates.push(asOf)

  const regs = ds.registrations.filter((r) => ds.external.has(r.person_id) && inCampaign(r.campaign_id))
  const regCampaign = new Map(
    ds.registrations.filter((r) => ds.external.has(r.person_id)).map((r) => [r.person_id, r.campaign_id])
  )
  const firstAdmit = new Map()
  for (const c of ds.checkins) {
    if (!ds.external.has(c.person_id) || !isVerifiedAdmission(c)) continue
    if (campaignIds && !campaignIds.includes(regCampaign.get(c.person_id))) continue
    const prev = firstAdmit.get(c.person_id)
    if (!prev || c.occurred_at < prev) firstAdmit.set(c.person_id, c.occurred_at)
  }
  const identified = ds.people.filter((p) => ds.external.has(p.person_id) && inCampaign(p.first_campaign_id))
  const media = ds.marketing.filter((m) => inCampaign(m.campaign_id))
  const lower = from ? startOfDay(from) : ''

  return dates.map((date) => {
    const cut = endOfDay(date)
    const within = (ts) => ts <= cut && ts >= lower
    const spend = media
      .filter((m) => m.activity_date <= date && (!from || m.activity_date >= from))
      .reduce((s, m) => s + m.marketing_spend_inr, 0)
    const target = targetsAsOf(ds, date)
    return {
      date,
      identified: identified.filter((p) => within(p.first_seen_at)).length,
      registrations: regs.filter((r) => within(r.registered_at)).length,
      attendees: [...firstAdmit.values()].filter(within).length,
      spend,
      registrationTarget: !from && !campaignIds ? target?.registration_goal ?? null : null,
      budget: !from && !campaignIds ? target?.marketing_budget_inr ?? null : null
    }
  })
}

export const REALLOCATION_ASSUMPTIONS = {
  downside: { lossElasticity: 1.0, gainElasticity: 0.5 },
  base: { lossElasticity: 0.7, gainElasticity: 0.7 },
  upside: { lossElasticity: 0.5, gainElasticity: 0.85 }
}

/**
 * What-if: move spend between two historical campaigns using a constant-elasticity
 * response curve, attendance = A * (newSpend / oldSpend) ^ elasticity.
 * The elasticities are assumptions; one campaign season cannot estimate them.
 */
export function simulateReallocation(ds, { fromId, toId, amount, asOf }) {
  const rows = campaignTable(ds, { asOf })
  const source = rows.find((r) => r.campaignId === fromId)
  const dest = rows.find((r) => r.campaignId === toId)
  if (!source || !dest) throw new RangeError('Both source and destination campaigns must exist')
  if (fromId === toId) throw new RangeError('Source and destination must differ')
  const value = Number(amount)
  if (!Number.isFinite(value) || value <= 0) throw new RangeError('amount must be a positive number of INR')
  if (value > source.spend) throw new RangeError(`amount exceeds ${source.name} recorded spend of INR ${source.spend}`)
  if (!source.registeredAttendees || !dest.registeredAttendees || dest.spend <= 0) {
    throw new RangeError('Attendance and spend are required for both campaigns at this snapshot')
  }

  const scenarios = Object.fromEntries(
    Object.entries(REALLOCATION_ASSUMPTIONS).map(([name, a]) => {
      const lost = source.registeredAttendees * (1 - ((source.spend - value) / source.spend) ** a.lossElasticity)
      const gained = dest.registeredAttendees * (((dest.spend + value) / dest.spend) ** a.gainElasticity - 1)
      return [name, { lost: Math.round(lost), gained: Math.round(gained), net: Math.round(gained - lost), ...a }]
    })
  )
  const warnings = []
  if (value > dest.spend * 0.5) {
    warnings.push(`This grows ${dest.name} spend by ${Math.round((value / dest.spend) * 100)}%, far outside the observed range. Test with a smaller tranche first.`)
  }
  warnings.push('Estimates assume the historical audience response repeats; they are not measured incremental effects.')
  return {
    from: { campaignId: source.campaignId, name: source.name, spend: source.spend, attendees: source.registeredAttendees, costPerAttendee: source.costPerAttendee },
    to: { campaignId: dest.campaignId, name: dest.name, spend: dest.spend, attendees: dest.registeredAttendees, costPerAttendee: dest.costPerAttendee },
    amount: value,
    scenarios,
    warnings
  }
}

export function dataQuality(ds) {
  const multiCampaign = new Map()
  for (const i of ds.interactions) {
    if (!i.campaign_id) continue
    if (!multiCampaign.has(i.person_id)) multiCampaign.set(i.person_id, new Set())
    multiCampaign.get(i.person_id).add(i.campaign_id)
  }
  return {
    duplicateRowsRemoved: ds.duplicates,
    excludedIdentities: ds.excludedIdentities,
    peopleWithMultipleCampaignTouches: [...multiCampaign.values()].filter((s) => s.size > 1).length,
    source: ds.meta
  }
}
