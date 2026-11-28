// Deterministic analyst used when no LLM key is configured (or the provider fails).
// It is rule-based: it recognises a fixed set of question types, calls the same
// tools as the LLM, and says so when it cannot answer. It is NOT a language model.
import { addDays } from '../analytics/engine.js'

const inr = (n) => (n === null || n === undefined ? 'n/a' : `INR ${Math.round(n).toLocaleString('en-IN')}`)
const num = (n) => (n === null || n === undefined ? 'n/a' : Number(n).toLocaleString('en-IN'))
const pc = (n) => (n === null || n === undefined ? 'n/a' : `${n}%`)

const ALIASES = {
  C01: ['campus ambassador', 'ambassador'],
  C02: ['paid social', 'social ads', 'instagram', 'meta ads'],
  C03: ['creator', 'influencer'],
  C04: ['college partner', 'partnership'],
  C05: ['referral'],
  C06: ['organic', 'search'],
  C07: ['community']
}

const METRICS = [
  { key: 'costPerAttendee', words: ['cost per attendee', 'cpa', 'acquisition cost', 'cheapest', 'expensive', 'efficient', 'cost-effective', 'roi'], label: 'cost per verified attendee', format: inr, lowerIsBetter: true },
  { key: 'costPerRegistration', words: ['cost per registration', 'cpr', 'cost per sign'], label: 'cost per registration', format: inr, lowerIsBetter: true },
  { key: 'showRate', words: ['show rate', 'show-up', 'show up', 'attendance rate', 'attendance conversion', 'turnout', 'no-show', 'no show'], label: 'show-up rate', format: pc },
  { key: 'ctr', words: ['ctr', 'click-through', 'click through'], label: 'click-through rate', format: pc },
  { key: 'confirmationRate', words: ['confirmation rate'], label: 'confirmation rate', format: pc },
  { key: 'spend', words: ['spend', 'spent', 'budget', 'cost'], label: 'net spend', format: inr },
  { key: 'registeredPeople', words: ['registration', 'sign up', 'signup', 'sign-up'], label: 'registrations', format: num },
  { key: 'registeredAttendees', words: ['attendee', 'attendance', 'attended', 'footfall'], label: 'verified attendees', format: num },
  { key: 'identifiedPeople', words: ['identified', 'lead'], label: 'identified people', format: num },
  { key: 'clicks', words: ['click'], label: 'clicks', format: num },
  { key: 'impressions', words: ['impression'], label: 'impressions', format: num },
  { key: 'reachDays', words: ['reach'], label: 'reach-days (not unique people)', format: num }
]

const UNSUPPORTED = [
  [/sponsor/, 'Sponsorship data is not part of the Attendee Growth dataset.'],
  [/revenue|ticket (price|sale)|profit/, 'There is no revenue or ticketing data.'],
  [/weather|rain/, 'There is no weather data.'],
  [/gender|\b(fe)?males?\b|\bwom[ae]n\b|\bm[ae]n\b|\bboys?\b|\bgirls?\b|\bage(d|s)?\b|demograph|income|religion|caste|year of study|first.years?|final.years?|engineering students|medical students|\bdegree\b|hostel/, 'The dataset has no demographic or academic attributes.'],
  [/which college|college names?|students? from|which (city|state)/, 'Records do not say which college or city an attendee came from.'],
  [/satisf|nps|feedback|rating|enjoy|sentiment/, 'There is no survey or feedback data.'],
  [/competitor|other fest/, 'There is no competitor data.'],
  [/which (creative|ad|post|video)|creative performance/, 'Marketing data is daily per campaign; individual creatives are not recorded.'],
  [/device|browser|hour of day|time of day.*click/, 'That dimension is not recorded for marketing activity.'],
  [/lifetime value|retention|repeat next year/, 'There is only one season of data, so retention cannot be measured.']
]

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

