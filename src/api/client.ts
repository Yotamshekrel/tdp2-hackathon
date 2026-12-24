import { readJoinCode } from '../joinCode'
import type { AdminState, Lookup, Role, Scores, StaffKind, TeamOption, VoterState } from './types'

const API_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')
const API_TOKEN = import.meta.env.VITE_API_TOKEN
const REQUEST_TIMEOUT_MS = 12_000

interface Envelope<T> { ok: boolean; data: T; error: string | null }

/** `code` is an error code from the database, or "network" when the server could not be reached. */
export class ApiError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

export const errorCode = (error: unknown): string => (error instanceof ApiError ? error.code : 'unexpected')

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}/rpc/hack_${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(API_TOKEN ? { authorization: `Bearer ${API_TOKEN}` } : {}) },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch {
    throw new ApiError('network')
  }
  if (!response.ok) throw new ApiError(response.status >= 500 ? 'network' : 'unexpected')
  const envelope = (await response.json()) as Envelope<T>
  if (!envelope.ok) throw new ApiError(envelope.error ?? 'unexpected')
  return envelope.data
}

type Token = { token: string }

export const publicApi = {
  lookup: (attuid: string) => call<Lookup>('lookup', { p_attuid: attuid }),
  teams: () => call<TeamOption[]>('teams'),
  login: (attuid: string) => call<Token>('login', { p_attuid: attuid }),
  adminLogin: (attuid: string, password: string) =>
    call<Token>('admin_login', { p_attuid: attuid, p_password: password }),
  register: (attuid: string, name: string, role: Role, teamId: number | null) =>
    call<Token>('register', { p_attuid: attuid, p_name: name, p_role: role, p_team_id: teamId, p_code: readJoinCode() }),
  logout: (token: string) => call('logout', { p_token: token }),
}

export const createVoterApi = (token: string) => ({
  state: () => call<VoterState>('state', { p_token: token }),
  rate: (teamId: number, scores: Scores) =>
    call('rate', {
      p_token: token,
      p_team_id: teamId,
      p_readiness: scores.readiness,
      p_wholeness: scores.wholeness,
      p_impact: scores.impact,
      p_feasibility: scores.feasibility,
      p_wowness: scores.wowness,
    }),
})

export interface UserChanges { name: string; role: Role; teamId: number | null; blocked: boolean }

export const createAdminApi = (token: string) => {
  const act = (name: string, args: Record<string, unknown> = {}) => call(`admin_${name}`, { p_token: token, ...args })
  return {
    state: () => call<AdminState>('admin_state', { p_token: token }),
    present: (teamId: number) => act('present', { p_team_id: teamId }),
    hideTeam: (teamId: number) => act('hide_team', { p_team_id: teamId }),
    setVotingClosed: (closed: boolean) => act('set_voting', { p_closed: closed }),
    breakTie: (teamId: number) => act('break_tie', { p_team_id: teamId }),
    setWeight: (weight: number) => act('set_weight', { p_weight: weight }),
    reset: (includeUsers: boolean) => act('reset', { p_include_users: includeUsers }),
    saveTeam: (teamId: number | null, name: string) => act('save_team', { p_team_id: teamId, p_name: name }),
    deleteTeam: (teamId: number) => act('delete_team', { p_team_id: teamId }),
    orderTeams: (teamIds: number[]) => act('order_teams', { p_team_ids: teamIds }),
    addStaff: (attuid: string, kind: StaffKind, name: string) =>
      act('add_staff', { p_attuid: attuid, p_kind: kind, p_name: name }),
    removeStaff: (attuid: string, kind: StaffKind) => act('remove_staff', { p_attuid: attuid, p_kind: kind }),
    approveJudge: (attuid: string) => act('approve_judge', { p_attuid: attuid }),
    updateUser: (attuid: string, changes: UserChanges) =>
      act('update_user', {
        p_attuid: attuid,
        p_name: changes.name,
        p_role: changes.role,
        p_team_id: changes.teamId,
        p_blocked: changes.blocked,
      }),
  }
}
export type AdminApi = ReturnType<typeof createAdminApi>
