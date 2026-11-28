// Tools shared by the LLM providers and the deterministic fallback. Every tool
// re-reads the store, so answers always reflect the latest saved data.
// There is deliberately NO tool that creates a task: the model can only propose,
// and only the user's confirmation endpoint writes.
import {
  campaignTable, diagnose, snapshot, simulateReallocation, targetProgress, trends, dataQuality
} from '../analytics/engine.js'
import { operationalOverview, feasibleReallocation } from '../analytics/planning.js'
import { DEFINITIONS } from '../analytics/definitions.js'
import { computePlan } from '../strategy/model.js'
import { validateTask, validateSettings } from '../validation.js'
import { newId } from '../store.js'

const dateProp = { type: 'string', description: 'YYYY-MM-DD (Asia/Kolkata, end of day). Omit to use the dashboard selection.' }
const idsProp = { type: 'array', items: { type: 'string' }, description: 'Historical campaign ids C01..C07. Omit for all.' }

const schema = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false })

export const TOOL_DEFINITIONS = [
  { name: 'get_historical_overview', description: 'CampusFest 2025 funnel metrics, rates, targets versus actuals, budget and daily attendance at a snapshot date.', schema: schema({ asOf: dateProp, from: dateProp, campaignIds: idsProp }) },
  { name: 'get_campaign_performance', description: 'Per-campaign 2025 funnel, spend, cost per registration and per attendee. Use for comparisons and rankings.', schema: schema({ asOf: dateProp, from: dateProp }) },
  { name: 'diagnose_campaigns', description: 'Stage-by-stage comparison of each 2025 campaign with the portfolio, weakest stage and verdict.', schema: schema({ asOf: dateProp }) },
  { name: 'get_trends', description: 'Cumulative identified, registrations, attendees and spend over time (weekly or daily).', schema: schema({ asOf: dateProp, from: dateProp, campaignIds: idsProp, granularity: { type: 'string', enum: ['day', 'week'] } }) },
  { name: 'check_feasible_reallocation', description: 'Executable reallocation between OPERATIONAL campaigns, capped at unspent and uncommitted budget, valued at current run-rate. Use this for any recommendation to move money now. Omit fromId/toId to let it pick.', schema: schema({ fromId: { type: 'string' }, toId: { type: 'string' }, amount: { type: 'number' } }) },
  { name: 'simulate_reallocation', description: 'HISTORICAL what-if only: move INR between two 2025 campaigns. Not an executable instruction and ignores current budgets.', schema: schema({ fromId: { type: 'string' }, toId: { type: 'string' }, amount: { type: 'number' } }, ['fromId', 'toId', 'amount']) },
  { name: 'get_operational_status', description: 'Next-edition operational campaigns, spend, pacing, run-rate forecast, targets and warnings. May contain simulated records (labelled).', schema: schema() },
  { name: 'get_growth_plan', description: 'The five strategic bets, scenarios, prioritisation, funnel and thresholds from the current plan assumptions.', schema: schema() },
  { name: 'run_plan_scenario', description: 'Recompute the plan with temporary changes (nothing is saved).', schema: schema({ changes: { type: 'object', description: 'Partial settings, e.g. {"budget":250000} or {"bets":{"B1":{"showRate":0.6}}} or {"coreSpend":{"CORE_PAID":30000}}' } }, ['changes']) },
  { name: 'list_tasks', description: 'Current tasks with owner, priority, due date, status and linked campaign.', schema: schema() },
  { name: 'get_definitions', description: 'Exact metric definitions, attribution rule and data-quality handling.', schema: schema() },
  { name: 'propose_task', description: 'Draft a task for the user to review. This does NOT create it; the user must press Confirm in the UI.', schema: schema({ title: { type: 'string' }, description: { type: 'string' }, owner: { type: 'string' }, priority: { type: 'string', enum: ['Low', 'Medium', 'High', 'Critical'] }, dueDate: { type: 'string' }, campaignId: { type: 'string', description: 'Operational campaign id only' } }, ['title', 'description', 'priority']) }
]

