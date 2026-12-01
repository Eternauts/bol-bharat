/**
 * The Telegram adapter. Telegram posts each update to POST /telegram with the
 * webhook secret in X-Telegram-Bot-Api-Secret-Token; the bot answers with one
 * sendMessage call to that chat. Same engine and conversation as WhatsApp.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import { request } from 'node:https'
import type { Request as ExpressRequest, Response as ExpressResponse } from 'express'
import { converse, userKey, type Outcome } from './engine'
import { M, type Option, type ReplyLang } from './messages'
import type { Config, Logger } from './server'
import type { Store } from './store'

export type ReplyMarkup =
  | {
      keyboard: { text: string; request_location?: boolean }[][]
      one_time_keyboard: boolean
      resize_keyboard: boolean
    }
  | { remove_keyboard: true }

/** Shown with the location question: one tap sends the phone's location. */
export const LOCATION_KEYBOARD: ReplyMarkup = {
  keyboard: [[{ text: '📍 Location bhejiye', request_location: true }]],
  one_time_keyboard: true,
  resize_keyboard: true,
}
export const REMOVE_KEYBOARD: ReplyMarkup = { remove_keyboard: true }

/** Updates older than this (Telegram retrying after downtime) are dropped. */
export const MAX_UPDATE_AGE_SECONDS = 120

export interface TelegramClient {
  sendMessage(chatId: number, text: string, replyMarkup?: ReplyMarkup): Promise<void>
}

/**
 * POST JSON over a fresh HTTPS connection. No keep-alive on purpose: Cloud Run
 * pauses the instance between requests, and a pooled socket that went stale in
 * the pause can hang the next send until it times out.
 */
function postFresh(url: string, body: string, timeoutMs: number): Promise<{ status: number; json: unknown }> {
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      { method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } },
      (res) => {
        let data = ''
        res.setEncoding('utf8')
        res.on('data', (chunk: string) => (data += chunk))
        res.on('end', () => {
          clearTimeout(timer)
          let json: unknown = null
          try {
            json = JSON.parse(data)
          } catch {
            // Not JSON.
          }
          resolve({ status: res.statusCode ?? 0, json })
        })
      },
    )
    const timer = setTimeout(() => req.destroy(new Error('The operation was aborted due to timeout')), timeoutMs)
    req.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    req.end(body)
  })
}

/**
 * Calls the Bot API. A send that fails before any answer (timeout, dropped
 * connection) is tried once more. Errors never contain the token.
 */
export function telegramClient(token: string, fetchImpl?: typeof fetch, timeoutMs = 6_000): TelegramClient {
  const scrub = (s: string) => s.split(token).join('<token>')
  const url = `https://api.telegram.org/bot${token}/sendMessage`
  const send = async (body: string): Promise<{ status: number; json: unknown }> => {
    if (!fetchImpl) return postFresh(url, body, timeoutMs)
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    })
    let json: unknown = null
    try {
      json = await res.json()
    } catch {
      // No JSON body.
    }
    return { status: res.status, json }
  }
  return {
    async sendMessage(chatId, text, replyMarkup) {
      const body = JSON.stringify({ chat_id: chatId, text, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) })
      let res: { status: number; json: unknown } | null = null
      for (let attempt = 1; !res; attempt++) {
        try {
          res = await send(body)
        } catch (err) {
          if (attempt >= 2) throw new Error(scrub(`sendMessage request failed: ${err instanceof Error ? err.message : String(err)}`))
        }
      }
      if (res.status < 200 || res.status >= 300) {
        const description = String((res.json as { description?: string } | null)?.description ?? '')
        throw new Error(scrub(`sendMessage failed: HTTP ${res.status} ${description}`.trim()))
      }
    },
  }
}

/**
 * getMe: checks the token and opens the first connection to Telegram at start-up,
 * so the first user's reply does not pay for it. Returns the bot's @username.
 */
export async function telegramGetMe(token: string, fetchImpl: typeof fetch = fetch, timeoutMs = 10_000): Promise<string> {
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(timeoutMs) })
    const body = (await res.json()) as { ok?: boolean; result?: { username?: string }; description?: string }
    if (!body.ok || !body.result?.username) throw new Error(`getMe failed: ${body.description ?? `HTTP ${res.status}`}`)
    return body.result.username
  } catch (err) {
    throw new Error((err instanceof Error ? err.message : String(err)).split(token).join('<token>'))
  }
}

interface TelegramUpdate {
  update_id?: number
  message?: {
    date?: number
    chat?: { id?: number }
    text?: string
    caption?: string
    location?: { latitude?: number; longitude?: number }
    voice?: unknown
  }
}

/** 12345678 -> "…5678" for logs. */
export const maskChatId = (id: number | string) => `…${String(id).replace(/\D/g, '').slice(-4)}`

