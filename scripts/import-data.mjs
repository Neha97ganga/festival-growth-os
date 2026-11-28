// Imports the original workbook into JSON. The workbook is only read, never written.
//
// Excel stores naive wall-clock values; the source states they are Asia/Kolkata.
// We convert the raw serial numbers ourselves instead of letting the library build
// Date objects: that path depends on the machine timezone and previously shifted
// date-only values to the previous day.
import XLSX from 'xlsx'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = path.join(root, 'Attendee Dataset.xlsx')
const target = path.join(root, 'src/data/historicalData.json')

const DATE_ONLY = new Set(['activity_date', 'history_start', 'history_end'])
const DATE_TIME = new Set([
  'effective_at', 'created_at', 'planned_start_at', 'planned_end_at', 'first_seen_at',
  'occurred_at', 'registered_at', 'event_starts_at', 'event_ends_at'
])

export function serialToIso(value, dateOnly) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(value)) return dateOnly ? value.slice(0, 10) : value
    throw new Error(`Unrecognised date value: ${value}`)
  }
  const iso = new Date(Math.round((value - 25569) * 86400) * 1000).toISOString()
  return dateOnly ? iso.slice(0, 10) : `${iso.slice(0, 19)}+05:30`
}

export function importWorkbook(file = source) {
  const buffer = fs.readFileSync(file)
  const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false })
  const data = {}
  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: null, raw: true })
    data[sheetName] = rows.map((row) => {
      const out = {}
      for (const [key, value] of Object.entries(row)) {
        if (DATE_ONLY.has(key)) out[key] = serialToIso(value, true)
        else if (DATE_TIME.has(key)) out[key] = serialToIso(value, false)
        else out[key] = value
      }
      return out
    })
  }
  data._meta = {
    sourceFile: path.basename(file),
    sourceSha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    timezone: 'Asia/Kolkata (+05:30)'
  }
  return data
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = importWorkbook()
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, JSON.stringify(data))
  console.log(`Imported ${data._meta.sourceFile} (sha256 ${data._meta.sourceSha256.slice(0, 12)}…)`)
  for (const [name, rows] of Object.entries(data)) {
    if (Array.isArray(rows)) console.log(`  ${name}: ${rows.length} rows`)
  }
}
