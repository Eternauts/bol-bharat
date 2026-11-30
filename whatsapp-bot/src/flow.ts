/**
 * The WhatsApp conversation as a state machine, one state per phone number.
 * One incoming message in, exactly one reply out: `respond` never sends
 * anything itself, it returns the reply text and the next state.
 *
 * Every question costs a message, so the bot reads as much as it can from
 * each answer and asks at most one question per missing detail (place, days,
 * house or street).
 */
import {
  CONFIDENT_DISTANCE,
  answerYesNo,
  detectEmergency,
  extract,
  isBareAnswer,
  isDontKnow,
  isGreeting,
  isStatusRequest,
  parseBareDays,
  parseChoice,
  replyLanguage,
  routeFor,
  whichField,
  wordCount,
  type BotExtraction,
} from './extract'
import { M, clip, type Place, type ReplyLang } from './messages'
import { formatDuration } from './shared/lib/extract'
import type { Dept, IssueType, Scope } from './shared/types'
import { statusOf, type Complaint } from './store'

export type Step =
  | 'start'
  | 'location'
  | 'area_confirm'
  | 'duration'
  | 'scope'
  | 'confirm'
  | 'fix_field'
  | 'fix_problem'

export interface Draft {
  issue_type: IssueType | null
  otherIssues: IssueType[]
  area: string | null
  street: string | null
  /** "Ram Mandir ke paas": kept for the office, never matched as an area. */
  landmark: string | null
  /** A place we could not match to an area, kept as typed. */
  place_text: string | null
  lat: number | null
  lng: number | null
  /** An area we are not sure about, waiting for "haan". */
  candidate: string | null
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  deptOverride: Dept | null
  asked: { location: boolean; duration: boolean; scope: boolean }
  transcript: string[]
}

export type Channel = 'whatsapp' | 'telegram'

export interface Session {
  v: 2
  /** Older WhatsApp sessions may lack this; they are WhatsApp. */
  channel: Channel
  step: Step
  lang: ReplyLang
  draft: Draft
  /** Times the current question has been asked again. */
  retries: number
  updatedAt: number
}

/** One incoming message from any channel. Adapters build this; the flow never sees Twilio or Telegram fields. */
export interface ChannelMessage {
  channel: Channel
  /** Phone number (WhatsApp) or chat id (Telegram). State is kept per channel + userId. */
  userId: string
  text: string
  location?: { lat: number; lng: number }
  /** A voice note. It is never downloaded. */
  isVoice: boolean
}

export interface FlowContext {
  now: number
  /** Save the confirmed complaint. */
  file: (draft: Draft, lang: ReplyLang) => Complaint
  /** This user's latest complaint. */
  latest: () => Complaint | null
}

export interface Turn {
  session: Session
  reply: string
}

/** A conversation left alone this long starts over. */
export const SESSION_TTL_MS = 30 * 60 * 1000

/** Where "only my house" makes no sense. */
const STREET_ONLY = new Set<IssueType>(['streetlight', 'road'])
/** Issue words weaker than this ("MG Road") are not taken as the problem. */
const STRONG = 0.75
const MAX_TRANSCRIPT = 10
const FIX_FIELDS = ['location', 'issue', 'duration'] as const

export function emptyDraft(): Draft {
  return {
    issue_type: null,
    otherIssues: [],
    area: null,
    street: null,
    landmark: null,
    place_text: null,
    lat: null,
    lng: null,
    candidate: null,
    duration: null,
    durationDays: null,
    scope: null,
    deptOverride: null,
    asked: { location: false, duration: false, scope: false },
    transcript: [],
  }
}

export function newSession(lang: ReplyLang = 'hinglish', channel: Channel = 'whatsapp'): Session {
  return { v: 2, channel, step: 'start', lang, draft: emptyDraft(), retries: 0, updatedAt: 0 }
}

export const department = (d: Draft): Dept => routeFor(d.issue_type, d.deptOverride)

const hasPlace = (d: Draft) => Boolean(d.area || d.landmark || d.place_text || d.lat !== null)

