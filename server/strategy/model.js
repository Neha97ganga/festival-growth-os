// Growth plan model for the next edition (Bengaluru, assumed 20-21 February 2027).
// Historical inputs come from the analytics engine. Everything else here is an
// ASSUMPTION and is labelled as such in the UI and documentation.
import { campaignTable, snapshot, round } from '../analytics/engine.js'

export const PLAN_META = {
  city: 'Bengaluru',
  eventDate: '2027-02-20',
  eventEndDate: '2027-02-21',
  campaignStart: '2026-11-30'
}

// Historical campaigns that stay in the plan without a dedicated bet.
export const CORE_LINES = [
  { id: 'CORE_PAID', campaignId: 'C02', name: 'Paid Social (prospecting, reduced)', plannedSpend: 45000, owner: 'Arjun Verma' },
  { id: 'CORE_CREATOR', campaignId: 'C03', name: 'Creator Partners (reduced)', plannedSpend: 20000, owner: 'Nisha Rao' },
  { id: 'CORE_ORGANIC', campaignId: 'C06', name: 'Organic Search', plannedSpend: 14000, owner: 'Arjun Verma' },
  { id: 'CORE_COMMUNITY', campaignId: 'C07', name: 'Community Groups', plannedSpend: 16000, owner: 'Dev Malhotra' }
]

