// Copied from the Bol Bharat web app: src/lib/extract.ts
// Do not edit here: change the web app, then run `npm run sync-shared`.

import {
  DEPT_MENTIONS,
  DONT_KNOW,
  DURATION_UNITS,
  EMERGENCY_OBJECTS,
  EMERGENCY_OBJECT_STATES,
  EMERGENCY_SINGLE,
  ENGLISH_MARKERS,
  FIELD_DURATION,
  FIELD_ISSUE,
  FIELD_LOCATION,
  FIRST_WORDS,
  HINDI_MARKERS,
  ISSUE_KEYWORDS,
  KANNADA_MARKERS,
  LIVE_CURRENT_HEADS,
  LIVE_CURRENT_STATES,
  NEGATIONS,
  NO_WORDS,
  NUMBER_WORDS,
  OTHER_WORDS,
  RELATIVE_DURATION,
  SCOPE_HOUSE,
  SCOPE_STREET,
  SECOND_WORDS,
  TRACK_PHRASES,
  YES_WORDS,
} from '../data/keywords'
import type { Dept, DetectedLang, Extraction, IssueType, Scope, Urgency } from '../types'
import { matchArea, phonetic, tokenize, weightedLevenshtein, type Tokens } from './fuzzy'

/* ------------------------------------------------------------------ */
/* Phrase matching over phonetic tokens                                */
/* ------------------------------------------------------------------ */

interface Term {
  toks: string[]
  joined: string
}

function term(s: string): Term {
  const toks = tokenize(s).ph.filter(Boolean)
  return { toks, joined: toks.join('') }
}

const terms = (list: string[]) => list.map(term).filter((t) => t.joined)

/** Find `t` in the token list, as a sequence or as tokens glued together. */
function findTerm(ph: string[], t: Term, used?: boolean[]): { index: number; len: number } | null {
  for (let i = 0; i < ph.length; i++) {
    if (used?.[i]) continue
    const k = t.toks.length
    if (i + k <= ph.length && t.toks.every((tok, j) => ph[i + j] === tok && !used?.[i + j])) {
      return { index: i, len: k }
    }
    let acc = ''
    for (let w = 0; w < 3 && i + w < ph.length; w++) {
      if (used?.[i + w]) break
      acc += ph[i + w]
      if (acc === t.joined) return { index: i, len: w + 1 }
      if (acc.length >= t.joined.length) break
    }
  }
  return null
}

const hasAny = (ph: string[], list: Term[]) => list.some((t) => findTerm(ph, t) !== null)

/* ------------------------------------------------------------------ */
/* Issue type                                                          */
/* ------------------------------------------------------------------ */

interface IssueTerm {
  issue: IssueType
  term: Term
  strength: number
}

const ISSUE_TERMS: IssueTerm[] = (Object.keys(ISSUE_KEYWORDS) as IssueType[])
  .flatMap((issue) => [
    ...terms(ISSUE_KEYWORDS[issue].strong).map((t) => ({ issue, term: t, strength: 1 })),
    ...terms(ISSUE_KEYWORDS[issue].weak).map((t) => ({ issue, term: t, strength: 0.5 })),
  ])
  // Longest first so "street light" claims its tokens before "light" does.
  .sort((a, b) => b.term.joined.length - a.term.joined.length)

const FUZZY_ISSUE_TERMS = ISSUE_TERMS.filter((t) => t.strength === 1 && t.term.toks.length === 1 && t.term.joined.length >= 6)

interface IssueHit {
  issue: IssueType
  index: number
  strength: number
}

