import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { newSession } from '../src/flow'
import { HARD_CAP, openStore, statusOf, type NewComplaint } from '../src/store'

const dirs: string[] = []
afterAll(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })))
const tempDb = () => {
  const dir = mkdtempSync(join(tmpdir(), 'bb-store-'))
  dirs.push(dir)
  return join(dir, 'nested', 'bol-bharat.db')
}

const NOW = Date.UTC(2026, 10, 30, 6, 0)
const HOUR = 3_600_000
const DAY = 24 * HOUR

const complaint = (over: Partial<NewComplaint> = {}): NewComplaint => ({
  phone: 'whatsapp:+919800000001',
  issue_type: 'garbage',
  otherIssues: [],
  area: 'Koramangala',
  street: null,
  location_text: 'Koramangala',
  lat: null,
  lng: null,
  duration: '2 days',
  durationDays: 2,
  scope: 'street',
  department: 'BBMP',
  language: 'hinglish',
  transcript: 'Koramangala me kachra',
  createdAt: NOW,
  ...over,
})

describe('the 80-message cap', () => {
  it('allows exactly 80, then refuses', () => {
    const s = openStore(':memory:')
    for (let i = 1; i <= HARD_CAP; i++) expect(s.tryConsumeOutgoing(80)).toEqual({ ok: true, sent: i })
    expect(s.tryConsumeOutgoing(80)).toEqual({ ok: false, sent: 80 })
    expect(s.outgoingSent()).toBe(80)
  })

  it('can be lowered but never raised above 80', () => {
    const s = openStore(':memory:')
    for (let i = 0; i < 200; i++) s.tryConsumeOutgoing(1000)
    expect(s.outgoingSent()).toBe(80)
  })

  it('is kept in the database file across restarts', () => {
    const file = tempDb()
    const a = openStore(file)
    for (let i = 0; i < 5; i++) a.tryConsumeOutgoing(80)
    a.close()
    const b = openStore(file)
    expect(b.outgoingSent()).toBe(5)
    b.close()
  })

  it('a rolled-back transaction spends nothing', () => {
    const s = openStore(':memory:')
    expect(() =>
      s.transaction(() => {
        s.tryConsumeOutgoing(80)
        throw new Error('boom')
      }),
    ).toThrow('boom')
    expect(s.outgoingSent()).toBe(0)
  })
})

describe('store', () => {
  it('a MessageSid is processed once', () => {
    const s = openStore(':memory:')
    expect(s.markProcessed('SM1', NOW)).toBe(true)
    expect(s.markProcessed('SM1', NOW + 1000)).toBe(false)
  })

  it('sessions round-trip per phone', () => {
    const s = openStore(':memory:')
    const session = { ...newSession('hi'), step: 'location' as const, updatedAt: NOW }
    s.saveSession('whatsapp:+919800000001', session)
    expect(s.getSession('whatsapp:+919800000001')).toEqual(session)
    expect(s.getSession('whatsapp:+919800000002')).toBeNull()
  })

  it('complaint ids look like BB-2026-XXXX; latest is per phone', () => {
    const s = openStore(':memory:')
    const a = s.createComplaint(complaint())
    const b = s.createComplaint(complaint({ createdAt: NOW + 1 }))
    s.createComplaint(complaint({ phone: 'whatsapp:+919800000002', createdAt: NOW + 2 }))
    expect(a.id).toMatch(/^BB-2026-\d{4}$/)
    expect(s.latestFor('whatsapp:+919800000001')?.id).toBe(b.id)
    expect(s.latestFor('whatsapp:+919800000003')).toBeNull()
  })
})

describe('status clock', () => {
  const at = (ms: number) => statusOf({ createdAt: NOW, fixedAt: null }, NOW + ms)
  it.each([
    [0, 'Filed'],
    [HOUR - 1, 'Filed'],
    [HOUR, 'Assigned'],
    [DAY, 'In progress'],
    [3 * DAY - 1, 'In progress'],
    [3 * DAY, 'Escalated'],
  ])('%d ms -> %s', (ms, status) => {
    expect(at(ms)).toBe(status)
  })

  it('fixed wins', () => {
    expect(statusOf({ createdAt: NOW, fixedAt: NOW + 1 }, NOW + 10 * DAY)).toBe('Fixed')
  })
})
