import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { useConversation } from '../conversation'
import { ISSUE_NAME, type Rendered } from '../data/phrases'
import { STATUS_LABEL, t, type UiKey } from '../data/ui'
import { formatDate } from '../lib/formal'
import { micLevel } from '../lib/noise'
import type { TimelineStep } from '../lib/store'
import type { IssueType, Lang, Status } from '../types'
import { Icon, ISSUE_ICON, type IconName } from './Icon'

/* ------------------------------------------------------------------ */
/* Text                                                                */
/* ------------------------------------------------------------------ */

/** "<user's language>" with the English underneath. */
export function Bi({ k, lang, className = '', sub = '' }: { k: UiKey; lang: Lang; className?: string; sub?: string }) {
  const { main, en } = t(k, lang)
  return (
    <span className={className}>
      <span className="block">{main}</span>
      {en && <span className={`block text-base font-medium ${sub}`}>{en}</span>}
    </span>
  )
}

export const label = (k: UiKey, lang: Lang) => {
  const { main, en } = t(k, lang)
  return en ? `${main} / ${en}` : main
}

export function issueLabel(issue: IssueType, lang: Lang): { main: string; en: string | null } {
  const n = ISSUE_NAME[issue]
  const main = lang === 'hi' ? n.hi[0] : lang === 'kn' ? n.kn[1] : n.en
  return { main, en: lang === 'en' || main === n.en ? null : n.en }
}

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

export type Tone = 'navy' | 'go' | 'stop' | 'alert' | 'white' | 'saffron'

const TONE: Record<Tone, string> = {
  navy: 'bg-navy text-white',
  go: 'bg-go text-white',
  stop: 'bg-stop text-white',
  alert: 'bg-alert text-white',
  white: 'bg-white text-ink',
  saffron: 'bg-saffron text-ink',
}

export function BigButton({
  tone = 'white',
  icon,
  children,
  onClick,
  ariaLabel,
  className = '',
  disabled,
  href,
  iconSize = 32,
}: {
  tone?: Tone
  icon?: IconName
  children: ReactNode
  onClick?: () => void
  ariaLabel: string
  className?: string
  disabled?: boolean
  href?: string
  iconSize?: number
}) {
  const cls = `press card flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left text-[1.1rem] font-bold leading-tight ${TONE[tone]} ${
    disabled ? 'cursor-wait' : ''
  } ${className}`
  const content = (
    <>
      {icon && <Icon name={icon} size={iconSize} className="shrink-0" />}
      <span className="min-w-0 flex-1">{children}</span>
    </>
  )
  if (href) {
    return (
      <a href={href} aria-label={ariaLabel} className={cls}>
        {content}
      </a>
    )
  }
  return (
    <button type="button" aria-label={ariaLabel} onClick={onClick} disabled={disabled} aria-busy={disabled || undefined} className={cls}>
      {content}
    </button>
  )
}

export function ReplayButton({ className = '' }: { className?: string }) {
  const { replay, lang } = useConversation()
  return (
    <button
      type="button"
      onClick={replay}
      aria-label={`Replay audio. ${label('replay', lang)}`}
      title={label('replay', lang)}
      className={`press card flex h-16 w-16 shrink-0 items-center justify-center bg-saffron text-ink ${className}`}
    >
      <Icon name="speaker" size={32} />
    </button>
  )
}

export function LangToggle() {
  const { lang, setLang } = useConversation()
  const opts: { l: Lang; text: string; aria: string }[] = [
    { l: 'kn', text: 'ಕನ್ನಡ', aria: 'Kannada, ಕನ್ನಡ' },
    { l: 'hi', text: 'हिंदी', aria: 'Hindi and Hinglish, हिंदी' },
    { l: 'en', text: 'English', aria: 'English' },
  ]
  return (
    <div role="group" aria-label="Language / भाषा / ಭಾಷೆ" className="card grid grid-cols-3 overflow-hidden p-0">
      {opts.map((o, i) => (
        <button
          key={o.l}
          type="button"
          aria-pressed={lang === o.l}
          aria-label={o.aria}
          onClick={() => setLang(o.l)}
          className={`min-h-[64px] text-[1.1rem] font-bold ${i > 0 ? 'border-l-[3px] border-ink' : ''} ${
            lang === o.l ? 'bg-navy text-white' : 'bg-white text-ink'
          }`}
        >
          {o.text}
        </button>
      ))}
    </div>
  )
}

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="16" fill="#0B3D91" />
      <rect x="24" y="12" width="16" height="26" rx="8" fill="#fff" />
      <path d="M18 30a14 14 0 0 0 28 0" fill="none" stroke="#FFB000" strokeWidth="5" strokeLinecap="round" />
      <path d="M32 44v8" stroke="#FFB000" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

