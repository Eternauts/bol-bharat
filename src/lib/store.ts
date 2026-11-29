import type { Dept, DetectedLang, Helper, IssueType, Scope, Status, Urgency } from '../types'
import { formalComplaint, type FormalComplaint } from './formal'

/**
 * Complaints store and mock API, backed by localStorage. There is no server:
 * `api.post('/api/complaints')` behaves like one (latency, IDs, statuses,
 * offline failure) so the UI is written as if talking to a real backend.
 *
 * Time runs on a simulated clock so the demo can show progress:
 * Filed -> Assigned after 1 minute -> In progress after 3 minutes ->
 * Escalated after 3 days without a fix. Admin can jump the clock forward.
 */

export interface Complaint {
  id: string
  issue_type: IssueType
  otherIssues: IssueType[]
  area: string | null
  street: string | null
  location_text: string
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  urgency: Urgency
  language: DetectedLang
  confidence: number
  department: Dept
  transcript: string
  formal: FormalComplaint
  createdAt: number
  fixedAt: number | null
  supporters: number
  helper: Helper | null
}

export interface NewComplaint {
  issue_type: IssueType
  otherIssues: IssueType[]
  area: string | null
  street: string | null
  location_text: string | null
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  urgency: Urgency
  language: DetectedLang
  confidence: number
  department: Dept
  transcript: string
  helper: Helper | null
}

export interface Settings {
  forceOffline: boolean
  noiseThreshold: number
}

export type SubmitResult =
  | { kind: 'created'; id: string; status: Status }
  | { kind: 'duplicate'; id: string; status: Status }
  | { kind: 'queued'; ref: string }

const MIN = 60_000
const DAY = 24 * 60 * MIN
export const ASSIGNED_AFTER = 1 * MIN
export const PROGRESS_AFTER = 3 * MIN
export const ESCALATE_AFTER = 3 * DAY
export const DUPLICATE_WINDOW = 7 * DAY

const K = {
  complaints: 'bb.complaints.v1',
  mine: 'bb.mine.v1',
  clock: 'bb.clockOffset.v1',
  settings: 'bb.settings.v1',
  outbox: 'bb.outbox.v1',
  seeded: 'bb.seeded.v1',
  privacy: 'bb.privacySaid.v1',
}

/* ------------------------------------------------------------------ */
/* Storage that never throws (private mode, quota, tests)              */
/* ------------------------------------------------------------------ */

const memory = new Map<string, string>()

function read<T>(key: string, fallback: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : memory.get(key)
    return raw == null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown) {
  const raw = JSON.stringify(value)
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, raw)
    else memory.set(key, raw)
  } catch {
    memory.set(key, raw)
  }
  emit()
}

/* ------------------------------------------------------------------ */
/* Change notifications                                                */
/* ------------------------------------------------------------------ */

const listeners = new Set<() => void>()
let version = 0

function emit() {
  version++
  listeners.forEach((l) => l())
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export const getVersion = () => version

/* ------------------------------------------------------------------ */
/* Clock and settings                                                  */
/* ------------------------------------------------------------------ */

export const now = () => Date.now() + read<number>(K.clock, 0)
export const clockOffset = () => read<number>(K.clock, 0)
export const advanceTime = (ms: number) => write(K.clock, clockOffset() + ms)
export const resetClock = () => write(K.clock, 0)
export const ADVANCE_4_DAYS = 4 * DAY

const DEFAULT_SETTINGS: Settings = { forceOffline: false, noiseThreshold: 0.08 }
export const getSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...read<Partial<Settings>>(K.settings, {}) })
export const updateSettings = (patch: Partial<Settings>) => write(K.settings, { ...getSettings(), ...patch })

export const privacySaid = () => read<boolean>(K.privacy, false)
export const markPrivacySaid = () => write(K.privacy, true)

