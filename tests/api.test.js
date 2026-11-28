import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { createApp, loadDataset } from '../server/app.js'

const dataset = loadDataset()
const open = new Set()
afterEach(async () => {
  for (const close of open) await close()
  open.clear()
})
const RULES = { AI_PROVIDER: 'none', AI_RATE_LIMIT: '1000' }

async function start(storeFile, env = RULES, clients) {
  const app = createApp({ dataset, storeFile, env, clients })
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  const base = `http://127.0.0.1:${server.address().port}/api`
  const call = async (method, url, body) => {
    const response = await fetch(base + url, {
      method,
      headers: body ? { 'content-type': 'application/json' } : {},
      body: typeof body === 'string' ? body : body ? JSON.stringify(body) : undefined
    })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : null }
  }
  const close = () => new Promise((resolve) => {
    server.closeAllConnections()
    server.close(() => resolve())
  })
  open.add(close)
  return { call, close: async () => { open.delete(close); await close() } }
}

const tempStore = async () => path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'fgos-')), 'store.json')
const ask = (api, question, history = []) => api.call('POST', '/ai/chat', { question, history })

test('read endpoints and filter validation', async () => {
  const api = await start(await tempStore())
  const dash = await api.call('GET', '/dashboard')
  assert.equal(dash.status, 200)
  assert.equal(dash.body.metrics.verifiedAttendees, 2050)
  assert.equal((await api.call('GET', '/dashboard?campaigns=C02')).body.metrics.registeredPeople, 680)
  assert.equal((await api.call('GET', '/dashboard?asOf=nonsense')).status, 400)
  assert.equal((await api.call('GET', '/reallocation?from=C03&to=C04&amount=abc')).status, 400)
  assert.equal((await api.call('GET', '/nope')).status, 404)
  assert.equal((await api.call('GET', '/health')).body.ai.provider, 'none')
  await api.close()
})

test('campaign validation, read-only history and live updates', async () => {
  const api = await start(await tempStore())
  assert.equal((await api.call('POST', '/campaigns', { name: '' })).status, 400)
  assert.equal((await api.call('POST', '/campaigns', { name: 'X', plannedBudget: -1 })).status, 400)
  assert.equal((await api.call('POST', '/campaigns', { name: 'X', startDate: '2027-02-02', endDate: '2027-01-01' })).status, 400)
  assert.equal((await api.call('POST', '/campaigns', { name: 'X', id: 'C01' })).status, 400)
  assert.equal((await api.call('POST', '/campaigns', '{bad json')).status, 400)
  assert.equal((await api.call('PUT', '/campaigns/C02', { name: 'hack' })).status, 403)

  const created = await api.call('POST', '/campaigns', {
    name: 'Test push', owner: 'A', status: 'Active', startDate: '2026-11-30', endDate: '2027-02-20',
    plannedBudget: 10000, actualSpend: 4000, registrations: 100, confirmations: 90, targetRegistrations: 200, targetAttendance: 140
  })
  assert.equal(created.status, 201)
  const id = created.body.id
  const before = (await api.call('GET', '/operational?asOf=2027-01-10')).body
  assert.equal(before.totals.actualSpend, 4000)

  await api.call('PUT', `/campaigns/${id}`, { actualSpend: 350000, registrations: 180, confirmations: 170 })
  const after = (await api.call('GET', '/operational?asOf=2027-01-10')).body
  assert.equal(after.totals.actualSpend, 350000)
  assert.equal(after.totals.registrations, 180)
  assert.ok(after.forecast.attendance > before.forecast.attendance)
  assert.match(after.warnings.join(' '), /exceeds the approved budget/)
  assert.equal((await api.call('PUT', `/campaigns/${id}`, { confirmations: 9999 })).status, 400)

  const chat = await ask(api, 'What is the forecast for next edition?')
  assert.match(chat.body.answer, /3,50,000/)
  assert.equal((await api.call('DELETE', `/campaigns/${id}`)).status, 204)
  await api.close()
})