// historicalCampaignId: the bet extends an existing campaign, so its baseline
// attendance is retained separately and only the *additional* spend is the bet.
export const BETS = [
  {
    id: 'B1', name: 'College partnership expansion', historicalCampaignId: 'C04', owner: 'Meera Iyer',
    concept: 'Add 60 colleges with a named club lead, group registration and a reserved group entry slot.',
    why: 'College Partnerships had the best show-up (85.6%) among 2025 campaigns at a low average cost per attendee.',
    audience: 44100, audienceBasis: '60 new colleges x ~735 students (AISHE 2021-22 national college average, derived)',
    reachRate: 0.25, registrationRate: 0.04, showRate: 0.70, overlap: 0.20,
    incrementalBudget: 39000, confidence: 0.6, personWeeks: 8,
    resources: '1 partnerships lead, 2 volunteers, group-registration form',
    timeline: 'Weeks 1-3 shortlist and sign; weeks 4-10 activate; weeks 11-12 confirm',
    dependencies: 'College permissions; no clash with semester exams; group codes in registration form',
    risks: 'Permission delays; organiser drop-off; students already reached by other channels',
    experiment: 'Stagger launch: 30 colleges in wave 1 (week 3), matched 30 in wave 2 (week 6). Compare registrations per college during weeks 3-5.',
    leadingIndicators: 'Colleges signed; active club leads; registrations per active college; confirmation rate',
    scale: 'Registrations per signed college >= 6 AND confirmation >= 85% (week 5) -> add 20 colleges (INR 8,000 extra).',
    change: 'Neither stop nor scale (registrations 3 to under 6, or confirmation 70% to under 85%) -> change the offer (group slot, on-campus desk) at weak colleges.',
    stop: 'Registrations per signed college < 3 OR confirmation < 70% (week 5) -> stop onboarding; keep only colleges above both lines.',
    scaleCost: 8000,
    thresholds: { metric: 'registrations per signed college', scale: 6, stop: 3 }
  },
  {
    id: 'B2', name: 'Verified-attendance referral rewards', historicalCampaignId: 'C05', owner: 'Dev Malhotra',
    concept: 'Registrants share a personal code; rewards unlock only when invited friends are verified at entry.',
    why: 'Referrals had the lowest average cost per attendee in 2025. Paying on verified entry protects against fake or no-show sign-ups.',
    audience: 2500, audienceBasis: 'Confirmed registrants available to invite (2025 confirmed base)',
    pilotShare: 0.5, pilotWeeks: 4, activeWeeks: 9,
    reachRate: 0.48, registrationRate: 0.22, showRate: 0.72, overlap: 0.20,
    incrementalBudget: 31000, confidence: 0.5, personWeeks: 4,
    resources: 'Referral codes, reward fulfilment, 1 growth owner',
    timeline: 'Week 2 build; week 4 launch; rewards settled in week 12 after gate verification',
    dependencies: 'Referral code capture at registration; verified check-in at gate',
    risks: 'Gaming with self-referrals; rewards paid on friends who would have come anyway',
    experiment: 'Weeks 4-7: randomise registrants 50/50 into referral reward vs share-link only. If the scale rule passes at week 7, the reward opens to everyone for weeks 8-12.',
    leadingIndicators: 'Share rate; invited registrations per sharer; duplicate-phone flags; invitee confirmation rate',
    scale: 'Reward/control invited registrations >= 1.30x AND flagged < 5% (week 7) -> open reward to all (INR 0 extra: already inside the INR 31,000).',
    change: 'Neither stop nor scale (ratio 1.10x to under 1.30x, or flagged 5% to 10%) -> change reward or tighten verification; retest 2 weeks.',
    stop: 'Ratio < 1.10x OR flagged > 10% -> stop rewards, keep the free share link.',
    scaleCost: 0,
    thresholds: { metric: 'reward/control invited registrations ratio', scale: 1.3, stop: 1.1 }
  },
  {
    id: 'B3', name: 'Performance-based campus ambassadors', historicalCampaignId: 'C01', owner: 'Meera Iyer',
    concept: 'INR 20,000 fixed support plus INR 50 per verified attendee (capped at INR 25,000) instead of mostly fixed spend.',
    why: 'Ambassadors delivered 390 attendees in 2025 (75.0% show-up); pay-on-attendance moves effort toward people who turn up.',
    audience: 12000, audienceBasis: '40 ambassadors x ~300 reachable peers (assumption)',
    pilotShare: 0.5, pilotWeeks: 4, activeWeeks: 9,
    reachRate: 0.29, registrationRate: 0.032, showRate: 0.75, overlap: 0.20,
    incrementalBudget: 3000, confidence: 0.6, personWeeks: 5,
    resources: '40 ambassadors, tracking links, weekly leaderboard',
    timeline: 'Weeks 1-2 recruit; weeks 3-11 run; payout week 13',
    dependencies: 'Ambassador tracking codes; payment terms agreed up front',
    risks: 'Ambassador churn; low-quality sign-ups; overlap with college partnerships',
    experiment: 'Weeks 3-6: half the ambassadors on performance pay, half on a fixed stipend, balanced by college size. If performance pay wins at week 6, all switch for weeks 7-11; the terms must say so up front.',
    leadingIndicators: 'Active ambassadors per week; registrations per active ambassador; confirmation rate',
    scale: 'Confirmed registrations per active ambassador >= 10 AND confirmation >= 70% (week 6) -> switch all to performance pay and recruit 10 more (INR 5,000 extra).',
    change: 'Neither stop nor scale (5 to under 10, with confirmation >= 70%) -> re-assign campuses, refresh kit, pair with partner colleges.',
    stop: 'Under 5 per active ambassador OR confirmation < 70% -> pause that ambassador and reallocate their bounty.',
    scaleCost: 5000,
    thresholds: { metric: 'confirmed registrations per active ambassador (week 6)', scale: 10, stop: 5 }
  },
  {
    id: 'B4', name: 'No-show recovery and attendance confirmation', historicalCampaignId: null, owner: 'Nisha Rao',
    concept: 'T-7, T-2 and morning-of messages with one-tap reconfirm, entry slot, travel info and waitlist release.',
    why: '575 of 2,500 confirmed 2025 registrants never attended. This acts on people already acquired.',
    audience: 575, audienceBasis: '2025 confirmed registrants with no verified admission',
    treatmentShare: 0.80, reachRate: 0.80, registrationRate: 1, showRate: 0.15, overlap: 0,
    incrementalBudget: 15000, confidence: 0.7, personWeeks: 2,
    resources: 'Messaging provider, opt-in consent, 1 ops owner',
    timeline: 'Week 8 set up consent and templates; weeks 11-12 send',
    dependencies: 'Messaging consent; reachable phone/email; honour opt-outs',
    risks: 'Message fatigue and opt-outs; lift smaller than the experiment can detect',
    experiment: 'Randomise confirmed registrants 80/20 into treatment and holdout; the holdout gets no recovery messages. Primary metric: verified attendance.',
    leadingIndicators: 'Delivery rate; reconfirm rate; opt-out rate; cancellations released to waitlist',
    scale: 'Reconfirm rate >= 55% by T-2 AND opt-out < 2% -> add a morning-of reminder for non-responders (INR 0 extra; treatment arm only).',
    change: 'Neither stop nor scale (reconfirm < 55%, or opt-out 2% to 5%) -> change channel, wording or timing; send less often if opt-out is the problem.',
    stop: 'Opt-out > 5% -> stop extra sends. After the event: treatment minus holdout attendance <= 0 -> do not repeat.',
    scaleCost: 0,
    thresholds: { metric: 'reconfirm rate %', scale: 55, stop: 35 }
  },
  {
    id: 'B5', name: 'High-intent paid retargeting', historicalCampaignId: null, owner: 'Arjun Verma',
    concept: 'Retarget only form abandoners, brochure downloaders and identified non-registrants, with frequency caps.',
    why: '700 identified 2025 people never registered, and anonymous form starts exceeded completed registrations.',
    audience: 2000, audienceBasis: 'EXPANSION ASSUMPTION, not observed: 2025 had 700 identified non-registrants; the rest assumes retargetable anonymous form abandoners',
    treatmentShare: 0.80, reachRate: 0.70, registrationRate: 0.10, showRate: 0.65, overlap: 0.35,
    incrementalBudget: 20000, confidence: 0.4, personWeeks: 2,
    resources: 'Pixel/consent setup, 3 creatives, 1 paid-media owner',
    timeline: 'Week 3 audiences; weeks 5-11 run',
    dependencies: 'Tracking consent; platform minimum audience. The 2,000 audience is an expansion assumption: release only the first INR 6,000 until it is validated.',
    risks: 'Small audience; credit for people who would have registered anyway',
    experiment: 'Hold out 20% of the retargeting audience from all ads for the whole run; the 70% reach rate applies to the other 80%. Compare registration rates.',
    leadingIndicators: 'Cost per completed registration; frequency; holdout lift',
    scale: 'Audience validated AND cost per registration <= INR 150 AND holdout lift > 0 (week 7) -> add budget (INR 5,000 extra).',
    change: 'Neither stop nor scale (cost INR 150 to 250, spend still under INR 6,000, or audience not validated) -> change creative or targeting; spend no more than the tranche released.',
    stop: 'After INR 6,000 spent, cost per registration > INR 250; OR no holdout lift after 3 weeks -> stop and return the rest to reserve.',
    scaleCost: 5000,
    thresholds: { metric: 'cost per registration INR', scale: 150, stop: 250 }
  }
]

