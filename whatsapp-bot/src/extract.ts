/**
 * Issue, area, duration, scope and urgency extraction.
 *
 * The heavy lifting is the web app's rule-based extractor, copied into
 * ./shared (see shared/README.md) so both channels understand the same
 * Hinglish, Hindi, Kannada and English. The copy of fuzzy.ts carries the
 * landmark fix ("Ram Mandir" is not Ramamurthy Nagar). This file adds what a
 * chat needs: landmark text, yes/no, greetings, status and reply language.
 */
import { detectLanguage, extract as sharedExtract, isTrackIntent, yesNo } from './shared/lib/extract'
import { landmarkSpans, tokenize } from './shared/lib/fuzzy'
import type { Extraction } from './shared/types'
import type { ReplyLang } from './messages'

export { detectEmergency, isDontKnow, parseDuration, parseScope, whichField } from './shared/lib/extract'
export { routeFor } from './shared/data/routing'

/** Area matches closer than this are taken as given; up to 0.2 we ask first. */
export const CONFIDENT_DISTANCE = 0.1

export interface BotExtraction extends Extraction {
  /** "Ram Mandir ke paas": kept for the office, never matched as an area. */
  landmark: string | null
}

/** Words of the original text, split the way tokenize() splits, keeping case. */
function originalWords(text: string): string[] {
  return text
    .replace(/['’`]/g, '')
    .replace(/(\d)([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])(\d)/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
}

/** "Ram Mandir ke paas" from "Ram Mandir ke paas, Jayanagar 4th Block". */
export function landmarkText(text: string): string | null {
  const t = tokenize(text)
  const spans = landmarkSpans(t).filter(([s, e]) => e - s >= 2)
  if (!spans.length) return null
  const original = originalWords(text)
  const words = original.length === t.raw.length ? original : t.raw
  return spans.map(([s, e]) => words.slice(s, e).join(' ')).join(', ')
}

/** The shared extractor, with any landmark added to location_text. */
export function extract(text: string): BotExtraction {
  const ex = sharedExtract(text)
  const landmark = landmarkText(text)
  const location_text = landmark ? [ex.location_text, landmark].filter(Boolean).join(', ') : ex.location_text
  return { ...ex, location_text, landmark }
}

const DEVANAGARI_DIGITS = '०१२३४५६७८९'

function normalise(text: string): string {
  return text
    .replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)))
    .replace(/([0-9])️?⃣/g, '$1')
    .toLowerCase()
    .trim()
}

const words = (text: string) => normalise(text).split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean)

/** Number of words, the way a person would count them. */
export const wordCount = (text: string) => words(text).length

/** A reply that is just a number: "2", "2.", "2️⃣", "२". */
export function parseChoice(text: string, max: number): number | null {
  const m = normalise(text).match(/^(\d{1,2})\s*[.)]?$/)
  if (!m) return null
  const n = Number(m[1])
  return n >= 1 && n <= max ? n : null
}

/** A bare number of days, as an answer to "kitne din se?": "3" -> 3. */
export function parseBareDays(text: string): number | null {
  const m = normalise(text).match(/^(\d{1,3})$/)
  if (!m) return null
  const n = Number(m[1])
  return n <= 365 ? n : null
}

/** "haan", "houdu", "yes", "ha", "1" -> yes; "nahi", "galat", "no", "2" -> no. */
export function answerYesNo(text: string): 'yes' | 'no' | null {
  const n = parseChoice(text, 2)
  if (n === 1) return 'yes'
  if (n === 2) return 'no'
  return yesNo(text)
}

const GREETINGS = new Set([
  'hi', 'hii', 'hiii', 'hello', 'helo', 'hey', 'heyy', 'hlo', 'namaste', 'namaskar', 'namaskara',
  'namaskaram', 'pranam', 'start', 'good', 'morning', 'afternoon', 'evening', 'ji', 'sir', 'madam',
  'bol', 'bharat', 'there', 'help', 'madad', 'menu', 'नमस्ते', 'नमस्कार', 'प्रणाम', 'हेलो', 'हाय',
  'मदद', 'ನಮಸ್ಕಾರ',
])

/** "Hi", "Namaste ji", "help": a greeting or a call for help, nothing else. */
export function isGreeting(text: string): boolean {
  if (normalise(text) === '?') return true
  const w = words(text)
  return w.length > 0 && w.length <= 4 && w.every((x) => GREETINGS.has(x))
}

/** "status", "meri complaint ka kya hua?". */
export function isStatusRequest(text: string): boolean {
  return isTrackIntent(text)
}

/**
 * Reply in the language the user wrote in: Devanagari gets Hindi, Roman Hindi
 * gets Hinglish, Kannada or English gets English. Short answers ("1", "haan",
 * "Whitefield") keep the current language, and an answer mid-conversation
 * ("Kaggadasapura main road") needs two telling words to switch it.
 */
export function replyLanguage(text: string, current: ReplyLang, midConversation = false): ReplyLang {
  const { lang, strength } = detectLanguage(text)
  if (lang === 'hi') return 'hi'
  if (strength < (midConversation ? 2 : 1) || words(text).length < 3) return current
  if (lang === 'hinglish') return 'hinglish'
  return 'en'
}

/** A message that is only "haan" / "nahi" / "1": nothing else to read in it. */
export function isBareAnswer(text: string): boolean {
  return answerYesNo(text) !== null && words(text).length <= 2
}