/** Constant-time comparison that does not leak the secret's length. */
function sameSecret(given: string, expected: string): boolean {
  const a = createHash('sha256').update(given).digest()
  const b = createHash('sha256').update(expected).digest()
  return timingSafeEqual(a, b)
}

/** "/start", "/start@BolBharat_Bot", "/start abc" -> "/start" (the flow greets on it). */
function commandText(text: string): string {
  const m = text.trim().match(/^\/(start|help)(?:@\w+)?(?:\s|$)/i)
  return m ? `/${m[1].toLowerCase()}` : text
}

/**
 * The reply's options as a one-time keyboard: short labels two or three to a
 * row, long ones one to a row. "📍 Location" buttons share the phone's location.
 */
export function keyboardFor(options: Option[]): ReplyMarkup {
  const perRow = options.some((o) => [...o.label].length > 18) ? 1 : options.length >= 5 ? 3 : 2
  const rows: { text: string; request_location?: boolean }[][] = []
  options.forEach((o, i) => {
    if (i % perRow === 0) rows.push([])
    rows[rows.length - 1].push(o.location ? { text: o.label, request_location: true } : { text: o.label })
  })
  return { keyboard: rows, one_time_keyboard: true, resize_keyboard: true }
}

/** Every reply carries the buttons for what comes next, or clears the old ones. */
function markupFor(outcome: Extract<Outcome, { kind: 'reply' }>): ReplyMarkup {
  return outcome.options?.length ? keyboardFor(outcome.options) : REMOVE_KEYBOARD
}

export interface TelegramDeps {
  config: Config
  store: Store
  log: Logger
  clock: () => number
  telegram: TelegramClient | null
}

/**
 * POST /telegram. Always answers Telegram with 200 once the secret checks out,
 * even when the reply fails (Telegram would otherwise resend the update). The
 * reply is sent before answering, with a 10 s timeout: on Cloud Run, work
 * after the response may be paused, so it could not be sent afterwards.
 */
export function telegramRoute({ config, store, log, clock, telegram }: TelegramDeps) {
  return async (req: ExpressRequest, res: ExpressResponse) => {
    const expected = config.telegramWebhookSecret
    const given = req.get('X-Telegram-Bot-Api-Secret-Token')
    if (!expected) log.error('TELEGRAM_WEBHOOK_SECRET is not set; rejecting Telegram updates')
    if (!expected || !given || !sameSecret(given, expected)) {
      log.warn('Rejected Telegram update: bad or missing secret token')
      res.status(403).type('text/plain').send('Forbidden')
      return
    }

    const done = () => res.sendStatus(200)
    const update = (req.body ?? {}) as TelegramUpdate
    const m = update.message
    const chatId = m?.chat?.id
    if (typeof update.update_id !== 'number' || !m || typeof chatId !== 'number') {
      log.info('Ignored Telegram update without a message')
      done()
      return
    }
    const chat = maskChatId(chatId)
    const now = clock()
    if (typeof m.date === 'number' && now / 1000 - m.date > MAX_UPDATE_AGE_SECONDS) {
      log.info('Ignored old Telegram update', { chat, update: update.update_id })
      done()
      return
    }

    const lat = m.location?.latitude
    const lng = m.location?.longitude
    const location =
      typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined
    const text = commandText((m.text ?? m.caption ?? '').slice(0, 2000))
    const isVoice = Boolean(m.voice)
    if (!text.trim() && !location && !isVoice) {
      log.info('Ignored Telegram message with nothing to read', { chat })
      done()
      return
    }

    let reply: string
    let markup: ReplyMarkup | undefined
    let step: string | undefined
    try {
      const outcome = converse(
        store,
        { channel: 'telegram', userId: String(chatId), text, location, isVoice },
        { now, deliveryId: `telegram:${update.update_id}`, cap: null },
      )
      if (outcome.kind !== 'reply') {
        log.info('Ignored repeat Telegram update', { chat, update: update.update_id })
        done()
        return
      }
      reply = outcome.reply
      markup = markupFor(outcome)
      step = outcome.step
    } catch (err) {
      log.error('Conversation error', { channel: 'telegram', chat, error: err instanceof Error ? err.message : String(err) })
      let lang: ReplyLang = 'hinglish'
      try {
        lang = store.getSession(userKey('telegram', String(chatId)))?.lang ?? lang
      } catch {
        // The session is what failed.
      }
      reply = M.error(lang)
    }

    if (!telegram) {
      log.error('TELEGRAM_BOT_TOKEN is not set; cannot reply', { chat })
    } else {
      try {
        await telegram.sendMessage(chatId, reply, markup)
        log.info('Replied', { channel: 'telegram', chat, step })
      } catch (err) {
        log.error('Telegram reply failed', { chat, error: err instanceof Error ? err.message : String(err) })
      }
    }
    done()
  }
}
