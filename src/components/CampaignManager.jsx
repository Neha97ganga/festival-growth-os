import { useState } from 'react'
import { Plus, RefreshCw, X, Pencil, Trash2 } from 'lucide-react'
import {
  getCampaigns, createCampaign, updateCampaign, deleteCampaign, errorMessage
} from '../services/api'
import { useAsync } from './useAsync'
import { Card, Table, Notice } from './ui'
import { DemoLoader } from './OperationalOverview'
import { num, inr, pct, inputClass, buttonClass, primaryClass } from './format'

const STATUSES = ['Draft', 'Planned', 'Active', 'Paused', 'Completed']
const TEXT = [['name', 'Campaign name *'], ['channel', 'Channel'], ['owner', 'Owner'], ['audience', 'Target audience'], ['objective', 'Objective']]
const NUMBERS = [
  ['plannedBudget', 'Planned budget (INR)'], ['actualSpend', 'Actual spend (INR)'], ['committedSpend', 'Committed, not yet spent (INR)'], ['targetRegistrations', 'Target registrations'],
  ['targetAttendance', 'Target attendance'], ['reach', 'Reported reach'], ['impressions', 'Impressions'], ['clicks', 'Clicks'],
  ['sessions', 'Landing sessions'], ['identified', 'Identified people'], ['registrationStarts', 'Registration starts'],
  ['registrations', 'Completed registrations'], ['confirmations', 'Confirmations'], ['attendance', 'Verified attendance']
]

const emptyForm = () => ({
  ...Object.fromEntries(TEXT.map(([k]) => [k, ''])),
  ...Object.fromEntries(NUMBERS.map(([k]) => [k, 0])),
  startDate: '', endDate: '', status: 'Draft', dataLabel: 'team-entered', strategyId: '', notes: ''
})
const toForm = (campaign) => Object.fromEntries(
  Object.entries(emptyForm()).map(([k, v]) => [k, campaign[k] ?? v])
)

