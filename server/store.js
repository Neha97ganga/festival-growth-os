// JSON persistence for operational (editable) records only. Historical data is
// never written. Writes are serialised and atomic (temp file + rename).
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { DEFAULT_PLAN } from './strategy/model.js'

const emptyStore = () => ({
  version: 2,
  settings: structuredClone(DEFAULT_PLAN),
  campaigns: [],
  tasks: [],
  proposals: [],
  audit: []
})

export const newId = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

/** Upgrade the original {campaigns, tasks} shape without losing records. */
function migrate(raw) {
  const base = emptyStore()
  const settings = { ...base.settings, ...(raw.settings || {}) }
  settings.coreSpend = { ...base.settings.coreSpend, ...(raw.settings?.coreSpend || {}) }
  settings.bets = Object.fromEntries(
    Object.entries(base.settings.bets).map(([id, v]) => [id, { ...v, ...(raw.settings?.bets?.[id] || {}) }])
  )
  const campaigns = (raw.campaigns || []).map(({ budget, createdAt, ...c }) => ({
    ...c,
    plannedBudget: Number(c.plannedBudget ?? budget ?? 0),
    actualSpend: Number(c.actualSpend ?? 0),
    status: c.status || 'Draft',
    dataLabel: c.dataLabel || 'team-entered',
    createdAt: createdAt || new Date().toISOString()
  }))
  return {
    ...base, ...raw, version: 2, settings, campaigns,
    tasks: raw.tasks || [], proposals: raw.proposals || [], audit: raw.audit || []
  }
}

export function createStore(file) {
  let queue = Promise.resolve()

  async function read() {
    let content
    try {
      content = await fs.readFile(file, 'utf-8')
    } catch (error) {
      if (error.code === 'ENOENT') return emptyStore()
      throw error
    }
    try {
      return migrate(JSON.parse(content))
    } catch (error) {
      // Never overwrite a file we could not parse.
      throw new Error(`Store file ${path.basename(file)} is corrupt: ${error.message}`, { cause: error })
    }
  }

  async function write(data) {
    await fs.mkdir(path.dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    await fs.writeFile(temp, JSON.stringify(data, null, 2), 'utf-8')
    for (let attempt = 0; ; attempt += 1) {
      try {
        await fs.rename(temp, file)
        return
      } catch (error) {
        // Windows can briefly lock the destination (antivirus, indexer).
        if (attempt >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error
        await new Promise((resolve) => setTimeout(resolve, 50 * (attempt + 1)))
      }
    }
  }

  /** Run `mutator` on the latest data and persist it; errors leave the file untouched. */
  function update(action, mutator) {
    const run = queue.then(async () => {
      const data = await read()
      const result = await mutator(data)
      data.audit = [...data.audit, { at: new Date().toISOString(), action }].slice(-500)
      await write(data)
      return result
    })
    queue = run.catch(() => {})
    return run
  }

  return { read, update, file }
}