test('changed targets flow into projections', async () => {
  const api = await start(await tempStore())
  assert.equal((await api.call('PUT', '/settings', { attendeeTarget: 2600 })).status, 200)
  assert.match((await api.call('GET', '/plan')).body.warnings.join(' '), /short of the 2600 target/)
  assert.equal((await api.call('GET', '/operational')).body.targets.attendance, 2600)
  assert.equal((await api.call('PUT', '/settings', { stretchTarget: 100 })).status, 400)
  assert.equal((await api.call('PUT', '/settings', { commitment: 9999 })).status, 400)
  assert.equal((await api.call('PUT', '/settings', { bets: { B1: { treatmentShare: 0.5 } } })).status, 400)
  assert.equal((await api.call('PUT', '/settings', { bets: { B1: { showRate: 2 } } })).status, 400)
  assert.equal((await api.call('PUT', '/settings', { unknown: 1 })).status, 400)
  await api.call('POST', '/settings/reset')
  assert.equal((await api.call('GET', '/operational')).body.targets.attendance, 2400)
  await api.close()
})

test('end-to-end workflow persists across a restart', async () => {
  const file = await tempStore()
  let api = await start(file)
  assert.equal((await api.call('POST', '/demo', { kind: 'simulated' })).status, 201)
  assert.equal((await api.call('POST', '/demo', { kind: 'plan' })).status, 409)

  const op = (await api.call('GET', '/operational')).body
  const weak = op.campaigns.find((c) => c.name.startsWith('Creator'))
  assert.equal(weak.verdict, 'stop or change')

  const first = await ask(api, 'Which campaign is underperforming?')
  assert.match(first.body.answer, /Creator Partners/)
  const history = [{ role: 'user', text: 'Which campaign is underperforming?' }, { role: 'assistant', text: first.body.answer }]
  assert.match((await ask(api, 'Why?', history)).body.answer, /Arithmetic drivers/)
  assert.match((await ask(api, 'Move Rs 10,000 from Creator Partners to Student Referrals')).body.answer, /net \+/)

  const draft = await ask(api, 'Create a task to fix Creator Partners')
  assert.equal(draft.body.proposals.length, 1)
  assert.equal((await api.call('GET', '/tasks')).body.length, 0, 'no task before confirmation')

  const id = draft.body.proposals[0].id
  const confirmed = await api.call('POST', `/ai/proposals/${id}/confirm`, { owner: 'Nisha Rao' })
  assert.equal(confirmed.status, 201)
  assert.equal(confirmed.body.campaignId, weak.id)
  assert.equal((await api.call('POST', `/ai/proposals/${id}/confirm`)).status, 409, 'confirm is single use')

  await api.call('PUT', `/campaigns/${weak.id}`, { registrations: 90, confirmations: 82, actualSpend: 18000 })
  await api.call('PUT', `/tasks/${confirmed.body.id}`, { status: 'Completed' })
  await api.close()

  api = await start(file)
  const tasks = (await api.call('GET', '/tasks')).body
  assert.equal(tasks.length, 1)
  assert.deepEqual([tasks[0].status, tasks[0].source, tasks[0].owner], ['Completed', 'ai', 'Nisha Rao'])
  const updated = (await api.call('GET', '/operational')).body.campaigns.find((c) => c.id === weak.id)
  assert.equal(updated.registrations, 90)
  assert.notEqual(updated.verdict, 'stop or change')
  await api.close()
})