export function findCampaigns(text) {
  const q = text.toLowerCase()
  const found = []
  for (const [id, words] of Object.entries(ALIASES)) {
    const positions = words.map((w) => q.indexOf(w)).filter((i) => i >= 0)
    const code = q.indexOf(id.toLowerCase())
    if (code >= 0) positions.push(code)
    if (positions.length) found.push({ id, at: Math.min(...positions) })
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.id)
}

function findMetric(text) {
  return METRICS.find((m) => m.words.some((w) => text.includes(w))) || null
}

function findDate(text) {
  const iso = text.match(/\b(20\d\d-\d\d-\d\d)\b/)
  if (iso) return iso[1]
  const match = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.join('|')})\\b|\\b(${MONTHS.join('|')}) (\\d{1,2})\\b`))
  if (!match) return null
  const day = Number(match[1] || match[4])
  const month = MONTHS.indexOf(match[2] || match[3]) + 1
  return `2025-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function findAmount(text) {
  const match = text.replace(/,/g, '').match(/(?:₹|inr|rs\.?)?\s?(\d+(?:\.\d+)?)\s?(k\b|thousand|lakh)?/gi) || []
  for (const piece of match) {
    const parts = piece.match(/(\d+(?:\.\d+)?)\s?(k|thousand|lakh)?/i)
    const scale = /lakh/i.test(parts[2] || '') ? 100000 : parts[2] ? 1000 : 1
    const value = Number(parts[1]) * scale
    if (value >= 500 && !(value >= 2024 && value <= 2028 && scale === 1)) return value
  }
  return null
}

const INTENTS = [
  ['createTask', /\b(create|add|make|set up|log)\b.*\b(task|action item|to-?do)\b|\bturn (this|that|it) into\b/],
  ['listTasks', /\btasks?\b|overdue|action items?|who owns/],
  ['causal', /\bcaus(e|ed|al)\b|incremental|\bprove\b|because of|impact of|would .* have (attended|registered)/],
  ['reallocate', /feasible|executable|actually move|can we move|reallocat|\bmove\b|\bshift\b|transfer|\bcut\b|what if|what-if|put .* into|invest .* in/],
  ['definition', /how (is|are|do you) .*(calculat|defin|comput|measur|count)|definition|what does .* mean|methodology|attribution|duplicat|exclude/],
  ['operational', /forecast|project(ed|ion)|on track|operational|this (year|edition)|next (year|edition|fest)|pacing|current campaign|2027/],
  ['strategy', /strateg|\bbets?\b|stretch|scenario|downside|prioriti|should we (invest|focus)|2,?400|2,?700|threshold/],
  ['compare', /compare|\bversus\b|\bvs\.?\b|difference between|better than/],
  ['rank', /\b(best|worst|highest|lowest|most|least|top|bottom|rank|cheapest|expensive|strongest|weakest)\b/],
  ['diagnose', /why|diagnos|bottleneck|underperform|problem|issue|fix|improve|losing|drop.?off|struggl|what should (we|i) (do|stop|scale)|recommend/],
  ['trend', /trend|over time|weekly|week by week|growth over|changed? (since|over)|by month/],
  ['summary', /summar|overall|overview|how (did|are) we|status|performance|snapshot|dashboard/],
  ['metric', /how (many|much)|what (is|was|were|are)|show me|tell me|total|number of|walk.?in|cancel|waitlist|confirm|attend|registr|budget|spend|identified|reach|impression|click|session|target|gap|short|conver/]
]

const matchOperational = (rows, id) => rows.find((c) => ALIASES[id]?.some((a) => c.name.toLowerCase().includes(a)))
const signed = (v) => (v >= 0 ? `+${v}` : String(v))

