// Input validation for every write. Unknown fields are rejected so that client
// payloads can never overwrite ids, timestamps or historical records.
import { isValidDate } from './analytics/engine.js'
import { BETS } from './strategy/model.js'

export class ValidationError extends Error {
  constructor(details) {
    super(details.join('; '))
    this.name = 'ValidationError'
    this.status = 400
    this.details = details
  }
}

export const CAMPAIGN_STATUSES = ['Draft', 'Planned', 'Active', 'Paused', 'Completed']
export const TASK_STATUSES = ['Pending', 'In Progress', 'Blocked', 'Completed']
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical']

export const CAMPAIGN_COUNTS = [
  'reach', 'impressions', 'clicks', 'sessions', 'identified', 'registrationStarts',
  'registrations', 'confirmations', 'attendance', 'targetRegistrations', 'targetAttendance'
]
const CAMPAIGN_MONEY = ['plannedBudget', 'actualSpend', 'committedSpend']
const CAMPAIGN_TEXT = { name: 120, channel: 60, objective: 200, audience: 300, owner: 80, notes: 1000 }
const MAX = 10_000_000

function text(errors, out, key, value, limit) {
  if (typeof value !== 'string') return errors.push(`${key} must be text`)
  const trimmed = value.trim()
  if (trimmed.length > limit) return errors.push(`${key} must be at most ${limit} characters`)
  out[key] = trimmed
}

function integer(errors, out, key, value) {
  const n = value === '' || value === null ? 0 : Number(value)
  if (!Number.isInteger(n) || n < 0 || n > MAX) return errors.push(`${key} must be a whole number from 0 to ${MAX}`)
  out[key] = n
}

function date(errors, out, key, value) {
  if (value === '' || value === null) {
    out[key] = ''
    return
  }
  if (!isValidDate(value)) return errors.push(`${key} must be a YYYY-MM-DD date`)
  out[key] = value
}

function oneOf(errors, out, key, value, allowed) {
  if (!allowed.includes(value)) return errors.push(`${key} must be one of: ${allowed.join(', ')}`)
  out[key] = value
}

function requireObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError(['Request body must be a JSON object'])
}

/** Validate a campaign patch merged over `existing`. */
export function validateCampaign(body, existing = null) {
  requireObject(body)
  const errors = []
  const out = {}
  for (const [key, value] of Object.entries(body)) {
    if (CAMPAIGN_TEXT[key]) text(errors, out, key, value, CAMPAIGN_TEXT[key])
    else if (CAMPAIGN_COUNTS.includes(key) || CAMPAIGN_MONEY.includes(key)) integer(errors, out, key, value)
    else if (key === 'startDate' || key === 'endDate') date(errors, out, key, value)
    else if (key === 'status') oneOf(errors, out, key, value, CAMPAIGN_STATUSES)
    else if (key === 'strategyId') {
      if (value === '' || value === null) out[key] = ''
      else oneOf(errors, out, key, value, BETS.map((b) => b.id))
    } else if (key === 'dataLabel') oneOf(errors, out, key, value, ['team-entered', 'simulated'])
    else errors.push(`Unknown field: ${key}`)
  }
  const merged = { ...(existing || {}), ...out }
  if (!merged.name) errors.push('name is required')
  if (merged.startDate && merged.endDate && merged.endDate < merged.startDate) errors.push('endDate must be on or after startDate')
  if ((merged.confirmations || 0) > (merged.registrations || 0)) errors.push('confirmations cannot exceed registrations')
  if ((merged.attendance || 0) > (merged.registrations || 0)) errors.push('attendance cannot exceed registrations (record walk-ins in plan settings)')
  if ((merged.impressions || 0) > 0 && (merged.clicks || 0) > merged.impressions) errors.push('clicks cannot exceed impressions')
  if (errors.length) throw new ValidationError(errors)
  return out
}

