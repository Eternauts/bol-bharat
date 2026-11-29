import { useCallback, useEffect, useRef, useState } from 'react'
import { NoiseMeter } from '../lib/noise'
import { listen, speechSupported, type ListenHandle, type SpeechError } from '../lib/speech'

export type MicError = 'denied' | 'network' | 'unsupported' | 'other'

export interface MicStartOptions {
  lang: 'kn-IN' | 'hi-IN'
  maxMs: number
  threshold: number
  /** False once the user has already been warned in this complaint. */
  detectNoise: boolean
  onResult: (text: string, confidence: number | undefined) => void
  /** Called once if background noise stays high; resolve when the warning has been spoken. */
  onNoise: () => Promise<void>
  onSilence: () => void
  onError: (kind: MicError) => void
}

/** Extra listening time after the noise warning. */
export const NOISE_EXTENSION_MS = 5000
const MAX_RESTARTS = 2

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Android Chrome cannot reliably share the microphone between getUserMedia and
 * the speech recogniser, so there the noise check runs before recognition
 * starts. Desktop browsers keep measuring while listening.
 */
const CONCURRENT_METER = typeof navigator !== 'undefined' && !/Android/i.test(navigator.userAgent)

export function useMic() {
  const [listening, setListening] = useState(false)
  const [calibrating, setCalibrating] = useState(false)
  const [interim, setInterim] = useState('')
  const [noisy, setNoisy] = useState(false)
  const [error, setError] = useState<MicError | null>(null)

  const session = useRef(0)
  const recSeq = useRef(0)
  const rec = useRef<ListenHandle | null>(null)
  const meter = useRef<NoiseMeter | null>(null)
  const deadline = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const calibrated = useRef(false)
  const meterDisabled = useRef(false)
  const handlingNoise = useRef(false)
  const restarts = useRef(0)
  const interimRef = useRef('')
  const opts = useRef<MicStartOptions | null>(null)

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  const cleanup = useCallback(() => {
    clearTimer()
    recSeq.current++
    rec.current?.abort()
    rec.current = null
    meter.current?.stop()
    meter.current = null
    handlingNoise.current = false
    setListening(false)
    setCalibrating(false)
  }, [])

  const abort = useCallback(() => {
    session.current++
    cleanup()
    interimRef.current = ''
    setInterim('')
  }, [cleanup])

  const armTimer = (id: number) => {
    clearTimer()
    timer.current = setTimeout(
      () => {
        // Time is up: let the recogniser finalise whatever it has.
        if (id === session.current) rec.current?.stop()
      },
      Math.max(0, deadline.current - Date.now()),
    )
  }

  const begin = (id: number) => {
    const o = opts.current
    if (!o || id !== session.current) return
    const mine = ++recSeq.current
    const live = () => id === session.current && mine === recSeq.current
    rec.current = listen({
      lang: o.lang,
      onInterim: (t) => {
        if (!live()) return
        interimRef.current = t
        setInterim(t)
      },
      onFinal: (t, c) => {
        if (!live()) return
        session.current++
        cleanup()
        o.onResult(t, c)
      },
      onError: (e: SpeechError) => {
        if (!live()) return
        if (e === 'no-speech' || e === 'aborted') return // onEnd decides
        if (e === 'audio-capture' && meter.current) {
          // The meter is holding the mic: give it to the recogniser instead.
          meterDisabled.current = true
          meter.current.stop()
          meter.current = null
          recSeq.current++
          rec.current?.abort()
          setTimeout(() => begin(id), 200)
          return
        }
        session.current++
        cleanup()
        const kind: MicError = e === 'not-allowed' || e === 'audio-capture' ? 'denied' : e === 'network' ? 'network' : e === 'unsupported' ? 'unsupported' : 'other'
        setError(kind)
        o.onError(kind)
      },
      onEnd: (heard) => {
        if (!live() || heard) return
        // Ended early on a pause: keep listening until the deadline. Capped,
        // because Android plays a beep on every restart.
        if (Date.now() < deadline.current - 800 && restarts.current < MAX_RESTARTS) {
          restarts.current++
          begin(id)
          return
        }
        session.current++
        cleanup()
        o.onSilence()
      },
    })
  }

  const onNoisy = (id: number) => {
    const o = opts.current
    if (!o || id !== session.current || handlingNoise.current) return
    handlingNoise.current = true
    setNoisy(true)
    clearTimer()
    recSeq.current++
    rec.current?.abort()
    rec.current = null
    meter.current?.stopMonitoring()
    if (!CONCURRENT_METER) {
      meter.current?.stop()
      meter.current = null
    }
    void o.onNoise().then(() => {
      if (id !== session.current) return
      handlingNoise.current = false
      restarts.current = 0
      deadline.current = Date.now() + NOISE_EXTENSION_MS
      armTimer(id)
      begin(id)
    })
  }

  const start = useCallback(
    async (o: MicStartOptions) => {
      if (!speechSupported()) {
        setError('unsupported')
        o.onError('unsupported')
        return
      }
      session.current++
      cleanup()
      const id = session.current
      opts.current = o
      interimRef.current = ''
      setInterim('')
      setError(null)
      if (o.detectNoise) setNoisy(false) // once warned, keep the hint up for this complaint
      setListening(true)
      restarts.current = 0

      if (!meterDisabled.current) {
        const m = new NoiseMeter({ threshold: o.threshold, onNoisy: () => onNoisy(id) })
        meter.current = m
        const ok = await m.start()
        if (id !== session.current) {
          m.stop()
          return
        }
        if (!ok) {
          meter.current = null
          meterDisabled.current = true
        } else {
          if (!calibrated.current) {
            setCalibrating(true)
            await m.calibrate(1000)
            calibrated.current = true
            if (id !== session.current) return
            setCalibrating(false)
          } else if (o.detectNoise) {
            m.startMonitoring()
          }
          if (!o.detectNoise) m.stopMonitoring()
          if (!CONCURRENT_METER) {
            // Finish the 2-second noise check before handing the mic over.
            if (m.above) await sleep(1100)
            if (id !== session.current || handlingNoise.current) return
            m.stop()
            meter.current = null
          }
        }
      }
      if (id !== session.current || handlingNoise.current) return
      deadline.current = Date.now() + o.maxMs
      armTimer(id)
      begin(id)
    },
    [cleanup],
  )

  /** User pressed Stop: keep whatever was heard so far. */
  const stop = useCallback(() => {
    const text = interimRef.current.trim()
    const o = opts.current
    abort()
    if (text && o) o.onResult(text, 0.6)
  }, [abort])

  useEffect(() => () => abort(), [abort])

  return { supported: speechSupported(), listening, calibrating, interim, noisy, error, start, stop, abort, setNoisy }
}