export const SCENARIOS = {
  downside: { label: 'Downside', lossElasticity: 1.0, betMultiplier: 0.5, walkInMultiplier: 0.8 },
  base: { label: 'Base', lossElasticity: 0.7, betMultiplier: 1.0, walkInMultiplier: 1.0 },
  stretch: { label: 'Stretch', lossElasticity: 0.5, betMultiplier: 1.4, walkInMultiplier: 1.0 }
}

// Applied top-down when signals disagree for the same bet.
export const DECISION_PRECEDENCE = [
  '1. Safety and compliance: venue occupancy limit, consent, opt-out and fraud-flag stops override everything.',
  '2. Conversion quality: a confirmation or attendance stop overrides a good cost signal.',
  '3. Cost: a cost-ceiling stop overrides a scale signal from volume.',
  '4. Scale only if every scale condition holds, capacity allows, and money exists in the reserve or in paused lines.',
  '5. Otherwise change.'
]

export const DEFAULT_PLAN = {
  budget: 300000,
  reserve: 5000,
  dailyCapacity: 2500,
  commitment: 2200,
  attendeeTarget: 2400,
  stretchTarget: 2700,
  registrationTarget: 3100,
  eventDate: PLAN_META.eventDate,
  campaignStart: PLAN_META.campaignStart,
  reportingDate: null,
  coreSpend: Object.fromEntries(CORE_LINES.map((l) => [l.id, l.plannedSpend])),
  bets: Object.fromEntries(
    BETS.map((b) => [b.id, {
      audience: b.audience, reachRate: b.reachRate, registrationRate: b.registrationRate,
      showRate: b.showRate, overlap: b.overlap, incrementalBudget: b.incrementalBudget, confidence: b.confidence,
      ...(b.treatmentShare === undefined ? {} : { treatmentShare: b.treatmentShare }),
      ...(b.pilotShare === undefined ? {} : { pilotShare: b.pilotShare, pilotWeeks: b.pilotWeeks, activeWeeks: b.activeWeeks })
    }])
  )
}