function detectIssues(ph: string[], used: boolean[]): IssueHit[] {
  const hits: IssueHit[] = []
  for (const it of ISSUE_TERMS) {
    const m = findTerm(ph, it.term, used)
    if (!m) continue
    for (let j = m.index; j < m.index + m.len; j++) used[j] = true
    hits.push({ issue: it.issue, index: m.index, strength: it.strength })
  }
  // Small typos in longer words: "garbge", "drainaje", "kacharaa".
  ph.forEach((tok, i) => {
    if (used[i] || tok.length < 5) return
    for (const it of FUZZY_ISSUE_TERMS) {
      if (weightedLevenshtein(tok, it.term.joined) <= 1) {
        used[i] = true
        hits.push({ issue: it.issue, index: i, strength: 0.75 })
        return
      }
    }
  })
  return hits.sort((a, b) => b.strength - a.strength || a.index - b.index)
}

/* ------------------------------------------------------------------ */
/* Duration                                                            */
/* ------------------------------------------------------------------ */

const UNIT_PH = new Map(Object.entries(DURATION_UNITS).map(([k, v]) => [phonetic(k), { days: v, hours: v === 0 }]))
const NUM_PH = new Map(Object.entries(NUMBER_WORDS).map(([k, v]) => [phonetic(k), v]))
const RELATIVE = RELATIVE_DURATION.map((r) => ({ term: term(r.phrase), days: r.days })).sort(
  (a, b) => b.term.joined.length - a.term.joined.length,
)

export function formatDuration(days: number | null, hours?: number | null): string | null {
  if (hours != null && hours > 0) return `${hours} hour${hours === 1 ? '' : 's'}`
  if (days == null) return null
  if (days === 0) return 'today'
  if (days % 30 === 0) {
    const m = days / 30
    return `${m} month${m === 1 ? '' : 's'}`
  }
  if (days % 7 === 0) {
    const w = days / 7
    return `${w} week${w === 1 ? '' : 's'}`
  }
  return `${days} day${days === 1 ? '' : 's'}`
}

export function parseDuration(input: string | Tokens): { days: number; text: string } | null {
  const t = typeof input === 'string' ? tokenize(input) : input
  const { ph, raw } = t
  for (let i = 0; i < ph.length; i++) {
    const unit = UNIT_PH.get(ph[i])
    if (!unit) continue
    const prevRaw = raw[i - 1]
    let n: number | null = null
    if (prevRaw && /^\d{1,3}$/.test(prevRaw)) n = Number(prevRaw)
    else if (i > 0 && NUM_PH.has(ph[i - 1])) n = NUM_PH.get(ph[i - 1]) ?? null
    if (n == null && unit.days >= 7) n = 1 // "hafte se", "a week"
    if (n == null) continue
    if (unit.hours) return { days: 0, text: formatDuration(0, n) ?? 'today' }
    const days = n * unit.days
    return { days, text: formatDuration(days) ?? `${days} days` }
  }
  for (const r of RELATIVE) {
    if (findTerm(ph, r.term)) return { days: r.days, text: formatDuration(r.days) ?? '' }
  }
  return null
}

/* ------------------------------------------------------------------ */
/* Scope, urgency, language, agency                                    */
/* ------------------------------------------------------------------ */

const STREET_TERMS = terms(SCOPE_STREET)
const HOUSE_TERMS = terms(SCOPE_HOUSE)

export function parseScope(input: string | Tokens): Scope | null {
  const t = typeof input === 'string' ? tokenize(input) : input
  if (hasAny(t.ph, STREET_TERMS)) return 'street'
  if (hasAny(t.ph, HOUSE_TERMS)) return 'house'
  return null
}

const EMERGENCY_TERMS = terms(EMERGENCY_SINGLE)
const OBJ = new Set(EMERGENCY_OBJECTS.map(phonetic))
const OBJ_STATE = new Set(EMERGENCY_OBJECT_STATES.map(phonetic))
const CURRENT = new Set(LIVE_CURRENT_HEADS.map(phonetic))
const CURRENT_STATE = new Set(LIVE_CURRENT_STATES.map(phonetic))
const NEG = new Set(NEGATIONS.map(phonetic))

