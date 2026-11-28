import { useState } from 'react'
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { getDashboard, getReallocation, errorMessage } from '../services/api'
import { useAsync } from './useAsync'
import { Card, Stat, Progress, Table, Notice } from './ui'
import { num, inr, pct, inputClass, primaryClass } from './format'

const tooltipStyle = { background: '#0d1526', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' }

function Funnel({ metrics, rates, definitions }) {
  const stages = [
    ['Reach-days (non-unique)', metrics.reachDays, 'reachDays', null],
    ['Impressions', metrics.impressions, 'impressions', null],
    ['Clicks', metrics.clicks, 'clicks', ['CTR', rates.ctr]],
    ['Landing-page sessions', metrics.sessions, 'sessions', ['of clicks', rates.sessionRate]],
    ['Registration starts (events)', metrics.registrationStarts, 'registrationStarts', ['of sessions', rates.startRate]],
    ['Completed registrations (people)', metrics.registeredPeople, 'registeredPeople', ['of starts, mixed units', rates.completionRate]],
    ['Confirmed', metrics.confirmed, 'confirmed', ['of registrations', rates.confirmationRate]],
    ['Registered and attended', metrics.registeredAttendees, 'registeredAttendees', ['of registered', rates.showRate]]
  ]
  const max = Math.max(...stages.map((s) => s[1]), 1)
  return (
    <div className="space-y-2">
      {stages.map(([label, value, key, conversion]) => (
        <div key={key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3" title={definitions[key]}>
          <div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-300">{label}</span>
              <span className="font-semibold">{num(value)}</span>
            </div>
            <div className="h-2 mt-1 rounded bg-indigo-500" style={{ width: `${Math.max((Math.sqrt(value) / Math.sqrt(max)) * 100, 1)}%` }} />
          </div>
          <span className="text-xs text-slate-400 w-40 text-right self-center">
            {conversion ? `${pct(conversion[1])} ${conversion[0]}` : ''}
          </span>
        </div>
      ))}
      <p className="text-xs text-slate-500">
        Bar length is square-root scaled. Identified people ({num(metrics.identifiedPeople)}) is a separate person-level count, not a step between sessions and starts.
        Verified attendees including {num(metrics.walkIns)} walk-ins: {num(metrics.verifiedAttendees)}.
      </p>
    </div>
  )
}

function Reallocation({ campaigns, asOf }) {
  const [form, setForm] = useState({ from: 'C03', to: 'C04', amount: 10000 })
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  const run = async (event) => {
    event.preventDefault()
    try {
      setError('')
      setResult(await getReallocation({ ...form, ...(asOf ? { asOf } : {}) }))
    } catch (e) {
      setResult(null)
      setError(errorMessage(e))
    }
  }
  const select = (key, label) => (
    <label className="text-xs text-slate-400">{label}
      <select className={`${inputClass} mt-1`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
        {campaigns.map((c) => <option key={c.campaignId} value={c.campaignId}>{c.name}</option>)}
      </select>
    </label>
  )

  return (
    <Card title="Historical budget what-if (2025)" note="Moves 2025 spend between two campaigns using assumed response elasticities. Not an executable instruction: current budgets are on the Operational view. Nothing is saved.">
      <form onSubmit={run} className="grid sm:grid-cols-4 gap-3 items-end">
        {select('from', 'Move from')}
        {select('to', 'Move to')}
        <label className="text-xs text-slate-400">Amount (INR)
          <input className={`${inputClass} mt-1`} type="number" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </label>
        <button className={primaryClass} type="submit">Simulate</button>
      </form>
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}
      {result && (
        <div className="mt-4 space-y-2">
          <Table
            rowKey="name"
            rows={Object.entries(result.scenarios).map(([name, s]) => ({ name, ...s }))}
            columns={[
              { label: 'Scenario', key: 'name' },
              { label: `Lost (${result.from.name})`, key: 'lost' },
              { label: `Gained (${result.to.name})`, key: 'gained' },
              { label: 'Net attendees', render: (r) => (r.net >= 0 ? `+${r.net}` : r.net) }
            ]}
          />
          {result.warnings.map((w) => <p key={w} className="text-xs text-amber-300">{w}</p>)}
        </div>
      )}
    </Card>
  )
}

export default function HistoricalOverview({ filters, meta, refreshKey }) {
  const { data, error, loading } = useAsync(
    () => getDashboard(filters), [filters.asOf, filters.from, filters.campaignId, refreshKey]
  )
  if (loading) return <Card>Loading historical analytics…</Card>
  if (error) return <Notice>{error}</Notice>

  const { metrics, rates, targets, campaigns, diagnosis, trends, dailyAttendance, eventOccurred } = data
  const goal = (key) => targets.items.find((i) => i.key === key)
  const goalNote = (key) => {
    const g = goal(key)
    return g ? `Target ${num(g.target)} · ${g.met ? 'met' : `${num(g.gap)} short`}` : 'No comparable target for this filter'
  }

  return (
    <div className="space-y-5">
      <Notice tone="info">
        CampusFest 2025 (synthetic source data), snapshot at end of {data.filters.asOf} IST
        {data.filters.from ? `, activity from ${data.filters.from}` : ''}. Read-only.
        {!eventOccurred && ' The event had not happened yet, so no attendance is shown.'}
      </Notice>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Verified attendees" value={num(metrics.verifiedAttendees)} note={goalNote('attendance')} title={meta.definitions.verifiedAttendees} />
        <Stat label="Registered people" value={num(metrics.registeredPeople)} note={goalNote('registrations')} title={meta.definitions.registeredPeople} />
        <Stat label="Identified people" value={num(metrics.identifiedPeople)} note={goalNote('identified')} title={meta.definitions.identifiedPeople} />
        <Stat label="Registration → attendance" value={pct(rates.showRate)} note={eventOccurred ? `${num(metrics.registeredAttendees)} of ${num(metrics.registeredPeople)} · walk-ins ${num(metrics.walkIns)}` : 'Unknown until the event'} title={meta.definitions.conversion} />
        <Stat label="Net marketing spend" value={inr(metrics.spend)} note={targets.budget ? `${pct(targets.budget.utilization)} of ${inr(targets.budget.budget)}` : 'Budget is event-wide'} title={meta.definitions.spend} />
        <Stat label="Cost per attendee" value={inr(rates.costPerAttendee)} note="Average, not incremental" title={meta.definitions.costPerAttendee} />
        <Stat label="Confirmed / cancelled" value={`${num(metrics.confirmed)} / ${num(metrics.cancelled)}`} note={`Waitlisted ${num(metrics.waitlisted)} · interested ${num(metrics.interested)}`} />
        <Stat label="Unverified attempts only" value={num(metrics.unverifiedOnly)} note="Not counted as attendees" title={meta.definitions.unverifiedOnly} />
      </section>

      <div className="grid xl:grid-cols-2 gap-5">
        <Card title="Growth funnel" note="Anonymous event counts (top) and person-level records (bottom) are different units. Hover a row for its definition.">
          <Funnel metrics={metrics} rates={rates} definitions={meta.definitions} />
        </Card>
        <Card title="Targets, budget and attendance by day" note={targets.target ? `Target version in effect: ${targets.target.target_version} (${targets.revisions.length} version(s) by this date).` : 'No target in effect yet.'}>
          {!targets.comparable && <p className="text-sm text-slate-400">Targets are event-wide and cumulative; clear the start-date and campaign filters to compare.</p>}
          <div className="space-y-3">
            {targets.items.map((i) => (
              <div key={i.key}>
                <div className="flex justify-between text-sm mb-1"><span>{i.label}</span><span className="text-slate-400">{num(i.actual)} / {num(i.target)} · {pct(i.progress)}</span></div>
                <Progress value={i.progress} />
              </div>
            ))}
            {targets.budget && (
              <div>
                <div className="flex justify-between text-sm mb-1"><span>Budget utilisation</span><span className="text-slate-400">{inr(targets.budget.spend)} / {inr(targets.budget.budget)} · {inr(targets.budget.remaining)} left</span></div>
                <Progress value={targets.budget.utilization} over={targets.budget.overBudget} />
                {targets.budget.overBudget && <p className="text-xs text-red-300 mt-1">Spend is over budget.</p>}
              </div>
            )}
          </div>
          {targets.revisions.length > 1 && (
            <p className="text-xs text-slate-500 mt-3">
              Revisions: {targets.revisions.map((r) => `${r.effective_at.slice(0, 10)}: ${num(r.unique_external_visitors_goal)} attendees, ${inr(r.marketing_budget_inr)}`).join(' → ')}
            </p>
          )}
          <p className="text-sm mt-4">
            {dailyAttendance.length ? dailyAttendance.map((d) => `${d.date}: ${num(d.uniqueVisitors)} unique visitors`).join(' · ') : 'No verified admissions yet.'}
          </p>
          {dailyAttendance.length > 1 && <p className="text-xs text-slate-500">Daily counts include returning visitors, so they do not add up to the event total.</p>}
        </Card>
      </div>

      <div className="grid xl:grid-cols-2 gap-5">
        <Card title="Cumulative trend (weekly)" note="As it would have appeared on each date; no later records leak backwards.">
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={trends} margin={{ left: -10, right: 10 }}>
              <CartesianGrid stroke="#1e293b" />
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} tickFormatter={(d) => d.slice(5)} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line dataKey="identified" name="Identified" stroke="#60a5fa" dot={false} isAnimationActive={false} />
              <Line dataKey="registrations" name="Registrations" stroke="#a78bfa" dot={false} isAnimationActive={false} />
              <Line dataKey="attendees" name="Attendees" stroke="#34d399" dot={false} isAnimationActive={false} />
              <Line dataKey="registrationTarget" name="Registration target" stroke="#f59e0b" strokeDasharray="4 4" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card title="Campaign comparison" note="Registrations versus attendees, single-source attribution. Walk-ins are unattributed.">
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={campaigns} margin={{ left: -10, right: 10 }}>
              <CartesianGrid stroke="#1e293b" />
              <XAxis dataKey="campaignId" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: '#1e293b' }} labelFormatter={(id) => campaigns.find((c) => c.campaignId === id)?.name} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="registeredPeople" name="Registrations" fill="#a78bfa" isAnimationActive={false} />
              <Bar dataKey="registeredAttendees" name="Attendees" fill="#34d399" isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      <Card title="Campaign performance and acquisition cost" note={meta.definitions.attribution}>
        <Table
          rowKey="campaignId"
          rows={campaigns}
          columns={[
            { label: 'Campaign', render: (r) => <span>{r.name}<span className="text-slate-500"> ({r.campaignId})</span></span> },
            { label: 'Spend', render: (r) => inr(r.spend) },
            { label: 'Reach-days (non-unique)', render: (r) => num(r.reachDays) },
            { label: 'CTR', render: (r) => pct(r.ctr) },
            { label: 'Regs', render: (r) => num(r.registeredPeople) },
            { label: 'Attended', render: (r) => num(r.registeredAttendees) },
            { label: 'Show-up', render: (r) => pct(r.showRate) },
            { label: 'Cost / reg', render: (r) => inr(r.costPerRegistration) },
            { label: 'Cost / attendee', render: (r) => inr(r.costPerAttendee) }
          ]}
        />
      </Card>

      <Card title="Bottleneck diagnosis" note={diagnosis.notes.join(' ')}>
        <Table
          rowKey="campaignId"
          rows={diagnosis.campaigns}
          columns={[
            { label: 'Campaign', key: 'name' },
            { label: 'Verdict', render: (r) => <span className={r.verdict.startsWith('reduce') ? 'text-red-300' : r.verdict.startsWith('scale') ? 'text-emerald-300' : 'text-amber-300'}>{r.verdict}</span> },
            { label: 'Cost vs portfolio', render: (r) => (r.costIndex ? `${r.costIndex}×` : '—') },
            { label: 'Weakest stage', render: (r) => (r.weakestStage ? `${r.weakestStage.label}: ${r.weakestStage.value}% vs ${r.weakestStage.benchmark}%` : 'None below 90% of portfolio') },
            { label: 'Attendees below portfolio show-up', render: (r) => num(r.lostAttendeesVsPortfolio) }
          ]}
        />
      </Card>

      {!data.filters.from && <Reallocation campaigns={campaigns.length > 1 ? campaigns : meta.campaigns.map((c) => ({ campaignId: c.id, name: c.name }))} asOf={filters.asOf} />}

      <Card title="Data quality and definitions">
        <p className="text-sm text-slate-300">
          Duplicate source IDs removed: {Object.entries(meta.dataQuality.duplicateRowsRemoved).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ')}.
          Excluded from external metrics: {Object.entries(meta.dataQuality.excludedIdentities).map(([k, v]) => `${v} ${k}`).join(', ')} identities.
        </p>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer text-indigo-300">All metric definitions</summary>
          <dl className="mt-2 space-y-2">
            {Object.entries(meta.definitions).map(([key, text]) => (
              <div key={key}><dt className="font-medium">{key}</dt><dd className="text-slate-400">{text}</dd></div>
            ))}
          </dl>
        </details>
      </Card>
    </div>
  )
}
