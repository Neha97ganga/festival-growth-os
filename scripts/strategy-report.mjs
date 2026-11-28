// Generates STRATEGY.md from the same model the product uses, so the numbers cannot drift.
//   npm run strategy
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadDataset } from '../server/app.js'
import { campaignTable, snapshot } from '../server/analytics/engine.js'
import { computePlan, DEFAULT_PLAN, BETS } from '../server/strategy/model.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const n = (v) => Number(v).toLocaleString('en-IN')
const r = (v) => `₹${n(Math.round(v))}`
const p = (v) => `${Math.round(v * 1000) / 10}%`
const table = (head, rows) =>
  [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((row) => `| ${row.join(' | ')} |`)].join('\n')

export const SOURCES = [
  ['S1', 'Siasat, "No. of colleges in each district in India" (AISHE 2021-22): Bengaluru Urban 1,106; Jaipur 703; Hyderabad 491; Pune 475', 'https://www.siasat.com/no-of-colleges-in-each-district-in-india-know-where-hyderabad-stands-2965076'],
  ['S2', 'Careers360, AISHE 2021-22 coverage (26 Jan 2024): same district counts', 'https://news.careers360.com/up-has-highest-number-of-colleges-in-country-followed-maharashtra-karnataka-aishe-report/amp'],
  ['S3', 'South First / PTI, AISHE 2021-22: national college enrolment 3,14,59,092 across 42,825 responding colleges; Karnataka 4,430 colleges', 'https://thesouthfirst.com/pti/karnataka-has-3rd-highest-number-of-colleges-in-india-aishe-report/'],
  ['S4', 'PheedLoop Event Data Lab #05 (29 Apr 2026): median no-show about 28% at free events (N=389), 17% at paid (N=683)', 'https://pheedloop.com/blog/event-data-lab-report-5'],
  ['S5', 'Cochrane review CD007458: attendance 78.6% with text reminders vs 67.8% without (healthcare appointments, 7 studies)', 'https://www.cochrane.org/evidence/CD007458_mobile-phone-messaging-reminders-attendance-healthcare-appointments'],
  ['S6', 'upGrowth estimates (2026): Instagram India CPM ₹45-400, CPC ₹4-55, retargeting CPM ₹250-800 (vendor estimate, not platform data)', 'https://upgrowth.in/instagram-ads-pricing-india-2026/'],
  ['S7', 'Wikipedia, "Unmaad" (IIM Bangalore): 35,000+ footfall, 400+ colleges for the 2021 edition (low-reliability, context only)', 'https://en.wikipedia.org/wiki/Unmaad'],
  ['S8', 'IIMB Digest: Unmaad 2026 ran 27 February to 1 March 2026', 'https://digest.iimb.ac.in/2026/02/iimb-hosted-unmaad-2026/']
]

export function sensitivity(ds) {
  const base = computePlan(ds).scenarios.base.attendees
  const run = (label, mutate) => {
    const plan = structuredClone(DEFAULT_PLAN)
    mutate(plan)
    const value = computePlan(ds, plan).scenarios.base.attendees
    return [label, n(value), value - base, value >= DEFAULT_PLAN.commitment ? 'yes' : 'no']
  }
  const rows = [
    ...BETS.map((b) => run(`${b.id} delivers nothing`, (x) => { x.bets[b.id].reachRate = 0 })),
    run('B1 show-up 55% instead of 70%', (x) => { x.bets.B1.showRate = 0.55 }),
    run('B1 audience overlap 40% instead of 20%', (x) => { x.bets.B1.overlap = 0.4 })
  ]
  // Elasticity of 1.0 (proportional loss) with everything else at base.
  const s = computePlan(ds).scenarios
  const linear = base - (s.downside.lostFromSpendCuts - s.base.lostFromSpendCuts)
  rows.push(['Spend cuts lose attendance proportionally (elasticity 1.0)', n(linear), linear - base, linear >= DEFAULT_PLAN.commitment ? 'yes' : 'no'])
  return rows
}