/** Top bar for inner screens: home, title, replay. */
export function TopBar({ title, onHome }: { title: ReactNode; onHome?: () => void }) {
  const { lang, goHome } = useConversation()
  const home = () => {
    if (onHome) onHome()
    else goHome()
    window.location.hash = '#/'
  }
  return (
    <header className="flex items-center gap-3 pt-4">
      <button
        type="button"
        onClick={home}
        aria-label={`Home. ${label('home', lang)}`}
        className="press card flex h-16 w-16 shrink-0 items-center justify-center bg-white text-ink"
      >
        <Icon name="home" size={30} />
      </button>
      <div className="min-w-0 flex-1 text-[1.25rem] font-black leading-tight">{title}</div>
      <ReplayButton />
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Prompt + listening                                                  */
/* ------------------------------------------------------------------ */

export function PromptBubble({ r, tone = 'white' }: { r: Rendered; tone?: 'white' | 'alert' }) {
  return (
    <section
      aria-live="polite"
      className={`card relative overflow-hidden ${tone === 'alert' ? 'bg-alert text-white' : 'bg-white text-ink'}`}
    >
      <div className={`flex items-start gap-3 p-4 ${tone === 'alert' ? '' : 'border-l-[10px] border-navy'}`}>
        <div className="min-w-0 flex-1">
          <p className="text-[1.45rem] font-black leading-snug">{r.display}</p>
          {r.lang !== 'en' && <p className="mt-2 text-base font-medium">{r.en}</p>}
        </div>
      </div>
    </section>
  )
}

export function Waveform({ active }: { active: boolean }) {
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  useEffect(() => {
    if (!active) return
    let raf = 0
    const shape = [0.45, 0.7, 0.9, 1, 0.85, 1, 0.9, 0.7, 0.45]
    const loop = () => {
      const lvl = Math.min(1, micLevel.value * 9)
      const tt = performance.now() / 160
      bars.current.forEach((el, i) => {
        if (!el) return
        const wobble = 0.55 + 0.45 * Math.sin(tt + i * 0.9)
        const h = lvl > 0.02 ? 0.18 + shape[i] * lvl * wobble : 0.18 + 0.25 * wobble * shape[i]
        el.style.transform = `scaleY(${Math.min(1, h)})`
      })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [active])
  return (
    <div aria-hidden="true" className="flex h-16 items-center justify-center gap-[6px]">
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            bars.current[i] = el
          }}
          className="block h-16 w-[10px] origin-center rounded-full bg-navy"
          style={{ transform: 'scaleY(0.2)' }}
        />
      ))}
    </div>
  )
}

/** Shown while the recogniser is running: waveform, live state, stop. */
export function ListeningPanel() {
  const { mic, lang, stopMic } = useConversation()
  if (!mic.listening) return null
  return (
    <section className="card bg-sky-soft p-4" aria-live="polite">
      <Waveform active={mic.listening} />
      <p className="mt-2 text-center text-[1.15rem] font-bold">
        {mic.calibrating ? t('calibrating', lang).main : t('listening', lang).main}
      </p>
      {mic.interim && <p className="mt-2 text-center text-[1.15rem]">“{mic.interim}”</p>}
      <BigButton tone="stop" icon="stop" ariaLabel={label('stop', lang)} onClick={stopMic} className="mt-3 justify-center">
        <Bi k="stop" lang={lang} />
      </BigButton>
    </section>
  )
}

