// Operational planning analytics for the NEXT edition, derived only from the
// editable store (settings + operational campaigns). Never mixed with historical records.
import { addDays, isValidDate, pct, ratio, round } from './engine.js'
import { computePlan, BETS, CORE_LINES } from '../strategy/model.js'
import { CAMPAIGN_COUNTS } from '../validation.js'

const dayNumber = (date) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 86400000)

export function todayIST(now = new Date()) {
  return new Date(now.getTime() + 19800000).toISOString().slice(0, 10)
}

function elapsedFraction(start, end, asOf) {
  if (!start || !end) return null
  const total = dayNumber(end) - dayNumber(start) + 1
  const done = dayNumber(asOf) - dayNumber(start) + 1
  return Math.min(1, Math.max(0, done / total))
}

// Typical 2025 confirmation rate; used to scale a campaign's expected show rate.
const REFERENCE_CONFIRMATION = 0.893
const REFERENCE_SHOW = 0.6875

function evaluateCampaign(c, settings, asOf) {
  const start = c.startDate || settings.campaignStart
  const end = c.endDate || settings.eventDate
  const elapsed = elapsedFraction(start, end, asOf)
  const live = c.status === 'Active' || c.status === 'Completed'
  const pace = c.targetRegistrations && elapsed && elapsed > 0
    ? c.registrations / (c.targetRegistrations * elapsed)
    : null

  // Forecast = registrations extrapolated at current pace x expected show rate.
  const plannedShow = c.targetRegistrations ? c.targetAttendance / c.targetRegistrations : REFERENCE_SHOW
  const confirmationRate = c.registrations ? c.confirmations / c.registrations : null
  const quality = confirmationRate === null ? 1 : Math.min(1.1, confirmationRate / REFERENCE_CONFIRMATION)
  const showRate = Math.min(1, plannedShow * quality)
  // Pace is only trusted after 15% of the window and with at least 20 registrations.
  const paceUsable = live && pace !== null && elapsed >= 0.15 && c.registrations >= 20
  const forecastRegistrations = paceUsable
    ? Math.max(c.registrations, Math.round(c.targetRegistrations * Math.min(pace, 1.5)))
    : Math.max(c.registrations, c.targetRegistrations || 0)
  // Conversion-only work (no-show recovery) has an attendance target but no registrations.
  const expected = !c.targetRegistrations && c.targetAttendance
    ? c.targetAttendance
    : Math.round(forecastRegistrations * showRate)
  const forecastAttendance = c.status === 'Completed' && c.attendance > 0
    ? c.attendance
    : Math.max(c.attendance || 0, expected)

  const flags = []
  if (paceUsable && pace < 0.7) flags.push(`Registration pace is ${Math.round(pace * 100)}% of plan`)
  if (confirmationRate !== null && c.registrations >= 20 && confirmationRate < 0.8) {
    flags.push(`Confirmation rate ${Math.round(confirmationRate * 100)}% is below 80%`)
  }
  if (c.plannedBudget && c.actualSpend > c.plannedBudget) flags.push(`Spend exceeds budget by INR ${c.actualSpend - c.plannedBudget}`)
  else if (c.plannedBudget && c.actualSpend + (c.committedSpend || 0) > c.plannedBudget) flags.push('Spend plus commitments exceed the planned budget')
  const plannedCpr = c.targetRegistrations ? c.plannedBudget / c.targetRegistrations : null
  const cpr = c.registrations ? c.actualSpend / c.registrations : null
  if (plannedCpr && cpr && c.registrations >= 20 && cpr > plannedCpr * 1.3) {
    flags.push(`Cost per registration INR ${Math.round(cpr)} vs INR ${Math.round(plannedCpr)} planned`)
  }

  // Retargeting has a cost threshold that is computable from recorded fields.
  const stopRule = BETS.find((b) => b.id === 'B5').thresholds.stop
  const pastStop = c.strategyId === 'B5' && c.actualSpend >= 6000 && cpr !== null && cpr > stopRule
  if (pastStop) flags.push(`Past the bet's stop threshold: INR ${Math.round(cpr)} per registration (limit INR ${stopRule})`)

  let verdict = 'not started'
  if (live) {
    if (!paceUsable) verdict = 'too early to judge'
    else if (pace < 0.5 || pastStop) verdict = 'stop or change'
    else if (pace < 0.9 || flags.length) verdict = 'change'
    else verdict = pace >= 1.1 ? 'scale (test)' : 'on track'
  }

  return {
    ...c,
    // Money that can still be moved: planned, not yet spent and not yet contracted.
    availableBudget: Math.max(0, (c.plannedBudget || 0) - (c.actualSpend || 0) - (c.committedSpend || 0)),
    expectedShowRate: round(showRate, 3),
    elapsed: elapsed === null ? null : round(elapsed, 2),
    pace: pace === null ? null : round(pace, 2),
    forecastRegistrations,
    forecastAttendance,
    confirmationRate: pct(c.confirmations, c.registrations),
    ctr: pct(c.clicks, c.impressions),
    registrationRate: pct(c.registrations, c.sessions),
    attendanceRate: c.attendance ? pct(c.attendance, c.registrations) : null,
    costPerRegistration: ratio(c.actualSpend, c.registrations),
    costPerAttendee: c.attendance ? ratio(c.actualSpend, c.attendance) : null,
    verdict,
    flags
  }
}