function describeFeasible(f) {
  if (!f.applied) return `Executable now: no. ${f.reason}`
  const s = f.scenarios
  return [
    f.blockedDestination?.reason,
    `${f.executable ? 'Executable now' : 'Not recommended'}: move ${inr(f.applied)} from ${f.from.name} to ${f.to.name} (${inr(f.from.available)} is unspent and uncommitted).`,
    `• Modelled at current run-rate: base ${signed(s.base.net)} attendees (downside ${signed(s.downside.net)}, upside ${signed(s.upside.net)})`,
    `• Edits on the Campaigns tab: ${f.edits.map((e) => `${e.name} planned ${inr(e.plannedBudgetFrom)} → ${inr(e.plannedBudgetTo)}`).join('; ')}`,
    f.alternatives?.length ? `• Other destinations (base): ${f.alternatives.map((a) => `${a.name} ${signed(a.netBase)}`).join(', ')}` : null,
    f.reason,
    f.cautions?.length ? `• Check first: ${f.cautions.join(' ')}` : null
  ].filter(Boolean).join('\n')
}

const detectIntent = (text) => INTENTS.find(([, re]) => re.test(text))?.[0] || null

/** Recover conversational context from earlier user turns. */
function contextFrom(history) {
  let campaigns = []
  let intent = null
  let metric = null
  let asOf = null
  for (const turn of history.filter((m) => m.role === 'user')) {
    const q = turn.text.toLowerCase()
    const found = findCampaigns(q)
    if (found.length) campaigns = found
    intent = detectIntent(q) || intent
    metric = findMetric(q) || metric
    asOf = findDate(q) || asOf
  }
  // Answers such as "Creator Partners is weakest" establish the subject too.
  const lastAnswer = [...history].reverse().find((m) => m.role === 'assistant')
  const answerCampaigns = lastAnswer ? findCampaigns(lastAnswer.text.split('\n')[0]) : []
  return { campaigns, intent, metric, asOf, answerCampaigns }
}

