import { MOCK_GPS } from '../data/areas'
import type { Prompt } from '../data/phrases'
import { routeFor } from '../data/routing'
import type { Dept, DetectedLang, Extraction, GpsFix, Helper, IssueType, Lang, Scope, Urgency } from '../types'
import {
  extract,
  extractName,
  extractPhone,
  isDontKnow,
  isHelperIntent,
  isOtherIssue,
  isTrackIntent,
  parseDuration,
  parseScope,
  pickOrdinal,
  whichField,
  yesNo,
  formatDuration,
} from './extract'
import { closestArea } from './fuzzy'

/**
 * The conversation as a pure state machine. Screens dispatch actions; the
 * reducer returns the next state plus what to say, where to go, and whether
 * to start listening again. Nothing here touches the DOM, audio or storage.
 */

export type Step =
  | 'problem'
  | 'clarify_issue'
  | 'pick_issue'
  | 'location'
  | 'gps_confirm'
  | 'area_pick'
  | 'duration'
  | 'scope'
  | 'helper_name'
  | 'helper_phone'
  | 'fix_field'
  | 'emergency'
  | 'confirm'

export type Screen = 'home' | 'listening' | 'confirm' | 'success'

export interface Draft {
  issue_type: IssueType | null
  otherIssues: IssueType[]
  area: string | null
  street: string | null
  location_text: string | null
  areaCandidates: string[]
  gps: GpsFix | null
  gpsUsed: boolean
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  urgency: Urgency
  language: DetectedLang
  confidence: number
  transcript: string[]
  deptOverride: Dept | null
  helper: Helper | null
}

export interface FlowState {
  step: Step
  lang: Lang
  draft: Draft
  asked: { location: boolean; duration: boolean; scope: boolean; clarify: boolean; helperPhone: boolean }
  problemHeard: boolean
  fixing: boolean
  emergencyAck: boolean
  prompt: Prompt
  lastHeard: string | null
}

export type Choice =
  | { kind: 'issue'; issue: IssueType }
  | { kind: 'yes' }
  | { kind: 'no' }
  | { kind: 'gps' }
  | { kind: 'area'; area: string }
  | { kind: 'duration'; days: number | null }
  | { kind: 'scope'; scope: Scope }
  | { kind: 'fix'; field: 'location' | 'issue' | 'duration' }
  | { kind: 'other' }
  | { kind: 'emergencyContinue' }
  | { kind: 'helper' }
  | { kind: 'skip' }

export type Action =
  | { type: 'start'; lang: Lang; issue?: IssueType; helper?: boolean }
  | { type: 'input'; text: string; speechConfidence?: number; extraction?: Extraction }
  | { type: 'choose'; choice: Choice }
  | { type: 'setLang'; lang: Lang }

export interface Effects {
  say: Prompt[]
  screen?: Screen
  submit?: boolean
  track?: boolean
  listen: boolean
}

export interface Result {
  state: FlowState
  fx: Effects
}

/* ------------------------------------------------------------------ */

export function emptyDraft(): Draft {
  return {
    issue_type: null,
    otherIssues: [],
    area: null,
    street: null,
    location_text: null,
    areaCandidates: [],
    gps: null,
    gpsUsed: false,
    duration: null,
    durationDays: null,
    scope: null,
    urgency: 'normal',
    language: 'hinglish',
    confidence: 0,
    transcript: [],
    deptOverride: null,
    helper: null,
  }
}

export function initialState(lang: Lang): FlowState {
  return {
    step: 'problem',
    lang,
    draft: emptyDraft(),
    asked: { location: false, duration: false, scope: false, clarify: false, helperPhone: false },
    problemHeard: false,
    fixing: false,
    emergencyAck: false,
    prompt: { key: 'greet' },
    lastHeard: null,
  }
}

export function department(d: Draft): Dept {
  return routeFor(d.issue_type, d.deptOverride)
}

export function readbackPrompt(d: Draft): Prompt {
  return {
    key: 'readback',
    args: {
      issue: d.issue_type,
      area: d.area,
      street: d.street,
      loc: d.location_text,
      days: d.durationDays,
      scope: d.scope,
      dept: department(d),
    },
  }
}

const replyLang = (l: DetectedLang): Lang => (l === 'kn' ? 'kn' : l === 'en' ? 'en' : 'hi')