export function NoiseBanner() {
  const { mic, lang } = useConversation()
  if (!mic.noisy) return null
  const r = { hi: 'Aas paas shor hai. Phone munh ke paas rakhiye.', kn: 'ಸುತ್ತಲೂ ಗದ್ದಲ ಇದೆ. ಫೋನ್ ಬಾಯಿ ಹತ್ತಿರ ಇಡಿ.', en: 'Noisy around you. Hold the phone near your mouth.' }
  return (
    <div role="alert" className="card flex items-start gap-3 bg-saffron p-4 text-ink">
      <Icon name="alert" size={32} className="shrink-0" />
      <p className="font-bold">
        {r[lang]}
        {lang !== 'en' && <span className="block font-medium">{r.en}</span>}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Voice / Flow input                                                  */
/* ------------------------------------------------------------------ */

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length
const AUTO_SEND_MS = 2000

/**
 * The main input. Wispr Flow types into any focused text field, so a plain
 * textarea is all it needs. When text arrives in one burst (dictation, not
 * typing) it is sent automatically after 2 seconds, so nobody has to type or
 * even tap Send. The mic button is the Web Speech fallback.
 */
export function VoiceInput({
  onSubmit,
  showMic = true,
  compact = false,
  labelKey = 'flowLabel',
  hint = true,
  focusKey,
  placeholder,
}: {
  onSubmit: (text: string) => void
  showMic?: boolean
  compact?: boolean
  labelKey?: UiKey
  hint?: boolean
  /** Changing this re-focuses the box (used after each question in text mode). */
  focusKey?: string | number
  placeholder?: string
}) {
  const { lang, mic, startMic, inputMode } = useConversation()
  const [text, setText] = useState('')
  const [countdown, setCountdown] = useState<number | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const id = `vi-${useId().replace(/:/g, '')}`

  const clearCountdown = () => {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    setCountdown(null)
  }

  const submit = (value = text) => {
    clearCountdown()
    const v = value.trim()
    if (!v) return
    setText('')
    onSubmit(v)
  }

  useEffect(() => () => clearCountdown(), [])

  useEffect(() => {
    if (focusKey === undefined || inputMode !== 'text') return
    box.current?.focus({ preventScroll: true })
  }, [focusKey, inputMode])

  const onChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const next = e.target.value
    const added = words(next) - words(text)
    const burst = added >= 2 && next.length - text.length >= 6
    setText(next)
    if (mic.listening) mic.abort()
    clearCountdown()
    if (burst) {
      // Looks like dictation landed: send shortly unless the user keeps editing.
      const started = Date.now()
      setCountdown(Math.ceil(AUTO_SEND_MS / 1000))
      timer.current = setInterval(() => {
        const left = AUTO_SEND_MS - (Date.now() - started)
        if (left <= 0) submit(next)
        else setCountdown(Math.ceil(left / 1000))
      }, 200)
    }
  }

  const listeningHere = mic.listening
  const sendText = t('send', lang)
  const sending = t('sendingIn', lang)

  return (
    <section className="card bg-white p-4">
      <label htmlFor={id} className="flex items-center gap-2 text-[1.1rem] font-bold">
        <Icon name="mic" size={26} />
        <Bi k={labelKey} lang={lang} />
      </label>
      {hint && <p className="mt-1 text-base">{t('flowHint', lang).main}</p>}
      <textarea
        id={id}
        ref={box}
        value={text}
        onChange={onChange}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            submit()
          }
        }}
        rows={compact ? 2 : 3}
        placeholder={placeholder ?? t('placeholder', lang).main}
        aria-describedby={`${id}-help`}
        className="mt-3 block w-full resize-none rounded-2xl border-[3px] border-ink bg-paper p-3 text-[1.15rem] leading-snug text-ink placeholder:text-ink-2"
      />
      <span id={`${id}-help`} className="sr-only">
        Wispr Flow dictation box. Text is sent automatically two seconds after dictation arrives.
      </span>
      <div className={`mt-3 grid gap-3 ${showMic && mic.supported ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {showMic && mic.supported && (
          <BigButton
            tone="navy"
            icon={listeningHere ? 'stop' : 'mic'}
            ariaLabel={listeningHere ? label('stop', lang) : `${label('mic', lang)}`}
            onClick={listeningHere ? mic.stop : startMic}
            className={listeningHere ? 'mic-live' : ''}
          >
            <Bi k={listeningHere ? 'stop' : 'mic'} lang={lang} />
          </BigButton>
        )}
        <BigButton tone="go" icon="send" ariaLabel={label('send', lang)} onClick={() => submit()}>
          {countdown !== null ? (
            <span>
              <span className="block">
                {sending.main} {countdown}…
              </span>
              {sending.en && <span className="block text-base font-medium">{sending.en} {countdown}…</span>}
            </span>
          ) : (
            <span>
              <span className="block">{sendText.main}</span>
              {sendText.en && <span className="block text-base font-medium">{sendText.en}</span>}
            </span>
          )}
        </BigButton>
      </div>
      {showMic && !mic.supported && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-saffron-soft p-3 font-medium">
          <Icon name="alert" size={26} className="shrink-0" />
          <span>
            {t('noMic', lang).main}
            {lang !== 'en' && <span className="block">{t('noMic', 'en').main}</span>}
          </span>
        </p>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Status                                                              */
/* ------------------------------------------------------------------ */

const STATUS_TONE: Record<Status, string> = {
  Filed: 'bg-white text-ink',
  Assigned: 'bg-sky-soft text-navy',
  'In progress': 'bg-saffron-soft text-ink',
  Escalated: 'bg-alert text-white',
  Fixed: 'bg-go text-white',
}

export function StatusChip({ status, lang }: { status: Status; lang: Lang }) {
  const local = STATUS_LABEL[status][lang]
  const text = lang === 'en' || local === status ? status : `${local} · ${status}`
  return (
    <span className={`inline-flex items-center rounded-full border-[3px] border-ink px-3 py-1 text-base font-bold ${STATUS_TONE[status]}`}>
      {text}
    </span>
  )
}

export function Timeline({ steps, lang }: { steps: TimelineStep[]; lang: Lang }) {
  return (
    <ol className="mt-3 space-y-0">
      {steps.map((s, i) => (
        <li key={s.status} className="relative flex gap-3 pb-3 last:pb-0">
          {i < steps.length - 1 && <span aria-hidden="true" className="absolute left-[13px] top-7 h-[calc(100%-20px)] w-[3px] bg-ink" />}
          <span
            aria-hidden="true"
            className={`relative z-10 mt-1 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border-[3px] border-ink ${
              s.done ? (s.status === 'Escalated' ? 'bg-alert text-white' : 'bg-go text-white') : 'bg-white'
            }`}
          >
            {s.done && <Icon name={s.status === 'Escalated' ? 'alert' : 'check'} size={16} stroke={3.2} />}
          </span>
          <div className={s.done ? 'font-bold' : 'font-medium'}>
            <span>
              {STATUS_LABEL[s.status][lang]}
              {lang !== 'en' && STATUS_LABEL[s.status][lang] !== s.status ? ` · ${s.status}` : ''}
            </span>
            <span className="block text-base font-medium">
              {s.done && s.at ? formatDateTime(s.at) : s.status === 'Fixed' ? '—' : `≈ ${formatDateTime(s.at ?? 0)}`}
            </span>
          </div>
          <span className="sr-only">{s.done ? 'done' : 'pending'}</span>
        </li>
      ))}
    </ol>
  )
}

export function formatDateTime(ms: number): string {
  const d = new Date(ms)
  return `${formatDate(ms)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`
}

/* ------------------------------------------------------------------ */
/* Pictures                                                            */
/* ------------------------------------------------------------------ */

export function IssueTile({ issue, onPick, lang, iconOverride, labelOverride }: { issue: IssueType; onPick: () => void; lang: Lang; iconOverride?: IconName; labelOverride?: { main: string; en: string | null } }) {
  const l = labelOverride ?? issueLabel(issue, lang)
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={l.en ? `${l.main} / ${l.en}` : l.main}
      className="press card flex min-h-[132px] flex-col items-center justify-center gap-2 bg-white p-3 text-center text-ink"
    >
      <Icon name={iconOverride ?? ISSUE_ICON[issue]} size={52} />
      <span className="text-[1.1rem] font-bold leading-tight">
        {l.main}
        {l.en && <span className="block text-base font-medium">{l.en}</span>}
      </span>
    </button>
  )
}

/** Mock GPS map with a pin. No tiles, no keys, works offline. */
export function MapPin({ place }: { place: string }) {
  return (
    <figure className="card overflow-hidden bg-white">
      <svg viewBox="0 0 340 190" role="img" aria-label={`Map pin: ${place}`} className="block h-auto w-full">
        <rect width="340" height="190" fill="#EDE7D7" />
        <rect x="18" y="16" width="92" height="58" rx="8" fill="#CFE8C6" />
        <rect x="236" y="118" width="86" height="56" rx="8" fill="#CFE8C6" />
        <g stroke="#FFFFFF" strokeWidth="14" strokeLinecap="round">
          <path d="M0 100h340M128 0v190M232 0v190M0 40h110M260 70h80" />
        </g>
        <g stroke="#B9B09A" strokeWidth="2" fill="none">
          <path d="M0 93h340M0 107h340M121 0v190M135 0v190M225 0v190M239 0v190" />
        </g>
        <circle cx="182" cy="100" r="30" fill="#990000" opacity="0.18" />
        <path d="M182 106s20-17.7 20-34a20 20 0 0 0-40 0c0 16.3 20 34 20 34z" fill="#990000" stroke="#111" strokeWidth="3" />
        <circle cx="182" cy="72" r="7" fill="#fff" />
      </svg>
      <figcaption className="flex items-center gap-2 border-t-[3px] border-ink p-3 text-[1.15rem] font-bold">
        <Icon name="pin" size={28} />
        {place}
      </figcaption>
    </figure>
  )
}
