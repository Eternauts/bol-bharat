import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { render, type Prompt } from './data/phrases'
import { useMic } from './hooks/useMic'
import { department, initialState, reduce, type Action, type Choice, type Draft, type Effects, type FlowState, type Screen } from './lib/flow'
import { extractSmart } from './lib/llm'
import { extract, isTrackIntent } from './lib/extract'
import {
  flushOutbox,
  getComplaint,
  getSettings,
  markPrivacySaid,
  myComplaints,
  privacySaid,
  statusOf,
  submitComplaint,
  type Complaint,
  type NewComplaint,
  type SubmitResult,
} from './lib/store'
import { cancel as cancelSpeech, replay as replaySpeech, speak } from './lib/tts'
import type { IssueType, Lang } from './types'

export type InputSource = 'text' | 'mic'

export interface Outcome {
  result: SubmitResult
  draft: Draft
  complaint: Complaint | null
}

export interface Toast {
  prompt: Prompt
  id?: string
}

interface ConversationApi {
  lang: Lang
  setLang: (l: Lang) => void
  screen: Screen
  flow: FlowState | null
  outcome: Outcome | null
  submitting: boolean
  inputMode: InputSource
  mic: ReturnType<typeof useMic>
  toast: Toast | null
  dismissToast: () => void
  /** Start a new complaint from Home. */
  startFlow: (opts?: { issue?: IssueType; helper?: boolean; mic?: boolean }) => void
  /** Text from the Flow box or the recogniser. */
  sendText: (text: string, source: InputSource, confidence?: number) => void
  /** Home box: may be a new complaint or "Meri complaint ka kya hua?". */
  sendFromHome: (text: string) => void
  choose: (c: Choice) => void
  startMic: () => void
  stopMic: () => void
  say: (prompts: Prompt[]) => Promise<void>
  replay: () => void
  goHome: () => void
  speakTrackStatus: () => void
}

const Ctx = createContext<ConversationApi | null>(null)

const LANG_KEY = 'bb.lang.v1'

function savedLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY)
    if (v === 'hi' || v === 'kn' || v === 'en') return v
  } catch {
    // ignore
  }
  return 'hi'
}

export function trackPrompt(c: Complaint | undefined): Prompt {
  if (!c) return { key: 'trackNone' }
  const dept = c.department
  switch (statusOf(c)) {
    case 'Filed':
      return { key: 'trackFiled', args: { dept } }
    case 'Assigned':
      return { key: 'trackAssigned', args: { dept } }
    case 'In progress':
      return { key: 'trackProgress', args: { dept } }
    case 'Escalated':
      return { key: 'trackEscalated' }
    case 'Fixed':
      return { key: 'trackFixed' }
  }
}

function toPayload(d: Draft): NewComplaint {
  return {
    issue_type: d.issue_type ?? 'other',
    otherIssues: d.otherIssues,
    area: d.area,
    street: d.street,
    location_text: d.location_text,
    duration: d.duration,
    durationDays: d.durationDays,
    scope: d.scope,
    urgency: d.urgency,
    language: d.language,
    confidence: d.confidence,
    department: department(d),
    transcript: d.transcript.join(' / '),
    helper: d.helper && (d.helper.name || d.helper.phone) ? d.helper : null,
  }
}

