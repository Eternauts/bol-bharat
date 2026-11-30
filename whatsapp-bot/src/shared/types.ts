// Copied from the Bol Bharat web app: src/types.ts
// Do not edit here: change the web app, then run `npm run sync-shared`.

export type Lang = 'hi' | 'kn' | 'en'
export type DetectedLang = 'hi' | 'hinglish' | 'kn' | 'en'
export type IssueType = 'water' | 'power' | 'streetlight' | 'garbage' | 'road' | 'drainage' | 'other'
export type Dept = 'BWSSB' | 'BESCOM' | 'BBMP'
export type Scope = 'house' | 'street'
export type Urgency = 'normal' | 'emergency'
export type Status = 'Filed' | 'Assigned' | 'In progress' | 'Escalated' | 'Fixed'

export const ISSUE_TYPES: IssueType[] = ['water', 'power', 'streetlight', 'garbage', 'road', 'drainage', 'other']

export interface Extraction {
  issue_type: IssueType | null
  location_text: string | null
  area: string | null
  duration: string | null
  scope: Scope | null
  urgency: Urgency
  language: DetectedLang
  confidence: number
  // Extra detail the conversation uses.
  street: string | null
  areaCandidates: string[]
  areaDistance: number | null
  durationDays: number | null
  otherIssues: IssueType[]
  issueStrength: number
  languageStrength: number
  deptMention: Dept | null
  wordCount: number
}

export interface GpsFix {
  area: string
  street: string
  lat: number
  lng: number
}

export interface Helper {
  name: string | null
  phone: string | null
}
