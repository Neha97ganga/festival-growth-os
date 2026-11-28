import { useState } from 'react'
import { getOperational, loadDemo, errorMessage } from '../services/api'
import { useAsync } from './useAsync'
import { Card, Stat, Progress, Table, Notice } from './ui'
import { num, inr, pct, buttonClass, primaryClass } from './format'

export function DemoLoader({ hasCampaigns, onLoaded }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async (kind) => {
    if (hasCampaigns && !window.confirm('This replaces ALL operational campaigns (tasks are kept but unlinked). Continue?')) return
    try {
      setBusy(true)
      setError('')
      await loadDemo(kind, hasCampaigns)
      onLoaded()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button className={primaryClass} disabled={busy} onClick={() => load('plan')}>Load plan (targets only)</button>
        <button className={buttonClass} disabled={busy} onClick={() => load('simulated')}>Load SIMULATED week-6 data</button>
        {hasCampaigns && <button className={buttonClass} disabled={busy} onClick={() => load('clear')}>Clear operational campaigns</button>}
      </div>
      {error && <div className="mt-2"><Notice>{error}</Notice></div>}
    </div>
  )
}

export default function OperationalOverview({ filters, refreshKey, onChanged }) {
  const { data, error, loading, reload } = useAsync(
    () => getOperational({ asOf: filters.asOf, campaignId: filters.campaignId }),
    [filters.asOf, filters.campaignId, refreshKey]
  )
  if (loading) return <Card>Loading operational plan…</Card>
  if (error) return <Notice>{error}</Notice>

  const { totals, targets, forecast, campaigns } = data
  const changed = () => {
    reload()
    onChanged()
  }

  return (
    <div className="space-y-5">
      <Notice tone={data.dataNotice.includes('SIMULATED') ? 'warn' : 'info'}>
        Next edition (Bengaluru, {targets.eventDate}). Reporting date {data.asOf}, {num(data.daysToEvent)} days to event. {data.dataNotice}
      </Notice>

      <Card title="Operational data">
        <DemoLoader hasCampaigns={campaigns.length > 0} onLoaded={changed} />
      </Card>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Run-rate forecast" value={num(forecast.attendance)} note={`Commit ${num(targets.commitment)} · target ${num(targets.attendance)} · stretch ${num(targets.stretch)}`} title={forecast.method} />
        <Stat label="Registrations" value={num(totals.registrations)} note={`Target ${num(targets.registrations)}`} />
        <Stat label="Verified attendance" value={num(totals.attendance)} note="Recorded to date" />
        <Stat label="Actual spend" value={inr(totals.actualSpend)} note={`Planned ${inr(totals.plannedBudget)} · budget ${inr(targets.budget)}`} />
      </section>

      {data.warnings.length > 0 && <Notice tone="warn">{data.warnings.map((w) => <p key={w}>{w}</p>)}</Notice>}

      <div className="grid xl:grid-cols-2 gap-5">
        <Card title="Targets versus actuals">
          {data.progress.length === 0 && <p className="text-sm text-slate-400">Clear the campaign filter to compare with event-level targets.</p>}
          <div className="space-y-3">
            {data.progress.map((p) => (
              <div key={p.label}>
                <div className="flex justify-between text-sm mb-1"><span>{p.label}</span><span className="text-slate-400">{num(p.actual)} / {num(p.target)} · {pct(p.progress)}</span></div>
                <Progress value={p.progress} over={p.actual > p.target && p.label === 'Budget spent'} />
              </div>
            ))}
          </div>
        </Card>
        <Card title="Plan model scenarios" note="From the assumptions on the Strategy tab. Not observed results.">
          <Table
            rowKey="key"
            rows={data.planScenarios}
            columns={[
              { label: 'Scenario', key: 'label' },
              { label: 'Attendees', render: (r) => num(r.attendees) },
              { label: 'Registrations', render: (r) => num(r.registrations) },
              { label: 'Budget', render: (r) => inr(r.budgetUsed) },
              { label: 'Peak-day visitors / daily cap', title: 'Unique visitors in a day, not simultaneous occupancy', render: (r) => `${num(r.peakDayVisitors)} / ${num(targets.dailyCapacity)}` }
            ]}
          />
        </Card>
      </div>

      {data.funding && (
        <Card title="Money available for scale actions" note={data.funding.rule}>
          <p className="text-sm mb-2">
            Available now: <strong>{inr(data.funding.available)}</strong> (reserve {inr(data.funding.unallocatedReserve)} + released by paused or completed lines {inr(data.funding.releasedFromStopped)}).
            {data.funding.releasableIfPaused.length > 0 && ` Could be released by pausing: ${data.funding.releasableIfPaused.map((r) => `${r.name} ${inr(r.amount)}`).join(', ')}.`}
          </p>
          <Table
            rowKey="betId"
            rows={data.funding.actions}
            columns={[
              { label: 'Scale action', render: (a) => `${a.betId} ${a.name}` },
              { label: 'Extra cost', render: (a) => inr(a.cost) },
              { label: 'Status', render: (a) => <span className={a.status.startsWith('blocked') ? 'text-red-300' : a.status === 'fundable' ? 'text-emerald-300' : 'text-slate-400'}>{a.status}{a.shortfall ? ` (short ${inr(a.shortfall)})` : ''}</span> }
            ]}
          />
        </Card>
      )}

      <Card title="Campaign pacing and decisions" note={forecast.method}>
        {campaigns.length === 0 ? <p className="text-sm text-slate-400">No operational campaigns.</p> : (
          <Table
            rowKey="id"
            rows={campaigns}
            columns={[
              { label: 'Campaign', render: (r) => <span>{r.name}{r.dataLabel === 'simulated' && <span className="ml-2 text-xs text-amber-300">SIMULATED</span>}</span> },
              { label: 'Status', key: 'status' },
              { label: 'Spend / planned', render: (r) => `${inr(r.actualSpend)} / ${inr(r.plannedBudget)}` },
              { label: 'Movable', title: 'Unspent and uncommitted', render: (r) => inr(r.availableBudget) },
              { label: 'Regs / target', render: (r) => `${num(r.registrations)} / ${num(r.targetRegistrations)}` },
              { label: 'Pace', render: (r) => (r.pace === null ? '—' : `${Math.round(r.pace * 100)}%`) },
              { label: 'Confirm', render: (r) => pct(r.confirmationRate) },
              { label: 'Cost / reg', render: (r) => inr(r.costPerRegistration) },
              { label: 'Forecast att.', render: (r) => num(r.forecastAttendance) },
              { label: 'Decision', render: (r) => (
                <span>
                  <span className={r.verdict === 'stop or change' ? 'text-red-300' : r.verdict === 'change' ? 'text-amber-300' : 'text-emerald-300'}>{r.verdict}</span>
                  {r.flags.map((f) => <span key={f} className="block text-xs text-slate-400">{f}</span>)}
                </span>
              ) }
            ]}
          />
        )}
      </Card>
    </div>
  )
}
