import { useState } from 'react'
import { Plus, RefreshCw, X, Pencil, Trash2 } from 'lucide-react'
import { getTasks, getCampaigns, createTask, updateTask, deleteTask, errorMessage } from '../services/api'
import { useAsync } from './useAsync'
import { Card, Stat, Notice } from './ui'
import { inputClass, buttonClass, primaryClass } from './format'

const STATUSES = ['Pending', 'In Progress', 'Blocked', 'Completed']
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical']
const emptyForm = { title: '', description: '', owner: '', priority: 'Medium', dueDate: '', campaignId: '', status: 'Pending' }
const priorityStyle = {
  Low: 'text-slate-300 bg-slate-700/50', Medium: 'text-blue-300 bg-blue-500/10',
  High: 'text-amber-300 bg-amber-500/10', Critical: 'text-red-300 bg-red-500/10'
}

// Today's date in India (Asia/Kolkata).
const todayIST = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10)

function TaskForm({ id, initial, campaigns, onDone, onCancel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const submit = async (event) => {
    event.preventDefault()
    try {
      setSaving(true)
      if (id) await updateTask(id, form)
      else await createTask(form)
      onDone(id ? 'Task updated.' : 'Task created.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }
  const select = (key, label, options) => (
    <label className="text-xs text-slate-400">{label}
      <select name={key} className={`${inputClass} mt-1`} value={form[key]} onChange={set(key)}>{options}</select>
    </label>
  )

  return (
    <Card title={id ? 'Edit task' : 'New task'}>
      <form onSubmit={submit} className="space-y-3">
        <label className="text-xs text-slate-400 block">Title *
          <input name="title" required className={`${inputClass} mt-1`} value={form.title} onChange={set('title')} />
        </label>
        <label className="text-xs text-slate-400 block">Description
          <textarea name="description" rows={3} className={`${inputClass} mt-1`} value={form.description} onChange={set('description')} />
        </label>
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-xs text-slate-400">Owner
            <input name="owner" className={`${inputClass} mt-1`} value={form.owner} onChange={set('owner')} />
          </label>
          {select('priority', 'Priority', PRIORITIES.map((p) => <option key={p}>{p}</option>))}
          {select('status', 'Status', STATUSES.map((s) => <option key={s}>{s}</option>))}
          <label className="text-xs text-slate-400">Deadline
            <input name="dueDate" type="date" className={`${inputClass} mt-1`} value={form.dueDate} onChange={set('dueDate')} />
          </label>
          {select('campaignId', 'Linked campaign', [<option key="" value="">None</option>, ...campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)])}
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="flex gap-2">
          <button type="submit" className={primaryClass} disabled={saving}>{saving ? 'Saving…' : 'Save task'}</button>
          <button type="button" className={buttonClass} onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </Card>
  )
}

export default function TasksManager({ refreshKey, onChanged }) {
  const { data, error, loading, reload } = useAsync(
    () => Promise.all([getTasks(), getCampaigns()]).then(([tasks, c]) => ({ tasks, campaigns: c.operational })),
    [refreshKey]
  )
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)

  const changed = (text) => {
    setMessage({ tone: 'ok', text })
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
    }
  }

  if (loading) return <Card>Loading tasks…</Card>
  if (error) return <Notice>{error}</Notice>
  const { tasks, campaigns } = data
  const campaignName = (id) => campaigns.find((c) => c.id === id)?.name
  const today = todayIST()
  const overdue = (t) => t.dueDate && t.dueDate < today && t.status !== 'Completed'

  return (
    <div className="space-y-5">
      <div className="flex justify-end gap-2">
        <button className={buttonClass} onClick={reload}><RefreshCw size={15} />Refresh</button>
        <button className={primaryClass} onClick={() => setEditing(editing === 'new' ? null : 'new')}>
          {editing === 'new' ? <X size={15} /> : <Plus size={15} />}{editing === 'new' ? 'Close' : 'Create task'}
        </button>
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {editing && (
        <TaskForm
          key={editing === 'new' ? 'new' : editing.id}
          id={editing === 'new' ? null : editing.id}
          initial={editing === 'new' ? emptyForm : Object.fromEntries(Object.entries(emptyForm).map(([k, v]) => [k, editing[k] ?? v]))}
          campaigns={campaigns}
          onDone={changed}
          onCancel={() => setEditing(null)}
        />
      )}

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Pending" value={tasks.filter((t) => t.status === 'Pending').length} />
        <Stat label="In progress" value={tasks.filter((t) => t.status === 'In Progress').length} />
        <Stat label="Completed" value={tasks.filter((t) => t.status === 'Completed').length} />
        <Stat label="Overdue" value={tasks.filter(overdue).length} />
      </section>

      <Card title="All tasks">
        {tasks.length === 0 ? <p className="text-sm text-slate-400">No tasks yet.</p> : (
          <div className="space-y-3">
            {tasks.map((task) => (
              <div key={task.id} className="border border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="font-medium">{task.title}</h4>
                  {task.description && <p className="text-sm text-slate-400 mt-1 whitespace-pre-line">{task.description}</p>}
                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-slate-400">
                    <span>Owner: {task.owner || 'Unassigned'}</span>
                    <span className={overdue(task) ? 'text-red-300' : ''}>Due: {task.dueDate || 'No deadline'}{overdue(task) ? ' (overdue)' : ''}</span>
                    {campaignName(task.campaignId) && <span>Campaign: {campaignName(task.campaignId)}</span>}
                    <span className={`px-2 rounded ${priorityStyle[task.priority] || priorityStyle.Medium}`}>{task.priority || 'Medium'}</span>
                    {task.source === 'ai' && <span className="px-2 rounded bg-indigo-500/20 text-indigo-200">From AI analyst, user-confirmed</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select aria-label={`Status of ${task.title}`} className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-2 text-xs" value={task.status}
                    onChange={(e) => act(() => updateTask(task.id, { status: e.target.value }), 'Task status updated.')}>
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                  <button className={buttonClass} aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}><Pencil size={14} /></button>
                  <button className={buttonClass} aria-label={`Delete ${task.title}`} onClick={() => window.confirm('Delete this task?') && act(() => deleteTask(task.id), 'Task deleted.')}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
