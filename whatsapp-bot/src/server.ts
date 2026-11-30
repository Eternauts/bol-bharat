/**
 * POST /whatsapp  Twilio WhatsApp webhook. Replies with TwiML, so each
 *                 incoming message gets at most one reply and the bot can
 *                 never message anyone who did not write first.
 * GET  /healthz   liveness and the outgoing-message budget (also /health:
 *                 Cloud Run reserves some paths ending in "z").
 */
import express, { type Request, type Response } from 'express'
import twilio from 'twilio'
import { locationText, respond, type Draft, type FlowContext, type Inbound } from './flow'
import { M, type ReplyLang } from './messages'
import { routeFor } from './shared/data/routing'
import { HARD_CAP, type Complaint, type Store } from './store'

export interface Config {
  port: number
  dataDir: string
  accountSid: string | null
  authToken: string | null
  /** Optional. If set, only messages to this number are answered. */
  whatsappFrom: string | null
  /** The webhook URL exactly as configured in Twilio (signatures cover it). */
  publicUrl: string | null
  /** Off only when NODE_ENV=test. */
  validateSignature: boolean
  maxOutgoing: number
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const blank = (v: string | undefined) => (v && v.trim() ? v.trim() : null)
  const requested = Number.parseInt(env.MAX_OUTGOING ?? '', 10)
  return {
    port: Number.parseInt(env.PORT ?? '', 10) || 8080,
    dataDir: blank(env.DATA_DIR) ?? './data',
    accountSid: blank(env.TWILIO_ACCOUNT_SID),
    authToken: blank(env.TWILIO_AUTH_TOKEN),
    whatsappFrom: blank(env.TWILIO_WHATSAPP_FROM),
    publicUrl: blank(env.PUBLIC_URL),
    validateSignature: env.NODE_ENV !== 'test',
    maxOutgoing: requested > 0 ? Math.min(requested, HARD_CAP) : HARD_CAP,
  }
}

export interface Logger {
  info(message: string, fields?: Record<string, unknown>): void
  warn(message: string, fields?: Record<string, unknown>): void
  error(message: string, fields?: Record<string, unknown>): void
}

/** One JSON line per event (Cloud Logging reads `severity`). Never pass secrets in. */
export const consoleLogger: Logger = {
  info: (message, fields) => console.log(JSON.stringify({ severity: 'INFO', message, ...fields })),
  warn: (message, fields) => console.warn(JSON.stringify({ severity: 'WARNING', message, ...fields })),
  error: (message, fields) => console.error(JSON.stringify({ severity: 'ERROR', message, ...fields })),
}

/** "whatsapp:+919812345678" -> "…5678" for logs. */
export const maskPhone = (phone: string) => `…${phone.replace(/\D/g, '').slice(-4)}`

function twiml(reply: string | null): string {
  const r = new twilio.twiml.MessagingResponse()
  if (reply) r.message(reply)
  return r.toString()
}

/** The webhook fields the bot reads: Body, NumMedia, MediaContentType0, Latitude, Longitude. */
function inboundFrom(p: Record<string, string | undefined>): Inbound {
  const lat = Number.parseFloat(p.Latitude ?? '')
  const lng = Number.parseFloat(p.Longitude ?? '')
  return {
    text: (p.Body ?? '').slice(0, 2000),
    mediaCount: Number.parseInt(p.NumMedia ?? '0', 10) || 0,
    mediaType: p.MediaContentType0 || undefined,
    location: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined,
  }
}

/** Save a confirmed draft as a complaint. */
export function fileComplaint(store: Store, phone: string, d: Draft, lang: ReplyLang, now: number): Complaint {
  const issue = d.issue_type ?? 'other'
  return store.createComplaint({
    phone,
    issue_type: issue,
    otherIssues: d.otherIssues,
    area: d.area,
    street: d.street,
    location_text: locationText(d),
    lat: d.lat,
    lng: d.lng,
    duration: d.duration,
    durationDays: d.durationDays,
    scope: d.scope,
    department: routeFor(issue, d.deptOverride),
    language: lang,
    transcript: d.transcript.join(' / '),
    createdAt: now,
  })
}

export type Outcome =
  | { kind: 'reply'; reply: string; sent: number; step: string }
  | { kind: 'repeat' }
  | { kind: 'cap'; sent: number }

/**
 * One incoming message, in one transaction: skip Twilio retries, reserve one
 * outgoing message from the budget, run the conversation, save. If anything
 * throws, nothing is recorded or spent.
 */
