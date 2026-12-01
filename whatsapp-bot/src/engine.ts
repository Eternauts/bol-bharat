/**
 * The channel-neutral engine shared by the WhatsApp (Twilio) and Telegram
 * adapters. One incoming message, in one transaction: skip repeat deliveries,
 * reserve budget (WhatsApp only), run the conversation for this channel and
 * user, save. If anything throws, nothing is recorded or spent.
 */
import { locationText, respond, type Channel, type ChannelMessage, type Draft, type FlowContext, type Step } from './flow'
import type { Option, ReplyLang } from './messages'
import type { Complaint, Store } from './store'

/** State and complaints are kept per channel + user: "whatsapp:+9198…", "telegram:12345". */
export const userKey = (channel: Channel, userId: string) => `${channel}:${userId}`

export type Outcome =
  | { kind: 'reply'; reply: string; sent: number; step: Step; prevStep: Step; options?: Option[] }
  | { kind: 'repeat' }
  | { kind: 'cap'; sent: number }

export interface ConverseOptions {
  now: number
  /** The channel's id for this delivery (Twilio MessageSid, Telegram update_id), to drop repeats. */
  deliveryId: string | null
  /** Outgoing-message cap (WhatsApp sandbox budget), or null for no cap (Telegram is free). */
  cap: number | null
}

/** Save a confirmed draft as a complaint. */
export function fileComplaint(store: Store, user: string, d: Draft, lang: ReplyLang, now: number, department: string): Complaint {
  const issue = d.issue_type ?? 'other'
  return store.createComplaint({
    phone: user,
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
    department,
    language: lang,
    transcript: d.transcript.join(' / '),
    createdAt: now,
  })
}

export function converse(store: Store, msg: ChannelMessage, opts: ConverseOptions): Outcome {
  const user = userKey(msg.channel, msg.userId)
  return store.transaction((): Outcome => {
    if (opts.deliveryId && !store.markProcessed(opts.deliveryId, opts.now)) return { kind: 'repeat' }
    let sent: number
    if (opts.cap !== null) {
      const budget = store.tryConsumeOutgoing(opts.cap)
      if (!budget.ok) return { kind: 'cap', sent: budget.sent }
      sent = budget.sent
    } else {
      sent = store.bumpCounter(`sent:${msg.channel}`)
    }
    const ctx: FlowContext = {
      now: opts.now,
      file: (draft, lang, department) => fileComplaint(store, user, draft, lang, opts.now, department),
      latest: () => store.latestFor(user),
    }
    const prev = store.getSession(user)
    const turn = respond(prev, msg, ctx)
    store.saveSession(user, turn.session)
    return { kind: 'reply', reply: turn.reply, sent, step: turn.session.step, prevStep: prev?.step ?? 'start', options: turn.options }
  })
}
