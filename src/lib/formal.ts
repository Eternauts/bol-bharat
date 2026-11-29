import { DEPT_FULL } from '../data/routing'
import type { Dept, IssueType, Scope, Urgency } from '../types'

export interface FormalComplaint {
  to: string
  subject: string
  location: string
  issue: string
  since: string
  request: string
}

const SUBJECT: Record<IssueType, string> = {
  water: 'Disruption of piped water supply',
  power: 'Electricity outage',
  streetlight: 'Non-functional streetlight',
  garbage: 'Uncleared garbage',
  road: 'Damaged road surface and potholes',
  drainage: 'Blocked or overflowing drain',
  other: 'Civic issue reported by a resident',
}

const DESCRIPTION: Record<IssueType, string> = {
  water: 'Residents report that piped water supply has stopped.',
  power: 'Residents report that there is no electricity supply.',
  streetlight: 'The streetlight is not working, leaving the street unsafe after dark.',
  garbage: 'Garbage has not been collected and is piling up.',
  road: 'The road surface is damaged with potholes, putting commuters at risk.',
  drainage: 'The drain is blocked or overflowing onto the street.',
  other: 'A resident has reported a civic problem that needs inspection.',
}

const REQUEST: Record<IssueType, string> = {
  water: 'Kindly restore the water supply at the earliest and inspect the local supply line.',
  power: 'Kindly restore the electricity supply and inspect the local feeder and transformer.',
  streetlight: 'Kindly repair or replace the streetlight at the earliest.',
  garbage: 'Kindly arrange immediate clearance and regular collection.',
  road: 'Kindly repair the road surface at the earliest.',
  drainage: 'Kindly clear the drain and prevent further overflow.',
  other: 'Kindly inspect the location and resolve the issue.',
}

const ISSUE_EN: Record<IssueType, string> = {
  water: 'water supply',
  power: 'electricity',
  streetlight: 'streetlight',
  garbage: 'garbage',
  road: 'road damage',
  drainage: 'drainage',
  other: 'other',
}

export interface FormalInput {
  issue_type: IssueType
  otherIssues?: IssueType[]
  area: string | null
  street: string | null
  location_text: string | null
  duration: string | null
  durationDays: number | null
  scope: Scope | null
  urgency: Urgency
  department: Dept
  transcript?: string
  createdAt: number
}

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Turn the conversation into the formal English complaint an office expects. */
export function formalComplaint(c: FormalInput): FormalComplaint {
  const place = c.area ? [c.street, c.area].filter(Boolean).join(', ') : (c.location_text ?? 'Location not given')
  const parts = [DESCRIPTION[c.issue_type]]
  if (c.scope === 'street') parts.push('The whole street is affected.')
  if (c.scope === 'house') parts.push('One household is affected.')
  const others = (c.otherIssues ?? []).filter((o) => o !== c.issue_type)
  if (others.length) parts.push(`Also reported: ${others.map((o) => ISSUE_EN[o]).join(', ')}.`)
  if (c.urgency === 'emergency') parts.push('The resident reported a safety hazard and was advised to call 112.')
  if (c.issue_type === 'other' && c.transcript) parts.push(`In the resident's words: "${c.transcript}".`)

  const reported = formatDate(c.createdAt)
  let since = `Not specified (reported ${reported})`
  if (c.durationDays === 0) since = `Today (reported ${reported})`
  else if (c.durationDays !== null && c.duration) since = `${c.duration} (as of ${reported})`

  return {
    to: `${c.department}, ${DEPT_FULL[c.department]}`,
    subject: `${SUBJECT[c.issue_type]} at ${place}`,
    location: `${place}, Bengaluru`,
    issue: parts.join(' '),
    since,
    request: `${REQUEST[c.issue_type]} Please share progress against this complaint number.`,
  }
}