export function createToolRunner({ ds, store, context = {} }) {
  const filters = (input) => ({
    asOf: input.asOf || context.asOf || undefined,
    from: input.from || (input.asOf ? undefined : context.from) || undefined,
    campaignIds: input.campaignIds?.length ? input.campaignIds : context.campaignIds
  })
  const calls = []
  const proposals = []

  const handlers = {
    get_historical_overview(input) {
      const snap = snapshot(ds, filters(input))
      return { ...snap, targets: targetProgress(ds, snap) }
    },
    get_campaign_performance(input) {
      const f = filters(input)
      return { asOf: f.asOf || ds.event.history_end, campaigns: campaignTable(ds, { asOf: f.asOf, from: f.from }) }
    },
    diagnose_campaigns: (input) => diagnose(ds, { asOf: filters(input).asOf }),
    get_trends: (input) => ({ series: trends(ds, { ...filters(input), granularity: input.granularity }) }),
    async check_feasible_reallocation(input) {
      return feasibleReallocation(ds, await store.read(), input)
    },
    simulate_reallocation: (input) => simulateReallocation(ds, { ...input, asOf: context.asOf }),
    async get_operational_status() {
      return operationalOverview(ds, await store.read())
    },
    async get_growth_plan() {
      const { settings } = await store.read()
      const plan = computePlan(ds, settings)
      return {
        scenarios: Object.values(plan.scenarios).map(({ retained: _r, ...s }) => s),
        prioritization: plan.prioritization,
        funnel: plan.funnel,
        experimentPower: plan.experimentPower,
        warnings: plan.warnings,
        bets: plan.bets.map(({ id, name, owner, concept, experiment, leadingIndicators, scale, change, stop, risks }) =>
          ({ id, name, owner, concept, experiment, leadingIndicators, scale, change, stop, risks })),
        rejected: plan.rejected,
        labels: plan.labels
      }
    },
    async run_plan_scenario({ changes }) {
      const { settings } = await store.read()
      const next = validateSettings(changes, settings)
      const pick = (p) => Object.values(p.scenarios).map((s) => ({
        scenario: s.label, attendees: s.attendees, registrations: s.registrations, budgetUsed: s.budgetUsed, peakDayVisitors: s.peakDayVisitors
      }))
      const proposed = computePlan(ds, next)
      return { current: pick(computePlan(ds, settings)), proposed: pick(proposed), budget: next.budget, warnings: proposed.warnings, saved: false }
    },
    async list_tasks() {
      const { tasks, campaigns } = await store.read()
      const names = new Map(campaigns.map((c) => [c.id, c.name]))
      return { tasks: tasks.map((t) => ({ ...t, campaignName: names.get(t.campaignId) || null })) }
    },
    get_definitions: () => ({ definitions: DEFINITIONS, dataQuality: dataQuality(ds) }),
    async propose_task(input) {
      const proposal = await store.update('proposal.create', (data) => {
        const task = validateTask(
          { ...input, dueDate: input.dueDate || '', campaignId: input.campaignId || '', owner: input.owner || '' },
          null,
          data.campaigns.map((c) => c.id)
        )
        const item = { id: newId('PROP'), status: 'pending', task, createdAt: new Date().toISOString() }
        data.proposals = [...data.proposals, item].slice(-100)
        return item
      })
      proposals.push(proposal)
      return { proposalId: proposal.id, created: false, note: 'Awaiting user confirmation. Do not say the task exists.' }
    }
  }

  async function run(name, input = {}) {
    const definition = TOOL_DEFINITIONS.find((t) => t.name === name)
    if (!definition) throw new Error(`Unknown tool: ${name}`)
    const unknown = Object.keys(input).filter((k) => !(k in definition.schema.properties))
    if (unknown.length) throw new Error(`Unknown input: ${unknown.join(', ')}`)
    const missing = definition.schema.required.filter((k) => input[k] === undefined)
    if (missing.length) throw new Error(`Missing input: ${missing.join(', ')}`)
    const result = await handlers[name](input)
    calls.push({ tool: name, input })
    return result
  }

  return { run, calls, proposals }
}