/** Issues where "my house only" makes no sense. */
const STREET_ONLY: IssueType[] = ['streetlight', 'road']

/** Decide which question comes next. At most one question per missing detail. */
export function nextStep(s: FlowState): Step {
  const d = s.draft
  if (d.urgency === 'emergency' && !s.emergencyAck) return 'emergency'
  if (d.helper && d.helper.name === null) return 'helper_name'
  if (d.helper && d.helper.phone === null && !s.asked.helperPhone) return 'helper_phone'
  if (!d.issue_type) {
    if (!s.problemHeard) return 'problem'
    return s.asked.clarify ? 'pick_issue' : 'clarify_issue'
  }
  if (!d.area && !d.location_text) {
    if (d.areaCandidates.length >= 2) return 'area_pick'
    if (d.gps && !d.gpsUsed) return 'gps_confirm'
    if (!s.asked.location) return 'location'
    return 'gps_confirm'
  }
  if (d.durationDays === null && d.duration === null && !s.asked.duration) return 'duration'
  if (d.scope === null && !s.asked.scope) return 'scope'
  return 'confirm'
}

function promptFor(s: FlowState, step: Step): Prompt {
  const d = s.draft
  switch (step) {
    case 'problem':
      return { key: d.helper ? 'askProblemNow' : 'greet' }
    case 'clarify_issue':
      return { key: 'clarify' }
    case 'pick_issue':
      return { key: s.fixing ? 'fixIssue' : 'pickIssue' }
    case 'location':
      return { key: s.fixing || s.asked.location ? 'fixLocation' : 'askLocation' }
    case 'gps_confirm':
      return { key: 'gpsConfirm', args: { area: d.gps?.area, street: d.gps?.street } }
    case 'area_pick':
      return { key: 'areaPick', args: { a: d.areaCandidates[0], b: d.areaCandidates[1] } }
    case 'duration':
      return { key: 'askDuration' }
    case 'scope':
      return { key: 'askScope' }
    case 'helper_name':
      return { key: 'askHelper' }
    case 'helper_phone':
      return { key: 'askHelperPhone' }
    case 'fix_field':
      return { key: 'whatWrong' }
    case 'emergency':
      return { key: 'emergency' }
    case 'confirm':
      return readbackPrompt(d)
  }
}

const screenFor = (step: Step): Screen => (step === 'confirm' ? 'confirm' : 'listening')

/** Move to `step` (or the computed next step) and ask its question. */
function goTo(s: FlowState, notices: Prompt[] = [], step?: Step): Result {
  let target = step ?? nextStep(s)
  let state = s
  if (target === 'gps_confirm' && !state.draft.gps) {
    state = { ...state, draft: { ...state.draft, gps: { ...MOCK_GPS } } }
  }
  if (target === 'scope' && state.draft.issue_type && STREET_ONLY.includes(state.draft.issue_type)) {
    state = { ...state, draft: { ...state.draft, scope: 'street' } }
    target = nextStep(state)
  }
  if (target === 'confirm') state = { ...state, fixing: false }
  const prompt = promptFor(state, target)
  const next: FlowState = { ...state, step: target, prompt }
  return {
    state: next,
    fx: { say: [...notices, prompt], screen: screenFor(target), listen: target !== 'emergency' && target !== 'pick_issue' },
  }
}

/** Fill empty fields from an extraction. Never overwrites what the user already confirmed. */
function mergeDetails(d: Draft, ex: Extraction, opts: { issue?: boolean; location?: boolean } = {}): Draft {
  const out = { ...d }
  if (opts.issue && ex.issue_type && !out.issue_type) {
    out.issue_type = ex.issue_type
    out.otherIssues = ex.otherIssues
  }
  const locationEmpty = !out.area && !out.location_text
  if ((opts.location ?? true) && locationEmpty) {
    if (ex.area) {
      out.area = ex.area
      out.street = ex.street ?? out.street
      out.location_text = ex.location_text
      out.areaCandidates = []
    } else if (ex.areaCandidates.length >= 2) {
      out.areaCandidates = ex.areaCandidates
      out.street = ex.street ?? out.street
    }
  }
  if (ex.street && !out.street) out.street = ex.street
  if (out.durationDays === null && ex.durationDays !== null) {
    out.durationDays = ex.durationDays
    out.duration = ex.duration
  }
  if (!out.scope && ex.scope) out.scope = ex.scope
  if (ex.deptMention) out.deptOverride = ex.deptMention
  return out
}