/** The place as the office should read it. */
export function locationText(d: Draft): string | null {
  if (d.area) return [[d.area, d.street].filter(Boolean).join(' '), d.landmark].filter(Boolean).join(', ')
  const typed = d.landmark ?? d.place_text
  if (typed) return typed
  if (d.lat !== null && d.lng !== null) return `WhatsApp location ${d.lat.toFixed(5)}, ${d.lng.toFixed(5)}`
  return null
}

function placeOf(d: Draft): Place {
  return {
    area: d.area,
    street: d.street,
    location_text: d.area || d.lat === null ? (d.landmark ?? d.place_text) : null,
    lat: d.lat,
    lng: d.lng,
  }
}

function clearPlace(d: Draft) {
  Object.assign(d, { area: null, street: null, landmark: null, place_text: null, lat: null, lng: null, candidate: null })
}

function setIssue(d: Draft, issue: IssueType, others: IssueType[] = []) {
  d.issue_type = issue
  d.otherIssues = others.filter((o) => o !== issue)
  if (STREET_ONLY.has(issue) && !d.scope) d.scope = 'street'
}

/**
 * Take the place from a message. A close area match is taken as given; a
 * looser one (or two that sound alike) waits for "haan". A landmark with no
 * area is kept as the place. Returns false if the message named no place.
 */
function applyPlace(d: Draft, ex: BotExtraction): boolean {
  const unsure = ex.area && (ex.areaDistance ?? 1) > CONFIDENT_DISTANCE
  if (ex.area && !unsure) {
    clearPlace(d)
    Object.assign(d, { area: ex.area, street: ex.street, landmark: ex.landmark })
    return true
  }
  const candidate = ex.area ?? ex.areaCandidates[0] ?? null
  if (candidate) {
    clearPlace(d)
    Object.assign(d, { candidate, street: ex.street, landmark: ex.landmark })
    return true
  }
  if (ex.landmark) {
    clearPlace(d)
    Object.assign(d, { landmark: ex.location_text })
    return true
  }
  return false
}

/** Days, house-or-street and "send it to BBMP", wherever they turn up. */
function applyExtras(d: Draft, ex: BotExtraction) {
  if (ex.durationDays !== null) {
    d.durationDays = ex.durationDays
    d.duration = ex.duration
  }
  if (ex.scope) d.scope = ex.scope
  if (ex.deptMention) d.deptOverride = ex.deptMention
}

/** Changes made while answering the read-back: "Nahi, 5 din se". */
function applyCorrections(d: Draft, ex: BotExtraction): boolean {
  let changed = false
  if ((ex.area && ex.area !== d.area) || (!ex.area && ex.areaCandidates.length >= 2)) {
    changed = applyPlace(d, ex) || changed
  } else if (ex.street && d.area && ex.street !== d.street) {
    d.street = ex.street
    changed = true
  }
  if (ex.issue_type && ex.issueStrength >= STRONG && ex.issue_type !== d.issue_type) {
    setIssue(d, ex.issue_type, ex.otherIssues)
    changed = true
  }
  if (ex.durationDays !== null && ex.durationDays !== d.durationDays) {
    d.durationDays = ex.durationDays
    d.duration = ex.duration
    changed = true
  }
  if (ex.scope && ex.scope !== d.scope) {
    d.scope = ex.scope
    changed = true
  }
  if (ex.deptMention && ex.deptMention !== department(d)) {
    d.deptOverride = ex.deptMention
    changed = true
  }
  return changed
}

function readback(s: Session): string {
  const d = s.draft
  return M.readback(
    { ...placeOf(d), issue_type: d.issue_type ?? 'other', durationDays: d.durationDays, scope: d.scope, dept: department(d) },
    s.lang,
  )
}

/** The pending question, asked again as-is. */
function currentQuestion(s: Session): string {
  switch (s.step) {
    case 'start':
      return M.greet(s.lang)
    case 'location':
      return M.askLocation(s.lang, s.channel)
    case 'area_confirm':
      return M.confirmArea(s.draft.candidate ?? '', s.lang)
    case 'duration':
      return M.askDuration(s.lang)
    case 'scope':
      return M.askScope(s.lang)
    case 'confirm':
      return readback(s)
    case 'fix_field':
      return M.whatWrong(s.lang)
    case 'fix_problem':
      return M.askProblem(s.lang)
  }
}

