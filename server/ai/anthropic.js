// Claude via the official SDK, manual tool-use loop.
import Anthropic from '@anthropic-ai/sdk'
import { TOOL_DEFINITIONS } from './tools.js'

const FALLBACK_CAPABLE = new Set(['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1'])
const MAX_ROUNDS = 8

export async function askClaude({ system, history, question, runner, env = process.env, client }) {
  const model = env.ANTHROPIC_MODEL || 'claude-opus-5-5'
  const api = client || new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 1 })
  const tools = TOOL_DEFINITIONS.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema }))
  const messages = [...history.map((m) => ({ role: m.role, content: m.text })), { role: 'user', content: question }]

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const request = { model, max_tokens: 16000, system, tools, messages }
    if (env.AI_EFFORT) request.output_config = { effort: env.AI_EFFORT }
    const response = FALLBACK_CAPABLE.has(model)
      ? await api.beta.messages.create({ ...request, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' })
      : await api.messages.create(request)

    if (response.stop_reason === 'refusal') throw new Error('The model declined to answer this request')
    if (response.stop_reason === 'max_tokens') throw new Error('The model response was cut off')

    if (response.stop_reason !== 'tool_use') {
      const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
      if (!text) throw new Error('The model returned no text')
      return { text, model: response.model || model }
    }

    // Keep the full assistant content (including thinking blocks) unchanged.
    messages.push({ role: 'assistant', content: response.content })
    const results = []
    for (const block of response.content.filter((b) => b.type === 'tool_use')) {
      try {
        const result = await runner.run(block.name, block.input)
        results.push({ type: 'tool_result', tool_use_id: block.id, content: JSON.stringify(result) })
      } catch (error) {
        results.push({ type: 'tool_result', tool_use_id: block.id, content: `Error: ${error.message}`, is_error: true })
      }
    }
    messages.push({ role: 'user', content: results })
  }
  throw new Error('Tool loop limit reached')
}
