export const CRITERIA = ['readiness', 'wholeness', 'impact', 'feasibility', 'wowness'] as const
export type Criterion = (typeof CRITERIA)[number]
export type Scores = Record<Criterion, number>
export type Role = 'judge' | 'participant' | 'viewer'
export type UserStatus = 'active' | 'pending' | 'blocked'
export type StaffKind = 'admin' | 'judge'

export interface Team { id: number; name: string; position: number; isOpen: boolean }
export interface TeamOption { id: number; name: string }
export interface OwnRating extends Scores { teamId: number }
export interface Me { attuid: string; name: string; role: Role; teamId: number | null; status: UserStatus }

export interface VoterState {
  me: Me
  votingClosed: boolean
  currentTeamId: number | null
  /** Goes up on every admin reset. */
  round: number
  teams: Team[]
  ratings: OwnRating[]
}

export interface AdminUser extends Me { createdAt: string }
export interface StaffMember { attuid: string; kind: StaffKind; name: string }
export interface Rating extends OwnRating { attuid: string }
export interface TeamResult {
  teamId: number
  rank: number
  tied: boolean
  score: number | null
  judgeAverage: number | null
  crowdAverage: number | null
  judgeVotes: number
  crowdVotes: number
}
export interface LogEntry { id: number; at: string; actor: string; action: string; details: Record<string, unknown> }

export interface AdminState {
  me: string
  judgeWeight: number
  joinCode: string | null
  activeJudges: number
  votingClosed: boolean
  currentTeamId: number | null
  teams: Team[]
  staff: StaffMember[]
  users: AdminUser[]
  ratings: Rating[]
  results: TeamResult[]
  log: LogEntry[]
}

export interface Lookup { isAdmin: boolean; isJudge: boolean; isRegistered: boolean }
export interface Session { token: string; isAdmin: boolean }