function setArea(d: Draft, area: string, street?: string | null): Draft {
  const st = street ?? d.street
  return { ...d, area, street: st, location_text: [area, st].filter(Boolean).join(' '), areaCandidates: [] }
}

function clearLocation(d: Draft): Draft {
  return { ...d, area: null, street: null, location_text: null, areaCandidates: [], gps: null, gpsUsed: false }
}

/* ------------------------------------------------------------------ */
/* Reducer                                                             */
/* ------------------------------------------------------------------ */

export function reduce(s: FlowState, a: Action): Result {
  switch (a.type) {
    case 'start':
      return start(a)
    case 'setLang': {
      const next = { ...s, lang: a.lang }
      return { state: next, fx: { say: [s.prompt], listen: false } }
    }
    case 'choose':
      return choose(s, a.choice)
    case 'input':
      return input(s, a.text, a.speechConfidence, a.extraction)
  }
}

function start(a: Extract<Action, { type: 'start' }>): Result {
  const s = initialState(a.lang)
  if (a.helper) {
    return goTo({ ...s, draft: { ...s.draft, helper: { name: null, phone: null } } })
  }
  if (a.issue) {
    const st: FlowState = { ...s, problemHeard: true, draft: { ...s.draft, issue_type: a.issue, confidence: 1 } }
    const r = goTo(st)
    if (r.state.step === 'location') {
      const prompt: Prompt = { key: 'chipStart', args: { issue: a.issue } }
      return { state: { ...r.state, prompt }, fx: { ...r.fx, say: [prompt] } }
    }
    return r
  }
  return goTo(s, [], 'problem')
}

function choose(s: FlowState, c: Choice): Result {
  const d = s.draft
  switch (c.kind) {
    case 'issue':
      return goTo({ ...s, problemHeard: true, draft: { ...d, issue_type: c.issue, confidence: 1 } })
    case 'other':
      return goTo({ ...s, problemHeard: true, asked: { ...s.asked, clarify: true } }, [], 'pick_issue')
    case 'gps':
      return goTo({ ...s, asked: { ...s.asked, location: true }, draft: { ...d, gps: { ...MOCK_GPS }, gpsUsed: false } }, [], 'gps_confirm')
    case 'area':
      return goTo({ ...s, draft: setArea(d, c.area) })
    case 'duration':
      return goTo({
        ...s,
        asked: { ...s.asked, duration: true },
        draft: { ...d, durationDays: c.days, duration: c.days === null ? 'not sure' : formatDuration(c.days) },
      })
    case 'scope':
      return goTo({ ...s, asked: { ...s.asked, scope: true }, draft: { ...d, scope: c.scope } })
    case 'fix':
      return startFix(s, c.field)
    case 'emergencyContinue':
      return goTo({ ...s, emergencyAck: true })
    case 'helper':
      return goTo({ ...s, draft: { ...d, helper: d.helper ?? { name: null, phone: null } } })
    case 'skip':
      return skip(s)
    case 'yes':
      return answerYesNo(s, 'yes', '')
    case 'no':
      return answerYesNo(s, 'no', '')
  }
}

function skip(s: FlowState): Result {
  const d = s.draft
  switch (s.step) {
    case 'duration':
      return goTo({ ...s, asked: { ...s.asked, duration: true }, draft: { ...d, duration: 'not sure' } })
    case 'scope':
      return goTo({ ...s, asked: { ...s.asked, scope: true } })
    case 'helper_name':
      return goTo({ ...s, draft: { ...d, helper: { name: '', phone: d.helper?.phone ?? null } } })
    case 'helper_phone':
      return goTo({ ...s, asked: { ...s.asked, helperPhone: true }, draft: { ...d, helper: { name: d.helper?.name ?? '', phone: '' } } })
    default:
      return goTo(s)
  }
}

function startFix(s: FlowState, field: 'location' | 'issue' | 'duration'): Result {
  const d = s.draft
  const fixing = { ...s, fixing: true }
  if (field === 'location') return goTo({ ...fixing, draft: clearLocation(d) }, [], 'location')
  if (field === 'issue') return goTo({ ...fixing, draft: { ...d, issue_type: null, otherIssues: [] } }, [], 'pick_issue')
  return goTo({ ...fixing, draft: { ...d, durationDays: null, duration: null } }, [], 'duration')
}

