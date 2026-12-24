import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { createDatabase } from '../dev/database.mjs'
import { ADMIN, ADMIN_PASSWORD, SCORE, createClient, resetDatabase } from './helpers.mjs'

let db, api, admin, teams

beforeAll(async () => { db = await createDatabase(); api = createClient(db) }, 60_000)
beforeEach(async () => {
  await resetDatabase(db)
  admin = await api.adminToken()
  teams = await api.addTeams(admin, ['One', 'Two', 'Three'])
})
const open = (teamId) => api.call('admin_present', { p_token: admin, p_team_id: teamId })

describe('sign in', () => {
  test('registers a viewer and lets them return with the ATTUID only, in any case', async () => {
    await api.register('vv111v', 'viewer')
    const { token } = await api.call('login', { p_attuid: ' VV111V ' })
    const state = await api.call('state', { p_token: token })
    expect(state.me).toMatchObject({ attuid: 'vv111v', role: 'viewer', status: 'active' })
  })
  test('asks an unknown ATTUID to register', async () => {
    expect(await api.raw('login', { p_attuid: 'zz999z' })).toMatchObject({ ok: false, error: 'not_registered' })
  })
  test('rejects a malformed ATTUID and an empty name', async () => {
    expect(await api.raw('login', { p_attuid: 'a b' })).toMatchObject({ ok: false, error: 'invalid_attuid' })
    await expect(api.register('a b', 'viewer')).rejects.toThrow('invalid_attuid')
    await expect(api.call('register', { p_attuid: 'vv111v', p_name: ' ', p_role: 'viewer' })).rejects.toThrow('invalid_name')
  })
  test('does not register the same ATTUID twice', async () => {
    await api.register('vv111v', 'viewer')
    await expect(api.register('vv111v', 'viewer')).rejects.toThrow('already_registered')
  })
  test('requires a real team from participants', async () => {
    await expect(api.register('pp111p', 'participant')).rejects.toThrow('team_required')
    await expect(api.register('pp111p', 'participant', 999)).rejects.toThrow('team_required')
  })
  test('recognises a listed judge whatever role they pick', async () => {
    await api.call('admin_add_staff', { p_token: admin, p_attuid: 'jj111j', p_kind: 'judge', p_name: 'Judge' })
    const token = await api.register('jj111j', 'viewer')
    expect((await api.call('state', { p_token: token })).me).toMatchObject({ role: 'judge', status: 'active' })
  })
  test('holds an unlisted judge until an admin approves', async () => {
    await open(teams[0])
    const token = await api.register('jj222j', 'judge')
    await expect(api.rate(token, teams[0], 5)).rejects.toThrow('pending_approval')
    await api.call('admin_approve_judge', { p_token: admin, p_attuid: 'jj222j' })
    await api.rate(token, teams[0], 5)
  })
  test('needs the code from the link to register, but not to come back', async () => {
    await api.register('vv111v', 'viewer')
    await db.exec("select judging.set_join_code('abcDEF123456')")
    const args = { p_attuid: 'vv222v', p_name: 'New Person', p_role: 'viewer' }
    expect(await api.raw('register', args)).toMatchObject({ ok: false, error: 'invalid_code' })
    expect(await api.raw('register', { ...args, p_code: 'wrong' })).toMatchObject({ ok: false, error: 'invalid_code' })
    expect(await api.raw('register', { ...args, p_code: 'abcDEF123456' })).toMatchObject({ ok: true })
    expect(await api.raw('login', { p_attuid: 'vv111v' })).toMatchObject({ ok: true })
  })
  test('ends the session on logout', async () => {
    const token = await api.register('vv111v', 'viewer')
    await api.call('logout', { p_token: token })
    await expect(api.call('state', { p_token: token })).rejects.toThrow('invalid_session')
  })
})