export function isOnline(): boolean {
  // Only an explicit `false` means offline (some runtimes leave onLine undefined).
  const nav = typeof navigator === 'undefined' || navigator.onLine !== false
  return nav && !getSettings().forceOffline
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

export function statusOf(c: Complaint, at = now()): Status {
  if (c.fixedAt !== null && c.fixedAt <= at) return 'Fixed'
  const age = at - c.createdAt
  if (age >= ESCALATE_AFTER) return 'Escalated'
  if (age >= PROGRESS_AFTER) return 'In progress'
  if (age >= ASSIGNED_AFTER) return 'Assigned'
  return 'Filed'
}

export interface TimelineStep {
  status: Status
  at: number | null
  done: boolean
}

export function timeline(c: Complaint, at = now()): TimelineStep[] {
  const fixed = c.fixedAt !== null && c.fixedAt <= at
  const steps: TimelineStep[] = [
    { status: 'Filed', at: c.createdAt, done: true },
    { status: 'Assigned', at: c.createdAt + ASSIGNED_AFTER, done: fixed || at >= c.createdAt + ASSIGNED_AFTER },
    { status: 'In progress', at: c.createdAt + PROGRESS_AFTER, done: fixed || at >= c.createdAt + PROGRESS_AFTER },
  ]
  const escalatedAt = c.createdAt + ESCALATE_AFTER
  if ((fixed && c.fixedAt! > escalatedAt) || (!fixed && at >= escalatedAt)) {
    steps.push({ status: 'Escalated', at: escalatedAt, done: true })
  }
  steps.push({ status: 'Fixed', at: fixed ? c.fixedAt : null, done: fixed })
  return steps
}

/* ------------------------------------------------------------------ */
/* Complaints                                                          */
/* ------------------------------------------------------------------ */

const all = () => read<Complaint[]>(K.complaints, [])
const mineIds = () => read<string[]>(K.mine, [])

export function listComplaints(): Complaint[] {
  return [...all()].sort((a, b) => b.createdAt - a.createdAt)
}

export function myComplaints(): Complaint[] {
  const ids = new Set(mineIds())
  return listComplaints().filter((c) => ids.has(c.id))
}

export const getComplaint = (id: string) => all().find((c) => c.id === id) ?? null

function newId(): string {
  const taken = new Set(all().map((c) => c.id))
  for (;;) {
    const id = `BB-2026-${String(1000 + Math.floor(Math.random() * 9000))}`
    if (!taken.has(id)) return id
  }
}

const sameArea = (c: Complaint, p: NewComplaint) =>
  p.area ? c.area === p.area : (c.location_text ?? '').toLowerCase() === (p.location_text ?? '').toLowerCase()

/** Same problem in the same area within 7 days, and not yet fixed. */
export function findDuplicate(p: NewComplaint, at = now()): Complaint | null {
  return (
    listComplaints().find(
      (c) => c.issue_type === p.issue_type && sameArea(c, p) && at - c.createdAt <= DUPLICATE_WINDOW && statusOf(c, at) !== 'Fixed',
    ) ?? null
  )
}

function build(p: NewComplaint, id: string, createdAt: number): Complaint {
  const location_text = p.location_text ?? [p.area, p.street].filter(Boolean).join(' ')
  return {
    ...p,
    id,
    location_text,
    createdAt,
    fixedAt: null,
    supporters: 1,
    formal: formalComplaint({ ...p, createdAt }),
  }
}

function addMine(id: string) {
  const ids = mineIds()
  if (!ids.includes(id)) write(K.mine, [id, ...ids])
}

/** The write that a real server would do. */
function commit(p: NewComplaint): SubmitResult {
  const dup = findDuplicate(p)
  if (dup) {
    const list = all().map((c) => (c.id === dup.id ? { ...c, supporters: c.supporters + 1 } : c))
    write(K.complaints, list)
    addMine(dup.id)
    return { kind: 'duplicate', id: dup.id, status: statusOf(dup) }
  }
  const c = build(p, newId(), now())
  write(K.complaints, [c, ...all()])
  addMine(c.id)
  return { kind: 'created', id: c.id, status: 'Filed' }
}

export function markFixed(id: string) {
  write(
    K.complaints,
    all().map((c) => (c.id === id ? { ...c, fixedAt: now() } : c)),
  )
}

/* ------------------------------------------------------------------ */
/* Offline outbox                                                      */
/* ------------------------------------------------------------------ */

interface Queued {
  ref: string
  payload: NewComplaint
  queuedAt: number
}

export const outbox = () => read<Queued[]>(K.outbox, [])

function enqueue(p: NewComplaint): string {
  const ref = `Q-${Date.now().toString(36).slice(-5).toUpperCase()}`
  write(K.outbox, [...outbox(), { ref, payload: p, queuedAt: now() }])
  return ref
}

export interface Flushed {
  ref: string
  result: SubmitResult
}

let flushing = false

/** Send everything saved while offline. Returns what was sent. */
export async function flushOutbox(): Promise<Flushed[]> {
  if (flushing || !isOnline() || !outbox().length) return []
  flushing = true
  try {
    await delay(500)
    const sent: Flushed[] = []
    for (const q of outbox()) {
      sent.push({ ref: q.ref, result: commit(q.payload) })
    }
    write(K.outbox, [])
    return sent
  } finally {
    flushing = false
  }
}

/* ------------------------------------------------------------------ */
/* Mock HTTP API                                                       */
/* ------------------------------------------------------------------ */

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class OfflineError extends Error {
  constructor() {
    super('offline')
  }
}

type ApiResponse<T> = { status: number; body: T }

/**
 * A fake `fetch` for /api/complaints. POST returns { id, status } (or a
 * duplicate flag); GET lists complaints with derived status.
 */
export const api = {
  async post(path: '/api/complaints', body: NewComplaint): Promise<ApiResponse<{ id: string; status: Status; duplicate: boolean }>> {
    if (path !== '/api/complaints') return { status: 404, body: { id: '', status: 'Filed', duplicate: false } }
    if (!isOnline()) throw new OfflineError()
    await delay(350 + Math.random() * 300)
    const r = commit(body)
    if (r.kind === 'queued') throw new OfflineError()
    return { status: r.kind === 'created' ? 201 : 200, body: { id: r.id, status: r.status, duplicate: r.kind === 'duplicate' } }
  },

  async get(path: string): Promise<ApiResponse<unknown>> {
    await delay(120)
    if (path === '/api/complaints') {
      return { status: 200, body: listComplaints().map((c) => ({ ...c, status: statusOf(c) })) }
    }
    const m = path.match(/^\/api\/complaints\/(BB-\d{4}-\d{4})$/)
    if (m) {
      const c = getComplaint(m[1])
      return c ? { status: 200, body: { ...c, status: statusOf(c) } } : { status: 404, body: null }
    }
    return { status: 404, body: null }
  },
}

/** File a complaint: online goes to the mock API, offline goes to the outbox. */
export async function submitComplaint(p: NewComplaint): Promise<SubmitResult> {
  try {
    const res = await api.post('/api/complaints', p)
    return res.body.duplicate
      ? { kind: 'duplicate', id: res.body.id, status: res.body.status }
      : { kind: 'created', id: res.body.id, status: res.body.status }
  } catch (e) {
    if (e instanceof OfflineError) return { kind: 'queued', ref: enqueue(p) }
    throw e
  }
}

/* ------------------------------------------------------------------ */
/* Seed data                                                           */
/* ------------------------------------------------------------------ */

function seedPayload(p: Partial<NewComplaint> & Pick<NewComplaint, 'issue_type' | 'area' | 'street' | 'department'>): NewComplaint {
  return {
    otherIssues: [],
    location_text: [p.area, p.street].filter(Boolean).join(' '),
    duration: null,
    durationDays: null,
    scope: 'street',
    urgency: 'normal',
    language: 'hinglish',
    confidence: 0.95,
    transcript: '',
    helper: null,
    ...p,
  }
}

export function seedIfNeeded() {
  if (read<boolean>(K.seeded, false)) return
  const t = now()
  const seeds: Complaint[] = [
    build(
      seedPayload({
        issue_type: 'water', area: 'Malleshwaram', street: '8th Cross', department: 'BWSSB',
        duration: '2 days', durationDays: 2, transcript: 'Malleshwaram 8th Cross me 2 din se paani nahi aa raha',
      }),
      'BB-2026-1042',
      t - 26 * 60 * MIN,
    ),
    {
      ...build(
        seedPayload({
          issue_type: 'streetlight', area: 'Jayanagar', street: '4th Block', department: 'BESCOM',
          duration: '1 week', durationDays: 7, language: 'kn', transcript: 'Jayanagar 4th block beedi deepa uriyuttilla',
        }),
        'BB-2026-0987',
        t - 5 * DAY,
      ),
      fixedAt: t - 1 * DAY,
    },
    {
      ...build(
        seedPayload({
          issue_type: 'garbage', area: 'Koramangala', street: '5th Block', department: 'BBMP',
          duration: '3 days', durationDays: 3, language: 'en', transcript: 'Garbage not cleared in Koramangala 5th Block',
        }),
        'BB-2026-1101',
        t - 4 * DAY,
      ),
      supporters: 3,
    },
  ]
  write(K.complaints, seeds)
  write(K.mine, ['BB-2026-1042'])
  write(K.seeded, true)
}

export function resetDemo() {
  for (const key of Object.values(K)) {
    try {
      localStorage.removeItem(key)
    } catch {
      memory.delete(key)
    }
  }
  seedIfNeeded()
}
