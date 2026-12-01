/**
 * The conversation as a state machine, one state per channel + user.
 * One incoming message in, exactly one reply out: `respond` never sends
 * anything itself, it returns the reply text, any tap-able options and the
 * next state.
 *
 * The bot reads as much as it can from each answer and asks at most one
 * question per missing detail (place, days, house or street).
 *
 * Telegram gets the richer experience: Namaste and a language picker in each
 * language's own script, the state (Karnataka, Tamil Nadu...) so the right
 * offices are used, Wispr Flow guidance, buttons for every answer, a
 * DigiLocker step and a filed message that explains who handles it. WhatsApp
 * keeps the original plain-text flow (its replies cost sandbox budget).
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
  whichField,
  wordCount,
  type BotExtraction,
} from './extract'
import { hasTamilScript, isTanglish } from './lang/tamil'
import { BUTTONS, KNOWN_BUTTONS, M, clip, type Option, type Place, type ReplyLang } from './messages'
import { departmentInfo, routeIn, type StateCode } from './regions'
import { detectLanguage, formatDuration } from './shared/lib/extract'
import type { IssueType, Scope } from './shared/types'
import { statusOf, type Complaint } from './store'

export type Step =
  | 'choose_lang'
  | 'choose_state'
  | 'start'
  | 'location'
  | 'area_confirm'
  | 'duration'
  | 'scope'
  | 'confirm'
  | 'digilocker'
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
  deptOverride: string | null
  asked: { location: boolean; duration: boolean; scope: boolean }
  transcript: string[]
  /** Address proof linked through DigiLocker (mocked). */
  digilocker?: boolean
}

/** What the user told us once and should not be asked again (Telegram). */
export interface Prefs {
  /** Set once the user picks a language. */
  lang: ReplyLang | null
  state: StateCode | null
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
  prefs?: Prefs
  /** Buttons shown with the last reply; tapping one sends its label back. */
  offered?: Option[]
  /** Which buttons go with the "tell me your problem" step. */
  menu?: 'intro' | 'after'
  /** A problem sent before onboarding finished, handled once it has. */
  pending?: string | null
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
  /** Save the confirmed complaint for this department. */
  file: (draft: Draft, lang: ReplyLang, department: string) => Complaint
  /** This user's latest complaint. */
  latest: () => Complaint | null
}

