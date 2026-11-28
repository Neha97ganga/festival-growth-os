import { useEffect, useRef, useState } from 'react'
import { Bot, Send, Sparkles, CheckCircle2, ClipboardList } from 'lucide-react'
import { askAnalyst, confirmProposal, cancelProposal, errorMessage } from '../services/api'
import { Card, Notice } from './ui'
import { inputClass, buttonClass, primaryClass } from './format'

const SUGGESTIONS = [
  'Which campaign is underperforming?',
  'Why?',
  'Compare it with College Partnerships',
  'Move Rs 10,000 from Creator Partners to Student Referrals',
  'What can we actually move from Creator Partners?',
  'Create a task to fix Creator Partners',
  'What is the forecast for next edition?',
  'How many attendees were female?'
]

const greeting = {
  role: 'assistant',
  text: 'Ask about campaign performance, bottlenecks, budget what-ifs, the forecast, the growth plan or tasks. I use the saved data at the moment you ask, and I can draft tasks for you to confirm.'
}

function Proposal({ proposal, onResolved }) {
  // The resolved state is stored with the message so it survives tab switches.
  const [state, setState] = useState(proposal.uiState || 'pending')
  const [error, setError] = useState('')
  const [owner, setOwner] = useState(proposal.task.owner || '')
  const [dueDate, setDueDate] = useState(proposal.task.dueDate || '')

  const resolve = async (confirm) => {
    try {
      setState('saving')
      setError('')
      if (confirm) await confirmProposal(proposal.id, { owner, dueDate })
      else await cancelProposal(proposal.id)
      setState(confirm ? 'confirmed' : 'cancelled')
      onResolved(proposal.id, confirm ? 'confirmed' : 'cancelled')
    } catch (e) {
      setError(errorMessage(e))
      setState('pending')
    }
  }

  return (
    <div className="mt-3 border border-indigo-500/40 bg-indigo-500/10 rounded-xl p-3">
      <p className="text-xs text-indigo-300 flex items-center gap-1"><ClipboardList size={13} />PROPOSED TASK — not saved until you confirm</p>
      <p className="font-semibold text-sm mt-1">{proposal.task.title}</p>
      <p className="text-xs text-slate-300 mt-1">{proposal.task.description}</p>
      <p className="text-xs text-amber-300 mt-1">Priority: {proposal.task.priority}</p>
      {(state === 'pending' || state === 'saving') && (
        <>
          <div className="grid sm:grid-cols-2 gap-2 mt-2">
            <label className="text-xs text-slate-400">Owner<input className={`${inputClass} mt-1`} value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
            <label className="text-xs text-slate-400">Deadline<input type="date" className={`${inputClass} mt-1`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
          </div>
          <div className="flex gap-2 mt-2">
            <button className={primaryClass} disabled={state === 'saving'} onClick={() => resolve(true)}>Confirm and create</button>
            <button className={buttonClass} disabled={state === 'saving'} onClick={() => resolve(false)}>Cancel</button>
          </div>
        </>
      )}
      {state === 'confirmed' && <p className="text-emerald-300 text-sm mt-2 flex items-center gap-1"><CheckCircle2 size={15} />Task created and saved. See the Tasks tab.</p>}
      {state === 'cancelled' && <p className="text-slate-400 text-sm mt-2">Proposal cancelled. Nothing was saved.</p>}
      {error && <div className="mt-2"><Notice>{error}</Notice></div>}
    </div>
  )
}

// `messages` lives in App so the conversation survives tab switches.
export default function AIAnalyst({ messages, setMessages, context, ai, onChanged }) {
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [messages, sending])

  const resolved = (id, uiState) => {
    setMessages((previous) => previous.map((m) => (m.proposals
      ? { ...m, proposals: m.proposals.map((p) => (p.id === id ? { ...p, uiState } : p)) }
      : m)))
    if (uiState === 'confirmed') onChanged()
  }

  const send = async (text) => {
    const cleaned = text.trim()
    if (!cleaned || sending) return
    const history = messages.map(({ role, text: t }) => ({ role, text: t }))
    setMessages((previous) => [...previous, { role: 'user', text: cleaned }])
    setQuestion('')
    setError('')
    setSending(true)
    try {
      const reply = await askAnalyst({ question: cleaned, history, context })
      setMessages((previous) => [...previous, {
        role: 'assistant', text: reply.answer, mode: reply.mode, model: reply.model,
        tools: reply.toolsUsed, proposals: reply.proposals, notice: reply.notice
      }])
    } catch (e) {
      setError(errorMessage(e))
      setMessages((previous) => previous.slice(0, -1))
      setQuestion(cleaned)
    } finally {
      setSending(false)
    }
  }

  const live = ai && ai.provider !== 'none'

  return (
    <div className="space-y-4">
      <Notice tone={live ? 'info' : 'warn'}>
        {live
          ? `LLM mode: ${ai.provider} (${ai.model}). Numbers come from backend tools; check the "data used" line under each answer.`
          : 'Rule-based fallback — no LLM API key is configured. Answers are deterministic and limited to supported question types. Set ANTHROPIC_API_KEY or GEMINI_API_KEY on the server for LLM mode.'}
      </Notice>

      <Card
        title={<span className="flex items-center gap-2"><Bot size={18} />Growth analyst</span>}
        note={`Context: ${context.mode} view, snapshot ${context.asOf || 'latest'}${context.from ? `, from ${context.from}` : ''}${context.campaignIds ? `, campaign ${context.campaignIds[0]}` : ''}.`}
        actions={<button className={buttonClass} onClick={() => setMessages([greeting])}>Clear chat</button>}
      >
        <div className="space-y-3 max-h-[32rem] overflow-y-auto pr-1" aria-live="polite">
          {messages.map((message, index) => (
            <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[92%] rounded-2xl p-3 ${message.role === 'user' ? 'bg-indigo-600' : 'bg-slate-800'}`}>
                {message.role === 'assistant' && (
                  <p className="text-xs text-indigo-300 mb-1 flex items-center gap-1">
                    <Sparkles size={12} />
                    {message.mode === 'rules' ? 'Rule-based analyst' : message.mode ? `${message.model}` : 'Growth analyst'}
                  </p>
                )}
                <p className="text-sm whitespace-pre-line leading-6">{message.text}</p>
                {message.notice && <p className="text-xs text-amber-300 mt-2">{message.notice}</p>}
                {message.tools?.length > 0 && (
                  <details className="text-xs text-slate-400 mt-2">
                    <summary className="cursor-pointer">Data used: {[...new Set(message.tools.map((t) => t.tool))].join(', ')}</summary>
                    <ul className="mt-1">{message.tools.map((t, i) => <li key={i}>{t.tool} {JSON.stringify(t.input)}</li>)}</ul>
                  </details>
                )}
                {message.proposals?.map((p) => <Proposal key={p.id} proposal={p} onResolved={resolved} />)}
              </div>
            </div>
          ))}
          {sending && <p className="text-sm text-slate-400">Analysing current data…</p>}
          <div ref={endRef} />
        </div>

        {error && <div className="mt-3"><Notice>{error}</Notice></div>}

        <div className="flex flex-wrap gap-2 mt-4">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="text-xs bg-slate-800 hover:bg-slate-700 disabled:opacity-40 px-3 py-2 rounded-lg" disabled={sending} onClick={() => send(s)}>{s}</button>
          ))}
        </div>

        <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); send(question) }}>
          <input aria-label="Question" maxLength={1000} className={inputClass} placeholder="Ask about your festival growth data…" value={question} onChange={(e) => setQuestion(e.target.value)} />
          <button type="submit" aria-label="Send" className={primaryClass} disabled={!question.trim() || sending}><Send size={16} /></button>
        </form>
      </Card>
    </div>
  )
}
