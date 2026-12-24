import { callFunction } from '../dev/database.mjs'

export const ADMIN = 'aa111a'
export const ADMIN_PASSWORD = 'test-password'
export const SCORE = (value) => ({
  p_readiness: value, p_wholeness: value, p_impact: value, p_feasibility: value, p_wowness: value,
})

export async function resetDatabase(db) {
  await db.exec(`
    truncate judging.ratings, judging.sessions, judging.users, judging.staff, judging.teams,
      judging.audit_log, judging.login_failures, judging.settings restart identity cascade;
    insert into judging.settings default values;
    insert into judging.staff (attuid, kind, full_name) values ('${ADMIN}', 'admin', 'Admin');
    select judging.set_admin_password('${ADMIN_PASSWORD}');
  `)
}

export function createClient(db) {
  const raw = (name, args) => callFunction(db, `hack_${name}`, args)
  const call = async (name, args) => {
    const result = await raw(name, args)
    if (!result.ok) throw new Error(result.error)
    return result.data
  }
  return {
    raw,
    call,
    adminToken: async () =>
      (await call('admin_login', { p_attuid: ADMIN, p_password: ADMIN_PASSWORD })).token,
    register: async (attuid, role, teamId = null) =>
      (await call('register', { p_attuid: attuid, p_name: `User ${attuid}`, p_role: role, p_team_id: teamId })).token,
    addTeams: async (token, names) => {
      for (const name of names) await call('admin_save_team', { p_token: token, p_team_id: null, p_name: name })
      return (await call('admin_state', { p_token: token })).teams.map((team) => team.id)
    },
    rate: (token, teamId, value) => call('rate', { p_token: token, p_team_id: teamId, ...SCORE(value) }),
    adminState: (token) => call('admin_state', { p_token: token }),
  }
}
