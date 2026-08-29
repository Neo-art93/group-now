export type DisplayMode = 'seat-name' | 'name' | 'seat'

export interface Student {
  id: string
  seat: string
  name: string
  active: boolean
  attributes: Record<string, string>
}

export type PairConstraintType = 'together' | 'apart'

export interface PairConstraint {
  id: string
  type: PairConstraintType
  studentIds: string[]
}

export interface BalanceConstraint {
  id: string
  attribute: string
}

export interface Constraints {
  pairs: PairConstraint[]
  balances: BalanceConstraint[]
}

export interface Classroom {
  id: string
  schoolYear: string
  semester: string
  name: string
  subject: string
  archived: boolean
  students: Student[]
  defaultConstraints: Constraints
}

export interface Group {
  id: string
  name: string
  studentIds: string[]
}

export interface GroupingRecord {
  id: string
  classroomId: string
  classroomLabel: string
  activityName: string
  activityAt: string
  createdAt: string
  groupSize: number
  presentStudentIds: string[]
  absentStudentIds: string[]
  studentSnapshot: Student[]
  constraints: Constraints
  groups: Group[]
  manuallyAdjusted: boolean
  overrides: string[]
}

export interface AppSettings {
  muted: boolean
  volume: number
  reduceMotion: boolean
  displayMode: DisplayMode
}

export interface AppData {
  version: 1
  schoolName: string
  classes: Classroom[]
  records: GroupingRecord[]
  settings: AppSettings
}

export interface GroupingInput {
  students: Student[]
  presentStudentIds: string[]
  groupSize: number
  constraints: Constraints
  seed?: number
}

export interface GroupingOutcome {
  ok: boolean
  groups: Group[]
  error?: string
  notes: string[]
  balanceScore?: number
}
