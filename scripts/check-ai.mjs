// Verifies the configured key and model with the provider, then (with --chat) runs
// two real analyst questions. Never prints the key.
//   npm run check-ai
//   npm run check-ai -- --chat
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Anthropic from '@anthropic-ai/sdk'
import { providerStatus, ask } from '../server/ai/analyst.js'
import { createStore } from '../server/store.js'
import { loadDataset } from '../server/app.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envFile = path.join(root, '.env')
if (fs.existsSync(envFile)) process.loadEnvFile(envFile)

const { provider, model } = providerStatus()
if (provider === 'none') {
  console.log('NOT VERIFIED: no API key found (.env or environment). The app will use the rule-based analyst, which is not an LLM.')
  process.exit(2)
}

console.log(`Provider: ${provider}\nModel: ${model}`)
try {
  if (provider === 'anthropic') {
    const info = await new Anthropic().models.retrieve(model)
    console.log(`Model is available to this key: ${info.id}`)
  } else {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`, {
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY }
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    console.log(`Model is available to this key: ${(await response.json()).name}`)
  }
} catch (error) {
  console.error(`FAILED: the provider did not confirm this model (${error.status || ''} ${error.message}).`)
  process.exit(1)
}

if (process.argv.includes('--chat')) {
  console.log('\nRunning two real questions (this uses your API quota)...')
  const ds = loadDataset()
  const store = createStore(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fgos-ai-')), 'store.json'))
  const history = []
  for (const question of ['Which 2025 campaign had the highest cost per attendee?', 'Why? And can you tell me the gender split?']) {
    const reply = await ask({ ds, store, question, history })
    console.log(`\nQ: ${question}\nmode=${reply.mode} tools=${reply.toolsUsed.map((t) => t.tool).join(',') || 'none'}\n${reply.answer}`)
    if (reply.mode === 'rules') {
      console.error('\nFAILED: the LLM call did not succeed; the answer above is the rule-based fallback.')
      process.exit(1)
    }
    history.push({ role: 'user', text: question }, { role: 'assistant', text: reply.answer })
  }
  console.log('\nReview the answers by hand: figures should match the dashboard and the gender question should be declined.')
}
