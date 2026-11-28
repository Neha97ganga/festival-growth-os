// Chooses the provider and guarantees a labelled answer.
import { createToolRunner } from './tools.js'
import { systemPrompt } from './prompt.js'
import { askClaude } from './anthropic.js'
import { askGemini } from './gemini.js'
import { answerDeterministically } from './fallback.js'

export function providerStatus(env = process.env) {
  const wanted = (env.AI_PROVIDER || 'auto').toLowerCase()
  const has = { anthropic: Boolean(env.ANTHROPIC_API_KEY), gemini: Boolean(env.GEMINI_API_KEY) }
  let provider = 'none'
  if (wanted === 'auto') provider = has.anthropic ? 'anthropic' : has.gemini ? 'gemini' : 'none'
  else if (wanted === 'anthropic' || wanted === 'gemini') provider = has[wanted] ? wanted : 'none'
  const model = provider === 'anthropic' ? env.ANTHROPIC_MODEL || 'claude-opus-5-5'
    : provider === 'gemini' ? env.GEMINI_MODEL || 'gemini-3.6-flash' : null
  return { provider, model }
}

export async function ask({ ds, store, question, history = [], context = {}, env = process.env, clients = {} }) {
  const status = providerStatus(env)
  let failure = null

  if (status.provider !== 'none') {
    const runner = createToolRunner({ ds, store, context })
    try {
      const adapter = status.provider === 'anthropic' ? askClaude : askGemini
      const result = await adapter({ system: systemPrompt(ds, context), history, question, runner, env, ...clients })
      return { mode: status.provider, model: result.model, answer: result.text, toolsUsed: runner.calls, proposals: runner.proposals, notice: null }
    } catch (error) {
      console.error(`AI provider ${status.provider} failed:`, error.message)
      // Do not echo provider error text to the browser.
      failure = `The ${status.provider} request failed${error.status ? ` (HTTP ${error.status})` : ''}, so this is the rule-based answer. Check the server log.`
    }
  }

  const runner = createToolRunner({ ds, store, context })
  const result = await answerDeterministically({ question, history, runner, context })
  return {
    mode: 'rules',
    model: null,
    answer: result.text,
    toolsUsed: runner.calls,
    proposals: runner.proposals,
    notice: failure || 'Rule-based fallback (no LLM API key configured). It understands a limited set of question types.'
  }
}