export function detectEmergency(input: string | Tokens): boolean {
  const { ph } = typeof input === 'string' ? tokenize(input) : input
  if (hasAny(ph, EMERGENCY_TERMS)) return true
  for (let i = 0; i < ph.length; i++) {
    const window = ph.slice(i + 1, i + 3)
    const before = ph.slice(Math.max(0, i - 2), i)
    const negated = window.some((w) => NEG.has(w))
    if (OBJ.has(ph[i]) && !negated && (window.some((w) => OBJ_STATE.has(w)) || before.some((w) => OBJ_STATE.has(w)))) {
      return true
    }
    // "current aa raha" is live current; "current nahi aa raha" is an outage.
    if (CURRENT.has(ph[i]) && !negated && window.some((w) => CURRENT_STATE.has(w))) {
      const after = ph.slice(i + 1, i + 5)
      if (!after.some((w) => NEG.has(w))) return true
    }
  }
  return false
}

const HI_SET = new Set(HINDI_MARKERS)
const KN_SET = new Set(KANNADA_MARKERS)
const EN_SET = new Set(ENGLISH_MARKERS)

export function detectLanguage(text: string): { lang: DetectedLang; strength: number } {
  if (/[ಀ-೿]/.test(text)) return { lang: 'kn', strength: 2 }
  if (/[ऀ-ॿ]/.test(text)) return { lang: 'hi', strength: 2 }
  const words = text.toLowerCase().replace(/['’]/g, '').split(/[^a-z]+/).filter(Boolean)
  let h = 0
  let k = 0
  let e = 0
  for (const w of words) {
    if (KN_SET.has(w)) k++
    if (HI_SET.has(w)) h++
    if (EN_SET.has(w)) e++
  }
  if (k >= 1 && k >= h) return { lang: 'kn', strength: k }
  if (h >= 2 || (h >= 1 && e <= h)) return { lang: 'hinglish', strength: h }
  if (e >= 1) return { lang: 'en', strength: e }
  return { lang: 'en', strength: 0 }
}

const DEPT_TERMS = DEPT_MENTIONS.map((d) => ({ dept: d.dept, terms: terms(d.terms) }))

export function detectDept(text: string): Dept | null {
  // "b b m p" -> "bbmp"
  const squashed = text.toLowerCase().replace(/\b([a-z])[\s.]+(?=[a-z]\b)/g, '$1')
  const { ph } = tokenize(squashed)
  for (const d of DEPT_TERMS) if (hasAny(ph, d.terms)) return d.dept
  return null
}

/* ------------------------------------------------------------------ */
/* Street / cross / block                                              */
/* ------------------------------------------------------------------ */

function ordinal(n: number): string {
  const s = n % 100
  if (s >= 11 && s <= 13) return `${n}th`
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`
}

const STREET_KIND: [RegExp, string][] = [
  [/^(cross|kros|kras|krass|kraas|krosu)$/, 'Cross'],
  [/^(main|mein|men|meyin)$/, 'Main'],
  [/^(block|blok|blak|blaku)$/, 'Block'],
  [/^(stage|stej|steej)$/, 'Stage'],
  [/^(phase|fes|feej)$/, 'Phase'],
  [/^(sector|sektar)$/, 'Sector'],
]

export function parseStreet(text: string): string | null {
  const lower = tokenize(text).lower
  const m = lower.match(/(\d{1,3})\s*(?:st|nd|rd|th|ne|na|ve)?\s*([a-z]+)/g)
  if (m) {
    for (const chunk of m) {
      const parts = chunk.match(/(\d{1,3})\s*(?:st|nd|rd|th|ne|na|ve)?\s*([a-z]+)/)
      if (!parts) continue
      const kind = STREET_KIND.find(([re]) => re.test(parts[2]))
      if (kind) return `${ordinal(Number(parts[1]))} ${kind[1]}`
    }
  }
  const gali = lower.match(/gali\s*(?:number|no|nambar|numbar)?\.?\s*(\d{1,3})/)
  if (gali) return `Gali ${gali[1]}`
  return null
}

/* ------------------------------------------------------------------ */
/* Main entry                                                          */
/* ------------------------------------------------------------------ */

const round2 = (n: number) => Math.round(n * 100) / 100
const KANNADA_LOCATIVES = new Set(['nalli', 'alli', 'dalli', 'yalli', 'ralli', 'lalli'])

/**
 * Rule-based extraction. Returns the fields the conversation needs plus a
 * confidence score: 60% issue match strength, 20% area match quality and
 * 20% the speech engine's own confidence (1 for typed or Flow text).
 */
export function extract(text: string, speechConfidence?: number): Extraction {
  const t = tokenize(text)
  const used = new Array<boolean>(t.ph.length).fill(false)
  const wordCount = t.raw.length

  const area = matchArea(t)
  if (area.span && (area.area || area.candidates.length)) {
    for (let j = area.span[0]; j < area.span[1]; j++) used[j] = true
  }
  // Kannada "nalli" (= "in") sounds like Hindi "nali" (= drain). The raw
  // double-l spelling tells them apart, so reserve those tokens.
  t.raw.forEach((r, i) => {
    if (KANNADA_LOCATIVES.has(r)) used[i] = true
  })
  const street = parseStreet(text)
  const hits = detectIssues(t.ph, used)
  const primary = hits[0] ?? null
  const otherIssues = [...new Set(hits.filter((h) => h.strength >= 0.75 && h.issue !== primary?.issue).map((h) => h.issue))]
  const dur = parseDuration(t)
  const urgency: Urgency = detectEmergency(t) ? 'emergency' : 'normal'
  const lang = detectLanguage(text)

  let location_text: string | null = null
  if (area.span && (area.area || area.candidates.length)) {
    const spoken = t.raw.slice(area.span[0], area.span[1]).join(' ')
    location_text = [area.area ?? spoken, street].filter(Boolean).join(' ')
  } else if (street) {
    location_text = street
  }

  const issueScore = primary?.strength ?? 0
  const areaScore = area.area ? 1 - Math.min(1, area.distance) : area.candidates.length ? 0.6 : 0.7
  const speechScore = speechConfidence && speechConfidence > 0 ? Math.min(1, speechConfidence) : 1
  let confidence = 0.6 * issueScore + 0.2 * areaScore + 0.2 * speechScore
  if (wordCount < 3) confidence = Math.min(confidence, 0.5)

  return {
    issue_type: primary?.issue ?? null,
    location_text,
    area: area.area,
    duration: dur?.text ?? null,
    scope: parseScope(t),
    urgency,
    language: lang.lang,
    confidence: round2(confidence),
    street,
    areaCandidates: area.candidates,
    areaDistance: area.area ? area.distance : null,
    durationDays: dur?.days ?? null,
    otherIssues,
    issueStrength: issueScore,
    languageStrength: lang.strength,
    deptMention: detectDept(text),
    wordCount,
  }
}

/* ------------------------------------------------------------------ */
/* Short-answer helpers used by the conversation                       */
/* ------------------------------------------------------------------ */

const YES = terms(YES_WORDS)
const NO = terms(NO_WORDS)
const DK = terms(DONT_KNOW)
const FIRST = terms(FIRST_WORDS)
const SECOND = terms(SECOND_WORDS)
const OTHER = terms(OTHER_WORDS)
const TRACK = terms(TRACK_PHRASES)
const F_LOC = terms(FIELD_LOCATION)
const F_ISSUE = terms(FIELD_ISSUE)
const F_DUR = terms(FIELD_DURATION)

function firstIndex(ph: string[], list: Term[]): number {
  let best = Infinity
  for (const t of list) {
    const m = findTerm(ph, t)
    if (m && m.index < best) best = m.index
  }
  return best
}

/** "haan / houdu / yes" vs "nahi / illa / no". The earlier word wins. */
export function yesNo(text: string): 'yes' | 'no' | null {
  const { ph } = tokenize(text)
  if (hasAny(ph, DK)) return null
  const y = firstIndex(ph, YES)
  const n = firstIndex(ph, NO)
  if (y === Infinity && n === Infinity) return null
  return y <= n ? 'yes' : 'no'
}

export const isDontKnow = (text: string) => hasAny(tokenize(text).ph, DK)
export const isOtherIssue = (text: string) => hasAny(tokenize(text).ph, OTHER)

export function isTrackIntent(text: string): boolean {
  return hasAny(tokenize(text).ph, TRACK)
}

export function pickOrdinal(text: string): 0 | 1 | null {
  const { ph } = tokenize(text)
  const a = firstIndex(ph, FIRST)
  const b = firstIndex(ph, SECOND)
  if (a === Infinity && b === Infinity) return null
  return a <= b ? 0 : 1
}

export function whichField(text: string): 'location' | 'issue' | 'duration' | null {
  const { ph } = tokenize(text)
  const scores: ['location' | 'issue' | 'duration', number][] = [
    ['location', firstIndex(ph, F_LOC)],
    ['issue', firstIndex(ph, F_ISSUE)],
    ['duration', firstIndex(ph, F_DUR)],
  ]
  scores.sort((a, b) => a[1] - b[1])
  return scores[0][1] === Infinity ? null : scores[0][0]
}

const HELPER_RE =
  /\b(dadi|daadi|nani|naani|dada|nana|maa|mummy|mumma|ammi|abbu|papa|pitaji|mataji|amma|appa|ajji|ajja|thatha|tatha|padosi|padosan|padoshi|neighbou?r|grand ?(?:mother|father|ma|pa)|mother|father|mom|dad|uncle|aunty|auntie|chacha|chachi|mausi|bua|bhaiya|didi|kisi aur|someone else|somebody else|dusre)\s+(?:ke\s+liye|ki\s+taraf\s+se|ki\s+or\s+se|ke\s+naam|for)\b|\bfor\s+(?:my\s+)?(?:grand ?(?:mother|father|ma|pa)|mother|father|mom|dad|neighbou?r|uncle|aunt(?:y|ie)?|someone else)\b|\b(?:ajjige|ajjiyavarige|ammage|appage|avarige|pakkadamaneyavarige|pakkada maneyavarige)\b/

export function isHelperIntent(text: string): boolean {
  return HELPER_RE.test(tokenize(text).lower)
}

/** Indian mobile number: the last 10 digits, starting 6-9. */
export function extractPhone(text: string): string | null {
  const digits = tokenize(text).lower.replace(/[^\d]/g, '')
  if (digits.length < 10) return null
  const ten = digits.slice(-10)
  return /^[6-9]\d{9}$/.test(ten) ? ten : null
}

const NAME_FILLER = new Set([
  'naam', 'name', 'hai', 'unka', 'uska', 'inka', 'mera', 'meri', 'phone', 'number', 'nambar',
  'numbar', 'aur', 'and', 'is', 'her', 'his', 'their', 'hesaru', 'avara', 'avaru', 'mattu',
  'nanna', 'ka', 'ki', 'ke', 'the', 'se', 'my', 'mobile', 'call', 'ji', 'unki', 'unke', 'hain',
  'heli', 'phone', 'no', 'its', 'it', 'called', 'dadi', 'nani', 'ajji', 'padosi', 'neighbour',
  'neighbor', 'liye', 'for', 'ide', 'shri', 'smt', 'mrs', 'mr', 'ms',
])

export function extractName(text: string): string | null {
  const cleaned = text.replace(/[+\d][\d\s-]{5,}/g, ' ')
  const words = cleaned
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .filter((w) => !NAME_FILLER.has(tokenize(w).lower))
  if (!words.length) return null
  return words
    .slice(0, 3)
    .map((w) => (/[a-z]/i.test(w) ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ')
}
