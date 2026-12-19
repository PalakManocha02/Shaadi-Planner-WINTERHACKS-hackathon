export type AgeGroup = 'infant' | 'child' | 'adult' | 'elder'

export interface Guest {
  id: string
  name: string
  family: string
  known_as: string
  side: string
  age_group: AgeGroup
  mobility_need: boolean
  tags: string[]
  group: string
  notes: string
  links: string[]
  status: 'coming' | 'cancelled'
}

export interface Table {
  id: number
  capacity: number
  row: number
  col: number
  step_free: boolean
  near_entrance: boolean
  near_food: boolean
  near_hot_counter: boolean
  near_speakers: boolean
  stroller_space: boolean
}

export type RuleType = 'cancel' | 'add' | 'apart' | 'together' | 'near'

export interface Rule {
  id: string
  type: RuleType
  guests: string[]
  families: string[]
  zone: 'entrance' | 'food' | null
  count: number | null
  names: string[]
  source: string
  status: 'draft' | 'approved' | 'rejected'
}

export interface Move {
  guest_id: string
  name: string
  from_table: number
  to_table: number
  reason: string
}

export interface Plan {
  version: number
  assignment: Record<string, number>
  moves: Move[]
  rules_applied: string[]
  cancelled: string[]
  added: string[]
  optimal: boolean
  label: string
  seconds: number
}

export interface WeddingView {
  id: string
  sample: boolean
  guests: Guest[]
  tables: Table[]
  rules: Rule[]
  plan: Plan
  warnings?: string[]
}

export interface Clash {
  kind: string
  message: string
  seats_short: number | null
  rule_id: string | null
  rule_ids: string[]
}
