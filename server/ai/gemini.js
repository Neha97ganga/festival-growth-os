// Google Gemini over its REST generateContent API with function calling.
import { TOOL_DEFINITIONS } from './tools.js'

const MAX_ROUNDS = 8

// Gemini accepts an OpenAPI subset: no additionalProperties, no empty objects.
function toGeminiSchema(schema) {
  const { additionalProperties: _a, ...rest } = schema
  const out = { ...rest }
  if (out.properties) {
    out.properties = Object.fromEntries(Object.entries(out.properties).map(([k, v]) => [k, toGeminiSchema(v)]))
  }
  if (out.items) out.items = toGeminiSchema(out.items)
  return out
}

function declarations() {
  return TOOL_DEFINITIONS.map((t) => {
    const hasProps = Object.keys(t.schema.properties).length > 0
    const declaration = { name: t.name, description: t.description }
    if (t.name === 'run_plan_scenario') {
      // Free-form object is passed as a JSON string for this provider.
      declaration.parameters = { type: 'object', properties: { changes: { type: 'string', description: `JSON object. ${t.schema.properties.changes.description}` } }, required: ['changes'] }
    } else if (hasProps) {
      declaration.parameters = toGeminiSchema(t.schema)
    }
    return declaration
  })
}

export async function askGemini({ system, history, question, runner, env = process.env, fetchImpl = fetch }) {
  const model = env.GEMINI_MODEL || 'gemini-3.6-flash'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
  const contents = [
    ...history.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
    { role: 'user', parts: [{ text: question }] }
  ]

  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: [{ functionDeclarations: declarations() }]
      }),
      signal: AbortSignal.timeout(90_000)
    })
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 300)
      throw new Error(`Gemini API ${response.status}: ${detail}`)
    }
    const body = await response.json()
    const content = body.candidates?.[0]?.content
    const parts = content?.parts || []
    const calls = parts.filter((p) => p.functionCall)
    if (!calls.length) {
      const text = parts.filter((p) => p.text && !p.thought).map((p) => p.text).join('\n').trim()
      if (!text) throw new Error('The model returned no text')
      return { text, model }
    }
    // Return the model turn unchanged so thought signatures survive.
    contents.push(content)
    const responses = []
    for (const { functionCall } of calls) {
      let payload
      try {
        const input = { ...(functionCall.args || {}) }
        if (functionCall.name === 'run_plan_scenario' && typeof input.changes === 'string') input.changes = JSON.parse(input.changes)
        payload = { result: await runner.run(functionCall.name, input) }
      } catch (error) {
        payload = { error: error.message }
      }
      responses.push({ functionResponse: { name: functionCall.name, ...(functionCall.id ? { id: functionCall.id } : {}), response: payload } })
    }
    contents.push({ role: 'user', parts: responses })
  }
  throw new Error('Tool loop limit reached')
}
