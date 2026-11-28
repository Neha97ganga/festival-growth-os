import { AlertCircle } from 'lucide-react'

export function Card({ title, note, actions, children }) {
  return (
    <section className="bg-[#111c30] border border-slate-800 rounded-2xl p-5">
      {(title || actions) && (
        <div className="flex flex-wrap justify-between items-start gap-3 mb-4">
          <div>
            <h3 className="font-semibold">{title}</h3>
            {note && <p className="text-xs text-slate-400 mt-1 max-w-3xl">{note}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, note, title }) {
  return (
    <div className="bg-[#111c30] border border-slate-800 p-4 rounded-2xl" title={title}>
      <p className="text-sm text-slate-400">{label}</p>
      <p className="text-2xl font-bold mt-2">{value}</p>
      {note && <p className="text-xs text-slate-500 mt-1">{note}</p>}
    </div>
  )
}

export function Progress({ value, over }) {
  const width = Math.min(Math.max(Number(value) || 0, 0), 100)
  return (
    <div className="w-full h-2 bg-slate-700 rounded-full overflow-hidden">
      <div className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${width}%` }} />
    </div>
  )
}

export function Table({ columns, rows, rowKey }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-slate-400 border-b border-slate-700">
          <tr>
            {columns.map((c) => (
              <th key={c.label} className="py-2 px-2 font-medium whitespace-nowrap" title={c.title}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[rowKey]} className="border-b border-slate-800 last:border-0 align-top">
              {columns.map((c) => (
                <td key={c.label} className="py-2 px-2 text-slate-200">{c.render ? c.render(row) : row[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Notice({ tone = 'error', children }) {
  const tones = {
    error: 'bg-red-500/10 border-red-500/30 text-red-300',
    warn: 'bg-amber-500/10 border-amber-500/30 text-amber-200',
    ok: 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300',
    info: 'bg-indigo-500/10 border-indigo-500/30 text-indigo-200'
  }
  return (
    <div className={`border rounded-xl p-3 text-sm flex gap-2 items-start ${tones[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>
      <AlertCircle size={17} className="shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  )
}
