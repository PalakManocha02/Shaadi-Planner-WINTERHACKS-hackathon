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
  near_dance_floor?: boolean
  stroller_space: boolean
}

export type RuleType = 'cancel' | 'add' | 'apart' | 'together' | 'near' | 'away'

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

export type Request = Pick<Rule, 'type' | 'guests' | 'families' | 'zone' | 'count'>
export interface Suggestion {
  source: string
  issue?: string
  question?: string
  choices?: string[][]
  type?: RuleType
  zone?: Rule['zone']
  count?: number
}

export interface NotHandled { source: string; reason: string }

/** What the message reader found. It never picks a table or changes the plan. */
export interface MessageReading {
  drafts: Suggestion[]
  not_handled?: NotHandled[]
  no_change?: boolean
  examples?: string[]
  /** "bedrock" (Strands + Amazon Nova) or "phrasebook" (offline). */
  reader?: 'bedrock' | 'phrasebook'
  /** Set when Bedrock was unavailable and the phrasebook answered instead. */
  fallback?: string
  /** Set when the model's reply wasn't in the rules format, even after a retry. */
  unreadable?: boolean
  error?: string
}

export interface Plan {
  version: number
  assignment: Record<string, number>
  moves: Move[]
  rules_applied: string[]
  protected: string[]
  released: string[]
  cancelled: string[]
  added: string[]
  minimum_moves?: boolean
  swapped?: boolean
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
  previous_assignment: Record<string, number> | null
  warnings?: string[]
  /** Set when a family is looking: the server filtered this view for that side. */
  view?: 'bride' | 'groom'
}

export interface Preview {
  token: string
  wedding: WeddingView
}

export interface Clash {
  kind: string
  message: string
  seats_short: number | null
  rule_id: string | null
  rule_ids: string[]
  /** For a "keep away" request the guest's step-free needs rule out: warm their table instead. */
  guest_id?: string | null
  heater_table?: number | null
}

export type HallSide = 'left' | 'right' | 'back'

export interface HallSpec {
  rows: number
  columns: number
  seats_per_table: number
  entrance: HallSide
  food: HallSide
  dance_floor: boolean
}

export interface HallDraft {
  hall: HallSpec
  seen: { stage: boolean; dance_floor: boolean }
  unsure: ('entrance' | 'food')[]
  visible_tables: number
  notes: string[]
}

export type Role = 'planner' | 'bride' | 'groom'
export interface FamilyRequest {
  id: string
  side: 'bride' | 'groom'
  text: string
  status: 'pending' | 'approved' | 'declined'
  created: number
}