/** Yes/no buttons and spoken answers share this. */
function answerYesNo(s: FlowState, yn: 'yes' | 'no', text: string): Result {
  const d = s.draft
  switch (s.step) {
    case 'confirm':
      if (yn === 'yes') return { state: s, fx: { say: [], submit: true, listen: false } }
      return wrongReadback(s, text)
    case 'gps_confirm':
      if (yn === 'yes' && d.gps) {
        return goTo({ ...s, draft: { ...setArea(d, d.gps.area, d.gps.street), gpsUsed: true, location_text: `${d.gps.street}, ${d.gps.area} (GPS)` } })
      }
      return goTo({ ...s, fixing: true, draft: { ...d, gps: null, gpsUsed: false } }, [], 'location')
    case 'emergency':
      return goTo({ ...s, emergencyAck: true })
    default:
      return goTo(s, [], s.step)
  }
}

/** "Nahi": fix one field directly if the user already said it, otherwise ask which. */
function wrongReadback(s: FlowState, text: string): Result {
  const d = s.draft
  if (text) {
    const ex = extract(text)
    if (ex.area && ex.area !== d.area) return goTo({ ...s, draft: setArea(d, ex.area, ex.street) })
    if (ex.issue_type && ex.issueStrength >= 0.75 && ex.issue_type !== d.issue_type) {
      return goTo({ ...s, draft: { ...d, issue_type: ex.issue_type, otherIssues: ex.otherIssues } })
    }
    if (ex.durationDays !== null && ex.durationDays !== d.durationDays) {
      return goTo({ ...s, draft: { ...d, durationDays: ex.durationDays, duration: ex.duration } })
    }
    const field = whichField(text)
    if (field) return startFix(s, field)
  }
  return goTo({ ...s, fixing: true }, [], 'fix_field')
}

