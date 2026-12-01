/**
 * Per-phone conversation state, complaints and the outgoing-message budget,
 * in SQLite (better-sqlite3) at DATA_DIR/bol-bharat.db.
 *
 * better-sqlite3 is synchronous and Node handles one request at a time, so a
 * transaction here is atomic: the budget can never be over-spent.
 */
import { randomInt } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import type { Session } from './flow'
import type { ReplyLang } from './messages'
import type { IssueType, Scope, Status } from './shared/types'

/** The sandbox account has about 100 free messages; keep a safety margin. */
export const HARD_CAP = 80

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** Twilio retries arrive within minutes; remember message ids for a day. */
const PROCESSED_TTL_MS = DAY

export interface Complaint {
  id: string
  /** Who filed it, as a channel + user key: whatsapp:+9198… or telegram:12345. */
  phone: string
  issue_type: IssueType
  otherIssues: IssueType[]
  area: string | null
  street: string | null
  location_text: string | null
  lat: number | null
  lng: number | null
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  /** Department code, e.g. BWSSB, TNPDCL (see regions.ts). */
  department: string
  language: ReplyLang
  transcript: string
  createdAt: number
  fixedAt: number | null
}

export type NewComplaint = Omit<Complaint, 'id' | 'fixedAt'>

/**
 * Simulated progress, computed only when asked (never pushed): Filed, then
 * Assigned after 1 hour, In progress after 1 day, Escalated after 3 days
 * without a fix.
 */
export function statusOf(c: Pick<Complaint, 'createdAt' | 'fixedAt'>, now: number): Status {
  if (c.fixedAt !== null) return 'Fixed'
  const age = now - c.createdAt
  if (age >= 3 * DAY) return 'Escalated'
  if (age >= DAY) return 'In progress'
  if (age >= HOUR) return 'Assigned'
  return 'Filed'
}

export interface Store {
  /** `user` is the channel + user key, e.g. whatsapp:+9198… or telegram:12345. */
  getSession(user: string): Session | null
  saveSession(user: string, session: Session): void
  /** Record a Twilio MessageSid. False if it was already handled (a retry). */
  markProcessed(messageSid: string, now: number): boolean
  /** Reserve one outgoing message. ok=false once `cap` (never above 80) is used up. */
  tryConsumeOutgoing(cap: number): { ok: boolean; sent: number }
  outgoingSent(): number
  /** Add one to a named counter (no cap) and return the new value. */
  bumpCounter(name: string): number
  counter(name: string): number
  createComplaint(c: NewComplaint): Complaint
  getComplaint(id: string): Complaint | null
  latestFor(user: string): Complaint | null
  markFixed(id: string, now: number): void
  transaction<T>(fn: () => T): T
  close(): void
}

interface ComplaintRow {
  id: string
  phone: string
  data: string
  created_at: number
  fixed_at: number | null
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (
  phone TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS complaints (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  fixed_at INTEGER
);
CREATE INDEX IF NOT EXISTS complaints_phone ON complaints (phone, created_at);
CREATE TABLE IF NOT EXISTS processed (
  message_sid TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS counters (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
`

/** Open the store. `file` is a path, or ':memory:' for tests. */
export function openStore(file: string): Store {
  const memory = file === ':memory:'
  if (!memory) mkdirSync(dirname(file), { recursive: true })
  const db = new Database(file)
  if (!memory) db.pragma('journal_mode = WAL')
  db.pragma('busy_timeout = 5000')
  db.exec(SCHEMA)

  const q = {
    getSession: db.prepare<[string], { data: string }>('SELECT data FROM sessions WHERE phone = ?'),
    saveSession: db.prepare(
      'INSERT INTO sessions (phone, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (phone) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    ),
    markProcessed: db.prepare('INSERT OR IGNORE INTO processed (message_sid, at) VALUES (?, ?)'),
    pruneProcessed: db.prepare('DELETE FROM processed WHERE at < ?'),
    getCounter: db.prepare<[string], { value: number }>('SELECT value FROM counters WHERE name = ?'),
    setCounter: db.prepare(
      'INSERT INTO counters (name, value) VALUES (?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value',
    ),
    insertComplaint: db.prepare('INSERT INTO complaints (id, phone, data, created_at, fixed_at) VALUES (?, ?, ?, ?, NULL)'),
    getComplaint: db.prepare<[string], ComplaintRow>('SELECT * FROM complaints WHERE id = ?'),
    latestFor: db.prepare<[string], ComplaintRow>(
      'SELECT * FROM complaints WHERE phone = ? ORDER BY created_at DESC, rowid DESC LIMIT 1',
    ),
    markFixed: db.prepare('UPDATE complaints SET fixed_at = ? WHERE id = ?'),
  }

  const toComplaint = (r: ComplaintRow): Complaint => ({
    ...(JSON.parse(r.data) as Omit<Complaint, 'id' | 'phone' | 'createdAt' | 'fixedAt'>),
    id: r.id,
    phone: r.phone,
    createdAt: r.created_at,
    fixedAt: r.fixed_at,
  })

  const newId = (now: number) => {
    const year = new Date(now).getFullYear()
    for (;;) {
      const id = `BB-${year}-${String(randomInt(0, 10_000)).padStart(4, '0')}`
      if (!q.getComplaint.get(id)) return id
    }
  }

  return {
    getSession(user) {
      const row = q.getSession.get(user)
      if (!row) return null
      try {
        return JSON.parse(row.data) as Session
      } catch {
        return null
      }
    },

    saveSession(user, session) {
      q.saveSession.run(user, JSON.stringify(session), session.updatedAt)
    },

    markProcessed(messageSid, now) {
      q.pruneProcessed.run(now - PROCESSED_TTL_MS)
      return q.markProcessed.run(messageSid, now).changes === 1
    },

    tryConsumeOutgoing(cap) {
      const limit = Math.min(cap, HARD_CAP)
      return db.transaction(() => {
        const sent = q.getCounter.get('outgoing')?.value ?? 0
        if (sent >= limit) return { ok: false, sent }
        q.setCounter.run('outgoing', sent + 1)
        return { ok: true, sent: sent + 1 }
      })()
    },

    outgoingSent() {
      return q.getCounter.get('outgoing')?.value ?? 0
    },

    bumpCounter(name) {
      const value = (q.getCounter.get(name)?.value ?? 0) + 1
      q.setCounter.run(name, value)
      return value
    },

    counter(name) {
      return q.getCounter.get(name)?.value ?? 0
    },

    createComplaint(c) {
      const id = newId(c.createdAt)
      const { phone, createdAt, ...rest } = c
      q.insertComplaint.run(id, phone, JSON.stringify(rest), createdAt)
      return toComplaint(q.getComplaint.get(id)!)
    },

    getComplaint(id) {
      const row = q.getComplaint.get(id)
      return row ? toComplaint(row) : null
    },

    latestFor(user) {
      const row = q.latestFor.get(user)
      return row ? toComplaint(row) : null
    },

    markFixed(id, now) {
      q.markFixed.run(now, id)
    },

    transaction(fn) {
      return db.transaction(fn)()
    },

    close() {
      db.close()
    },
  }
}