/** Ask for the first missing detail, or read the complaint back. */
function advance(s: Session): string {
  const d = s.draft
  s.retries = 0
  if (!d.issue_type) {
    s.step = 'fix_problem'
    return M.askProblem(s.lang)
  }
  if (d.candidate) {
    s.step = 'area_confirm'
    return M.confirmArea(d.candidate, s.lang)
  }
  if (!hasPlace(d)) {
    d.asked.location = true
    s.step = 'location'
    return M.askLocation(s.lang, s.channel)
  }
  if (d.durationDays === null && !d.asked.duration) {
    d.asked.duration = true
    s.step = 'duration'
    return M.askDuration(s.lang)
  }
  if (!d.scope && !d.asked.scope && !STREET_ONLY.has(d.issue_type)) {
    d.asked.scope = true
    s.step = 'scope'
    return M.askScope(s.lang)
  }
  s.step = 'confirm'
  return readback(s)
}

function retry(s: Session, question: string): string {
  s.retries++
  return `${M.didntGet(s.lang)}\n\n${question}`
}

function startFix(s: Session, field: (typeof FIX_FIELDS)[number]): string {
  const d = s.draft
  s.retries = 0
  if (field === 'location') {
    clearPlace(d)
    s.step = 'location'
    return M.askLocation(s.lang, s.channel)
  }
  if (field === 'issue') {
    s.step = 'fix_problem'
    return M.askProblem(s.lang)
  }
  d.durationDays = null
  d.duration = null
  s.step = 'duration'
  return M.askDuration(s.lang)
}

function statusReply(s: Session, ctx: FlowContext): string {
  const c = ctx.latest()
  return c ? M.status(c, statusOf(c, ctx.now), s.lang) : M.noComplaints(s.lang)
}

function fileIt(s: Session, ctx: FlowContext): string {
  const c = ctx.file(s.draft, s.lang)
  const lang = s.lang
  Object.assign(s, newSession(lang, s.channel))
  return M.filed(c.id, lang)
}

function onLocation(s: Session, text: string): string {
  const d = s.draft
  const ex = extract(text)
  if (applyPlace(d, ex)) {
    applyExtras(d, ex)
    return advance(s)
  }
  if (isDontKnow(text)) return M.locationDontKnow(s.lang, s.channel)
  // A locality we don't know: keep their words as the place.
  if (wordCount(text) >= 1 && answerYesNo(text) === null) {
    d.place_text = text.slice(0, 120)
    applyExtras(d, ex)
    return advance(s)
  }
  return retry(s, M.askLocation(s.lang, s.channel))
}