export interface Turn {
  session: Session
  reply: string
  /** Tap-able answers (Telegram buttons). */
  options?: Option[]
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

export function newSession(lang: ReplyLang = 'hinglish', channel: Channel = 'whatsapp', prefs?: Prefs): Session {
  const s: Session = { v: 2, channel, step: 'start', lang, draft: emptyDraft(), retries: 0, updatedAt: 0 }
  if (prefs) s.prefs = { ...prefs }
  return s
}

const stateOf = (s: Session): StateCode => s.prefs?.state ?? 'KA'
const rich = (s: Session) => s.channel === 'telegram'

/** The office for this draft in the user's state. */
export const department = (d: Draft, state: StateCode = 'KA'): string => routeIn(state, d.issue_type, d.deptOverride)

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
function applyCorrections(d: Draft, ex: BotExtraction, state: StateCode = 'KA'): boolean {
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
  if (ex.deptMention && ex.deptMention !== department(d, state) && routeIn(state, d.issue_type, ex.deptMention) === ex.deptMention) {
    d.deptOverride = ex.deptMention
    changed = true
  }
  return changed
}

function readback(s: Session): string {
  const d = s.draft
  const dept = departmentInfo(department(d, stateOf(s))).short
  return M.readback({ ...placeOf(d), issue_type: d.issue_type ?? 'other', durationDays: d.durationDays, scope: d.scope, dept }, s.lang)
}

/** The pending question, asked again as-is. */
function currentQuestion(s: Session): string {
  switch (s.step) {
    case 'choose_lang':
      return M.chooseLanguage()
    case 'choose_state':
      return M.chooseState(s.lang)
    case 'start':
      return rich(s) ? M.intro(stateOf(s), s.lang) : M.greet(s.lang)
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
    case 'digilocker':
      return M.askDigiLocker(s.lang)
    case 'fix_field':
      return M.whatWrong(s.lang)
    case 'fix_problem':
      return M.askProblem(s.lang)
  }
}

/** The buttons that go with each step (Telegram). */
function optionsFor(s: Session): Option[] | undefined {
  switch (s.step) {
    case 'choose_lang':
      return BUTTONS.languages()
    case 'choose_state':
      return BUTTONS.states(s.lang)
    case 'start':
      return s.menu === 'after' ? BUTTONS.after(s.lang) : BUTTONS.intro(s.lang)
    case 'location':
      return BUTTONS.location(s.lang)
    case 'area_confirm':
      return BUTTONS.yesNo(s.lang)
    case 'duration':
      return BUTTONS.duration(s.lang)
    case 'scope':
      return BUTTONS.scope(s.lang)
    case 'confirm':
      return BUTTONS.confirm(s.lang)
    case 'digilocker':
      return BUTTONS.digilocker(s.lang)
    case 'fix_field':
      return BUTTONS.fields(s.lang)
    case 'fix_problem':
      return BUTTONS.issues(s.lang)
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
  return c ? M.status(c, statusOf(c, ctx.now), s.lang, rich(s)) : M.noComplaints(s.lang)
}

function fileIt(s: Session, ctx: FlowContext): string {
  const draft = s.draft
  const c = ctx.file(draft, s.lang, department(draft, stateOf(s)))
  const lang = s.lang
  Object.assign(s, newSession(lang, s.channel, s.prefs), { menu: 'after' })
  return rich(s) ? M.filedRich(c.id, c.department, Boolean(draft.digilocker), lang) : M.filed(c.id, lang)
}

function onLocation(s: Session, text: string): string {
  const d = s.draft
  const ex = extract(text, stateOf(s))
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
    case 'choose_lang':
    case 'choose_state':
      // Handled by onboarding(); never reached.
      return currentQuestion(s)

    case 'start': {
      const ex = extract(text, stateOf(s))
      const isProblem = ex.issue_type !== null && ex.issueStrength >= STRONG && wordCount(text) >= 3
      if (!isProblem) {
        if (rich(s)) return fresh ? M.intro(stateOf(s), s.lang) : `${M.unknown(s.lang)}\n\n${M.wisprTip(s.lang)}`
        return fresh ? M.greet(s.lang) : M.unknown(s.lang)
      }
      // A pin sent before the problem stays.
      const pin = d.lat !== null ? { lat: d.lat, lng: d.lng } : null
      s.draft = { ...emptyDraft(), ...pin, transcript: [text.slice(0, 500)] }
      setIssue(s.draft, ex.issue_type!, ex.otherIssues)
      applyPlace(s.draft, ex)
      applyExtras(s.draft, ex)
      const next = advance(s)
      if (!rich(s)) return next
      return `${(s.step as Step) === 'confirm' ? M.allInOne(s.lang) : M.gotIt(s.draft.issue_type!, s.lang)}\n\n${next}`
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
      if (text.startsWith('__days:')) {
        const n = Number(text.slice(7))
        if (Number.isFinite(n)) {
          d.durationDays = n
          d.duration = formatDuration(n)
        }
        return advance(s)
      }
      const ex = extract(text, stateOf(s))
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
      if (text === '__scope:house' || text === '__scope:street') {
        d.scope = text === '__scope:house' ? 'house' : 'street'
        return advance(s)
      }
      const ex = extract(text, stateOf(s))
      const n = parseChoice(text, 2)
      const scope: Scope | null = n === 1 ? 'house' : n === 2 ? 'street' : ex.scope
      if (scope) d.scope = scope
      else if (!isDontKnow(text) && s.retries < 1) return retry(s, M.askScope(s.lang))
      return advance(s)
    }

    case 'confirm': {
      const answer = answerYesNo(text)
      if (!isBareAnswer(text) && applyCorrections(d, extract(text, stateOf(s)), stateOf(s))) return advance(s)
      if (answer === 'yes' && rich(s)) {
        s.step = 'digilocker'
        s.retries = 0
        return M.askDigiLocker(s.lang)
      }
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

    case 'digilocker': {
      const answer = answerYesNo(text)
      if (answer === null) return M.yesOrNo(s.lang)
      d.digilocker = answer === 'yes'
      return fileIt(s, ctx)
    }

    case 'fix_field': {
      if (!isBareAnswer(text) && applyCorrections(d, extract(text, stateOf(s)), stateOf(s))) return advance(s)
      const n = parseChoice(text, FIX_FIELDS.length)
      const tapped = FIX_FIELDS.find((f) => text === `__field:${f}`)
      const field = tapped ?? (n ? FIX_FIELDS[n - 1] : whichField(text))
      if (field) return startFix(s, field)
      if (s.retries < 1) return retry(s, M.whatWrong(s.lang))
      return advance(s)
    }

    case 'fix_problem': {
      if (text.startsWith('__issue:')) {
        setIssue(d, text.slice(8) as IssueType)
        return advance(s)
      }
      const ex = extract(text, stateOf(s))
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

const LANGUAGE_WORDS: [RegExp, ReplyLang][] = [
  [/^(?:hindi|हिन्दी|हिंदी)$/i, 'hi'],
  [/^hinglish$/i, 'hinglish'],
  [/^(?:english|angrezi|अंग्रेज़ी)$/i, 'en'],
  [/^(?:kannada|ಕನ್ನಡ)$/i, 'kn'],
  [/^(?:tamil|தமிழ்)$/i, 'ta'],
]

const STATE_WORDS: [RegExp, StateCode][] = [
  [/(?:karnataka|bengaluru|bangalore|ಕರ್ನಾಟಕ|ಬೆಂಗಳೂರು|कर्नाटक|बेंगलुरु|பெங்களூரு|கர்நாடகா)/i, 'KA'],
  [/(?:tamil ?nadu|chennai|madras|தமிழ்நாடு|சென்னை|तमिलनाडु|चेन्नई|ತಮಿಳುನಾಡು|ಚೆನ್ನೈ)/i, 'TN'],
  [/(?:other|doosra|dusra|another|दूसरा|ಬೇರೆ|வேறு)/i, 'OTHER'],
]

/** The language a problem was written in, for someone who skipped the picker. */
function guessLanguage(text: string): ReplyLang {
  if (hasTamilScript(text) || isTanglish(text)) return 'ta'
  if (/[ಀ-೿]/.test(text)) return 'kn'
  if (/[ऀ-ॿ]/.test(text)) return 'hi'
  const { lang } = detectLanguage(text)
  return lang === 'en' ? 'en' : lang === 'kn' ? 'kn' : 'hinglish'
}

/** A message that already describes a problem. */
function looksLikeProblem(text: string): boolean {
  const ex = extract(text, 'KA')
  return ex.issue_type !== null && ex.issueStrength >= STRONG && wordCount(text) >= 3
}

function showLanguagePicker(s: Session, again = false): string {
  s.step = 'choose_lang'
  s.retries = 0
  return again ? M.chooseLanguageAgain() : M.chooseLanguage()
}

function showIntro(s: Session): string {
  Object.assign(s, { step: 'start', draft: emptyDraft(), retries: 0, menu: 'intro' })
  return M.intro(stateOf(s), s.lang)
}

/**
 * Telegram onboarding and the buttons that work at any time. Returns the reply,
 * or null to carry on with the normal conversation.
 */
function onboarding(s: Session, text: string, ctx: FlowContext): string | null {
  const prefs = (s.prefs ??= { lang: null, state: null })

  if (text === '/start') {
    Object.assign(s, { draft: emptyDraft(), pending: null })
    return showLanguagePicker(s)
  }
  if (text === '__lang') return showLanguagePicker(s)

  if (s.step === 'choose_lang') {
    const chosen = text.startsWith('__lang:')
      ? (text.slice(7) as ReplyLang)
      : (LANGUAGE_WORDS.find(([re]) => re.test(text.trim()))?.[1] ?? null)
    if (!chosen) {
      // Someone who just starts describing the problem: keep it, ask the state next.
      if (looksLikeProblem(text)) {
        s.pending = text
        prefs.lang = s.lang = guessLanguage(text)
        s.step = 'choose_state'
        return M.chooseState(s.lang)
      }
      return showLanguagePicker(s, true)
    }
    prefs.lang = s.lang = chosen
    if (prefs.state) return showIntro(s)
    s.step = 'choose_state'
    return M.chooseState(s.lang)
  }

  if (!prefs.lang) {
    if (looksLikeProblem(text)) s.pending = text
    return showLanguagePicker(s)
  }

  // A language or state button tapped from an older keyboard.
  if (text.startsWith('__lang:')) {
    prefs.lang = s.lang = text.slice(7) as ReplyLang
    if (prefs.state) return showIntro(s)
    s.step = 'choose_state'
    return M.chooseState(s.lang)
  }
  if (text.startsWith('__state:') && s.step !== 'choose_state') {
    prefs.state = text.slice(8) as StateCode
    return showIntro(s)
  }

  if (s.step === 'choose_state') {
    const state = text.startsWith('__state:')
      ? (text.slice(8) as StateCode)
      : (STATE_WORDS.find(([re]) => re.test(text))?.[1] ?? null)
    if (!state) return M.chooseStateAgain(s.lang)
    prefs.state = state
    const pending = s.pending
    s.pending = null
    if (pending) {
      Object.assign(s, { step: 'start', draft: emptyDraft(), retries: 0 })
      return onText(s, pending, ctx, false)
    }
    return showIntro(s)
  }

  // Buttons that work from anywhere; a pending question is asked again after.
  const then = (reply: string) => (s.step === 'start' ? reply : `${reply}\n\n${currentQuestion(s)}`)
  switch (text) {
    case '__wispr':
      return then(M.wisprHelp(s.lang))
    case '__depts':
      return then(M.departments(stateOf(s), s.lang))
    case '__status':
      if (s.step === 'start') s.menu = 'after'
      return then(statusReply(s, ctx))
    case '__new':
      return showIntro(s)
    case '__location':
      return M.locationDontKnow(s.lang, s.channel)
  }
  return null
}

/** Handle one incoming message and return the single reply to send. */
export function respond(prev: Session | null, msg: ChannelMessage, ctx: FlowContext): Turn {
  const fresh = !prev || prev.v !== 2 || ctx.now - prev.updatedAt > SESSION_TTL_MS
  let s: Session = fresh
    ? newSession(prev?.prefs?.lang ?? prev?.lang, msg.channel, prev?.prefs)
    : { ...structuredClone(prev), channel: msg.channel }
  let text = msg.text.trim()
  // A tapped button sends its label; turn it back into the value it stands for.
  // On Telegram an older keyboard can still be on screen (a reply that never
  // arrived), so any of the bot's buttons is recognised, not only the latest.
  const tapped = s.offered?.find((o) => o.label === text)?.value ?? (rich(s) ? KNOWN_BUTTONS.get(text) : undefined)
  if (tapped) text = tapped
  const token = text.startsWith('__')
  if (text && !token) s.lang = replyLanguage(text, s.lang, s.step !== 'start', rich(s) && Boolean(s.prefs?.lang))

  const reply = (() => {
    // A voice note: no speech-to-text yet, and the media is never downloaded.
    if (msg.isVoice) return M.voiceNote(s.lang)

    // Danger ends the conversation: 112 first, nothing else.
    if (text && !token && detectEmergency(text)) {
      s = newSession(s.lang, s.channel, s.prefs)
      if (rich(s)) s.menu = 'after'
      return M.emergency(s.lang)
    }

    if (rich(s)) {
      if (text && !token && text !== '/start' && isGreeting(text)) {
        if (!s.prefs?.lang) return showLanguagePicker(s)
        return showIntro(s)
      }
      const r = onboarding(s, text, ctx)
      if (r !== null) return r
    }

    // A location pin is the place.
    if (msg.location) {
      const d = s.draft
      clearPlace(d)
      d.lat = msg.location.lat
      d.lng = msg.location.lng
      if (s.step === 'start') return M.pinFirst(s.lang)
      return advance(s)
    }

    if (!text) return s.step === 'start' ? (fresh ? M.greet(s.lang) : M.unknown(s.lang)) : retry(s, currentQuestion(s))

    if (!token && isGreeting(text)) {
      s = newSession(s.lang, s.channel, s.prefs)
      return M.greet(s.lang)
    }

    if (!token && isStatusRequest(text)) {
      const ex = extract(text, stateOf(s))
      if (!(ex.issue_type && ex.issueStrength >= STRONG)) {
        if (rich(s) && s.step === 'start') s.menu = 'after'
        const status = statusReply(s, ctx)
        return s.step === 'start' ? status : `${status}\n\n${currentQuestion(s)}`
      }
    }

    if (s.step !== 'start' && !token) s.draft.transcript = [...s.draft.transcript, text.slice(0, 500)].slice(-MAX_TRANSCRIPT)
    return onText(s, text, ctx, fresh)
  })()

  const options = rich(s) ? optionsFor(s) : undefined
  const session: Session = { ...s, updatedAt: ctx.now }
  if (rich(s)) session.offered = options
  return { session, reply: clip(reply), options }
}