test('reallocation is capped at unspent and uncommitted budget', async () => {
  const api = await start(await tempStore())
  assert.match((await ask(api, 'What can we actually move from Creator Partners?')).body.answer, /can't|Only|no|Historical|Tell me/i)
  await api.call('POST', '/demo', { kind: 'simulated' })
  const before = (await api.call('GET', '/operational')).body
  const creator = before.campaigns.find((c) => c.name.startsWith('Creator'))
  assert.equal(creator.availableBudget, 4000)

  const answer = (await ask(api, 'Move Rs 10,000 from Creator Partners to Student Referrals')).body.answer
  assert.match(answer, /Historical what-if/)
  assert.match(answer, /INR 10,000 is NOT possible now: only INR 4,000/)
  assert.match(answer, /move INR 4,000 from Creator Partners/)
  assert.match(answer, /referral rewards is in its controlled pilot until week 7 \(now week 6\)/)
  assert.match(answer, /move INR 4,000 from Creator Partners \(reduced\) to Organic Search/)
  assert.ok(answer.indexOf('Executable now') < answer.indexOf('Historical what-if'))

  await api.call('PUT', `/campaigns/${creator.id}`, { committedSpend: 3000 })
  assert.match((await ask(api, 'What can we actually move from Creator Partners?')).body.answer, /move INR 1,000 from/)
  await api.call('PUT', `/campaigns/${creator.id}`, { committedSpend: 4000 })
  assert.match((await ask(api, 'What can we actually move from Creator Partners?')).body.answer, /no unspent, uncommitted budget/)
  await api.close()
})

test('scale actions are funded only from reserve and paused lines', async () => {
  const api = await start(await tempStore())
  await api.call('POST', '/demo', { kind: 'simulated' })
  let op = (await api.call('GET', '/operational')).body
  const colleges = () => op.funding.actions.find((a) => a.betId === 'B1')
  assert.equal(op.funding.available, 5000)
  assert.deepEqual([colleges().status, colleges().shortfall], ['blocked: not enough money', 3000])
  // A "stop or change" verdict alone releases nothing; pausing does.
  const retargeting = op.campaigns.find((c) => c.strategyId === 'B5')
  assert.equal(retargeting.verdict, 'stop or change')
  await api.call('PUT', `/campaigns/${retargeting.id}`, { status: 'Paused' })
  op = (await api.call('GET', '/operational')).body
  assert.deepEqual([op.funding.available, op.funding.releasedFromStopped, colleges().status], [15000, 10000, 'fundable'])
  // Using released money elsewhere cannot be counted twice.
  const target = op.campaigns.find((c) => c.strategyId === 'B1')
  await api.call('PUT', `/campaigns/${target.id}`, { plannedBudget: target.plannedBudget + 15000 })
  op = (await api.call('GET', '/operational')).body
  assert.equal(op.funding.available, 0)
  await api.close()
})

test('task validation and legacy store migration', async () => {
  const file = await tempStore()
  await fs.writeFile(file, JSON.stringify({ campaigns: [{ id: 'NEW-1', name: 'Old', budget: 5000 }], tasks: [] }))
  const api = await start(file)
  assert.equal((await api.call('GET', '/campaigns')).body.operational[0].plannedBudget, 5000)
  assert.equal((await api.call('POST', '/tasks', {})).status, 400)
  assert.equal((await api.call('POST', '/tasks', { title: 't', priority: 'Huge' })).status, 400)
  assert.equal((await api.call('POST', '/tasks', { title: 't', campaignId: 'missing' })).status, 400)
  assert.equal((await api.call('PUT', '/tasks/none', { title: 'x' })).status, 404)
  const parallel = await Promise.all(Array.from({ length: 15 }, (_, i) => api.call('POST', '/tasks', { title: `t${i}` })))
  assert.ok(parallel.every((r) => r.status === 201))
  assert.equal((await api.call('GET', '/tasks')).body.length, 15, 'no lost writes')
  await api.close()
})

test('a corrupt store is reported and not overwritten', async () => {
  const file = await tempStore()
  await fs.writeFile(file, '{ broken')
  const api = await start(file)
  const original = console.error
  console.error = () => {}
  assert.equal((await api.call('POST', '/tasks', { title: 'x' })).status, 500)
  console.error = original
  assert.equal(await fs.readFile(file, 'utf-8'), '{ broken')
  await api.close()
})

test('rule-based analyst: unfamiliar, unsupported and follow-up questions', async () => {
  const api = await start(await tempStore())
  for (const q of ['How many attendees were female?', 'What was our sponsor revenue?', 'Which colleges did students come from?', 'Will it rain?', 'What is the meaning of life?']) {
    const r = await ask(api, q)
    assert.match(r.body.answer, /can't answer/, q)
    assert.equal(r.body.mode, 'rules')
  }
  assert.match((await ask(api, 'Did paid social cause more attendance?')).body.answer, /cannot establish causal/)
  assert.match((await ask(api, 'How many registrations did we have as of 15 March?')).body.answer, /1,562/)
  assert.match((await ask(api, 'what was conversion')).body.answer, /68\.75%/)
  const history = [{ role: 'user', text: 'Compare Paid Social with Student Referrals' }, { role: 'assistant', text: 'Paid Social vs Student Referrals' }]
  assert.match((await ask(api, 'and what about Organic Search?', history)).body.answer, /Paid Social vs Organic Search/)
  assert.equal((await ask(api, '')).status, 400)
  await api.close()
})

test('chat is rate limited', async () => {
  const api = await start(await tempStore(), { AI_PROVIDER: 'none', AI_RATE_LIMIT: '2' })
  await ask(api, 'summary')
  await ask(api, 'summary')
  assert.equal((await ask(api, 'summary')).status, 429)
  await api.close()
})
