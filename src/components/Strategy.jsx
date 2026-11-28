import { useState } from 'react'
import { getPlan, saveSettings, resetSettings, errorMessage } from '../services/api'
import { useAsync } from './useAsync'
import { Card, Stat, Table, Notice } from './ui'
import { num, inr, inputClass, buttonClass, primaryClass } from './format'

const TARGET_FIELDS = [
  ['commitment', 'External commitment'], ['attendeeTarget', 'Internal growth target'], ['stretchTarget', 'Stretch target'], ['registrationTarget', 'Registration target'],
  ['budget', 'Budget (INR)'], ['reserve', 'Reserve (INR)'], ['dailyCapacity', 'Daily visitor capacity (not occupancy)'],
  ['campaignStart', 'Campaign start', 'date'], ['eventDate', 'Event date', 'date'], ['reportingDate', 'Reporting date (blank = today)', 'date']
]
const BET_FIELDS = [
  ['audience', 'Audience', 100], ['treatmentShare', 'Treatment share (0-1)', 0.05], ['pilotShare', 'Pilot treatment share', 0.05], ['pilotWeeks', 'Pilot weeks', 1], ['activeWeeks', 'Active weeks', 1], ['reachRate', 'Reach rate (0-1)', 0.01], ['registrationRate', 'Reg. rate (0-1)', 0.005],
  ['showRate', 'Show rate (0-1)', 0.01], ['overlap', 'Overlap (0-1)', 0.05], ['incrementalBudget', 'Extra budget', 1000], ['confidence', 'Confidence (0-1)', 0.05]
]

function Assumptions({ settings, plan, onSaved }) {
  const [draft, setDraft] = useState(() => structuredClone(settings))
  const [status, setStatus] = useState(null)

  const submit = async (event) => {
    event.preventDefault()
    try {
      await saveSettings({ ...draft, reportingDate: draft.reportingDate || null })
      setStatus({ tone: 'ok', text: 'Saved. Dashboard, projections and the AI analyst now use these values.' })
      onSaved()
    } catch (e) {
      setStatus({ tone: 'error', text: errorMessage(e) })
    }
  }
  const reset = async () => {
    if (!window.confirm('Reset all targets and assumptions to the documented defaults?')) return
    try {
      setDraft(await resetSettings())
      setStatus({ tone: 'ok', text: 'Defaults restored.' })
      onSaved()
    } catch (e) {
      setStatus({ tone: 'error', text: errorMessage(e) })
    }
  }
  const setBet = (id, field, value) => setDraft({ ...draft, bets: { ...draft.bets, [id]: { ...draft.bets[id], [field]: value } } })

  return (
    <Card title="Editable targets and assumptions" note="These are planning assumptions. Saving recalculates every projection.">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          {TARGET_FIELDS.map(([key, label, type]) => (
            <label key={key} className="text-xs text-slate-400">{label}
              <input className={`${inputClass} mt-1`} type={type || 'number'} min="0" value={draft[key] ?? ''} onChange={(e) => setDraft({ ...draft, [key]: e.target.value })} />
            </label>
          ))}
        </div>
        <div>
          <p className="text-sm font-medium mb-2">Reduced core channel spend (INR)</p>
          <div className="grid sm:grid-cols-4 gap-3">
            {plan.coreLines.map((l) => (
              <label key={l.id} className="text-xs text-slate-400">{l.name}
                <input className={`${inputClass} mt-1`} type="number" min="0" value={draft.coreSpend[l.id]} onChange={(e) => setDraft({ ...draft, coreSpend: { ...draft.coreSpend, [l.id]: e.target.value } })} />
              </label>
            ))}
          </div>
        </div>
        {plan.bets.map((bet) => (
          <details key={bet.id} className="border border-slate-800 rounded-xl p-3">
            <summary className="cursor-pointer text-sm">{bet.id} · {bet.name}</summary>
            <div className="grid sm:grid-cols-4 gap-3 mt-3">
              {BET_FIELDS.filter(([field]) => field in draft.bets[bet.id]).map(([field, label]) => (
                <label key={field} className="text-xs text-slate-400">{label}
                  <input className={`${inputClass} mt-1`} type="number" min="0" step="any" value={draft.bets[bet.id][field]} onChange={(e) => setBet(bet.id, field, e.target.value)} />
                </label>
              ))}
            </div>
          </details>
        ))}
        <div className="flex gap-2">
          <button type="submit" className={primaryClass}>Save and recalculate</button>
          <button type="button" className={buttonClass} onClick={reset}>Reset defaults</button>
        </div>
        {status && <Notice tone={status.tone}>{status.text}</Notice>}
      </form>
    </Card>
  )
}

