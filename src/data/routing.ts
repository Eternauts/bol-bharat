import type { Dept, IssueType } from '../types'

/** Fixed routing table. The citizen never sees or picks this. */
export const ROUTING: Record<IssueType, Dept> = {
  water: 'BWSSB',
  drainage: 'BWSSB',
  power: 'BESCOM',
  streetlight: 'BESCOM',
  garbage: 'BBMP',
  road: 'BBMP',
  other: 'BBMP',
}

export const DEPT_FULL: Record<Dept, string> = {
  BWSSB: 'Bangalore Water Supply and Sewerage Board',
  BESCOM: 'Bangalore Electricity Supply Company',
  BBMP: 'Bruhat Bengaluru Mahanagara Palike',
}

export function routeFor(issue: IssueType | null | undefined, override?: Dept | null): Dept {
  if (override) return override
  return ROUTING[issue ?? 'other']
}
