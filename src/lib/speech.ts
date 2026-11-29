/**
 * Web Speech recognition wrapper (the fallback when Wispr Flow is not used).
 * A fresh recogniser per session avoids "already started" errors, and every
 * failure is reported as a named reason so the UI can say something useful.
 */

export type SpeechError = 'no-speech' | 'not-allowed' | 'audio-capture' | 'network' | 'aborted' | 'unsupported' | 'other'

export interface ListenOptions {
  lang: 'kn-IN' | 'hi-IN'
  onInterim?: (text: string) => void
  onFinal: (text: string, confidence: number | undefined) => void
  onError?: (err: SpeechError) => void
  onEnd?: (heardSomething: boolean) => void
}

export interface ListenHandle {
  stop: () => void
  abort: () => void
}

/* Minimal typings: the DOM lib does not ship SpeechRecognition. */
interface RecognitionAlternative {
  transcript: string
  confidence: number
}
interface RecognitionResult {
  isFinal: boolean
  length: number
  [i: number]: RecognitionAlternative
}
interface RecognitionEvent {
  resultIndex: number
  results: { length: number; [i: number]: RecognitionResult }
}
interface Recognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: RecognitionEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type RecognitionCtor = new () => Recognition

function ctor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = () => ctor() !== null

function mapError(code: string): SpeechError {
  if (code === 'no-speech' || code === 'not-allowed' || code === 'audio-capture' || code === 'network' || code === 'aborted') return code
  if (code === 'service-not-allowed') return 'not-allowed'
  return 'other'
}

export function listen(opts: ListenOptions): ListenHandle | null {
  const Ctor = ctor()
  if (!Ctor) {
    opts.onError?.('unsupported')
    return null
  }
  const rec = new Ctor()
  rec.lang = opts.lang
  rec.continuous = false // more reliable on Android Chrome
  rec.interimResults = true
  rec.maxAlternatives = 1

  let finalText = ''
  let interimText = ''
  let confSum = 0
  let confN = 0
  let delivered = false

  rec.onresult = (e) => {
    interimText = ''
    finalText = ''
    confSum = 0
    confN = 0
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]
      const alt = r[0]
      if (!alt) continue
      if (r.isFinal) {
        finalText += alt.transcript
        if (alt.confidence > 0) {
          confSum += alt.confidence
          confN++
        }
      } else {
        interimText += alt.transcript
      }
    }
    opts.onInterim?.((finalText + ' ' + interimText).trim())
  }

  rec.onerror = (e) => {
    const err = mapError(e.error)
    if (err !== 'aborted') opts.onError?.(err)
  }

  rec.onend = () => {
    const text = (finalText || interimText).trim()
    if (text && !delivered) {
      delivered = true
      // Interim-only text is less certain than a final result.
      const conf = confN ? confSum / confN : finalText ? undefined : 0.6
      opts.onFinal(text, conf)
    }
    opts.onEnd?.(Boolean(text))
  }

  try {
    rec.start()
  } catch {
    opts.onError?.('other')
    return null
  }

  return {
    stop: () => {
      try {
        rec.stop()
      } catch {
        // already stopped
      }
    },
    abort: () => {
      delivered = true
      try {
        rec.abort()
      } catch {
        // already stopped
      }
    },
  }
}
