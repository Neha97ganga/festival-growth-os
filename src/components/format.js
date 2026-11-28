export const num = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-IN'))
export const inr = (v) => (v === null || v === undefined ? '—' : `₹${Math.round(Number(v)).toLocaleString('en-IN')}`)
export const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)

export const inputClass = 'w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500'
export const buttonClass = 'flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 px-4 py-2 rounded-xl text-sm'
export const primaryClass = 'flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 px-4 py-2 rounded-xl text-sm font-medium'