export function ConversationProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(savedLang)
  const [screen, setScreen] = useState<Screen>('home')
  const [flow, setFlow] = useState<FlowState | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [inputMode, setInputMode] = useState<InputSource>('text')
  const [toast, setToast] = useState<Toast | null>(null)
  const mic = useMic()

  const flowRef = useRef<FlowState | null>(null)
  const langRef = useRef(lang)
  const modeRef = useRef<InputSource>('text')
  const turn = useRef(0)
  const silentFails = useRef(0)
  const noiseWarned = useRef(false)

  const applyLang = useCallback((l: Lang) => {
    langRef.current = l
    setLangState(l)
    try {
      localStorage.setItem(LANG_KEY, l)
    } catch {
      // ignore
    }
    document.documentElement.lang = l === 'en' ? 'en-IN' : l
  }, [])

  const setMode = (m: InputSource) => {
    modeRef.current = m
    setInputMode(m)
  }

  const say = useCallback((prompts: Prompt[], l?: Lang) => speak(prompts.map((p) => render(p, l ?? langRef.current))), [])

  /* ---------------- mic ---------------- */

  const startMicRef = useRef<() => void>(() => undefined)
  const sendTextRef = useRef<(t: string, s: InputSource, c?: number) => void>(() => undefined)

  const startMic = useCallback(() => {
    const step = flowRef.current?.step
    cancelSpeech()
    setMode('mic')
    void mic.start({
      lang: langRef.current === 'kn' ? 'kn-IN' : 'hi-IN',
      maxMs: !step || step === 'problem' ? 20_000 : 10_000,
      threshold: getSettings().noiseThreshold,
      detectNoise: !noiseWarned.current,
      onResult: (text, conf) => {
        silentFails.current = 0
        sendTextRef.current(text, 'mic', conf)
      },
      onNoise: () => {
        noiseWarned.current = true
        return say([{ key: 'noise' }])
      },
      onSilence: () => {
        silentFails.current++
        const again = silentFails.current <= 1
        void say([{ key: 'notHeard' }]).then(() => {
          if (again && modeRef.current === 'mic') startMicRef.current()
        })
      },
      onError: () => {
        setMode('text')
        void say([{ key: 'micError' }])
      },
    })
  }, [mic, say])
  useEffect(() => {
    startMicRef.current = startMic
  }, [startMic])

  /* ---------------- effects of a flow step ---------------- */

  const speakTrackStatus = useCallback(() => {
    const latest = myComplaints()[0]
    void say([trackPrompt(latest)])
  }, [say])

  const submit = useCallback(
    async (state: FlowState) => {
      setSubmitting(true)
      mic.abort()
      try {
        const result = await submitComplaint(toPayload(state.draft))
        const complaint = result.kind === 'queued' ? null : getComplaint(result.id)
        setOutcome({ result, draft: state.draft, complaint })
        setScreen('success')
        flowRef.current = null
        setFlow(null)
        if (result.kind === 'queued') void say([{ key: 'offline' }], state.lang)
        else {
          const first: Prompt = { key: result.kind === 'duplicate' ? 'duplicate' : 'success' }
          void say([first, { key: 'idSay', args: { id: result.id } }, { key: 'idRepeat', args: { id: result.id } }], state.lang)
        }
      } finally {
        setSubmitting(false)
      }
    },
    [mic, say],
  )

  const handle = useCallback(
    (state: FlowState, fx: Effects) => {
      const myTurn = ++turn.current
      if (state.lang !== langRef.current) applyLang(state.lang)
      if (fx.track) {
        mic.abort()
        flowRef.current = null
        setFlow(null)
        setScreen('home')
        window.location.hash = '#/track' // Track speaks the status on arrival
        return
      }
      if (fx.submit) {
        void submit(state)
        return
      }
      if (fx.screen) setScreen(fx.screen)
      if (!fx.say.length) return
      let prompts = fx.say
      if (fx.screen === 'confirm' && !privacySaid()) {
        prompts = [{ key: 'privacy' }, ...prompts]
        markPrivacySaid()
      }
      mic.abort()
      void say(prompts, state.lang).then(() => {
        if (myTurn !== turn.current) return
        if (fx.listen && modeRef.current === 'mic' && mic.supported) startMicRef.current()
      })
    },
    [applyLang, mic, say, submit],
  )

  const run = useCallback(
    (action: Action) => {
      const base = flowRef.current ?? initialState(langRef.current)
      const { state, fx } = reduce(base, action)
      flowRef.current = state
      setFlow(state)
      handle(state, fx)
    },
    [handle],
  )

  /* ---------------- public actions ---------------- */

  const startFlow = useCallback(
    (opts: { issue?: IssueType; helper?: boolean; mic?: boolean } = {}) => {
      setOutcome(null)
      silentFails.current = 0
      noiseWarned.current = false
      setMode(opts.mic ? 'mic' : modeRef.current)
      flowRef.current = null
      run({ type: 'start', lang: langRef.current, issue: opts.issue, helper: opts.helper })
    },
    [run],
  )

  const sendText = useCallback(
    (text: string, source: InputSource, confidence?: number) => {
      setMode(source)
      if (source === 'text') mic.abort()
      const state = flowRef.current
      // Only the opening problem statement goes through the (optional) LLM.
      if (state?.step === 'problem' || !state) {
        void extractSmart(text, confidence).then((extraction) => run({ type: 'input', text, speechConfidence: confidence, extraction }))
      } else {
        run({ type: 'input', text, speechConfidence: confidence })
      }
    },
    [mic, run],
  )
  useEffect(() => {
    sendTextRef.current = sendText
  }, [sendText])

  const sendFromHome = useCallback(
    (text: string) => {
      if (isTrackIntent(text) && !extract(text).issue_type) {
        window.location.hash = '#/track' // Track speaks the status on arrival
        return
      }
      setOutcome(null)
      setMode('text')
      flowRef.current = initialState(langRef.current)
      flowRef.current = { ...flowRef.current, step: 'problem' }
      setScreen('listening')
      sendText(text, 'text')
    },
    [sendText],
  )

  const choose = useCallback((c: Choice) => run({ type: 'choose', choice: c }), [run])

  const setLang = useCallback(
    (l: Lang) => {
      applyLang(l)
      const state = flowRef.current
      if (state) {
        const next = { ...state, lang: l }
        flowRef.current = next
        setFlow(next)
        mic.abort()
        void say([state.prompt], l)
      }
    },
    [applyLang, mic, say],
  )

  const goHome = useCallback(() => {
    turn.current++
    mic.abort()
    cancelSpeech()
    flowRef.current = null
    setFlow(null)
    setOutcome(null)
    setScreen('home')
  }, [mic])

  const replay = useCallback(() => {
    void replaySpeech()
  }, [])

  /* ---------------- offline outbox ---------------- */

  useEffect(() => {
    const tryFlush = async () => {
      const sent = await flushOutbox()
      const last = sent[sent.length - 1]
      if (!last || last.result.kind === 'queued') return
      const id = last.result.id
      setToast({ prompt: { key: 'sentLater' }, id })
      setOutcome((o) => (o && o.result.kind === 'queued' ? { ...o, result: last.result, complaint: getComplaint(id) } : o))
      void say([{ key: 'sentLater' }, { key: 'idSay', args: { id } }])
    }
    void tryFlush()
    const onOnline = () => void tryFlush()
    window.addEventListener('online', onOnline)
    const poll = setInterval(() => void tryFlush(), 3000) // also catches the admin "simulate offline" switch
    return () => {
      window.removeEventListener('online', onOnline)
      clearInterval(poll)
    }
  }, [say])

  const api = useMemo<ConversationApi>(
    () => ({
      lang,
      setLang,
      screen,
      flow,
      outcome,
      submitting,
      inputMode,
      mic,
      toast,
      dismissToast: () => setToast(null),
      startFlow,
      sendText,
      sendFromHome,
      choose,
      startMic,
      stopMic: mic.stop,
      say: (p) => say(p),
      replay,
      goHome,
      speakTrackStatus,
    }),
    [lang, setLang, screen, flow, outcome, submitting, inputMode, mic, toast, startFlow, sendText, sendFromHome, choose, startMic, say, replay, goHome, speakTrackStatus],
  )

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}

export function useConversation(): ConversationApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useConversation outside provider')
  return v
}