function onText(s: Session, text: string, ctx: FlowContext, fresh: boolean): string {
  const d = s.draft
  switch (s.step) {
    case 'start': {
      const ex = extract(text)
      const isProblem = ex.issue_type !== null && ex.issueStrength >= STRONG && wordCount(text) >= 3
      if (!isProblem) return fresh ? M.greet(s.lang) : M.unknown(s.lang)
      // A pin sent before the problem stays.
      const pin = d.lat !== null ? { lat: d.lat, lng: d.lng } : null
      s.draft = { ...emptyDraft(), ...pin, transcript: [text.slice(0, 500)] }
      setIssue(s.draft, ex.issue_type!, ex.otherIssues)
      applyPlace(s.draft, ex)
      applyExtras(s.draft, ex)
      return advance(s)
    }

    case 'location':
      return onLocation(s, text)

    case 'area_confirm': {
      const answer = answerYesNo(text)
      if (answer === 'yes') {
        d.area = d.candidate
        d.candidate = null
        return advance(s)
      }
      d.candidate = null
      if (answer === 'no') {
        clearPlace(d)
        s.step = 'location'
        return M.askLocation(s.lang, s.channel)
      }
      // They typed the place instead.
      return onLocation(s, text)
    }

    case 'duration': {
      const ex = extract(text)
      const days = parseBareDays(text) ?? ex.durationDays
      if (days !== null) {
        d.durationDays = days
        d.duration = formatDuration(days)
      }
      if (ex.scope) d.scope = ex.scope
      if (days === null && !ex.scope && !isDontKnow(text) && s.retries < 1) return retry(s, M.askDuration(s.lang))
      return advance(s)
    }

    case 'scope': {
      const ex = extract(text)
      const n = parseChoice(text, 2)
      const scope: Scope | null = n === 1 ? 'house' : n === 2 ? 'street' : ex.scope
      if (scope) d.scope = scope
      else if (!isDontKnow(text) && s.retries < 1) return retry(s, M.askScope(s.lang))
      return advance(s)
    }

    case 'confirm': {
      const answer = answerYesNo(text)
      if (!isBareAnswer(text) && applyCorrections(d, extract(text))) return advance(s)
      if (answer === 'yes') return fileIt(s, ctx)
      if (answer === 'no') {
        const field = whichField(text)
        if (field) return startFix(s, field)
        s.step = 'fix_field'
        s.retries = 0
        return M.whatWrong(s.lang)
      }
      return M.yesOrNo(s.lang)
    }

    case 'fix_field': {
      if (!isBareAnswer(text) && applyCorrections(d, extract(text))) return advance(s)
      const n = parseChoice(text, FIX_FIELDS.length)
      const field = n ? FIX_FIELDS[n - 1] : whichField(text)
      if (field) return startFix(s, field)
      if (s.retries < 1) return retry(s, M.whatWrong(s.lang))
      return advance(s)
    }

    case 'fix_problem': {
      const ex = extract(text)
      if (ex.issue_type && ex.issueStrength >= 0.5) {
        setIssue(d, ex.issue_type, ex.otherIssues)
        return advance(s)
      }
      if (s.retries < 1) return retry(s, M.askProblem(s.lang))
      setIssue(d, 'other')
      return advance(s)
    }
  }
}

/** Handle one incoming message and return the single reply to send. */
export function respond(prev: Session | null, msg: ChannelMessage, ctx: FlowContext): Turn {
  const fresh = !prev || prev.v !== 2 || ctx.now - prev.updatedAt > SESSION_TTL_MS
  let s: Session = fresh ? newSession(prev?.lang, msg.channel) : { ...structuredClone(prev), channel: msg.channel }
  const text = msg.text.trim()
  if (text) s.lang = replyLanguage(text, s.lang, s.step !== 'start')

  const reply = (() => {
    // A voice note: no speech-to-text yet, and the media is never downloaded.
    if (msg.isVoice) return M.voiceNote(s.lang)

    // Danger ends the conversation: 112 first, nothing else.
    if (text && detectEmergency(text)) {
      s = newSession(s.lang, s.channel)
      return M.emergency(s.lang)
    }

    // A WhatsApp location pin is the place.
    if (msg.location) {
      const d = s.draft
      clearPlace(d)
      d.lat = msg.location.lat
      d.lng = msg.location.lng
      if (s.step === 'start') return M.pinFirst(s.lang)
      return advance(s)
    }

    if (!text) return s.step === 'start' ? (fresh ? M.greet(s.lang) : M.unknown(s.lang)) : retry(s, currentQuestion(s))

    if (isGreeting(text)) {
      s = newSession(s.lang, s.channel)
      return M.greet(s.lang)
    }

    if (isStatusRequest(text)) {
      const ex = extract(text)
      if (!(ex.issue_type && ex.issueStrength >= STRONG)) {
        const status = statusReply(s, ctx)
        return s.step === 'start' ? status : `${status}\n\n${currentQuestion(s)}`
      }
    }

    if (s.step !== 'start') s.draft.transcript = [...s.draft.transcript, text.slice(0, 500)].slice(-MAX_TRANSCRIPT)
    return onText(s, text, ctx, fresh)
  })()

  return { session: { ...s, updatedAt: ctx.now }, reply: clip(reply) }
}
