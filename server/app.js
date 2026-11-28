import express from 'express'
import cors from 'cors'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  prepare, snapshot, targetProgress, campaignTable, diagnose, trends, simulateReallocation, dataQuality
} from './analytics/engine.js'
import { operationalOverview, planCampaigns, simulatedActuals } from './analytics/planning.js'
import { DEFINITIONS } from './analytics/definitions.js'
import { computePlan, DEFAULT_PLAN } from './strategy/model.js'
import { createStore, newId } from './store.js'
import { validateCampaign, validateTask, validateSettings, ValidationError } from './validation.js'
import { ask, providerStatus } from './ai/analyst.js'

const here = path.dirname(fileURLToPath(import.meta.url))
export const HISTORICAL_PATH = path.join(here, '../src/data/historicalData.json')

export const loadDataset = (file = HISTORICAL_PATH) => prepare(JSON.parse(fs.readFileSync(file, 'utf-8')))

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const list = (value) => (value ? String(value).split(',').filter(Boolean) : undefined)
const filtersFrom = (query) => ({
  asOf: query.asOf || undefined,
  from: query.from || undefined,
  campaignIds: list(query.campaigns)
})

/** Small per-IP limiter so a public demo cannot burn through an LLM key. */
function rateLimit(max, windowMs) {
  const hits = new Map()
  return (req, res, next) => {
    const now = Date.now()
    const recent = (hits.get(req.ip) || []).filter((t) => now - t < windowMs)
    if (recent.length >= max) return res.status(429).json({ error: 'Too many requests. Please wait a minute.' })
    recent.push(now)
    hits.set(req.ip, recent)
    next()
  }
}

