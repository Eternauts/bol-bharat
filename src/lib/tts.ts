import type { Rendered } from '../data/phrases'
import type { Lang } from '../types'

/**
 * speechSynthesis wrapper.
 * Voice order: exact language match, then hi-IN, then en-IN, then default.
 * The text spoken depends on the voice found: a Hindi voice gets Devanagari,
 * a Kannada voice gets Kannada script, anything else gets the Roman version.
 * Never throws: with no voices at all, the on-screen text is still there.
 */

const LANG_TAG: Record<Lang, string> = { hi: 'hi-IN', kn: 'kn-IN', en: 'en-IN' }

let voices: SpeechSynthesisVoice[] = []
let last: Rendered[] = []
let speakingCount = 0
const speakingListeners = new Set<(speaking: boolean) => void>()

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function loadVoices() {
  if (!ttsSupported()) return
  try {
    voices = window.speechSynthesis.getVoices()
  } catch {
    voices = []
  }
}

if (ttsSupported()) {
  loadVoices()
  try {
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
  } catch {
    // Older engines without addEventListener on speechSynthesis.
  }
}

const norm = (tag: string) => tag.replace('_', '-').toLowerCase()

export function pickVoice(lang: Lang, list: SpeechSynthesisVoice[] = voices): SpeechSynthesisVoice | null {
  if (!list.length) return null
  const want = norm(LANG_TAG[lang])
  const base = want.slice(0, 2)
  return (
    list.find((v) => norm(v.lang) === want) ??
    list.find((v) => norm(v.lang).startsWith(base)) ??
    list.find((v) => norm(v.lang) === 'hi-in') ??
    list.find((v) => norm(v.lang) === 'en-in') ??
    list.find((v) => v.default) ??
    list[0]
  )
}

/** Which version of the text suits the chosen voice. */
export function textForVoice(r: Rendered, voice: SpeechSynthesisVoice | null): string {
  const vl = voice ? norm(voice.lang).slice(0, 2) : ''
  if (r.lang === 'en') return r.en
  if (vl === r.lang) return r.native
  return r.roman
}

function setSpeaking(delta: number) {
  speakingCount = Math.max(0, speakingCount + delta)
  speakingListeners.forEach((l) => l(speakingCount > 0))
}

export function onSpeakingChange(fn: (speaking: boolean) => void): () => void {
  speakingListeners.add(fn)
  return () => speakingListeners.delete(fn)
}

function speakOne(r: Rendered): Promise<void> {
  return new Promise((resolve) => {
    if (!ttsSupported()) return resolve()
    if (!voices.length) loadVoices()
    const voice = pickVoice(r.lang)
    const text = textForVoice(r, voice)
    let done = false
    const finish = () => {
      if (done) return
      done = true
      setSpeaking(-1)
      clearTimeout(timer)
      resolve()
    }
    // Some Android builds never fire `end`; don't let the app hang on that.
    const timer = setTimeout(finish, 2500 + text.split(/\s+/).length * 550)
    try {
      const u = new SpeechSynthesisUtterance(text)
      if (voice) u.voice = voice
      u.lang = voice?.lang ?? LANG_TAG[r.lang]
      u.rate = 0.92
      u.onend = finish
      u.onerror = finish
      setSpeaking(1)
      window.speechSynthesis.speak(u)
    } catch {
      finish()
    }
  })
}

let generation = 0

/** Speak messages in order, replacing anything already being said. */
export async function speak(messages: Rendered[]): Promise<void> {
  if (!messages.length) return
  last = messages
  cancel()
  const mine = ++generation
  // Chrome can drop an utterance queued in the same tick as cancel().
  await new Promise((r) => setTimeout(r, 60))
  for (const m of messages) {
    if (mine !== generation) return
    await speakOne(m)
  }
}

export function cancel() {
  generation++
  if (!ttsSupported()) return
  try {
    window.speechSynthesis.cancel()
  } catch {
    // ignore
  }
}

/** Replay-audio button. */
export function replay(): Promise<void> {
  return speak(last)
}

export const lastSpoken = () => last