export const REJECTED = [
  { idea: 'Scale broad paid-social prospecting', reason: '2025 average cost per attendee was the second highest and only half of its registrants attended.' },
  { idea: 'Expand creator partnerships', reason: 'Highest average cost per attendee in 2025 and 50% show-up. Kept small, not expanded.' },
  { idea: 'Cash or gift-card reward per registration', reason: 'Pays for sign-ups, not attendance; invites fake registrations.' },
  { idea: 'Celebrity headliner promotion', reason: 'Would consume most of INR 3,00,000 with no way to test before committing.' },
  { idea: 'Outdoor hoardings', reason: 'No measurable path to a registration; cannot be stopped early on evidence.' },
  { idea: 'Buying student contact lists', reason: 'No consent; legal and reputational risk under Indian data-protection rules.' }
]

/** Two-proportion minimum detectable effect (80% power, two-sided 5%). */
export function minimumDetectableEffect(baseRate, treatmentN, holdoutN) {
  if (!treatmentN || !holdoutN) return null
  const se = Math.sqrt(baseRate * (1 - baseRate) * (1 / treatmentN + 1 / holdoutN))
  return round((1.96 + 0.8416) * se * 100, 1)
}

function historicalBaseline(ds) {
  const rows = campaignTable(ds)
  const snap = snapshot(ds)
  return { byId: new Map(rows.map((r) => [r.campaignId, r])), snap, rows }
}