function CampaignForm({ initial, id, onDone, onCancel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (event) => {
    event.preventDefault()
    try {
      setSaving(true)
      setError('')
      if (id) await updateCampaign(id, form)
      else await createCampaign(form)
      onDone(id ? 'Campaign updated.' : 'Campaign created.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card title={id ? `Edit: ${initial.name}` : 'New campaign'}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid sm:grid-cols-3 gap-3">
          {TEXT.map(([key, label]) => (
            <label key={key} className="text-xs text-slate-400">{label}
              <input name={key} className={`${inputClass} mt-1`} value={form[key]} onChange={set(key)} required={key === 'name'} />
            </label>
          ))}
          <label className="text-xs text-slate-400">Status
            <select name="status" className={`${inputClass} mt-1`} value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Start date
            <input name="startDate" type="date" className={`${inputClass} mt-1`} value={form.startDate} onChange={set('startDate')} />
          </label>
          <label className="text-xs text-slate-400">End date
            <input name="endDate" type="date" className={`${inputClass} mt-1`} value={form.endDate} onChange={set('endDate')} />
          </label>
          <label className="text-xs text-slate-400">Linked strategy bet
            <select name="strategyId" className={`${inputClass} mt-1`} value={form.strategyId} onChange={set('strategyId')}>
              <option value="">None</option>
              {['B1', 'B2', 'B3', 'B4', 'B5'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-400">Data label
            <select name="dataLabel" className={`${inputClass} mt-1`} value={form.dataLabel} onChange={set('dataLabel')}>
              <option value="team-entered">team-entered</option>
              <option value="simulated">simulated</option>
            </select>
          </label>
          {NUMBERS.map(([key, label]) => (
            <label key={key} className="text-xs text-slate-400">{label}
              <input name={key} type="number" min="0" step="1" className={`${inputClass} mt-1`} value={form[key]} onChange={set(key)} />
            </label>
          ))}
        </div>
        <label className="text-xs text-slate-400 block">Notes
          <textarea name="notes" rows={2} className={`${inputClass} mt-1`} value={form.notes} onChange={set('notes')} />
        </label>
        {error && <Notice>{error}</Notice>}
        <div className="flex gap-2">
          <button type="submit" className={primaryClass} disabled={saving}>{saving ? 'Saving…' : 'Save campaign'}</button>
          <button type="button" className={buttonClass} onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Card>
  )
}

export default function CampaignManager({ refreshKey, onChanged }) {
  const { data, error, loading, reload } = useAsync(getCampaigns, [refreshKey])
  const [editing, setEditing] = useState(null) // null | 'new' | campaign
  const [message, setMessage] = useState(null)

  const changed = (text) => {
    setMessage(text ? { tone: 'ok', text } : null)
    setEditing(null)
    reload()
    onChanged()
  }
  const act = async (fn, success) => {
    try {
      await fn()
      changed(success)
    } catch (e) {
      setMessage({ tone: 'error', text: errorMessage(e) })
      reload()
    }
  }

  if (loading) return <Card>Loading campaigns…</Card>
  if (error) return <Notice>{error}</Notice>
  const { operational, historical } = data
  const total = (key) => operational.reduce((s, c) => s + Number(c[key] || 0), 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap justify-between gap-3">
        <p className="text-sm text-slate-400">
          {operational.length} operational campaign(s) · planned {inr(total('plannedBudget'))} · spent {inr(total('actualSpend'))}
        </p>
        <div className="flex gap-2">
          <button className={buttonClass} onClick={reload}><RefreshCw size={15} />Refresh</button>
          <button className={primaryClass} onClick={() => setEditing(editing === 'new' ? null : 'new')}>
            {editing === 'new' ? <X size={15} /> : <Plus size={15} />}{editing === 'new' ? 'Close' : 'Create campaign'}
          </button>
        </div>
      </div>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {editing && (
        <CampaignForm
          key={editing === 'new' ? 'new' : editing.id}
          id={editing === 'new' ? null : editing.id}
          initial={editing === 'new' ? emptyForm() : toForm(editing)}
          onDone={changed}
          onCancel={() => setEditing(null)}
        />
      )}

      <Card title="Operational campaigns (editable)" note="Saved on the server. Changes flow to the operational dashboard, forecasts and the AI analyst.">
        {operational.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-400">No campaigns yet. Create one, or start from the plan.</p>
            <DemoLoader hasCampaigns={false} onLoaded={() => changed('Operational campaigns loaded.')} />
          </div>
        ) : (
          <Table
            rowKey="id"
            rows={operational}
            columns={[
              { label: 'Campaign', render: (c) => (
                <span>{c.name}{c.dataLabel === 'simulated' && <span className="ml-2 text-xs text-amber-300">SIMULATED</span>}
                  <span className="block text-xs text-slate-500">{c.owner || 'No owner'} · {c.startDate || '?'} → {c.endDate || '?'}</span></span>
              ) },
              { label: 'Status', render: (c) => (
                <select aria-label={`Status of ${c.name}`} className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs" value={c.status}
                  onChange={(e) => act(() => updateCampaign(c.id, { status: e.target.value }), `Status updated to ${e.target.value}.`)}>
                  {STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              ) },
              { label: 'Spend / planned', render: (c) => `${inr(c.actualSpend)} / ${inr(c.plannedBudget)}` },
              { label: 'Reported reach', render: (c) => num(c.reach || 0) },
              { label: 'Registrations', render: (c) => `${num(c.registrations || 0)} / ${num(c.targetRegistrations || 0)}` },
              { label: 'Confirmed', render: (c) => num(c.confirmations || 0) },
              { label: 'Attendance', render: (c) => `${num(c.attendance || 0)} / ${num(c.targetAttendance || 0)}` },
              { label: 'Actions', render: (c) => (
                <span className="flex gap-1">
                  <button className={buttonClass} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil size={14} /></button>
                  <button className={buttonClass} aria-label={`Delete ${c.name}`} onClick={() => window.confirm(`Delete "${c.name}"?`) && act(() => deleteCampaign(c.id), 'Campaign deleted.')}><Trash2 size={14} /></button>
                </span>
              ) }
            ]}
          />
        )}
      </Card>

      <Card title="CampusFest 2025 campaigns (historical, read-only)" note="Computed from the original workbook. Kept separate from operational records.">
        <Table
          rowKey="campaignId"
          rows={historical}
          columns={[
            { label: 'Campaign', render: (c) => <span>{c.name}<span className="block text-xs text-slate-500">{c.owner} · planned {c.plannedStart} → {c.plannedEnd}</span></span> },
            { label: 'Channel', key: 'channel' },
            { label: 'Audience', key: 'audience' },
            { label: 'Spend', render: (c) => inr(c.spend) },
            { label: 'Registrations', render: (c) => num(c.registeredPeople) },
            { label: 'Attended', render: (c) => num(c.registeredAttendees) },
            { label: 'Show-up', render: (c) => pct(c.showRate) }
          ]}
        />
      </Card>
    </div>
  )
}