export function operationalOverview(ds, store, options = {}) {
  const { settings } = store
  const asOf = options.asOf && isValidDate(options.asOf) ? options.asOf : settings.reportingDate || todayIST()
  const wanted = options.campaignIds?.length ? options.campaignIds : null
  const rows = store.campaigns
    .filter((c) => !wanted || wanted.includes(c.id))
    .map((c) => {
      const filled = { ...c }
      for (const key of [...CAMPAIGN_COUNTS, 'plannedBudget', 'actualSpend', 'committedSpend']) filled[key] = Number(filled[key] || 0)
      return evaluateCampaign(filled, settings, asOf)
    })

  const sum = (key) => rows.reduce((s, r) => s + (r[key] || 0), 0)
  const totals = Object.fromEntries(
    [...CAMPAIGN_COUNTS, 'plannedBudget', 'actualSpend', 'committedSpend', 'forecastRegistrations', 'forecastAttendance']
      .map((key) => [key, sum(key)])
  )
  const plan = computePlan(ds, settings)
  const walkIns = plan.scenarios.base.walkIns
  const hasCampaigns = rows.length > 0
  const forecast = hasCampaigns && !wanted ? totals.forecastAttendance + walkIns : hasCampaigns ? totals.forecastAttendance : null

  const warnings = []
  if (totals.plannedBudget > settings.budget) {
    warnings.push(`Campaign planned budgets (INR ${totals.plannedBudget}) exceed the approved budget (INR ${settings.budget}).`)
  }
  if (totals.actualSpend > settings.budget) {
    warnings.push(`Actual spend (INR ${totals.actualSpend}) exceeds the approved budget.`)
  } else if (totals.actualSpend > settings.budget * 0.9) {
    warnings.push('Actual spend is above 90% of the approved budget.')
  }
  if (forecast !== null) {
    const peak = Math.round(forecast * plan.scenarios.base.peakShare)
    if (peak > settings.dailyCapacity) {
      warnings.push(`Forecast peak-day visitors (${peak}) exceed daily visitor capacity (${settings.dailyCapacity}). Cap registrations or add entry slots.`)
    }
    if (!wanted && forecast < settings.attendeeTarget) {
      warnings.push(`Run-rate forecast ${forecast} is ${settings.attendeeTarget - forecast} below the internal target.`)
    }
  }
  warnings.push(...plan.warnings.map((w) => `Plan model: ${w}`))

  const funding = scaleFunding(store.campaigns, settings, asOf)
  if (funding.available < 0) warnings.push(`Planned budgets over-allocate the approved budget by INR ${-funding.available}.`)

  const labels = new Set(rows.map((r) => r.dataLabel))
  return {
    mode: 'operational',
    asOf,
    daysToEvent: dayNumber(settings.eventDate) - dayNumber(asOf),
    dataNotice: !hasCampaigns
      ? 'No operational campaigns yet. Create one or load the plan.'
      : labels.has('simulated')
        ? 'Includes SIMULATED records. They are illustrative, not observed results.'
        : 'Team-entered operational records.',
    campaigns: rows,
    totals,
    funding: store.campaigns.length ? funding : null,
    targets: {
      commitment: settings.commitment,
      attendance: settings.attendeeTarget,
      stretch: settings.stretchTarget,
      registrations: settings.registrationTarget,
      budget: settings.budget,
      dailyCapacity: settings.dailyCapacity,
      eventDate: settings.eventDate
    },
    progress: wanted ? [] : [
      { label: 'Registrations', actual: totals.registrations, target: settings.registrationTarget, progress: pct(totals.registrations, settings.registrationTarget) },
      { label: 'Verified attendance', actual: totals.attendance, target: settings.attendeeTarget, progress: pct(totals.attendance, settings.attendeeTarget) },
      { label: 'Budget spent', actual: totals.actualSpend, target: settings.budget, progress: pct(totals.actualSpend, settings.budget) }
    ],
    forecast: {
      attendance: forecast,
      registrations: hasCampaigns ? totals.forecastRegistrations : null,
      assumedWalkIns: wanted ? 0 : walkIns,
      method: 'Per campaign: registrations extrapolated at current pace (only after 15% of its window and 20+ registrations, capped at 1.5x target; otherwise the target) x planned show rate adjusted for confirmation rate. Plus assumed walk-ins. This is a run-rate heuristic, not a statistical forecast.'
    },
    planScenarios: Object.values(plan.scenarios).map((s) => ({
      key: s.key, label: s.label, attendees: s.attendees, registrations: s.registrations,
      budgetUsed: s.budgetUsed, peakDayVisitors: s.peakDayVisitors, costPerAttendee: s.costPerAttendee
    })),
    warnings
  }
}

