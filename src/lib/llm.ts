import { ISSUE_TYPES, type Extraction, type IssueType } from '../types'
import { extract } from './extract'
import { matchArea } from './fuzzy'

/**
 * Optional LLM extraction. Only active when VITE_LLM_ENDPOINT is set at build
 * time, pointing at your own proxy (no key ever ships to the browser). The
 * default build leaves it unset, so this code is dead and the rule-based
 * extractor does all the work. Any failure falls back to the rules.
 */

const ENDPOINT: string | undefined = import.meta.env.VITE_LLM_ENDPOINT

export const llmEnabled = Boolean(ENDPOINT)

export const LLM_INSTRUCTIONS = `Extract a Bengaluru civic complaint from code-mixed Hindi/Kannada/English text.
Reply with strict JSON only:
{"issue_type":"water|power|streetlight|garbage|road|drainage|other","location_text":string|null,
"duration":string|null,"scope":"house"|"street"|null,"urgency":"normal"|"emergency",
"language":"hi"|"hinglish"|"kn"|"en","confidence":number between 0 and 1}`

interface LlmReply {
  issue_type?: string
  location_text?: string | null
  duration?: string | null
  scope?: string | null
  urgency?: string
  language?: string
  confidence?: number
}

async function callLlm(text: string): Promise<LlmReply | null> {
  if (!ENDPOINT) return null
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, instructions: LLM_INSTRUCTIONS }),
      signal: ctrl.signal,
    })
    if (!res.ok) return null
    const body = (await res.json()) as LlmReply
    return typeof body === 'object' && body ? body : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Rule-based by default; with an endpoint, the LLM fills or overrides fields. */
export async function extractSmart(text: string, speechConfidence?: number): Promise<Extraction> {
  const rules = extract(text, speechConfidence)
  if (!llmEnabled) return rules
  const llm = await callLlm(text)
  if (!llm) return rules

  const issue = ISSUE_TYPES.includes(llm.issue_type as IssueType) ? (llm.issue_type as IssueType) : rules.issue_type
  // Keep the canonical area from our own fuzzy matcher.
  const area = rules.area ?? (llm.location_text ? matchArea(llm.location_text).area : null)
  const conf = typeof llm.confidence === 'number' ? Math.max(0, Math.min(1, llm.confidence)) : rules.confidence
  return {
    ...rules,
    issue_type: issue,
    area,
    location_text: rules.location_text ?? llm.location_text ?? null,
    scope: rules.scope ?? (llm.scope === 'house' || llm.scope === 'street' ? llm.scope : null),
    urgency: rules.urgency === 'emergency' || llm.urgency === 'emergency' ? 'emergency' : 'normal',
    confidence: rules.wordCount < 3 ? Math.min(conf, 0.5) : conf,
  }
}