export async function answerDeterministically({ question, history = [], runner, context = {} }) {
  const q = question.toLowerCase().trim()
  const prior = contextFrom(history)
  const isFollowUp = history.some((m) => m.role === 'user') &&
    /^(and|what about|how about|why|so|then|also)\b|\b(it|its|that|them|their|those|this one)\b/.test(q)

  const unsupported = UNSUPPORTED.find(([re]) => re.test(q))
  if (unsupported) {
    return { text: `I can't answer that from the available data. ${unsupported[1]}\nTo answer it you would need to collect that field (for example at registration or in a post-event survey).` }
  }

  let intent = detectIntent(q)
  let campaigns = findCampaigns(q)
  let metric = findMetric(q)
  const asOf = findDate(q) || (isFollowUp ? prior.asOf : null)

  if (isFollowUp) {
    if (!campaigns.length) campaigns = prior.answerCampaigns.length ? prior.answerCampaigns : prior.campaigns
    if (/^(and |so |then )?(what|how) about/.test(q) && prior.intent) {
      intent = prior.intent
      if (prior.intent === 'compare' && campaigns.length === 1 && prior.campaigns[0] !== campaigns[0]) campaigns = [prior.campaigns[0], campaigns[0]]
    }
    if (!metric && /\b(it|its|that|them|their)\b|about/.test(q)) metric = prior.metric
    if (!intent) intent = metric ? 'metric' : campaigns.length ? 'diagnose' : null
  }
  // A question made only of campaign names continues the previous topic.
  if (!intent && campaigns.length) intent = campaigns.length > 1 ? 'compare' : 'diagnose'
  if (intent === 'metric' && !metric && !/walk|cancel|waitlist|confirm|session|target|gap|short|conver/.test(q)) intent = null

  if (asOf && asOf < '2025-01-15') {
    return { text: `The dataset starts on 15 January 2025, so there is nothing to report for ${asOf}.` }
  }
  const date = asOf || context.asOf || undefined
  const dated = date ? { asOf: date } : {}

  const table = async () => (await runner.run('get_campaign_performance', dated))
  const nameOf = (rows, id) => rows.find((r) => r.campaignId === id)?.name || id

  switch (intent) {
    case 'createTask': {
      let target = campaigns[0] || prior.answerCampaigns[0] || prior.campaigns[0]
      const { campaigns: operational, asOf: reportingDate } = await runner.run('get_operational_status')
      const diagnosis = await runner.run('diagnose_campaigns', dated)
      if (!target && !operational.some((c) => c.flags.length)) target = diagnosis.worst?.campaignId
      const historical = diagnosis.campaigns.find((c) => c.campaignId === target)
      const aliasHit = (c) => target && ALIASES[target].some((a) => c.name.toLowerCase().includes(a))
      const flagged = operational.find((c) => aliasHit(c)) || (!target ? operational.find((c) => c.flags.length) : null)
      const subject = historical?.name || flagged?.name || 'the campaign'
      const evidence = [
        flagged?.flags.length ? `Operational: ${flagged.flags.join('; ')}.` : null,
        historical ? `2025 (as of ${diagnosis.asOf}): cost per ${diagnosis.attendanceKnown ? 'attendee' : 'registration'} ${inr(diagnosis.attendanceKnown ? historical.costPerAttendee : historical.costPerRegistration)} (${historical.costIndex}x portfolio)${historical.weakestStage ? `, weakest stage ${historical.weakestStage.label}` : ''}.` : null
      ].filter(Boolean).join(' ')
      const due = addDays(reportingDate, 7)
      await runner.run('propose_task', {
        title: `Review and fix ${subject}`.slice(0, 160),
        description: `${evidence} Action: pause further spend increases, test one change to the weakest stage for 7 days, then scale, change or stop.`.slice(0, 2000),
        priority: 'High',
        owner: flagged?.owner || 'Growth Team',
        dueDate: due,
        campaignId: flagged?.id || ''
      })
      return { text: `I drafted a task for ${subject}. Nothing is saved yet: review it below and press "Confirm and create".\nEvidence: ${evidence || 'no campaign-specific evidence available.'}` }
    }

    case 'listTasks': {
      const { tasks } = await runner.run('list_tasks')
      if (!tasks.length) return { text: 'There are no tasks saved yet.' }
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10)
      let list = tasks
      if (q.includes('overdue')) list = tasks.filter((t) => t.dueDate && t.dueDate < today && t.status !== 'Completed')
      else if (/open|pending|outstanding/.test(q)) list = tasks.filter((t) => t.status !== 'Completed')
      if (!list.length) return { text: `No tasks match. ${tasks.length} task(s) exist in total.` }
      return { text: `${list.length} task(s):\n${list.slice(0, 10).map((t) => `• ${t.title} — ${t.status}, ${t.priority}, owner ${t.owner || 'unassigned'}, due ${t.dueDate || 'not set'}${t.campaignName ? `, ${t.campaignName}` : ''}`).join('\n')}` }
    }

    case 'causal': {
      const { campaigns: rows } = await table()
      const row = rows.find((r) => r.campaignId === campaigns[0])
      return { text: `The data cannot establish causal or incremental impact. ${row ? `${row.name} is credited with ${num(row.registeredAttendees)} attendees at ${inr(row.costPerAttendee)} each, but ` : ''}attribution is single-source (the campaign recorded on the registration), there is no control group or holdout, and no person is linked to more than one campaign.\nSome of these people might have attended anyway. To measure lift, hold out a random share of an audience (as in the no-show recovery experiment) or stagger a campaign across matched colleges.` }
    }

    case 'reallocate': {
      const { campaigns: rows } = await table()
      const amount = findAmount(q)
      const { campaigns: operational } = await runner.run('get_operational_status')
      const wantsHistory = /historic|2025|last year/.test(q)
      // Asked what can really be done now.
      if (operational.length && (!amount || /feasible|executable|actually|available/.test(q))) {
        const source = campaigns[0] ? matchOperational(operational, campaigns[0]) : null
        const dest = campaigns[1] ? matchOperational(operational, campaigns[1]) : null
        const feasible = await runner.run('check_feasible_reallocation', {
          ...(source ? { fromId: source.id } : {}), ...(dest ? { toId: dest.id } : {}), ...(amount ? { amount } : {})
        })
        return { text: describeFeasible(feasible) }
      }
      const ids = campaigns.length >= 2 ? campaigns : [...new Set([...prior.campaigns, ...campaigns])]
      let fromId = ids[0]
      let toId = ids[1]
      if (/\b(to|into)\b.*\bfrom\b/.test(q) && campaigns.length >= 2) [fromId, toId] = [campaigns[1], campaigns[0]]
      if (!amount) return { text: 'Tell me the amount and the two campaigns, for example: "Move INR 20,000 from Creator Partners to College Partnerships".' }
      if (!fromId || !toId) {
        const diagnosis = await runner.run('diagnose_campaigns', dated)
        const only = campaigns[0]
        if (/cut|reduce/.test(q) && only) { fromId = only; toId = diagnosis.best.campaignId } else if (only) { toId = only; fromId = diagnosis.worst.campaignId } else { fromId = diagnosis.worst.campaignId; toId = diagnosis.best.campaignId }
      }
      let sim
      try {
        sim = await runner.run('simulate_reallocation', { fromId, toId, amount })
      } catch (error) {
        return { text: `I can't simulate that: ${error.message}.` }
      }
      const s = sim.scenarios
      const source = operational.length && !wantsHistory ? matchOperational(operational, fromId) : null
      const history = `Historical what-if (2025 data, not an instruction): moving ${inr(sim.amount)} from ${nameOf(rows, fromId)} to ${nameOf(rows, toId)}:
• Base: lose ~${s.base.lost}, gain ~${s.base.gained}, net ${signed(s.base.net)} attendees; downside ${signed(s.downside.net)}, upside ${signed(s.upside.net)}
These rest on assumed response elasticities, not measured lift. ${sim.warnings[0]}`
      if (!source) return { text: history }
      // With live operational data, lead with what can actually be done.
      const dest = matchOperational(operational, toId)
      const feasible = await runner.run('check_feasible_reallocation', { fromId: source.id, ...(dest ? { toId: dest.id } : {}), amount })
      const refusal = feasible.exceedsAvailable ? `${inr(amount)} is NOT possible now: only ${inr(feasible.from.available)} is left in ${source.name}.\n` : ''
      return { text: `${refusal}${describeFeasible(feasible)}\n\nFor reference only. ${history}` }
    }

    case 'definition': {
      const { definitions, dataQuality } = await runner.run('get_definitions')
      if (/attribut/.test(q)) return { text: definitions.attribution }
      if (/duplicat/.test(q)) return { text: `Records with the same stable source ID count once. Removed: ${Object.entries(dataQuality.duplicateRowsRemoved).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ')}.` }
      if (/exclude|internal|staff|test/.test(q)) return { text: `External metrics exclude these identities: ${Object.entries(dataQuality.excludedIdentities).map(([k, v]) => `${v} ${k}`).join(', ')}.` }
      const key = metric?.key === 'registeredAttendees' ? 'verifiedAttendees' : metric?.key
      if (/walk/.test(q)) return { text: definitions.walkIns }
      if (/conversion/.test(q)) return { text: definitions.conversion }
      if (key && definitions[key]) return { text: `${metric.label}: ${definitions[key]}` }
      return { text: `Key definitions:\n• ${definitions.verifiedAttendees}\n• ${definitions.conversion}\n• ${definitions.attribution}` }
    }

    case 'operational': {
      const op = await runner.run('get_operational_status')
      if (!op.campaigns.length) {
        const base = op.planScenarios.find((s) => s.key === 'base')
        return { text: `No operational campaigns are saved yet, so there is no live forecast. The plan model's base case is ${num(base.attendees)} attendees against a target of ${num(op.targets.attendance)}. That is an assumption-based plan, not a result.` }
      }
      const flagged = op.campaigns.filter((c) => c.flags.length)
      return { text: `Operational view as of ${op.asOf} (${op.dataNotice})\n• Registrations ${num(op.totals.registrations)} of ${num(op.targets.registrations)}; spend ${inr(op.totals.actualSpend)} of ${inr(op.targets.budget)}\n• Run-rate forecast: ${num(op.forecast.attendance)} attendees vs internal target ${num(op.targets.attendance)} (external commitment ${num(op.targets.commitment)}, stretch ${num(op.targets.stretch)})\n${flagged.length ? `Needs attention:\n${flagged.map((c) => `• ${c.name}: ${c.verdict} — ${c.flags.join('; ')}`).join('\n')}` : 'No campaign is currently flagged.'}\nThe forecast is a run-rate heuristic, not a statistical prediction.` }
    }

    case 'strategy': {
      const plan = await runner.run('get_growth_plan')
      const bet = plan.bets.find((b) => {
        const alias = { B1: /partner/, B2: /referral/, B3: /ambassador/, B4: /no.?show|recovery|reminder/, B5: /retarget/ }[b.id]
        return alias.test(q)
      })
      if (bet) {
        const result = plan.scenarios.find((s) => s.key === 'base').bets.find((b) => b.id === bet.id)
        return { text: `${bet.name} (assumption-based): ~${result.netAttendees} net attendees for ${inr(result.incrementalBudget)} extra.\n• Test: ${bet.experiment}\n• Scale: ${bet.scale}\n• Change: ${bet.change}\n• Stop: ${bet.stop}` }
      }
      return { text: `Plan scenarios (assumption-based):\n${plan.scenarios.map((s) => `• ${s.label}: ${num(s.attendees)} attendees, ${num(s.registrations)} registrations`).join('\n')}\nPriority order: ${plan.prioritization.map((p) => `${p.rank}. ${p.name} (score ${p.score})`).join('; ')}.${plan.warnings.length ? `\nWarnings: ${plan.warnings.join(' ')}` : ''}` }
    }

    case 'compare': {
      const { asOf: at, campaigns: rows } = await table()
      const ids = campaigns.length >= 2 ? campaigns : [...new Set([...campaigns, ...prior.campaigns])]
      if (ids.length < 2) return { text: 'Name two campaigns to compare, for example "Compare Paid Social with College Partnerships".' }
      const picked = ids.slice(0, 3).map((id) => rows.find((r) => r.campaignId === id))
      const line = (label, key, format) => `• ${label}: ${picked.map((r) => `${r.name} ${format(r[key])}`).join(' | ')}`
      return { text: `${picked.map((r) => r.name).join(' vs ')} (snapshot ${at}):\n${[line('Spend', 'spend', inr), line('Registrations', 'registeredPeople', num), line('Attendees', 'registeredAttendees', num), line('Show-up', 'showRate', pc), line('Cost per attendee', 'costPerAttendee', inr), line('CTR', 'ctr', pc)].join('\n')}\nSingle-source attribution: this compares association, not incremental effect.` }
    }

    case 'rank': {
      const { asOf: at, campaigns: rows } = await table()
      const m = metric || METRICS[0]
      const known = rows.filter((r) => r[m.key] !== null && r[m.key] !== undefined)
      if (!known.length || (['costPerAttendee', 'showRate', 'registeredAttendees'].includes(m.key) && known.every((r) => !r.registeredAttendees))) {
        return { text: `At ${at} the event had not happened, so ${m.label} is not available yet.` }
      }
      const wantsLow = /\b(lowest|least|bottom|cheapest)\b/.test(q)
      const wantsBad = /\b(worst|weakest)\b/.test(q)
      let ascending = wantsLow
      if (wantsBad) ascending = !m.lowerIsBetter
      else if (/\b(best|strongest|efficient|top)\b/.test(q) && m.lowerIsBetter) ascending = true
      else if (/expensive/.test(q)) ascending = false
      const sorted = [...known].sort((a, b) => (ascending ? a[m.key] - b[m.key] : b[m.key] - a[m.key]))
      return { text: `${sorted[0].name} ${ascending ? 'is lowest' : 'is highest'} on ${m.label}: ${m.format(sorted[0][m.key])} (snapshot ${at}).\n${sorted.map((r, i) => `${i + 1}. ${r.name} — ${m.format(r[m.key])}`).join('\n')}` }
    }

    case 'diagnose': {
      const diagnosis = await runner.run('diagnose_campaigns', dated)
      const target = campaigns.length ? diagnosis.campaigns.find((c) => c.campaignId === campaigns[0]) : diagnosis.campaigns.find((c) => c.campaignId === diagnosis.worst?.campaignId)
      if (!target) return { text: 'There is not enough data at this snapshot to diagnose a campaign.' }
      const gaps = target.weakStages.slice(0, 3).map((s) => `• ${s.label}: ${s.value}% vs portfolio ${s.benchmark}%`)
      const best = diagnosis.campaigns.find((c) => c.campaignId === diagnosis.best.campaignId)
      const lost = target.lostAttendeesVsPortfolio
      let drivers = ''
      if (/\bwhy\b|driv|reason/.test(q) && diagnosis.attendanceKnown && target.costPerRegistration) {
        const show = target.stages.find((s) => s.key === 'showRate')
        drivers = `
Arithmetic drivers: cost per registration ${inr(target.costPerRegistration)} vs portfolio ${inr(diagnosis.portfolio.costPerRegistration)} (${(target.costPerRegistration / diagnosis.portfolio.costPerRegistration).toFixed(2)}x)${show ? `, and each registration turned into attendance at ${show.index}x the portfolio rate` : ''}. Cost per attendee is the first divided by the second.`
      }
      const advice = target.verdict.startsWith('reduce')
        ? `Reduce spend and test a fix before restoring it. Compare alternatives, e.g. "move INR 20000 from ${target.name} to ${best.name}".`
        : target.verdict.startsWith('fix') ? 'Add confirmation and reminder steps for these registrants before buying more volume.'
          : target.verdict.startsWith('scale') ? 'Scale in a small tranche and watch cost per registration, since extra spend is unlikely to perform like the average.'
            : 'Keep as is and monitor.'
      return { text: `${target.name}: ${target.verdict}. Cost per ${diagnosis.attendanceKnown ? 'attendee' : 'registration'} ${inr(diagnosis.attendanceKnown ? target.costPerAttendee : target.costPerRegistration)}, ${target.costIndex}x the portfolio (snapshot ${diagnosis.asOf}).\n${gaps.length ? gaps.join('\n') : '• No funnel stage is more than 10% below the portfolio.'}${lost ? `\n• At the portfolio show-up rate it would have had about ${lost} more attendees.` : ''}${drivers}\nSuggested action: ${advice}\nThis shows where it differs, not why; the data has no creative, audience or survey detail to prove a cause.` }
    }

    case 'trend': {
      const { series } = await runner.run('get_trends', { ...dated, granularity: 'week', ...(campaigns.length ? { campaignIds: [campaigns[0]] } : {}) })
      const step = Math.max(1, Math.ceil(series.length / 7))
      const sampled = series.filter((_, i) => i % step === 0 || i === series.length - 1)
      return { text: `Cumulative trend${campaigns.length ? ` for ${campaigns[0]}` : ''}:\n${sampled.map((p) => `• ${p.date}: ${num(p.registrations)} registrations, ${num(p.attendees)} attendees, ${inr(p.spend)} spend`).join('\n')}` }
    }

    case 'summary':
    case 'metric': {
      const input = { ...dated, ...(campaigns.length ? { campaignIds: [campaigns[0]] } : {}) }
      const o = await runner.run('get_historical_overview', input)
      const m = o.metrics
      const scope = `${campaigns.length ? `${campaigns[0]} only, ` : ''}as of ${o.filters.asOf}`
      const goal = (key) => o.targets.items.find((i) => i.key === key)
      const goalText = (key) => {
        const g = goal(key)
        return g ? ` Target ${num(g.target)}: ${g.met ? 'met' : `short by ${num(g.gap)}`}.` : ''
      }
      const caveat = !o.eventOccurred ? ' The event had not happened by this date, so attendance is zero.' : ''
      if (intent === 'summary') {
        return { text: `CampusFest 2025 ${scope}:\n• Identified ${num(m.identifiedPeople)}; registered ${num(m.registeredPeople)}; confirmed ${num(m.confirmed)}\n• Verified attendees ${num(m.verifiedAttendees)} (${num(m.walkIns)} walk-ins); registration-to-attendance ${pc(o.rates.showRate)}\n• Net spend ${inr(m.spend)}${o.targets.budget ? ` of ${inr(o.targets.budget.budget)}` : ''}${goal('attendance') ? `\n• Attendance ${goal('attendance').met ? 'met target' : `was ${goal('attendance').gap} short of ${num(goal('attendance').target)}`}` : ''}${caveat}` }
      }
      if (/walk/.test(q)) return { text: `${num(m.walkIns)} external walk-ins (attended with no registration), ${scope}.${caveat}` }
      if (/cancel|waitlist/.test(q)) return { text: `Latest status ${scope}: ${num(m.cancelled)} cancelled, ${num(m.waitlisted)} waitlisted, ${num(m.interested)} interested, ${num(m.confirmed)} confirmed.` }
      if (/confirm/.test(q) && metric?.key !== 'registeredAttendees') return { text: `${num(m.confirmed)} confirmed registrations (${pc(o.rates.confirmationRate)}), ${scope}. Confirmed registrants showed up at ${pc(o.rates.confirmedShowRate)}.` }
      if (/session/.test(q)) return { text: `${num(m.sessions)} landing-page sessions (anonymous, includes repeats), ${scope}.` }
      if (/conversion|rate/.test(q) && (!metric || ['showRate', 'registeredAttendees', 'registeredPeople'].includes(metric.key))) return { text: `Registration-to-attendance conversion is ${pc(o.rates.showRate)}: ${num(m.registeredAttendees)} of ${num(m.registeredPeople)} registered people attended, ${scope}.${caveat}` }
      if (/budget|spend|spent|left|remaining/.test(q)) return { text: `Net marketing spend ${inr(m.spend)} ${scope}.${o.targets.budget ? ` Budget ${inr(o.targets.budget.budget)}; ${inr(o.targets.budget.remaining)} unspent (${pc(o.targets.budget.utilization)} used).` : ''}` }
      if (/target|gap|short/.test(q) && (!metric || metric.key === 'registeredAttendees')) return { text: `Attendance: ${num(m.verifiedAttendees)} verified external attendees, ${scope}.${goalText('attendance')}${caveat}` }
      if (metric?.key === 'registeredAttendees') return { text: `${num(m.verifiedAttendees)} verified external attendees (${num(m.registeredAttendees)} registered, ${num(m.walkIns)} walk-ins), ${scope}.${goalText('attendance')}${caveat}` }
      if (metric?.key === 'registeredPeople') return { text: `${num(m.registeredPeople)} external people registered, ${scope}.${goalText('registrations')}` }
      if (metric?.key === 'identifiedPeople') return { text: `${num(m.identifiedPeople)} identified external people, ${scope}.${goalText('identified')}` }
      if (metric) {
        const value = m[metric.key] ?? o.rates[metric.key]
        return { text: `${metric.label}: ${metric.format(value)}, ${scope}.` }
      }
      return { text: `${num(m.verifiedAttendees)} verified attendees and ${num(m.registeredPeople)} registered people, ${scope}.${goalText('attendance')}` }
    }

    default:
      return { text: "I can't answer that reliably. In rule-based mode I handle: funnel metrics and snapshots by date, campaign comparisons and rankings, bottleneck diagnosis, budget what-ifs, definitions, the operational forecast, the growth plan and tasks. If your question needs other data, it is not in this dataset." }
  }
}