const STOPPED = new Set(['Paused', 'Completed'])

/**
 * Scale actions may only use money that really exists: budget not allocated to
 * running lines, which is the reserve plus unspent money of lines the team has
 * actually paused or completed. A "stop or change" verdict alone releases nothing.
 */
export function scaleFunding(campaigns, settings, asOf) {
  const rows = campaigns.map((c) => evaluateCampaign({
    ...c,
    plannedBudget: Number(c.plannedBudget || 0), actualSpend: Number(c.actualSpend || 0), committedSpend: Number(c.committedSpend || 0),
    ...Object.fromEntries(CAMPAIGN_COUNTS.map((k) => [k, Number(c[k] || 0)]))
  }, settings, asOf))
  const sum = (list, f) => list.reduce((s, r) => s + f(r), 0)
  const stopped = rows.filter((r) => STOPPED.has(r.status))
  const running = rows.filter((r) => !STOPPED.has(r.status))
  const allocated = sum(running, (r) => Math.max(r.plannedBudget, r.actualSpend + r.committedSpend)) +
    sum(stopped, (r) => r.actualSpend + r.committedSpend)
  const available = settings.budget - allocated
  const released = sum(stopped, (r) => r.availableBudget)
  const releasable = running
    .filter((r) => r.verdict === 'stop or change' && r.availableBudget > 0)
    .map((r) => ({ id: r.id, name: r.name, amount: r.availableBudget }))

  // Fund triggered scale actions in priority order (plan-default ranking).
  const order = ['B1', 'B4', 'B2', 'B3', 'B5']
  let left = Math.max(0, available)
  const actions = order.map((id) => {
    const bet = BETS.find((b) => b.id === id)
    const campaign = rows.find((r) => r.strategyId === id)
    const triggered = campaign?.status === 'Active' && campaign.verdict === 'scale (test)'
    return { betId: id, name: bet.name, cost: bet.scaleCost, triggered }
  }).map((a) => {
    if (!a.triggered) return { ...a, status: 'not triggered', shortfall: 0 }
    if (a.cost <= left) {
      left -= a.cost
      return { ...a, status: 'fundable', shortfall: 0 }
    }
    return { ...a, status: 'blocked: not enough money', shortfall: a.cost - left }
  })

  return {
    available,
    releasedFromStopped: released,
    unallocatedReserve: available - released,
    releasableIfPaused: releasable,
    actions,
    rule: 'Scale only with unallocated reserve plus unspent money of paused or completed lines. Fund in priority order; a blocked action waits.'
  }
}

// Extra spend rarely performs like the average already spent.
export const MARGINAL_COST_FACTOR = { downside: 2.0, base: 1.5, upside: 1.0 }