function evaluate(ds, plan, scenarioKey, baseline) {
  const scenario = SCENARIOS[scenarioKey]
  const { byId, snap } = baseline

  // 1. Historical campaigns at planned spend. Cuts lose attendance along a
  //    constant-elasticity curve; unchanged or higher spend keeps the 2025 level
  //    (any extra spend is credited only through a bet, to avoid double counting).
  const retained = []
  const line = (campaignId, id, name, spend) => {
    const h = byId.get(campaignId)
    const factor = spend >= h.spend ? 1 : (spend / h.spend) ** scenario.lossElasticity
    retained.push({
      id, campaignId, name, historicalSpend: h.spend, plannedSpend: spend,
      historicalAttendees: h.registeredAttendees,
      attendees: h.registeredAttendees * factor,
      registrations: h.registeredPeople * factor,
      lostAttendees: h.registeredAttendees * (1 - factor),
      reachDays: h.reachDays * factor
    })
  }
  for (const l of CORE_LINES) line(l.campaignId, l.id, l.name, plan.coreSpend[l.id])
  for (const b of BETS.filter((x) => x.historicalCampaignId)) {
    const h = byId.get(b.historicalCampaignId)
    line(b.historicalCampaignId, `KEEP_${b.id}`, `${h.name} (2025 programme retained)`, h.spend)
  }

  // 2. Bets, net of overlap
  const bets = BETS.map((b) => {
    const a = plan.bets[b.id]
    // A randomised holdout gets nothing, so only the treatment share can respond.
    const reached = a.audience * (a.treatmentShare ?? 1) * a.reachRate
    const registrations = b.id === 'B4' ? 0 : reached * a.registrationRate
    const grossAttendees = b.id === 'B4' ? reached * a.showRate : registrations * a.showRate
    const exposure = pilotExposure(a)
    const net = grossAttendees * exposure * (1 - a.overlap) * scenario.betMultiplier
    const fullRolloutNet = (b.id === 'B4' ? a.audience * a.reachRate * a.showRate : a.audience * a.reachRate * a.registrationRate * a.showRate) *
      (1 - a.overlap) * scenario.betMultiplier
    return {
      id: b.id, name: b.name,
      audience: a.audience, treatmentShare: a.treatmentShare ?? 1, reached: Math.round(reached),
      registrationRate: b.id === 'B4' ? null : a.registrationRate,
      showRate: a.showRate, overlap: a.overlap,
      registrations: Math.round(registrations * exposure * (1 - a.overlap) * scenario.betMultiplier),
      grossAttendees: Math.round(grossAttendees * exposure * scenario.betMultiplier),
      exposure: round(exposure, 3),
      fullRolloutNet: Math.round(fullRolloutNet),
      netAttendees: Math.round(net),
      incrementalBudget: a.incrementalBudget,
      historicalBudget: b.historicalCampaignId ? byId.get(b.historicalCampaignId).spend : 0,
      costPerIncrementalAttendee: net >= 1 ? round(a.incrementalBudget / net, 0) : null
    }
  })

  const retainedAttendees = Math.round(retained.reduce((s, r) => s + r.attendees, 0))
  const lost = Math.round(retained.reduce((s, r) => s + r.lostAttendees, 0))
  const betAttendees = bets.reduce((s, b) => s + b.netAttendees, 0)
  const walkIns = Math.round(snap.metrics.walkIns * scenario.walkInMultiplier)
  const attendees = retainedAttendees + betAttendees + walkIns
  const registrations = Math.round(retained.reduce((s, r) => s + r.registrations, 0)) +
    bets.reduce((s, b) => s + b.registrations, 0)

  const coreSpend = CORE_LINES.reduce((s, l) => s + plan.coreSpend[l.id], 0)
  const betSpend = bets.reduce((s, b) => s + b.historicalBudget + b.incrementalBudget, 0)
  const spend = coreSpend + betSpend

  // 3. Capacity, using the 2025 split of unique visitors across event days
  const days = snap.dailyAttendance
  const peakShare = days.length ? Math.max(...days.map((d) => d.uniqueVisitors)) / snap.metrics.verifiedAttendees : 1
  const peakDay = Math.round(attendees * peakShare)

  return {
    key: scenarioKey,
    label: scenario.label,
    assumptions: scenario,
    historicalAttendees: snap.metrics.verifiedAttendees,
    walkInsHistorical: snap.metrics.walkIns,
    walkIns,
    lostFromSpendCuts: lost,
    betAttendees,
    attendees,
    registrations,
    confirmations: Math.round((registrations * snap.metrics.confirmed) / snap.metrics.registrationRecords),
    showRate: registrations ? round(((attendees - walkIns) / registrations) * 100, 1) : null,
    spend,
    coreSpend,
    betSpend,
    reserve: plan.reserve,
    budgetUsed: spend + plan.reserve,
    costPerAttendee: attendees ? round((spend + plan.reserve) / attendees, 0) : null,
    peakDayVisitors: peakDay,
    peakShare: round(peakShare, 3),
    retained: retained.map((r) => ({
      ...r, attendees: Math.round(r.attendees), registrations: Math.round(r.registrations),
      lostAttendees: Math.round(r.lostAttendees), reachDays: Math.round(r.reachDays)
    })),
    bets
  }
}

/** Share of full-rollout impact left when a control arm gets nothing during the pilot. */
export function pilotExposure(a) {
  if (a.pilotShare === undefined || !a.activeWeeks) return 1
  const pilot = Math.min(a.pilotWeeks, a.activeWeeks)
  return (pilot * a.pilotShare + (a.activeWeeks - pilot)) / a.activeWeeks
}