export function buildReport(ds = loadDataset()) {
  const plan = computePlan(ds)
  const { downside, base, stretch } = plan.scenarios
  const all = [downside, base, stretch]
  const hist = snapshot(ds)
  const campaigns = campaignTable(ds)
  const m = hist.metrics
  const bet = (id) => base.bets.find((b) => b.id === id)
  const small = structuredClone(DEFAULT_PLAN)
  small.bets.B5.audience = m.identifiedPeople - m.walkIns - m.registeredPeople
  const smallBase = computePlan(ds, small).scenarios.base
  const noB1 = structuredClone(DEFAULT_PLAN)
  noB1.bets.B1.reachRate = 0
  const retargetNoB1 = computePlan(ds, noB1).scenarios.base.attendees
  const retarget700 = { base: smallBase.attendees, bet: smallBase.bets.find((b) => b.id === 'B5').netAttendees }

  const betSections = plan.prioritization.map((rank) => {
    const b = BETS.find((x) => x.id === rank.id)
    const result = bet(b.id)
    const a = DEFAULT_PLAN.bets[b.id]
    const arm = b.id === 'B5' ? ` × ${p(a.treatmentShare)} not held out` : ''
    const phase = a.pilotShare === undefined ? '' : ` × ${p(result.exposure)} exposure (control arm in weeks of pilot)`
    const funnel = b.id === 'B4'
      ? `${n(a.audience)} confirmed no-shows × ${p(a.treatmentShare)} in treatment arm × ${p(a.reachRate)} reachable = ${n(result.reached)} × ${p(a.showRate)} recovered = ${n(result.netAttendees)} attendees (no new registrations)`
      : `${n(a.audience)} audience${arm} × ${p(a.reachRate)} reach = ${n(result.reached)} reached × ${p(a.registrationRate)} register = ${n(Math.round(result.reached * a.registrationRate))} × ${p(a.showRate)} attend${phase} = ${n(result.grossAttendees)} gross; minus ${p(a.overlap)} overlap = ${n(result.netAttendees)} net`
    return `### Rank ${rank.rank}: ${b.id} ${b.name}

**Concept.** ${b.concept}
**Why it could work.** ${b.why}

${table(['Item', 'Value'], [
    ['Audience (assumption unless noted)', `${n(a.audience)}. ${b.audienceBasis}`],
    ['Funnel (base)', funnel],
    ['Net registrations', n(result.registrations)],
    ['Expected incremental verified attendees', `${n(result.netAttendees)} base (${n(downside.bets.find((x) => x.id === b.id).netAttendees)} downside, ${n(stretch.bets.find((x) => x.id === b.id).netAttendees)} stretch)`],
    ['Additional budget', `${r(a.incrementalBudget)}${result.historicalBudget ? ` on top of ${r(result.historicalBudget)} retained 2025 programme` : ''}`],
    ['Cost per incremental attendee', r(result.costPerIncrementalAttendee)],
    ['Extra money needed to scale', r(b.scaleCost)],
    ['Owner and resources', `${b.owner}. ${b.resources}`],
    ['Timeline', b.timeline],
    ['Dependencies', b.dependencies],
    ['Risks and overlap', `${b.risks}. Overlap assumed ${p(a.overlap)}.`],
    ['Experiment', b.experiment],
    ['Leading indicators', b.leadingIndicators],
    ['Scale', b.scale],
    ['Change', b.change],
    ['Stop', b.stop]
  ])}`
  }).join('\n\n')

  return `# CampusFest 2027, Bengaluru: attendee growth strategy

Generated by \`npm run strategy\` from \`server/strategy/model.js\` and the analytics engine. Do not edit by hand.

**Reading the labels.** *Observed* = computed from the synthetic CampusFest 2025 dataset. *Sourced* = external reference [S1-S8]. *Assumption* = planning judgement, not evidence.

## 1. Goal

| Tier | Verified external attendees | Status against the model |
|---|---|---|
| **Conditional external commitment** | **${n(DEFAULT_PLAN.commitment)}** | Base ${n(base.attendees)} clears it; downside ${n(downside.attendees)} misses it by ${n(DEFAULT_PLAN.commitment - downside.attendees)} |
| **Internal growth target** | **${n(DEFAULT_PLAN.attendeeTarget)}** | Base is ${n(DEFAULT_PLAN.attendeeTarget - base.attendees)} short |
| **Ambitious stretch** | **${n(DEFAULT_PLAN.stretchTarget)}** | Modelled stretch is ${n(DEFAULT_PLAN.stretchTarget - stretch.attendees)} short |

${table(['Modelled scenario', 'Verified external attendees', 'Meaning'], [
    ['2025 actual (observed)', n(base.historicalAttendees), 'Benchmark'],
    ['Downside', n(downside.attendees), 'Bets at half strength, proportional loss from cuts'],
    ['Base', n(base.attendees), 'All planning assumptions hold'],
    ['Stretch', n(stretch.attendees), 'Every bet beats base by 40% at once']
  ])}

**The ${n(DEFAULT_PLAN.commitment)} commitment is conditional.** State it with these conditions:

1. College partnerships (B1) deliver. If they deliver nothing the base is ${n(retargetNoB1)}.
2. The bets together deliver at least ${Math.round(plan.commitmentBetShare * 100)}% of their base contribution (with base spend-cut effects and walk-ins).
3. It is revisited at the week-5 and week-8 gates. In the downside (${n(downside.attendees)}) it is missed, and attendance is below 2025.

- The ${n(DEFAULT_PLAN.attendeeTarget)} target is a management stretch the current model does not reach. Closing the ${n(DEFAULT_PLAN.attendeeTarget - base.attendees)} gap needs better-than-assumed results from a scale gate; assumptions were not adjusted to close it.
- No probability is attached to any scenario because one season cannot support one.

## 2. City and audience

Bengaluru (assumed; the 2025 data names no city, so transferring its rates is itself an assumption).

- **Sourced:** Bengaluru Urban has 1,106 colleges, the most of any district, against 491 in Hyderabad and 475 in Pune (AISHE 2021-22) [S1, S2].
- **Derived estimate:** at the national average of about 735 students per college (3,14,59,092 / 42,825) [S3], that is roughly 8.1 lakh students. District enrolment itself was not retrieved; treat this as an order of magnitude.
- **Trade-off:** a dense college base also means competing fests. IIM Bangalore's Unmaad reported 35,000+ footfall (2021) [S7] and ran 27 Feb to 1 Mar in 2026 [S8]. Check the 2027 college and fest calendar before fixing 20-21 February.
- **Not verified:** venue, venue capacity, permissions, exam dates, ticket price (assumed free entry).

**Retargeting audience must be validated.** The ${n(DEFAULT_PLAN.bets.B5.audience)}-person audience is an expansion assumption: only ${n(m.identifiedPeople - m.walkIns - m.registeredPeople)} identified non-registrants were observed in 2025. Release ${r(6000)} first and the remaining ${r(DEFAULT_PLAN.bets.B5.incrementalBudget - 6000)} only after the platform confirms at least ${n(DEFAULT_PLAN.bets.B5.audience)} reachable, consented people. If only the observed 700 are reachable, B5 gives about ${n(retarget700.bet)} attendees and the base falls to ${n(retarget700.base)}.

${table(['Priority segment', 'Size', 'Why first', 'Bet'], [
    ['Confirmed registrants who may not show', `${n(m.confirmed - Math.round((hist.rates.confirmedShowRate / 100) * m.confirmed))} no-shows in 2025 (observed)`, 'Already acquired', 'B4'],
    ['Students at 60 additional colleges', `~${n(DEFAULT_PLAN.bets.B1.audience)} (derived)`, 'Groups attend together; best 2025 show-up', 'B1'],
    ['Friends of registrants', 'Via ~2,500 confirmed registrants', 'Lowest 2025 cost per attendee', 'B2'],
    ['Peers of campus ambassadors', `~${n(DEFAULT_PLAN.bets.B3.audience)} (assumption)`, 'Existing channel, payment tied to turnout', 'B3'],
    ['High-intent non-registrants', `~${n(DEFAULT_PLAN.bets.B5.audience)} (assumption; ${n(m.identifiedPeople - m.walkIns - m.registeredPeople)} identified in 2025)`, 'Showed intent, did not register', 'B5']
  ])}

## 3. 2025 benchmark (observed)

${table(['Campaign', 'Spend', 'Registrations', 'Attended', 'Show-up', 'Cost / attendee'],
    campaigns.map((c) => [c.name, r(c.spend), n(c.registeredPeople), n(c.registeredAttendees), `${c.showRate}%`, r(c.costPerAttendee)]))}

Total: ${r(m.spend)} net spend, ${n(m.registeredPeople)} registered, ${n(m.registeredAttendees)} registered attendees + ${n(m.walkIns)} walk-ins = ${n(m.verifiedAttendees)}.
Attribution is single-source and observational. A low cost per attendee does not prove the channel *caused* attendance, and average cost is not marginal cost.

## 4. Quantitative model

\`\`\`
attendees = Σ retained 2025 campaigns × (planned spend / 2025 spend) ^ elasticity   (only when spend is cut)
          + Σ bets: audience × reach × registration × show × (1 − overlap) × scenario multiplier
          + walk-ins × scenario multiplier
\`\`\`

${table(['Scenario assumption', 'Downside', 'Base', 'Stretch'], [
    ['Elasticity of attendance to cut spend', ...all.map((s) => String(s.assumptions.lossElasticity))],
    ['Bet performance multiplier', ...all.map((s) => `${s.assumptions.betMultiplier}×`)],
    ['Walk-in multiplier', ...all.map((s) => `${s.assumptions.walkInMultiplier}×`)]
  ])}

### Attendance bridge

${table(['Step', 'Downside', 'Base', 'Stretch'], [
    ['2025 verified attendees', ...all.map((s) => n(s.historicalAttendees))],
    ['Lost: Paid Social ₹93k→₹45k, Creator ₹59k→₹20k', ...all.map((s) => `−${n(s.lostFromSpendCuts)}`)],
    ['Walk-in change', ...all.map((s) => n(s.walkIns - s.walkInsHistorical))],
    ...BETS.map((b) => [`${b.id} ${b.name}`, ...all.map((s) => `+${n(s.bets.find((x) => x.id === b.id).netAttendees)}`)]),
    ['**Verified attendees**', ...all.map((s) => `**${n(s.attendees)}**`)],
    ['Registrations', ...all.map((s) => n(s.registrations))],
    ['Registration → attendance (excl. walk-ins)', ...all.map((s) => `${s.showRate}%`)],
    ['Peak-day visitors (not occupancy)', ...all.map((s) => n(s.peakDayVisitors))]
  ])}

Totals may differ from the sum of rounded rows by 1.

### Back-calculated upper-funnel requirements (base)

This column is **what would be required** to produce the base registrations at 2025 blended ratios. It is not a reach forecast. **Reach-days are non-unique**: the same person can be counted on many days and platforms.

${table(['Stage', '2025 (observed)', '2027 required (back-calculated)'], [
    ['Reach-days (non-unique)', n(m.reachDays), n(plan.funnel.reachDays)],
    ['Impressions', n(m.impressions), n(plan.funnel.impressions)],
    ['Clicks', n(m.clicks), n(plan.funnel.clicks)],
    ['Landing-page sessions', n(m.sessions), n(plan.funnel.sessions)],
    ['Identified people', n(m.identifiedPeople), n(plan.funnel.identifiedPeople)],
    ['Registration starts (events)', n(m.registrationStarts), n(plan.funnel.registrationStarts)],
    ['Completed registrations', n(m.registeredPeople), n(plan.funnel.registrations)],
    ['Confirmations', n(m.confirmed), n(plan.funnel.confirmations)],
    ['Verified attendees', n(m.verifiedAttendees), n(plan.funnel.attendees)]
  ])}

Conversion benchmarks: CTR ${hist.rates.ctr}%, sessions/clicks ${hist.rates.sessionRate}%, starts/sessions ${hist.rates.startRate}%, registrations/starts ${hist.rates.completionRate}% (mixed units), confirmation ${hist.rates.confirmationRate}%, registration→attendance ${hist.rates.showRate}%.
The base needs ${base.showRate}% registration→attendance versus ${hist.rates.showRate}% in 2025, because spend moves away from the two 50% show-up channels and no-show recovery adds attendees. This is the assumption to watch.

External sanity checks: 2025 no-show of ${Math.round((100 - hist.rates.showRate) * 100) / 100}% is close to the 28% free-event median [S4]. B4 assumes only 15% of reached no-shows are recovered, below the effect seen for healthcare reminders [S5], which may not transfer to festivals.

## 5. Budget, cost and capacity

${table(['Line', 'Budget'], [
    ...plan.coreLines.map((l) => [l.name, r(DEFAULT_PLAN.coreSpend[l.id])]),
    ...base.bets.map((b) => [`${b.id} ${b.name} (retained ${r(b.historicalBudget)} + new ${r(b.incrementalBudget)})`, r(b.historicalBudget + b.incrementalBudget)]),
    ['Reserve (released only on a scale trigger)', r(DEFAULT_PLAN.reserve)],
    ['**Total**', `**${r(base.budgetUsed)}**`]
  ])}

Blended cost per attendee: 2025 ${r(m.spend / m.verifiedAttendees)}; 2027 base ${r(base.costPerAttendee)}. B5's ₹20,000 is released in two tranches (₹6,000, then ₹14,000 after audience validation).
Team time (assumption): ${BETS.reduce((s, b) => s + b.personWeeks, 0)} person-weeks for the five bets over 12 weeks. Staff time and in-kind costs are outside the ₹3,00,000 media/programme budget.

**Daily visitor capacity (assumption: ${n(DEFAULT_PLAN.dailyCapacity)} unique external visitors per day) is not simultaneous occupancy.** Daily visitors counts everyone who enters during a day; occupancy is how many are inside at one moment and is what venue and fire-safety limits govern. The data has no exit scans, so occupancy cannot be estimated and **is not modelled**. Entry load is observable: the busiest 2025 hour was 11:00 on 12 April with 251 first-time-that-day entries. 2025 had 69.8% of its unique attendees on day 1 and 1,345 visitors on day 2 including returners. Peak day: ${n(base.peakDayVisitors)} base, ${n(stretch.peakDayVisitors)} stretch. Peak-day figures count first visits only; returners on day 2 add to day-2 totals, and internal students also use the venue. Get the licensed occupancy limit and gate throughput from the venue before accepting registrations beyond the base.

### Funding scale actions

Scale actions may use **only** the ${r(DEFAULT_PLAN.reserve)} reserve plus the unspent, uncommitted budget of lines the team has actually paused or completed. A "stop" signal releases nothing until the line is paused.

${table(['Scale action', 'Extra cost', 'Fundable from reserve alone?'], BETS.map((b) => [
    `${b.id} ${b.name}`, r(b.scaleCost), b.scaleCost === 0 ? 'Yes (no extra money)' : b.scaleCost <= DEFAULT_PLAN.reserve ? 'Yes, if it is the only one' : `No: needs ${r(b.scaleCost - DEFAULT_PLAN.reserve)} released from a paused line`]))}

All together they would need ${r(BETS.reduce((sum, b) => sum + b.scaleCost, 0))}. Fund in priority order; a blocked action waits. Scale-action gains are **not** included in the base or downside figures.

**Moving money mid-campaign** is capped at the source line's unspent and uncommitted budget, and is valued at current run-rate, not 2025. The 2025 what-if tool is for learning only and is labelled as not executable.

## 6. Prioritisation

Score = (net incremental attendees × confidence) ÷ (additional budget in ₹10,000 + person-weeks). Confidence and person-weeks are judgement calls.

${table(['Rank', 'Bet', 'Net', 'Confidence', 'Expected', 'Effort units', 'Score', 'Decision'],
    plan.prioritization.map((x) => [x.rank, `${x.id} ${x.name}`, n(x.netAttendees), x.confidence, n(x.expectedAttendees), x.effortUnits, x.score,
      x.rank <= 2 ? 'Double down' : x.id === 'B5' ? 'Smallest test; first to cut' : 'Invest with gates']))}

B1 ranks first and carries the largest contribution, so it gets the most new money. B4 is nearly as efficient but is capped by the size of the no-show pool. B5 is the first to cut.

### Rejected or deprioritised

${table(['Idea', 'Reason'], plan.rejected.map((x) => [x.idea, x.reason]))}

## 7. The five bets

${betSections}

## 8. Experiments, reach and decision rules

### Experiment arms versus full rollout

The plan of record **includes** the control arms, so their forgone attendance is deducted.

${table(['Bet', 'Experiment arm', 'Reach rate applies to', 'Plan of record', 'If rolled out to everyone from day one'], [
    ['B2 referrals', '50% get share link only for weeks 4-7; then all get the reward', 'All registrants invited to share', n(bet('B2').netAttendees), n(bet('B2').fullRolloutNet)],
    ['B3 ambassadors', '50% on fixed stipend for weeks 3-6; then all on performance pay', 'All reachable peers', n(bet('B3').netAttendees), n(bet('B3').fullRolloutNet)],
    ['B4 no-show', '20% permanent holdout', 'The 80% treatment arm (holdout excluded)', n(bet('B4').netAttendees), n(bet('B4').fullRolloutNet)],
    ['B5 retargeting', '20% permanent ad holdout', 'The 80% exposed arm: the 70% does **not** include the holdout', n(bet('B5').netAttendees), n(bet('B5').fullRolloutNet)]
  ])}

B2 and B3 exposure = (pilot weeks × treatment share + remaining weeks) / active weeks = (4 × 0.5 + 5) / 9 = 77.8%. This **assumes** impact accrues evenly across the nine active weeks and that the scale rule passes. If it fails, the contribution after week 6-7 is not there either. B1 has no holdout: its second wave starts three weeks later and is assumed to perform like the first.

**No-show allocation and reach are separate steps.** The 80/20 split decides who may be messaged; the 80% reach rate is the share of the treatment arm who can actually be reached. Both apply:

| Step | People |
|---|---|
| Expected confirmed no-shows (2025 level) | ${n(DEFAULT_PLAN.bets.B4.audience)} |
| In treatment arm (80%; the 20% holdout gets nothing) | ${n(DEFAULT_PLAN.bets.B4.audience * DEFAULT_PLAN.bets.B4.treatmentShare)} |
| Reachable (80% of treatment) | ${n(bet('B4').reached)} |
| Recovered (15% of reached) | ${n(bet('B4').netAttendees)} |

Power: ${n(plan.experimentPower.treatment)} treated vs ${n(plan.experimentPower.holdout)} held out, baseline confirmed show-up ${plan.experimentPower.baselineRatePct}%. At 80% power it detects about ${plan.experimentPower.minimumDetectableLiftPoints} points; the plan assumes ${plan.experimentPower.plannedLiftPoints}. **The test will probably be inconclusive if the true effect is as planned.** It can rule out large harm or large gain only. The holdout also costs attendance (about 14 people at these assumptions); that is the price of keeping a comparison group. The other tests are smaller still and are directional decision aids, not proof.

**When signals conflict, apply in this order:**

${plan.precedence.join('\n')}

Boundaries: "stop" is checked first, then "scale"; every other value is "change", so no value falls in two bands or none.

Ad spend check for B5: ₹20,000 at ₹250-800 retargeting CPM [S6] buys 25,000-80,000 impressions on about 2,000 people (12-40 each over 7 weeks). Cap frequency and check the platform's minimum audience size.

## 9. Sensitivity of the base case

${table(['Change', 'Base attendees', 'Difference', 'Still ≥ 2,200 commitment?'], sensitivity(ds))}

## 10. Timeline and decision calendar (assumed dates)

${table(['Week', 'Starts', 'Actions', 'Decision gate'], [
    ['1-2', '30 Nov 2026', 'Confirm venue and capacity; consent and tracking; recruit ambassadors; shortlist colleges', 'Go/no-go on date'],
    ['3', '14 Dec 2026', 'B1 wave 1; B5 audience build with ₹6,000 tranche only', 'Validate B5 audience before the ₹14,000 tranche'],
    ['4', '21 Dec 2026', 'B2 launch (exam and holiday risk)', ''],
    ['5-6', '28 Dec 2026', 'B1 wave 2', 'B1 and B3 scale/change/stop'],
    ['7-8', '11 Jan 2027', 'B4 consent and templates; B5 review', 'B2 and B5 gate; fund scale actions only as above'],
    ['9-10', '25 Jan 2027', 'Reallocate from stopped lines', 'Forecast vs 2,200 (conditional) / 2,400'],
    ['11-12', '8 Feb 2027', 'B4 sends; waitlist release; entry slots', 'Capacity check'],
    ['Event', '20 Feb 2027', 'Verified check-in', ''],
    ['13', '22 Feb 2027', 'Pay bounties; read holdouts', 'Post-mortem']
  ])}

## Sources

${SOURCES.map(([id, title, url]) => `- **${id}** ${title}. ${url}`).join('\n')}

Sources were retrieved on 27 November 2026. The AISHE report PDF on education.gov.in refused automated access, so district counts rest on press coverage [S1, S2].
`
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  fs.writeFileSync(path.join(root, 'STRATEGY.md'), buildReport())
  console.log('STRATEGY.md written')
}