// Last campaign week of each controlled pilot: no money is moved into the line before it ends.
export const PILOT_ENDS_WEEK = { B2: 7, B3: 6 }

/**
 * An executable reallocation: limited to the source line's unspent, uncommitted
 * budget, valued at current run-rate (not 2025). Nothing is changed.
 */
export function feasibleReallocation(ds, store, { fromId, toId, amount, asOf } = {}) {
  const overview = operationalOverview(ds, store, { asOf })
  const rows = overview.campaigns
  const week = Math.floor((dayNumber(overview.asOf) - dayNumber(store.settings.campaignStart)) / 7) + 1
  const inPilot = (r) => week <= (PILOT_ENDS_WEEK[r.strategyId] ?? 0)
  if (!rows.length) return { executable: false, reason: 'No operational campaigns are saved, so no money can be moved. Only a historical what-if is possible.' }
  const byId = (id) => rows.find((r) => r.id === id)
  const source = fromId
    ? byId(fromId)
    : rows.filter((r) => r.verdict === 'stop or change' && r.availableBudget > 0)
      .sort((a, b) => (b.costPerRegistration || 0) - (a.costPerRegistration || 0))[0]
  if (!source) return { executable: false, reason: fromId ? 'Source campaign not found.' : 'No underperforming campaign has money left to move.' }
  if (amount !== undefined && amount !== null && !(Number(amount) > 0)) throw new RangeError('amount must be a positive number of INR')
  const requested = amount ? Number(amount) : null
  const available = source.availableBudget
  const base = {
    from: {
      id: source.id, name: source.name, plannedBudget: source.plannedBudget, actualSpend: source.actualSpend,
      committedSpend: source.committedSpend, available
    },
    requested,
    exceedsAvailable: requested !== null && requested > available
  }
  if (available <= 0) return { ...base, executable: false, reason: `${source.name} has no unspent, uncommitted budget.` }
  const applied = requested === null ? available : Math.min(requested, available)

  const perRupee = (r) => r.expectedShowRate / r.costPerRegistration
  const candidates = rows.filter((r) => r.id !== source.id && r.status === 'Active' && ['on track', 'scale (test)'].includes(r.verdict) &&
    r.registrations >= 20 && r.costPerRegistration > 0 && !inPilot(r))
    .sort((a, b) => perRupee(b) - perRupee(a))
  const wanted = toId ? byId(toId) : null
  const blocked = wanted && inPilot(wanted)
    ? { name: wanted.name, reason: `${wanted.name} is in its controlled pilot until week ${PILOT_ENDS_WEEK[wanted.strategyId]} (now week ${week}), so no money is added to it.` }
    : null
  const dest = toId && !blocked ? wanted : candidates[0]
  if (!dest || dest.id === source.id || !(dest.costPerRegistration > 0)) {
    return { ...base, executable: false, reason: 'No destination with enough current evidence (active, healthy, 20+ registrations).' }
  }
  const effect = (target) => {
    const lost = source.costPerRegistration ? (applied / source.costPerRegistration) * source.expectedShowRate : 0
    return Object.fromEntries(Object.entries(MARGINAL_COST_FACTOR).map(([name, factor]) => {
      const gained = (applied / (target.costPerRegistration * factor)) * target.expectedShowRate
      return [name, { lost: Math.round(lost), gained: Math.round(gained), net: Math.round(gained - lost) }]
    }))
  }
  const healthy = candidates.some((r) => r.id === dest.id)
  return {
    ...base,
    executable: healthy,
    reason: healthy ? null : `${dest.name} is not currently healthy enough to receive more money.`,
    cautions: [
      ...(source.committedSpend ? [] : [`No commitments are recorded for ${source.name}; confirm none are contracted before moving money.`]),
      'Confirm the destination can actually absorb more spend.'
    ],
    applied,
    blockedDestination: blocked,
    to: { id: dest.id, name: dest.name, plannedBudget: dest.plannedBudget, costPerRegistration: dest.costPerRegistration },
    scenarios: effect(dest),
    alternatives: candidates.filter((r) => r.id !== dest.id).slice(0, 3).map((r) => ({ id: r.id, name: r.name, netBase: effect(r).base.net })),
    edits: [
      { id: source.id, name: source.name, plannedBudgetFrom: source.plannedBudget, plannedBudgetTo: source.plannedBudget - applied },
      { id: dest.id, name: dest.name, plannedBudgetFrom: dest.plannedBudget, plannedBudgetTo: dest.plannedBudget + applied }
    ],
    assumptions: 'Current cost per registration and expected show rate; the destination pays 1.0x (upside), 1.5x (base) or 2.0x (downside) its average cost for extra registrations. Estimates, not measured lift.'
  }
}

