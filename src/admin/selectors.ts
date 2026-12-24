import type { AdminState, StaffMember, Team } from '../api/types'

export const teamName = (state: AdminState, teamId: number | null) =>
  state.teams.find((team) => team.id === teamId)?.name ?? ''

/** Judges who count: on the judges list and not cancelled. */
export function countedJudges(state: AdminState): StaffMember[] {
  const blocked = new Set(state.users.filter((user) => user.status === 'blocked').map((user) => user.attuid))
  return state.staff.filter((person) => person.kind === 'judge' && !blocked.has(person.attuid))
}

export function judgesMissing(state: AdminState, team: Team): StaffMember[] {
  const rated = new Set(state.ratings.filter((rating) => rating.teamId === team.id).map((rating) => rating.attuid))
  return countedJudges(state).filter((judge) => !rated.has(judge.attuid))
}

/** How many active people may rate this team, and how many did. */
export function progress(state: AdminState, team: Team) {
  const voters = state.users.filter((user) => user.status === 'active' && user.teamId !== team.id)
  const rated = new Set(state.ratings.filter((rating) => rating.teamId === team.id).map((rating) => rating.attuid))
  return { rated: voters.filter((user) => rated.has(user.attuid)).length, total: voters.length }
}
