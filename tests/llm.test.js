// The provider adapters are exercised against FAKE clients. These tests prove the
// tool loop and safety rules, NOT that a real model answers well.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { loadDataset } from '../server/app.js'
import { createStore } from '../server/store.js'
import { ask, providerStatus } from '../server/ai/analyst.js'

const ds = loadDataset()
const newStore = async () => createStore(path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'fgos-llm-')), 'store.json'))

test('provider selection', () => {
  assert.equal(providerStatus({}).provider, 'none')
  assert.equal(providerStatus({ ANTHROPIC_API_KEY: 'k' }).model, 'claude-opus-5-5')
  assert.equal(providerStatus({ GEMINI_API_KEY: 'k' }).provider, 'gemini')
  assert.equal(providerStatus({ ANTHROPIC_API_KEY: 'k', AI_PROVIDER: 'none' }).provider, 'none')
  assert.equal(providerStatus({ AI_PROVIDER: 'gemini' }).provider, 'none')
})

test('Claude adapter runs tools, returns results and cannot create tasks itself', async () => {
  const store = await newStore()
  const requests = []
  const script = [
    { stop_reason: 'tool_use', content: [
      { type: 'tool_use', id: 't1', name: 'get_historical_overview', input: {} },
      { type: 'tool_use', id: 't2', name: 'propose_task', input: { title: 'Fix Creator', description: 'd', priority: 'High' } },
      { type: 'tool_use', id: 't3', name: 'create_task', input: {} }
    ] },
    { stop_reason: 'end_turn', model: 'claude-opus-5-5', content: [{ type: 'text', text: 'Done.' }] }
  ]
  const create = async (request) => {
    requests.push(structuredClone(request))
    return script.shift()
  }
  const client = { messages: { create }, beta: { messages: { create } } }
  const result = await ask({ ds, store, question: 'How did we do?', env: { ANTHROPIC_API_KEY: 'k' }, clients: { client } })

  assert.equal(result.mode, 'anthropic')
  assert.equal(result.answer, 'Done.')
  assert.equal(result.proposals.length, 1)
  assert.equal((await store.read()).tasks.length, 0)
  assert.equal(requests[0].fallbacks, 'default')
  assert.ok(!requests[0].tools.some((t) => t.name === 'create_task'))
  const results = requests[1].messages.at(-1).content
  assert.match(results[0].content, /"verifiedAttendees":2050/)
  assert.equal(results[2].is_error, true)
})

test('Gemini adapter sends function responses back', async () => {
  const bodies = []
  const turns = [
    { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'list_tasks', args: {} }, thoughtSignature: 'sig' }] } }] },
    { candidates: [{ content: { role: 'model', parts: [{ text: 'No tasks.' }] } }] }
  ]
  const fetchImpl = async (url, init) => {
    bodies.push(JSON.parse(init.body))
    return { ok: true, json: async () => turns.shift() }
  }
  const result = await ask({ ds, store: await newStore(), question: 'tasks?', env: { GEMINI_API_KEY: 'k' }, clients: { fetchImpl } })
  assert.equal(result.answer, 'No tasks.')
  assert.equal(bodies[1].contents.at(-2).parts[0].thoughtSignature, 'sig')
  assert.deepEqual(bodies[1].contents.at(-1).parts[0].functionResponse.response, { result: { tasks: [] } })
})

test('provider failure falls back to rules without leaking error details', async () => {
  const original = console.error
  console.error = () => {}
  const fetchImpl = async () => ({ ok: false, status: 401, text: async () => 'secret-detail' })
  const result = await ask({ ds, store: await newStore(), question: 'Give me a summary', env: { GEMINI_API_KEY: 'k' }, clients: { fetchImpl } })
  console.error = original
  assert.equal(result.mode, 'rules')
  assert.match(result.notice, /request failed/)
  assert.doesNotMatch(JSON.stringify(result), /secret-detail/)
  assert.match(result.answer, /2,050/)
})
