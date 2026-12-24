import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { createDatabase } from '../dev/database.mjs'
import { ADMIN, createClient, resetDatabase } from './helpers.mjs'

let db, api, admin, teams

beforeAll(async () => { db = await createDatabase(); api = createClient(db) }, 60_000)
beforeEach(async () => {
  await resetDatabase(db)
  admin = await api.adminToken()
  teams = await api.addTeams(admin, ['One', 'Two', 'Three'])
  for (const teamId of teams) await api.call('admin_present', { p_token: admin, p_team_id: teamId })
})
const act = (name, args) => api.call(`admin_${name}`, { p_token: admin, ...args })
const addJudge = async (attuid) => {
  await act('add_staff', { p_attuid: attuid, p_kind: 'judge', p_name: attuid })
  return api.register(attuid, 'judge')
}
const result = async (teamId) => (await api.adminState(admin)).results.find((row) => row.teamId === teamId)
const updateUser = (attuid, changes) =>
  act('update_user', { p_attuid: attuid, p_name: 'Name', p_role: 'viewer', p_team_id: null, p_blocked: false, ...changes })

describe('score', () => {
  test('gives each judge 10% and the crowd average the rest', async () => {
    const judges = [await addJudge('jj111j'), await addJudge('jj222j')]
    const crowd = [await api.register('vv111v', 'viewer'), await api.register('vv222v', 'viewer')]
    for (const judge of judges) await api.rate(judge, teams[0], 5)
    await api.rate(crowd[0], teams[0], 2)
    await api.rate(crowd[1], teams[0], 4)
    // 20% x 5 + 80% x 3 = 3.4 out of 5 = 68
    expect(await result(teams[0])).toMatchObject({ score: 68, judgeAverage: 5, crowdAverage: 3, judgeVotes: 2, crowdVotes: 2 })
  })
  test('splits a missing judge rating between the other judges', async () => {
    const judge = await addJudge('jj111j')
    await addJudge('jj222j')
    await api.rate(judge, teams[0], 5)
    await api.rate(await api.register('vv111v', 'viewer'), teams[0], 1)
    // 20% x 5 + 80% x 1 = 1.8 = 36
    expect((await result(teams[0])).score).toBe(36)
  })
  test('moves the share of a blocked judge to the crowd, and restores it', async () => {
    const judge = await addJudge('jj111j')
    await api.rate(judge, teams[0], 5)
    await api.rate(await api.register('vv111v', 'viewer'), teams[0], 1)
    expect((await result(teams[0])).score).toBe(28)
    await updateUser('jj111j', { p_role: 'judge', p_blocked: true })
    expect((await result(teams[0])).score).toBe(20)
    await expect(api.call('login', { p_attuid: 'jj111j' })).rejects.toThrow('blocked')
    await updateUser('jj111j', { p_role: 'judge' })
    expect((await result(teams[0])).score).toBe(28)
  })
  test('uses the new judge percentage and rejects a total over 100%', async () => {
    const judge = await addJudge('jj111j')
    await addJudge('jj222j')
    await api.rate(judge, teams[0], 5)
    await api.rate(await api.register('vv111v', 'viewer'), teams[0], 1)
    await act('set_weight', { p_weight: 25 })
    expect((await result(teams[0])).score).toBe(60)
    await expect(act('set_weight', { p_weight: 51 })).rejects.toThrow('weights_over_100')
    await act('set_weight', { p_weight: 50 })
    await expect(act('add_staff', { p_attuid: 'jj333j', p_kind: 'judge', p_name: 'Judge' })).rejects.toThrow('weights_over_100')
    expect((await api.adminState(admin)).staff.filter((row) => row.kind === 'judge')).toHaveLength(2)
  })
  test('has no score for a team nobody rated', async () => {
    expect(await result(teams[2])).toMatchObject({ score: null, tied: false })
  })
})

describe('ties', () => {
  test('are flagged and settled by the admin, one place at a time', async () => {
    const viewer = await api.register('vv111v', 'viewer')
    for (const teamId of teams) await api.rate(viewer, teamId, 4)
    await expect(act('break_tie', { p_team_id: teams[1] })).rejects.toThrow('voting_open')
    await act('set_voting', { p_closed: true })
    expect((await api.adminState(admin)).results.map((row) => [row.rank, row.tied])).toEqual([[1, true], [1, true], [1, true]])
    await act('break_tie', { p_team_id: teams[1] })
    await act('break_tie', { p_team_id: teams[2] })
    const { results } = await api.adminState(admin)
    expect(results.map((row) => [row.teamId, row.rank, row.tied])).toEqual([
      [teams[1], 1, false], [teams[2], 2, false], [teams[0], 3, false]])
    await expect(act('break_tie', { p_team_id: teams[0] })).rejects.toThrow('not_tied')
    await updateUser('vv111v', { p_name: 'Fixed typo' })
    expect((await api.adminState(admin)).results[0]).toMatchObject({ teamId: teams[1], tied: false })
    await updateUser('vv111v', { p_blocked: true })
    await updateUser('vv111v', {})
    expect((await api.adminState(admin)).results[0].tied).toBe(true)
  })
})

