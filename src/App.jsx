import { useState } from 'react'
import { LayoutDashboard, Megaphone, Bot, ClipboardList, TrendingUp, RefreshCw, Target } from 'lucide-react'
import CampaignManager from './components/CampaignManager.jsx'
import TasksManager from './components/TasksManager.jsx'
import AIAnalyst from './components/AIAnalyst.jsx'
import HistoricalOverview from './components/HistoricalOverview.jsx'
import OperationalOverview from './components/OperationalOverview.jsx'
import Strategy from './components/Strategy.jsx'
import { Notice, Card } from './components/ui.jsx'
import { useAsync } from './components/useAsync.js'
import { inputClass, buttonClass } from './components/format.js'
import { getMeta, getCampaigns } from './services/api'

const navigation = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Strategy', icon: Target },
  { name: 'Campaigns', icon: Megaphone },
  { name: 'Tasks', icon: ClipboardList },
  { name: 'AI Analyst', icon: Bot }
]

const noFilters = { asOf: '', from: '', campaignId: '' }

function App() {
  const [active, setActive] = useState('Overview')
  const [mode, setMode] = useState('historical')
  const [filters, setFilters] = useState(noFilters)
  const [refreshKey, setRefreshKey] = useState(0)
  const [version, setVersion] = useState(0)
  const [messages, setMessages] = useState([
    { role: 'assistant', text: 'Ask about campaign performance, bottlenecks, budget what-ifs, the forecast, the growth plan or tasks. I use the saved data at the moment you ask, and I can draft tasks for you to confirm.' }
  ])

  const meta = useAsync(getMeta, [refreshKey])
  const campaigns = useAsync(getCampaigns, [refreshKey, version, mode])
  // Child views reload themselves after a write; this only refreshes the filter list.
  const changed = () => setVersion((v) => v + 1)

  const switchMode = (next) => {
    setMode(next)
    setFilters(noFilters)
  }
  const set = (key) => (e) => setFilters({ ...filters, [key]: e.target.value })
  const options = mode === 'historical'
    ? meta.data?.campaigns || []
    : (campaigns.data?.operational || []).map((c) => ({ id: c.id, name: c.name }))

  const invalidRange = filters.from && filters.from > (filters.asOf || meta.data?.historyEnd)
  const showFilters = active === 'Overview' || active === 'AI Analyst'
  const context = {
    mode,
    asOf: mode === 'historical' ? filters.asOf || undefined : undefined,
    from: mode === 'historical' ? filters.from || undefined : undefined,
    campaignIds: mode === 'historical' && filters.campaignId ? [filters.campaignId] : undefined
  }

  return (
    <div className="min-h-screen bg-[#0b1120] text-slate-100 flex flex-col md:flex-row">
      <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-[#0d1526] p-4 flex md:flex-col gap-3">
        <div className="hidden md:flex items-center gap-3 mb-8">
          <div className="bg-indigo-600 p-2 rounded-xl"><TrendingUp size={22} /></div>
          <div>
            <h1 className="font-bold text-lg">Growth OS</h1>
            <p className="text-xs text-slate-500">Festival Intelligence</p>
          </div>
        </div>
        <nav className="flex md:flex-col gap-2 overflow-x-auto">
          {navigation.map(({ name, icon: Icon }) => (
            <button key={name} onClick={() => setActive(name)} aria-current={active === name ? 'page' : undefined}
              className={`flex items-center gap-2 whitespace-nowrap px-3 py-2 rounded-xl text-sm transition ${active === name ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}>
              <Icon size={17} />{name}
            </button>
          ))}
        </nav>
        <div className="hidden md:block mt-auto bg-slate-800/60 p-4 rounded-xl text-xs text-slate-400">
          <p className="text-sm font-semibold text-slate-100">CampusFest</p>
          <p className="mt-2">2025: historical benchmark</p>
          <p>2027: Bengaluru plan</p>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-4 md:p-6 space-y-5">
        <header className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="text-2xl font-bold">{active}</h2>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="flex bg-slate-800 rounded-xl p-1" role="group" aria-label="Data mode">
              {[['historical', 'Historical 2025'], ['operational', 'Operational planning']].map(([value, label]) => (
                <button key={value} onClick={() => switchMode(value)} aria-pressed={mode === value}
                  className={`px-3 py-1.5 rounded-lg text-sm ${mode === value ? 'bg-indigo-600' : 'text-slate-400'}`}>{label}</button>
              ))}
            </div>
            <button className={buttonClass} onClick={() => setRefreshKey((k) => k + 1)}><RefreshCw size={15} />Refresh</button>
          </div>
        </header>

        {showFilters && (
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-xs text-slate-400">{mode === 'historical' ? 'Snapshot (end of day)' : 'Reporting date'}
              <input type="date" aria-label="Snapshot date" className={`${inputClass} mt-1`} value={filters.asOf} onChange={set('asOf')}
                min={mode === 'historical' ? meta.data?.historyStart : undefined} max={mode === 'historical' ? meta.data?.historyEnd : undefined} />
            </label>
            {mode === 'historical' && (
              <label className="text-xs text-slate-400">Activity from (optional)
                <input type="date" aria-label="From date" className={`${inputClass} mt-1`} value={filters.from} onChange={set('from')} min={meta.data?.historyStart} max={filters.asOf || meta.data?.historyEnd} />
              </label>
            )}
            <label className="text-xs text-slate-400">Campaign
              <select aria-label="Campaign filter" className={`${inputClass} mt-1`} value={filters.campaignId} onChange={set('campaignId')}>
                <option value="">All campaigns</option>
                {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            {(filters.asOf || filters.from || filters.campaignId) && <button className={buttonClass} onClick={() => setFilters(noFilters)}>Clear filters</button>}
          </div>
        )}

        {meta.error && <Notice>{meta.error}</Notice>}
        {meta.loading && <Card>Loading…</Card>}
        {invalidRange && showFilters && <Notice>The “from” date must be on or before the snapshot date.</Notice>}

        {meta.data && !invalidRange && (
          <>
            {active === 'Overview' && mode === 'historical' && <HistoricalOverview filters={filters} meta={meta.data} refreshKey={refreshKey} />}
            {active === 'Overview' && mode === 'operational' && <OperationalOverview filters={filters} refreshKey={refreshKey} onChanged={changed} />}
          </>
        )}
        {active === 'Strategy' && <Strategy refreshKey={refreshKey} onChanged={changed} />}
        {active === 'Campaigns' && <CampaignManager refreshKey={refreshKey} onChanged={changed} />}
        {active === 'Tasks' && <TasksManager refreshKey={refreshKey} onChanged={changed} />}
        {active === 'AI Analyst' && <AIAnalyst messages={messages} setMessages={setMessages} context={context} ai={meta.data?.ai} onChanged={changed} />}

        <footer className="text-center text-xs text-slate-500">Festival Growth OS · historical data is synthetic; plan figures are assumptions</footer>
      </main>
    </div>
  )
}

export default App