export function createApp({ dataset, storeFile, env = process.env, staticDir, clients } = {}) {
  const ds = dataset || loadDataset()
  const store = createStore(storeFile || path.join(env.DATA_DIR || here, 'store.json'))
  const app = express()
  app.disable('x-powered-by')
  if (env.TRUST_PROXY) app.set('trust proxy', 1)
  if (env.CORS_ORIGIN) app.use(cors({ origin: env.CORS_ORIGIN.split(',') }))
  app.use(express.json({ limit: '100kb' }))

  app.get('/api/health', (req, res) => res.json({ ok: true, ai: providerStatus(env) }))

  // ---- Historical (read-only) ----
  app.get('/api/meta', (req, res) => res.json({
    event: ds.event,
    historyStart: ds.event.history_start,
    historyEnd: ds.event.history_end,
    campaigns: ds.campaigns.map((c) => ({ id: c.campaign_id, name: c.campaign_name })),
    definitions: DEFINITIONS,
    dataQuality: dataQuality(ds),
    ai: providerStatus(env)
  }))

  app.get('/api/dashboard', (req, res) => {
    const filters = filtersFrom(req.query)
    const snap = snapshot(ds, filters)
    res.json({
      mode: 'historical',
      ...snap,
      targets: targetProgress(ds, snap),
      campaigns: campaignTable(ds, filters),
      diagnosis: diagnose(ds, filters),
      trends: trends(ds, filters)
    })
  })

  app.get('/api/reallocation', (req, res) => {
    res.json(simulateReallocation(ds, { fromId: req.query.from, toId: req.query.to, amount: req.query.amount, asOf: req.query.asOf }))
  })

  // ---- Operational ----
  app.get('/api/operational', async (req, res) => {
    res.json(operationalOverview(ds, await store.read(), filtersFrom(req.query)))
  })

  app.get('/api/plan', async (req, res) => {
    const { settings } = await store.read()
    res.json({ settings, ...computePlan(ds, settings) })
  })

  app.put('/api/settings', async (req, res) => {
    const settings = await store.update('settings.update', (data) => {
      data.settings = validateSettings(req.body, data.settings)
      return data.settings
    })
    res.json(settings)
  })

  app.post('/api/settings/reset', async (req, res) => {
    res.json(await store.update('settings.reset', (data) => (data.settings = structuredClone(DEFAULT_PLAN))))
  })

  app.get('/api/campaigns', async (req, res) => {
    const data = await store.read()
    res.json({ historical: campaignTable(ds, filtersFrom(req.query)), operational: data.campaigns })
  })

  const historicalGuard = (id) => {
    if (ds.campaigns.some((c) => c.campaign_id === id)) throw new HttpError(403, 'Historical records are read-only')
  }

  app.post('/api/campaigns', async (req, res) => {
    const campaign = await store.update('campaign.create', (data) => {
      const fields = validateCampaign(req.body)
      const now = new Date().toISOString()
      const item = { status: 'Draft', dataLabel: 'team-entered', ...fields, id: newId('CMP'), createdAt: now, updatedAt: now }
      data.campaigns.push(item)
      return item
    })
    res.status(201).json(campaign)
  })

  app.put('/api/campaigns/:id', async (req, res) => {
    historicalGuard(req.params.id)
    const campaign = await store.update('campaign.update', (data) => {
      const index = data.campaigns.findIndex((c) => c.id === req.params.id)
      if (index === -1) throw new HttpError(404, 'Campaign not found')
      const fields = validateCampaign(req.body, data.campaigns[index])
      data.campaigns[index] = { ...data.campaigns[index], ...fields, updatedAt: new Date().toISOString() }
      return data.campaigns[index]
    })
    res.json(campaign)
  })

  app.delete('/api/campaigns/:id', async (req, res) => {
    historicalGuard(req.params.id)
    await store.update('campaign.delete', (data) => {
      const before = data.campaigns.length
      data.campaigns = data.campaigns.filter((c) => c.id !== req.params.id)
      if (data.campaigns.length === before) throw new HttpError(404, 'Campaign not found')
      data.tasks = data.tasks.map((t) => (t.campaignId === req.params.id ? { ...t, campaignId: '' } : t))
    })
    res.status(204).end()
  })

  /** Replace operational campaigns with the plan, optionally with SIMULATED actuals. */
  app.post('/api/demo', async (req, res) => {
    const kind = req.body?.kind
    if (!['plan', 'simulated', 'clear'].includes(kind)) throw new HttpError(400, 'kind must be plan, simulated or clear')
    const result = await store.update(`demo.${kind}`, (data) => {
      if (data.campaigns.length && req.body.replace !== true) {
        throw new HttpError(409, 'Operational campaigns already exist. Send replace=true to overwrite them.')
      }
      const now = new Date().toISOString()
      let items = []
      let reportingDate = null
      if (kind === 'plan') items = planCampaigns(ds, data.settings)
      if (kind === 'simulated') {
        const sim = simulatedActuals(ds, data.settings)
        items = sim.campaigns
        reportingDate = sim.asOf
      }
      data.campaigns = items.map((c) => ({ ...c, id: newId('CMP'), createdAt: now, updatedAt: now }))
      data.tasks = data.tasks.map((t) => ({ ...t, campaignId: '' }))
      data.settings.reportingDate = reportingDate
      return { campaigns: data.campaigns.length, reportingDate }
    })
    res.status(201).json(result)
  })

  app.get('/api/tasks', async (req, res) => res.json((await store.read()).tasks))

  const insertTask = (data, fields, source) => {
    const now = new Date().toISOString()
    const task = { status: 'Pending', priority: 'Medium', owner: '', description: '', dueDate: '', campaignId: '', ...fields, id: newId('TASK'), source, createdAt: now, updatedAt: now }
    data.tasks.push(task)
    return task
  }

  app.post('/api/tasks', async (req, res) => {
    const task = await store.update('task.create', (data) =>
      insertTask(data, validateTask(req.body, null, data.campaigns.map((c) => c.id)), 'manual'))
    res.status(201).json(task)
  })

  app.put('/api/tasks/:id', async (req, res) => {
    const task = await store.update('task.update', (data) => {
      const index = data.tasks.findIndex((t) => t.id === req.params.id)
      if (index === -1) throw new HttpError(404, 'Task not found')
      const fields = validateTask(req.body, data.tasks[index], data.campaigns.map((c) => c.id))
      data.tasks[index] = { ...data.tasks[index], ...fields, updatedAt: new Date().toISOString() }
      return data.tasks[index]
    })
    res.json(task)
  })

  app.delete('/api/tasks/:id', async (req, res) => {
    await store.update('task.delete', (data) => {
      const before = data.tasks.length
      data.tasks = data.tasks.filter((t) => t.id !== req.params.id)
      if (data.tasks.length === before) throw new HttpError(404, 'Task not found')
    })
    res.status(204).end()
  })

  // ---- AI analyst ----
  app.post('/api/ai/chat', rateLimit(Number(env.AI_RATE_LIMIT) || 20, 60_000), async (req, res) => {
    const { question, history = [], context = {} } = req.body || {}
    if (typeof question !== 'string' || !question.trim() || question.length > 1000) {
      throw new HttpError(400, 'question must be 1-1000 characters')
    }
    if (!Array.isArray(history)) throw new HttpError(400, 'history must be an array')
    const turns = history
      .filter((m) => m && ['user', 'assistant'].includes(m.role) && typeof m.text === 'string' && m.text)
      .slice(-12)
      .map((m) => ({ role: m.role, text: m.text.slice(0, 4000) }))
    while (turns.length && turns[0].role !== 'user') turns.shift()
    const safeContext = {
      mode: context.mode === 'operational' ? 'operational' : 'historical',
      asOf: context.asOf || undefined,
      from: context.from || undefined,
      campaignIds: Array.isArray(context.campaignIds) && context.campaignIds.length ? context.campaignIds : undefined
    }
    snapshot(ds, safeContext) // rejects invalid filters with 400
    res.json(await ask({ ds, store, question: question.trim(), history: turns, context: safeContext, env, clients }))
  })

  app.post('/api/ai/proposals/:id/confirm', async (req, res) => {
    const outcome = await store.update('proposal.confirm', (data) => {
      const proposal = data.proposals.find((p) => p.id === req.params.id)
      if (!proposal) throw new HttpError(404, 'Proposal not found')
      if (proposal.status !== 'pending') throw new HttpError(409, `Proposal already ${proposal.status}`)
      // Optional edits by the user before confirming.
      const edits = validateTask(req.body || {}, proposal.task, data.campaigns.map((c) => c.id))
      const campaignId = data.campaigns.some((c) => c.id === proposal.task.campaignId) ? proposal.task.campaignId : ''
      const task = insertTask(data, { ...proposal.task, campaignId, ...edits }, 'ai')
      proposal.status = 'confirmed'
      proposal.taskId = task.id
      return task
    })
    res.status(201).json(outcome)
  })

  app.post('/api/ai/proposals/:id/cancel', async (req, res) => {
    await store.update('proposal.cancel', (data) => {
      const proposal = data.proposals.find((p) => p.id === req.params.id)
      if (!proposal) throw new HttpError(404, 'Proposal not found')
      if (proposal.status !== 'pending') throw new HttpError(409, `Proposal already ${proposal.status}`)
      proposal.status = 'cancelled'
    })
    res.json({ ok: true })
  })

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }))

  if (staticDir && fs.existsSync(path.join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir))
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next()
      res.sendFile(path.join(staticDir, 'index.html'))
    })
  }

  app.use((error, req, res, _next) => {
    if (error instanceof ValidationError) return res.status(400).json({ error: error.message, details: error.details })
    if (error instanceof RangeError) return res.status(400).json({ error: error.message })
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' })
    if (error.status && error.status < 500) return res.status(error.status).json({ error: error.message })
    console.error(error)
    res.status(500).json({ error: 'Internal server error' })
  })

  return app
}