/** Campaign records matching the plan model, with targets but no actuals. */
export function planCampaigns(ds, settings) {
  const plan = computePlan(ds, settings)
  const base = plan.scenarios.base
  const end = settings.eventDate
  const common = {
    committedSpend: 0,
    startDate: settings.campaignStart, endDate: end, status: 'Planned', dataLabel: 'team-entered',
    actualSpend: 0, reach: 0, impressions: 0, clicks: 0, sessions: 0, identified: 0,
    registrationStarts: 0, registrations: 0, confirmations: 0, attendance: 0
  }
  const fromBet = (bet) => {
    const result = base.bets.find((b) => b.id === bet.id)
    const kept = base.retained.find((r) => r.id === `KEEP_${bet.id}`)
    return {
      ...common,
      name: bet.name, channel: bet.id, objective: bet.concept.slice(0, 200), audience: bet.audienceBasis,
      owner: bet.owner, strategyId: bet.id,
      plannedBudget: result.historicalBudget + result.incrementalBudget,
      targetRegistrations: result.registrations + (kept?.registrations || 0),
      targetAttendance: result.netAttendees + (kept?.attendees || 0),
      // No-show recovery adds attendance, not registrations.
      ...(bet.id === 'B4' ? { targetRegistrations: 0 } : {})
    }
  }
  const core = CORE_LINES.map((l) => {
    const row = base.retained.find((r) => r.id === l.id)
    return {
      ...common, name: l.name, channel: 'Core channel', objective: 'Retain 2025 channel', audience: '',
      owner: l.owner, strategyId: '',
      plannedBudget: settings.coreSpend[l.id], targetRegistrations: row.registrations, targetAttendance: row.attendees
    }
  })
  return [...BETS.map(fromBet), ...core]
}

/**
 * Illustrative mid-campaign actuals (SIMULATED) applied to the plan campaigns so the
 * diagnose -> decide -> act workflow can be demonstrated before a real campaign exists.
 */
export function simulatedActuals(ds, settings) {
  const asOf = addDays(settings.campaignStart, 41)
  // Fraction of plan achieved so far, per strategy/channel (deliberately uneven).
  const profile = {
    B1: { pace: 1.12, confirm: 0.93, spend: 0.5 },
    B2: { pace: 0.96, confirm: 0.91, spend: 0.35 },
    B3: { pace: 0.86, confirm: 0.88, spend: 0.45 },
    B5: { pace: 0.8, confirm: 0.86, spend: 0.5 },
    'Paid Social (prospecting, reduced)': { pace: 0.94, confirm: 0.85, spend: 0.55 },
    'Creator Partners (reduced)': { pace: 0.42, confirm: 0.72, spend: 0.8 },
    'Organic Search': { pace: 1.02, confirm: 0.9, spend: 0.5 },
    'Community Groups': { pace: 0.98, confirm: 0.92, spend: 0.45 }
  }
  const campaigns = planCampaigns(ds, settings).map((c) => {
    const p = profile[c.strategyId] || profile[c.name]
    if (!p) return { ...c, dataLabel: 'simulated' }
    const elapsed = elapsedFraction(c.startDate, c.endDate, asOf)
    const registrations = Math.round(c.targetRegistrations * elapsed * p.pace)
    const starts = Math.round(registrations / 0.505)
    const sessions = Math.round(starts / 0.225)
    const clicks = Math.round(sessions / 0.768)
    const impressions = Math.round(clicks / 0.031)
    return {
      ...c,
      status: 'Active',
      dataLabel: 'simulated',
      registrations,
      confirmations: Math.round(registrations * p.confirm),
      registrationStarts: starts,
      sessions,
      clicks,
      impressions,
      reach: Math.round(impressions * 0.65),
      identified: Math.round(registrations * 1.29),
      actualSpend: Math.round(c.plannedBudget * p.spend)
    }
  })
  return { asOf, campaigns }
}