function input(s0: FlowState, raw: string, speechConfidence?: number, pre?: Extraction): Result {
  const text = raw.trim()
  if (!text) return { state: s0, fx: { say: [{ key: 'notHeard' }], listen: true } }

  const ex = pre ?? extract(text, speechConfidence)
  let s: FlowState = {
    ...s0,
    lastHeard: text,
    lang: ex.languageStrength >= 1 ? replyLang(ex.language) : s0.lang,
    draft: { ...s0.draft, transcript: [...s0.draft.transcript, text] },
  }
  if (ex.languageStrength >= 1) s = { ...s, draft: { ...s.draft, language: ex.language } }
  const notices: Prompt[] = []

  // Danger trumps everything.
  if (ex.urgency === 'emergency' && !s.emergencyAck) {
    const draft = mergeDetails({ ...s.draft, urgency: 'emergency' }, ex, { issue: true })
    return goTo({ ...s, problemHeard: true, draft: { ...draft, issue_type: draft.issue_type ?? 'other' } }, [], 'emergency')
  }

  if (s.step === 'problem' && isTrackIntent(text) && !ex.issue_type) {
    return { state: s, fx: { say: [], track: true, listen: false } }
  }

  // "Meri dadi ke liye": collect their name and phone for SMS updates.
  if (!s.draft.helper && isHelperIntent(text) && s.step !== 'helper_name') {
    s = { ...s, draft: { ...s.draft, helper: { name: null, phone: null } } }
  }

  // "Yeh BBMP ka hai": re-route.
  if (ex.deptMention && ex.deptMention !== department(s.draft)) {
    s = { ...s, draft: { ...s.draft, deptOverride: ex.deptMention } }
    notices.push({ key: 'reroute', args: { dept: ex.deptMention } })
  }

  const d = s.draft
  switch (s.step) {
    case 'problem': {
      const helperOnly = !!d.helper && !ex.issue_type && ex.wordCount <= 6
      // Don't guess: short or low-confidence input gets a clarifying question.
      const accept = ex.issue_type !== null && ex.confidence >= 0.7
      const draft = mergeDetails(d, ex, { issue: accept })
      return goTo({ ...s, problemHeard: !helperOnly, draft: { ...draft, confidence: ex.confidence } }, notices)
    }

    case 'clarify_issue':
    case 'pick_issue': {
      const asked = { ...s.asked, clarify: true }
      if (ex.issue_type) return goTo({ ...s, asked, problemHeard: true, draft: mergeDetails(d, ex, { issue: true }) }, notices)
      if (isOtherIssue(text) || s.step === 'clarify_issue') return goTo({ ...s, asked, problemHeard: true }, notices, 'pick_issue')
      return goTo({ ...s, asked }, notices, 'pick_issue')
    }

    case 'location': {
      const asked = { ...s.asked, location: true }
      if (isDontKnow(text)) {
        return goTo({ ...s, asked, draft: { ...d, gps: { ...MOCK_GPS }, gpsUsed: false } }, notices, 'gps_confirm')
      }
      const draft = mergeDetails(d, ex)
      if (draft.area || draft.areaCandidates.length >= 2) return goTo({ ...s, asked, draft }, notices)
      // Nothing recognisable: offer the GPS location rather than guessing.
      return goTo({ ...s, asked, draft: { ...draft, gps: { ...MOCK_GPS }, gpsUsed: false } }, notices, 'gps_confirm')
    }

    case 'gps_confirm': {
      if (ex.area) return goTo({ ...s, draft: setArea(d, ex.area, ex.street) }, notices)
      const yn = yesNo(text)
      if (yn) return answerYesNo(s, yn, text)
      return goTo(s, notices, 'gps_confirm')
    }

    case 'area_pick': {
      const idx = pickOrdinal(text)
      if (idx !== null && d.areaCandidates[idx]) return goTo({ ...s, draft: setArea(d, d.areaCandidates[idx]) }, notices)
      const named = closestArea(text, d.areaCandidates) ?? ex.area
      if (named) return goTo({ ...s, draft: setArea(d, named) }, notices)
      return goTo(s, notices, 'area_pick')
    }

    case 'duration': {
      const asked = { ...s.asked, duration: true }
      const dur = parseDuration(text)
      if (dur) return goTo({ ...s, asked, draft: mergeDetails({ ...d, durationDays: dur.days, duration: dur.text }, ex) }, notices)
      if (isDontKnow(text)) return goTo({ ...s, asked, draft: { ...d, duration: 'not sure' } }, notices)
      return goTo({ ...s, asked, draft: mergeDetails(d, ex) }, notices)
    }

    case 'scope': {
      const asked = { ...s.asked, scope: true }
      const scope = parseScope(text)
      return goTo({ ...s, asked, draft: mergeDetails({ ...d, scope: scope ?? d.scope }, ex) }, notices)
    }

    case 'helper_name': {
      const phone = extractPhone(text)
      const name = extractName(text) ?? ''
      const helper: Helper = { name, phone: phone ?? d.helper?.phone ?? null }
      const extra = phone ? [{ key: 'helperSaved', args: { name } } as Prompt] : []
      return goTo({ ...s, draft: { ...d, helper } }, [...notices, ...extra])
    }

    case 'helper_phone': {
      const phone = extractPhone(text)
      const helper: Helper = { name: d.helper?.name ?? '', phone: phone ?? '' }
      const extra = phone ? [{ key: 'helperSaved', args: { name: helper.name } } as Prompt] : []
      return goTo({ ...s, asked: { ...s.asked, helperPhone: true }, draft: { ...d, helper } }, [...notices, ...extra])
    }

    case 'fix_field': {
      if (ex.area && ex.area !== d.area) return goTo({ ...s, draft: setArea(d, ex.area, ex.street) }, notices)
      const field = whichField(text)
      if (field) return startFix(s, field)
      if (ex.issue_type && ex.issue_type !== d.issue_type) return goTo({ ...s, draft: { ...d, issue_type: ex.issue_type } }, notices)
      if (ex.durationDays !== null) return goTo({ ...s, draft: { ...d, durationDays: ex.durationDays, duration: ex.duration } }, notices)
      return goTo(s, notices, 'fix_field')
    }

    case 'emergency': {
      const yn = yesNo(text)
      if (yn === 'yes') return goTo({ ...s, emergencyAck: true }, notices)
      return goTo(s, notices, 'emergency')
    }

    case 'confirm': {
      if (notices.length) return goTo(s, notices, 'confirm') // re-routed: read back again
      if (s.draft.helper && s.draft.helper.name === null) return goTo(s, notices)
      const yn = yesNo(text)
      if (yn) return answerYesNo(s, yn, text)
      return { state: s, fx: { say: [{ key: 'yesOrNo' }], listen: true } }
    }
  }
}