export function handleInbound(
  store: Store,
  cap: number,
  phone: string,
  messageSid: string | null,
  msg: Inbound,
  now: number,
): Outcome {
  return store.transaction((): Outcome => {
    if (messageSid && !store.markProcessed(messageSid, now)) return { kind: 'repeat' }
    const budget = store.tryConsumeOutgoing(cap)
    if (!budget.ok) return { kind: 'cap', sent: budget.sent }
    const ctx: FlowContext = {
      now,
      file: (draft, lang) => fileComplaint(store, phone, draft, lang, now),
      latest: () => store.latestFor(phone),
    }
    const turn = respond(store.getSession(phone), msg, ctx)
    store.saveSession(phone, turn.session)
    return { kind: 'reply', reply: turn.reply, sent: budget.sent, step: turn.session.step }
  })
}

export function createApp(
  config: Config,
  store: Store,
  log: Logger = consoleLogger,
  clock: () => number = Date.now,
): express.Express {
  const app = express()
  app.disable('x-powered-by')
  // Cloud Run terminates TLS; trust X-Forwarded-Proto for the fallback URL.
  app.set('trust proxy', true)

  const sendTwiml = (res: Response, reply: string | null) => res.type('text/xml').send(twiml(reply))

  const health = (_req: Request, res: Response) => {
    res.json({ ok: true, outgoing: { sent: store.outgoingSent(), cap: config.maxOutgoing } })
  }
  app.get('/healthz', health)
  app.get('/health', health)
  app.get('/', (_req, res) => {
    res.type('text/plain').send('Bol Bharat WhatsApp bot. Twilio posts to /whatsapp.\n')
  })

  app.post('/whatsapp', express.urlencoded({ extended: false, limit: '64kb' }), (req: Request, res: Response) => {
    const p = (req.body ?? {}) as Record<string, string | undefined>

    if (config.validateSignature) {
      const signature = req.get('X-Twilio-Signature') ?? ''
      const url = config.publicUrl ?? `${req.protocol}://${req.get('host')}${req.originalUrl}`
      if (!config.authToken) log.error('TWILIO_AUTH_TOKEN is not set; rejecting webhook calls')
      if (!config.authToken || !signature || !twilio.validateRequest(config.authToken, signature, url, p)) {
        log.warn('Rejected webhook: bad or missing Twilio signature')
        res.status(403).type('text/plain').send('Forbidden')
        return
      }
      if (config.accountSid && p.AccountSid !== config.accountSid) {
        log.warn('Rejected webhook: different Twilio account')
        res.status(403).type('text/plain').send('Forbidden')
        return
      }
    }

    const from = p.From ?? ''
    if (!from.startsWith('whatsapp:')) {
      log.warn('Ignored non-WhatsApp message')
      sendTwiml(res, null)
      return
    }
    if (config.whatsappFrom && p.To !== config.whatsappFrom) {
      log.warn('Ignored message sent to a different number', { to: maskPhone(p.To ?? '') })
      sendTwiml(res, null)
      return
    }

    const msg = inboundFrom(p)
    const sid = p.MessageSid ?? p.SmsMessageSid ?? null
    const who = maskPhone(from)
    if (!msg.text.trim() && !msg.location && !msg.mediaCount) {
      log.info('Ignored empty message', { from: who, sid })
      sendTwiml(res, null)
      return
    }

    const now = clock()
    let outcome: Outcome
    try {
      outcome = handleInbound(store, config.maxOutgoing, from, sid, msg, now)
    } catch (err) {
      log.error('Conversation error', { from: who, sid, error: err instanceof Error ? err.message : String(err) })
      // Still exactly one reply for this message, if the budget allows.
      let fallback: string | null = null
      try {
        let lang: ReplyLang = 'hinglish'
        try {
          lang = store.getSession(from)?.lang ?? lang
        } catch {
          // The session is what failed; reply in Hinglish.
        }
        fallback = store.transaction(() => {
          if (sid && !store.markProcessed(sid, now)) return null
          return store.tryConsumeOutgoing(config.maxOutgoing).ok ? M.error(lang) : null
        })
      } catch (again) {
        log.error('Could not record the error reply', { sid, error: again instanceof Error ? again.message : String(again) })
      }
      sendTwiml(res, fallback)
      return
    }

    if (outcome.kind === 'repeat') {
      log.info('Ignored repeat delivery', { from: who, sid })
      sendTwiml(res, null)
      return
    }
    if (outcome.kind === 'cap') {
      log.warn(`Outgoing message cap reached (${outcome.sent}/${config.maxOutgoing}); not replying`, { from: who, sid })
      sendTwiml(res, null)
      return
    }
    const left = config.maxOutgoing - outcome.sent
    log.info('Replied', { from: who, sid, step: outcome.step, sent: outcome.sent, left })
    if (left <= 10) log.warn(`Only ${left} outgoing messages left of ${config.maxOutgoing}`)
    sendTwiml(res, outcome.reply)
  })

  return app
}