export default function Strategy({ refreshKey, onChanged }) {
  const { data, error, loading, reload } = useAsync(getPlan, [refreshKey])
  if (loading) return <Card>Loading plan…</Card>
  if (error) return <Notice>{error}</Notice>

  const { scenarios, prioritization, funnel, settings, bets, rejected, warnings, experimentPower, labels } = data
  const base = scenarios.base
  const list = [scenarios.downside, base, scenarios.stretch]
  const saved = () => {
    reload()
    onChanged()
  }

  return (
    <div className="space-y-5">
      <Notice tone="info">{labels.historical} {labels.assumptions}</Notice>
      {warnings.length > 0 && <Notice tone="warn">{warnings.map((w) => <p key={w}>{w}</p>)}</Notice>}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Base (modelled)" value={num(base.attendees)} note={`Internal target ${num(settings.attendeeTarget)} · commit ${num(settings.commitment)}`} />
        <Stat label="Stretch (modelled)" value={num(scenarios.stretch.attendees)} note={`Stretch target ${num(settings.stretchTarget)}`} />
        <Stat label="Downside attendees" value={num(scenarios.downside.attendees)} note={`2025 actual ${num(base.historicalAttendees)}`} />
        <Stat label="Budget incl. reserve" value={inr(base.budgetUsed)} note={`${inr(base.costPerAttendee)} per attendee (base)`} />
      </section>

      <Card title="How the target is built" note="Starts from 2025 actual attendance, subtracts what is lost by cutting spend, then adds each bet net of audience overlap.">
        <Table
          rowKey="label"
          rows={[
            { label: '2025 verified attendees', get: (s) => s.historicalAttendees },
            { label: 'Lost from reduced Paid Social and Creator spend', get: (s) => -s.lostFromSpendCuts },
            { label: 'Change in walk-ins', get: (s) => s.walkIns - s.walkInsHistorical },
            ...bets.map((b) => ({ label: `${b.id} ${b.name}`, get: (s) => s.bets.find((x) => x.id === b.id).netAttendees })),
            { label: 'Projected verified attendees', get: (s) => s.attendees },
            { label: 'Registrations required', get: (s) => s.registrations },
            { label: 'Peak-day visitors (not simultaneous occupancy)', get: (s) => s.peakDayVisitors }
          ]}
          columns={[{ label: 'Step', key: 'label' }, ...list.map((s) => ({ label: s.label, render: (r) => num(r.get(s)) }))]}
        />
      </Card>

      <div className="grid xl:grid-cols-2 gap-5">
        <Card title="Back-calculated upper-funnel requirements" note="What the base registrations would require at 2025 blended ratios, not a reach forecast. Reach-days are non-unique.">
          <Table
            rowKey="stage"
            rows={[
              ['Reach-days (non-unique)', funnel.reachDays], ['Impressions', funnel.impressions], ['Clicks', funnel.clicks], ['Sessions', funnel.sessions],
              ['Identified people', funnel.identifiedPeople], ['Registration starts', funnel.registrationStarts], ['Registrations', funnel.registrations],
              ['Confirmations', funnel.confirmations], ['Verified attendees (incl. walk-ins)', funnel.attendees]
            ].map(([stage, value]) => ({ stage, value }))}
            columns={[{ label: 'Stage', key: 'stage' }, { label: 'Volume', render: (r) => num(r.value) }]}
          />
        </Card>
        <Card title="Budget by line" note="Retained 2025 programme spend plus each bet's additional spend.">
          <Table
            rowKey="label"
            rows={[
              ...data.coreLines.map((l) => ({ label: l.name, spend: settings.coreSpend[l.id] })),
              ...base.bets.map((b) => ({ label: `${b.id} ${b.name}`, spend: b.historicalBudget + b.incrementalBudget })),
              { label: 'Reserve', spend: settings.reserve },
              { label: 'Total', spend: base.budgetUsed }
            ]}
            columns={[{ label: 'Line', key: 'label' }, { label: 'INR', render: (r) => inr(r.spend) }]}
          />
        </Card>
      </div>

      <Card title="Five bets, ranked" note="Score = (net attendees × confidence) ÷ (extra budget in ₹10k + person-weeks). Higher is better.">
        <Table
          rowKey="id"
          rows={prioritization.map((p) => ({ ...p, ...base.bets.find((b) => b.id === p.id) }))}
          columns={[
            { label: 'Rank', key: 'rank' },
            { label: 'Bet', key: 'name' },
            { label: 'Audience', render: (r) => num(r.audience) },
            { label: 'Reached', render: (r) => num(r.reached) },
            { label: 'Registrations', render: (r) => num(r.registrations) },
            { label: 'Net attendees', render: (r) => num(r.netAttendees) },
            { label: 'Extra budget', render: (r) => inr(r.incrementalBudget) },
            { label: '₹ / incr. attendee', render: (r) => inr(r.costPerIncrementalAttendee) },
            { label: 'Confidence', key: 'confidence' },
            { label: 'Person-weeks', key: 'personWeeks' },
            { label: 'Score', key: 'score' }
          ]}
        />
      </Card>

      <Card title="Experiments and decision thresholds" note={`When signals conflict: ${data.precedence.join(' ')}`}>
        <div className="space-y-3">
          {bets.map((b) => (
            <details key={b.id} className="border border-slate-800 rounded-xl p-3 text-sm">
              <summary className="cursor-pointer font-medium">{b.id} · {b.name} · owner {b.owner}</summary>
              <dl className="mt-3 grid sm:grid-cols-[10rem_1fr] gap-x-3 gap-y-1">
                {[['Concept', b.concept], ['Why', b.why], ['Audience basis', b.audienceBasis], ['Resources', b.resources], ['Timeline', b.timeline],
                  ['Dependencies', b.dependencies], ['Risks', b.risks], ['Experiment', b.experiment], ['Leading indicators', b.leadingIndicators],
                  ['Scale', b.scale], ['Change', b.change], ['Stop', b.stop]].map(([k, v]) => (
                  <div key={k} className="contents"><dt className="text-slate-400">{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </details>
          ))}
        </div>
        <p className="text-xs text-amber-300 mt-3">
          {experimentPower.description}: {num(experimentPower.treatment)} vs {num(experimentPower.holdout)} can reliably detect a lift of about {experimentPower.minimumDetectableLiftPoints} points,
          but the plan assumes {experimentPower.plannedLiftPoints} points. One event is not enough to prove an effect this small.
        </p>
      </Card>

      <Card title="Deprioritised or rejected">
        <Table rowKey="idea" rows={rejected} columns={[{ label: 'Idea', key: 'idea' }, { label: 'Reason', key: 'reason' }]} />
      </Card>

      <Assumptions key={JSON.stringify(settings)} settings={settings} plan={data} onSaved={saved} />
    </div>
  )
}
