import type { Inbound } from '../../src/flow'
import { handleInbound } from '../../src/server'
import { openStore } from '../../src/store'

export const RAJU = 'whatsapp:+919800000001'
export const ANITA = 'whatsapp:+919800000002'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR

/** A conversation driver over an in-memory store, with a clock we control. */
export function makeChat(start = Date.UTC(2026, 10, 30, 6, 0)) {
  const store = openStore(':memory:')
  let now = start
  let sid = 0
  const replies: string[] = []
  return {
    store,
    replies,
    now: () => now,
    advance(ms: number) {
      now += ms
    },
    send(phone: string, text: string, extra: Partial<Inbound> = {}): string {
      const out = handleInbound(store, 80, phone, `SM${String(++sid).padStart(32, '0')}`, { text, ...extra }, now)
      if (out.kind !== 'reply') throw new Error(`expected a reply, got ${out.kind}`)
      replies.push(out.reply)
      return out.reply
    },
    step(phone: string) {
      return store.getSession(phone)?.step
    },
  }
}