export function computePlan(ds, plan = DEFAULT_PLAN) {
  const baseline = historicalBaseline(ds)
  const scenarios = Object.fromEntries(Object.keys(SCENARIOS).map((k) => [k, evaluate(ds, plan, k, baseline)]))
  const base = scenarios.base
  const m = baseline.snap.metrics

  const prioritization = BETS.map((b) => {
    const result = base.bets.find((x) => x.id === b.id)
    const a = plan.bets[b.id]
    const expected = result.netAttendees * a.confidence
    const effort = a.incrementalBudget / 10000 + b.personWeeks
    return {
      id: b.id, name: b.name, netAttendees: result.netAttendees, confidence: a.confidence,
      expectedAttendees: round(expected, 0), incrementalBudget: a.incrementalBudget,
      personWeeks: b.personWeeks, effortUnits: round(effort, 1), score: round(expected / effort, 1)
    }
  }).sort((x, y) => y.score - x.score).map((r, i) => ({ ...r, rank: i + 1 }))

  // Top-of-funnel needed for the base registrations at 2025 blended ratios.
  const attributedRegs = base.registrations
  const starts = attributedRegs / (m.registeredPeople / m.registrationStarts)
  const sessions = starts / (m.registrationStarts / m.sessions)
  const clicks = sessions / (m.sessions / m.clicks)
  const impressions = clicks / (m.clicks / m.impressions)
  const funnel = {
    reachDays: Math.round(impressions * (m.reachDays / m.impressions)),
    impressions: Math.round(impressions),
    clicks: Math.round(clicks),
    sessions: Math.round(sessions),
    identifiedPeople: Math.round(attributedRegs * (m.identifiedPeople / m.registeredPeople)),
    registrationStarts: Math.round(starts),
    registrations: base.registrations,
    confirmations: base.confirmations,
    attendees: base.attendees
  }

  const warnings = []
  if (base.budgetUsed > plan.budget) {
    warnings.push(`Planned lines plus reserve are INR ${base.budgetUsed - plan.budget} over the INR ${plan.budget} budget.`)
  }
  for (const s of Object.values(scenarios)) {
    if (s.peakDayVisitors > plan.dailyCapacity) {
      warnings.push(`${s.label}: peak-day visitors (${s.peakDayVisitors}) exceeds daily capacity (${plan.dailyCapacity} unique visitors; not an occupancy limit).`)
    } else if (s.peakDayVisitors > plan.dailyCapacity * 0.85) {
      warnings.push(`${s.label}: peak-day visitors (${s.peakDayVisitors}) is above 85% of daily capacity (${plan.dailyCapacity}).`)
    }
  }
  if (base.attendees < plan.attendeeTarget) {
    warnings.push(`Base model gives ${base.attendees}, short of the ${plan.attendeeTarget} target by ${plan.attendeeTarget - base.attendees}.`)
  }
  if (scenarios.stretch.attendees < plan.stretchTarget) {
    warnings.push(`Stretch model gives ${scenarios.stretch.attendees}, ${plan.stretchTarget - scenarios.stretch.attendees} short of the ${plan.stretchTarget} stretch target.`)
  }

  const confirmedBase = m.confirmed
  const experimentPower = {
    description: 'No-show recovery 80/20 holdout',
    treatment: Math.round(confirmedBase * 0.8),
    holdout: Math.round(confirmedBase * 0.2),
    baselineRatePct: baseline.snap.rates.confirmedShowRate,
    minimumDetectableLiftPoints: minimumDetectableEffect(
      baseline.snap.rates.confirmedShowRate / 100, Math.round(confirmedBase * 0.8), Math.round(confirmedBase * 0.2)
    ),
    plannedLiftPoints: round((base.bets.find((b) => b.id === 'B4').netAttendees / confirmedBase) * 100, 1)
  }

  return {
    meta: PLAN_META,
    plan,
    scenarios,
    prioritization,
    funnel,
    precedence: DECISION_PRECEDENCE,
    // Share of base-case bet attendance needed to still reach the external commitment.
    commitmentBetShare: base.betAttendees
      ? round(Math.max(0, plan.commitment - (base.attendees - base.betAttendees)) / base.betAttendees, 3)
      : null,
    experimentPower,
    warnings,
    coreLines: CORE_LINES,
    bets: BETS,
    rejected: REJECTED,
    labels: {
      historical: 'Historical inputs are computed from the CampusFest 2025 synthetic dataset.',
      assumptions: 'All bet rates, overlaps, elasticities, capacity and dates are planning assumptions, not measured facts.'
    }
  }
}
