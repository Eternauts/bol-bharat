import { beforeEach, describe, expect, it } from 'vitest'
import {
  ADVANCE_4_DAYS,
  advanceTime,
  findDuplicate,
  listComplaints,
  myComplaints,
  resetDemo,
  statusOf,
  submitComplaint,
  updateSettings,
  flushOutbox,
  type NewComplaint,
} from './store'

const payload = (p: Partial<NewComplaint> = {}): NewComplaint => ({
  issue_type: 'water',
  otherIssues: [],
  area: 'Whitefield',
  street: '5th Cross',
  location_text: 'Whitefield 5th Cross',
  duration: '4 days',
  durationDays: 4,
  scope: 'street',
  urgency: 'normal',
  language: 'hinglish',
  confidence: 0.94,
  department: 'BWSSB',
  transcript: 'test',
  helper: null,
  ...p,
})

describe('store and mock API', () => {
  beforeEach(() => resetDemo())

  it('seeds three sample complaints', () => {
    expect(listComplaints()).toHaveLength(3)
    expect(myComplaints()[0].area).toBe('Malleshwaram')
    expect(statusOf(myComplaints()[0])).toBe('In progress')
  })

  it('files a complaint with a BB-2026-XXXX id', async () => {
    const r = await submitComplaint(payload())
    expect(r.kind).toBe('created')
    if (r.kind !== 'queued') expect(r.id).toMatch(/^BB-2026-\d{4}$/)
    expect(myComplaints()[0].formal.subject).toContain('Whitefield')
  })

  it('joins a duplicate in the same area within 7 days', async () => {
    expect(findDuplicate(payload({ area: 'Koramangala', issue_type: 'garbage', department: 'BBMP' }))).not.toBeNull()
    const r = await submitComplaint(payload({ area: 'Koramangala', issue_type: 'garbage', department: 'BBMP' }))
    expect(r.kind).toBe('duplicate')
    expect(listComplaints().find((c) => c.id === 'BB-2026-1101')?.supporters).toBe(4)
  })

  it('escalates after 3 days without a fix', () => {
    const mine = myComplaints()[0]
    expect(statusOf(mine)).toBe('In progress')
    advanceTime(ADVANCE_4_DAYS)
    expect(statusOf(myComplaints()[0])).toBe('Escalated')
  })

  it('queues while offline and sends when back online', async () => {
    updateSettings({ forceOffline: true })
    const r = await submitComplaint(payload({ area: 'Hebbal' }))
    expect(r.kind).toBe('queued')
    updateSettings({ forceOffline: false })
    const sent = await flushOutbox()
    expect(sent).toHaveLength(1)
    expect(listComplaints().some((c) => c.area === 'Hebbal')).toBe(true)
  })
})