describe('admin access', () => {
  test('needs the password and a listed admin', async () => {
    await expect(api.call('admin_login', { p_attuid: ADMIN, p_password: 'nope' })).rejects.toThrow('invalid_credentials')
    await expect(api.call('admin_login', { p_attuid: 'vv111v', p_password: ADMIN_PASSWORD })).rejects.toThrow('invalid_credentials')
  })
  test('locks after repeated wrong passwords', async () => {
    for (let i = 0; i < 10; i++) await api.raw('admin_login', { p_attuid: ADMIN, p_password: 'nope' })
    await expect(api.call('admin_login', { p_attuid: ADMIN, p_password: ADMIN_PASSWORD })).rejects.toThrow('too_many_attempts')
  })
  test('a new password ends open admin sessions', async () => {
    await db.exec("select judging.set_admin_password('another-password')")
    await expect(api.adminState(admin)).rejects.toThrow('not_admin')
  })
  test('an admin signed in as a regular user has no admin rights', async () => {
    const token = await api.register(ADMIN, 'viewer')
    await expect(api.adminState(token)).rejects.toThrow('not_admin')
  })
  test('every admin function rejects a voter session', async () => {
    const voter = await api.register('vv111v', 'viewer')
    const { rows } = await db.query(
      `select p.proname, p.proargnames from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname like 'hack_admin_%' and p.proname <> 'hack_admin_login'`)
    expect(rows.length).toBeGreaterThan(10)
    for (const { proname, proargnames } of rows) {
      const args = Object.fromEntries(proargnames.map((name) => [name, name === 'p_token' ? voter : null]))
      expect(await api.raw(proname.replace('hack_', ''), args), proname).toMatchObject({ ok: false, error: 'not_admin' })
    }
  })
  test('the public role cannot read tables or internal functions', async () => {
    const asPublic = (sql) => db.transaction(async (tx) => { await tx.exec('set local role anonymous'); return tx.query(sql) })
    await expect(asPublic('select * from judging.ratings')).rejects.toThrow(/permission denied/)
    await expect(asPublic('select * from judging.team_scores()')).rejects.toThrow(/permission denied/)
  })
})

describe('rating', () => {
  test('is only possible after the team was opened, and stays open for later edits', async () => {
    const token = await api.register('vv111v', 'viewer')
    await expect(api.rate(token, teams[0], 3)).rejects.toThrow('team_not_open')
    await open(teams[0]); await open(teams[1])
    await api.rate(token, teams[0], 3)
    await api.rate(token, teams[0], 4)
    const state = await api.call('state', { p_token: token })
    expect(state.currentTeamId).toBe(teams[1])
    expect(state.ratings).toEqual([{ teamId: teams[0], readiness: 4, wholeness: 4, impact: 4, feasibility: 4, wowness: 4 }])
  })
  test('blocks a participant from rating their own team', async () => {
    await open(teams[0])
    const token = await api.register('pp111p', 'participant', teams[0])
    await expect(api.rate(token, teams[0], 5)).rejects.toThrow('own_team')
  })
  test('accepts whole scores from 1 to 5 for all criteria', async () => {
    await open(teams[0])
    const token = await api.register('vv111v', 'viewer')
    await expect(api.rate(token, teams[0], 0)).rejects.toThrow('invalid_score')
    await expect(api.rate(token, teams[0], 6)).rejects.toThrow('invalid_score')
    await expect(api.call('rate', { p_token: token, p_team_id: teams[0], ...SCORE(3), p_impact: null })).rejects.toThrow('invalid_score')
  })
  test('stops when voting closes and resumes when it reopens', async () => {
    await open(teams[0])
    const token = await api.register('vv111v', 'viewer')
    await api.call('admin_set_voting', { p_token: admin, p_closed: true })
    await expect(api.rate(token, teams[0], 3)).rejects.toThrow('voting_closed')
    await api.call('admin_set_voting', { p_token: admin, p_closed: false })
    await api.rate(token, teams[0], 3)
  })
  test('never sends scores or other voters to a voter, even after closing', async () => {
    await open(teams[0])
    const judge = await api.register('vv111v', 'viewer')
    const other = await api.register('vv222v', 'viewer')
    await api.rate(other, teams[0], 5)
    await api.call('admin_set_voting', { p_token: admin, p_closed: true })
    const state = await api.call('state', { p_token: judge })
    expect(Object.keys(state).sort()).toEqual(['currentTeamId', 'me', 'ratings', 'round', 'teams', 'votingClosed'])
    expect(Object.keys(state.teams[0]).sort()).toEqual(['id', 'isOpen', 'name', 'position'])
    expect(state.ratings).toEqual([])
    expect(JSON.stringify(state)).not.toContain('vv222v')
  })
})