export function validateTask(body, existing = null, campaignIds = []) {
  requireObject(body)
  const errors = []
  const out = {}
  for (const [key, value] of Object.entries(body)) {
    if (key === 'title') text(errors, out, key, value, 160)
    else if (key === 'description') text(errors, out, key, value, 2000)
    else if (key === 'owner') text(errors, out, key, value, 80)
    else if (key === 'priority') oneOf(errors, out, key, value, PRIORITIES)
    else if (key === 'status') oneOf(errors, out, key, value, TASK_STATUSES)
    else if (key === 'dueDate') date(errors, out, key, value)
    else if (key === 'campaignId') {
      if (value === '' || value === null) out[key] = ''
      else if (campaignIds.includes(value)) out[key] = value
      else errors.push(`campaignId ${value} does not exist`)
    } else errors.push(`Unknown field: ${key}`)
  }
  if (!{ ...(existing || {}), ...out }.title) errors.push('title is required')
  if (errors.length) throw new ValidationError(errors)
  return out
}

const BET_FIELDS = {
  audience: [0, MAX], reachRate: [0, 1], registrationRate: [0, 1], showRate: [0, 1], treatmentShare: [0, 1], pilotShare: [0, 1], pilotWeeks: [0, 52], activeWeeks: [1, 52],
  overlap: [0, 1], incrementalBudget: [0, MAX], confidence: [0, 1]
}

function number(errors, key, value, min, max) {
  const n = Number(value)
  if (value === '' || value === null || !Number.isFinite(n) || n < min || n > max) {
    errors.push(`${key} must be a number from ${min} to ${max}`)
    return null
  }
  return n
}

/** Returns the complete, validated settings object. */
export function validateSettings(body, current) {
  requireObject(body)
  const errors = []
  const next = structuredClone(current)
  const intRanges = {
    budget: [0, MAX], reserve: [0, MAX], dailyCapacity: [1, MAX], attendeeTarget: [1, MAX],
    stretchTarget: [1, MAX], commitment: [1, MAX], registrationTarget: [1, MAX]
  }
  for (const [key, value] of Object.entries(body)) {
    if (intRanges[key]) {
      const n = number(errors, key, value, ...intRanges[key])
      if (n !== null) next[key] = Math.round(n)
    } else if (key === 'eventDate' || key === 'campaignStart') {
      if (isValidDate(value)) next[key] = value
      else errors.push(`${key} must be a YYYY-MM-DD date`)
    } else if (key === 'reportingDate') {
      if (value === null || value === '') next[key] = null
      else if (isValidDate(value)) next[key] = value
      else errors.push('reportingDate must be a YYYY-MM-DD date or empty')
    } else if (key === 'coreSpend' && value && typeof value === 'object') {
      for (const [id, spend] of Object.entries(value)) {
        if (!(id in next.coreSpend)) errors.push(`Unknown core line: ${id}`)
        else {
          const n = number(errors, `coreSpend.${id}`, spend, 0, MAX)
          if (n !== null) next.coreSpend[id] = Math.round(n)
        }
      }
    } else if (key === 'bets' && value && typeof value === 'object') {
      for (const [id, patch] of Object.entries(value)) {
        if (!next.bets[id] || !patch || typeof patch !== 'object') {
          errors.push(`Unknown bet: ${id}`)
          continue
        }
        for (const [field, raw] of Object.entries(patch)) {
          if (!BET_FIELDS[field] || !(field in next.bets[id])) errors.push(`Unknown bet field: ${field}`)
          else {
            const n = number(errors, `${id}.${field}`, raw, ...BET_FIELDS[field])
            if (n !== null) next.bets[id][field] = n
          }
        }
      }
    } else errors.push(`Unknown setting: ${key}`)
  }
  if (next.commitment > next.attendeeTarget) errors.push('commitment must not exceed attendeeTarget')
  if (next.stretchTarget < next.attendeeTarget) errors.push('stretchTarget must be at least attendeeTarget')
  if (next.campaignStart >= next.eventDate) errors.push('campaignStart must be before eventDate')
  if (errors.length) throw new ValidationError(errors)
  return next
}