describe('people', () => {
  test('editing, cancelling and restoring a waiting judge does not approve them', async () => {
    await api.register('jj222j', 'judge')
    const status = async () => (await api.adminState(admin)).users[0].status
    await updateUser('jj222j', { p_role: 'judge' })
    expect(await status()).toBe('pending')
    await updateUser('jj222j', { p_role: 'judge', p_blocked: true })
    await updateUser('jj222j', { p_role: 'judge' })
    expect(await status()).toBe('pending')
    expect((await api.adminState(admin)).activeJudges).toBe(0)
  })
  test('an admin can turn a viewer into a judge directly', async () => {
    await api.register('vv111v', 'viewer')
    await updateUser('vv111v', { p_role: 'judge' })
    expect(await api.adminState(admin)).toMatchObject({ activeJudges: 1, users: [{ status: 'active', role: 'judge' }] })
  })
  test('moving a participant deletes their rating of the new team', async () => {
    const token = await api.register('pp111p', 'participant', teams[0])
    await api.rate(token, teams[1], 5)
    await api.rate(token, teams[2], 5)
    await updateUser('pp111p', { p_role: 'participant', p_team_id: teams[1] })
    const state = await api.call('state', { p_token: token })
    expect(state.me.teamId).toBe(teams[1])
    expect(state.ratings.map((row) => row.teamId)).toEqual([teams[2]])
  })
  test('listing an already registered viewer as judge promotes them, unlisting demotes them', async () => {
    const token = await api.register('vv111v', 'viewer')
    await act('add_staff', { p_attuid: 'vv111v', p_kind: 'judge', p_name: 'Voter' })
    expect((await api.call('state', { p_token: token })).me.role).toBe('judge')
    await act('remove_staff', { p_attuid: 'vv111v', p_kind: 'judge' })
    expect((await api.call('state', { p_token: token })).me.role).toBe('viewer')
  })
  test('blocking a user cuts their open session', async () => {
    const token = await api.register('vv111v', 'viewer')
    await updateUser('vv111v', { p_blocked: true })
    await expect(api.rate(token, teams[0], 5)).rejects.toThrow('blocked')
  })
  test('the last admin cannot be removed', async () => {
    await expect(act('remove_staff', { p_attuid: ADMIN, p_kind: 'admin' })).rejects.toThrow('last_admin')
  })
})

describe('teams', () => {
  test('can be renamed and reordered', async () => {
    await act('save_team', { p_team_id: teams[0], p_name: 'Renamed' })
    await act('order_teams', { p_team_ids: [teams[2], teams[0], teams[1]] })
    expect((await api.adminState(admin)).teams.map((team) => team.name)).toEqual(['Three', 'Renamed', 'Two'])
    await expect(act('order_teams', { p_team_ids: [teams[2]] })).rejects.toThrow('invalid_order')
  })
  test('cannot be deleted while they have members or ratings', async () => {
    await api.register('pp111p', 'participant', teams[0])
    await expect(act('delete_team', { p_team_id: teams[0] })).rejects.toThrow('team_in_use')
    await act('delete_team', { p_team_id: teams[2] })
    expect((await api.adminState(admin)).teams).toHaveLength(2)
  })
  test('opened by mistake can be hidden again without losing ratings', async () => {
    const viewer = await api.register('vv111v', 'viewer')
    await api.rate(viewer, teams[2], 4)
    await act('hide_team', { p_team_id: teams[2] })
    const state = await api.call('state', { p_token: viewer })
    expect(state.currentTeamId).toBeNull()
    expect(state.teams.find((team) => team.id === teams[2]).isOpen).toBe(false)
    await act('present', { p_team_id: teams[2] })
    expect((await api.call('state', { p_token: viewer })).ratings).toHaveLength(1)
  })
})

describe('reset and log', () => {
  test('clears ratings, and users only when asked', async () => {
    const viewer = await api.register('vv111v', 'viewer')
    await api.rate(viewer, teams[0], 4)
    await act('reset', { p_include_users: false })
    let state = await api.adminState(admin)
    expect(state.ratings).toEqual([])
    expect(state.users).toHaveLength(1)
    expect(state.teams.every((team) => !team.isOpen)).toBe(true)
    expect((await api.call('state', { p_token: viewer })).round).toBe(2)
    expect(JSON.stringify(state.log)).not.toContain('backup')
    const { rows } = await db.query("select details->'backup'->'ratings' as ratings from judging.audit_log where action = 'reset'")
    expect(rows[0].ratings).toHaveLength(1)
    await act('reset', { p_include_users: true })
    state = await api.adminState(admin)
    expect(state.users).toEqual([])
    expect(state.teams).toHaveLength(3)
  })
  test('records who did what', async () => {
    await act('set_weight', { p_weight: 12 })
    expect((await api.adminState(admin)).log[0]).toMatchObject({ actor: ADMIN, action: 'set_weight', details: { weight: 12 } })
  })
})
