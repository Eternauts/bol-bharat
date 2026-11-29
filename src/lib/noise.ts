/**
 * Background noise meter using a Web Audio AnalyserNode.
 *
 * Before listening starts it samples RMS for 1 second. While monitoring, it
 * tracks the noise floor (a low percentile of the last second, so the gaps
 * between words count, not the words) and fires `onNoisy` once if that floor
 * stays above the threshold (default 0.08) for 2 seconds.
 */

export interface NoiseMeterOptions {
  threshold?: number
  onLevel?: (rms: number) => void
  onNoisy?: () => void
}

const FRAME_MS = 100
const WINDOW_FRAMES = 10 // one second
const SUSTAIN_MS = 2000

export const DEFAULT_NOISE_THRESHOLD = 0.08

/** Latest mic level (RMS), read by the waveform on each animation frame. */
export const micLevel = { value: 0 }

/** 15th percentile of the recent frames: speech has gaps, street noise does not. */
export function noiseFloor(frames: number[]): number {
  if (!frames.length) return 0
  const sorted = [...frames].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length * 0.15)]
}

export class NoiseMeter {
  threshold: number
  private opts: NoiseMeterOptions
  private ctx: AudioContext | null = null
  private stream: MediaStream | null = null
  private analyser: AnalyserNode | null = null
  private buf: Uint8Array<ArrayBuffer> | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private frames: number[] = []
  private aboveSince: number | null = null
  private fired = false
  private monitoring = false
  level = 0

  constructor(opts: NoiseMeterOptions = {}) {
    this.opts = opts
    this.threshold = opts.threshold ?? DEFAULT_NOISE_THRESHOLD
  }

  get running() {
    return this.stream !== null
  }

  /** True while the noise floor is currently above the threshold. */
  get above() {
    return this.aboveSince !== null
  }

  /** Opens the mic. Resolves false (never throws) if that is not possible. */
  async start(): Promise<boolean> {
    if (this.stream) return true
    try {
      if (!navigator.mediaDevices?.getUserMedia) return false
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) {
        stream.getTracks().forEach((t) => t.stop())
        return false
      }
      const ctx = new Ctx()
      if (ctx.state === 'suspended') await ctx.resume().catch(() => undefined)
      const source = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      source.connect(analyser)
      this.ctx = ctx
      this.stream = stream
      this.analyser = analyser
      this.buf = new Uint8Array(new ArrayBuffer(analyser.fftSize))
      this.timer = setInterval(() => this.tick(), FRAME_MS)
      return true
    } catch {
      this.stop()
      return false
    }
  }

  /** Sample for `ms` (default 1 s) and return the average background level. */
  calibrate(ms = 1000): Promise<number> {
    this.startMonitoring()
    const start = this.frames.length
    return new Promise((resolve) => {
      setTimeout(() => {
        const got = this.frames.slice(start)
        resolve(got.length ? got.reduce((a, b) => a + b, 0) / got.length : 0)
      }, ms)
    })
  }

  /** Watch for sustained noise. Call again for each new listening session. */
  startMonitoring() {
    this.monitoring = true
    this.fired = false
    this.aboveSince = null
  }

  /** Pause detection (for example while the app itself is speaking). */
  stopMonitoring() {
    this.monitoring = false
    this.aboveSince = null
  }

  private tick() {
    if (!this.analyser || !this.buf) return
    this.analyser.getByteTimeDomainData(this.buf)
    let sum = 0
    for (let i = 0; i < this.buf.length; i++) {
      const v = (this.buf[i] - 128) / 128
      sum += v * v
    }
    const rms = Math.sqrt(sum / this.buf.length)
    this.level = rms
    micLevel.value = rms
    this.frames.push(rms)
    if (this.frames.length > 60) this.frames.splice(0, this.frames.length - 60)
    this.opts.onLevel?.(rms)

    if (!this.monitoring || this.fired) return
    const floor = noiseFloor(this.frames.slice(-WINDOW_FRAMES))
    const t = Date.now()
    if (floor > this.threshold) {
      this.aboveSince ??= t
      if (t - this.aboveSince >= SUSTAIN_MS) {
        this.fired = true
        this.opts.onNoisy?.()
      }
    } else {
      this.aboveSince = null
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.ctx?.close().catch(() => undefined)
    this.ctx = null
    this.analyser = null
    this.buf = null
    this.frames = []
    this.monitoring = false
    this.level = 0
    micLevel.value = 0
  }
}
