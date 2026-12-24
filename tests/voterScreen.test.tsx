// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Scores, VoterState } from '../src/api/types'
import { I18nProvider } from '../src/i18n/I18n'
import { VoterScreen } from '../src/voter/VoterScreen'

const TEAM_NAMES = ['Alpha', 'Beta', 'Gamma']
const FULL: Scores = { readiness: 3, wholeness: 3, impact: 3, feasibility: 3, wowness: 3 }

function stateWith(changes: { current: number | null; open: number[]; rated?: number[]; closed?: boolean; round?: number }): VoterState {
  return {
    me: { attuid: 'vv111v', name: 'Voter', role: 'viewer', teamId: null, status: 'active' },
    votingClosed: changes.closed ?? false,
    currentTeamId: changes.current,
    round: changes.round ?? 1,
    teams: TEAM_NAMES.map((name, index) => ({ id: index + 1, name, position: index + 1, isOpen: changes.open.includes(index + 1) })),
    ratings: (changes.rated ?? []).map((teamId) => ({ teamId, ...FULL })),
  }
}
type Rate = (teamId: number, scores: Scores) => Promise<unknown>
const view = (state: VoterState, rate: Rate = async () => ({})) => (
  <I18nProvider><VoterScreen state={state} rate={rate} refresh={async () => {}} /></I18nProvider>
)
const heading = () => screen.getByRole('heading', { level: 1 }).textContent
const pick = (score: number) => {
  fireEvent.click(screen.getByRole('button', { name: `${score} out of 5` }))
  act(() => vi.advanceTimersByTime(500))
}

beforeEach(() => { localStorage.clear(); vi.useFakeTimers() })
afterEach(() => { cleanup(); vi.useRealTimers() })

test('moves an idle voter to each new team', () => {
  const { rerender } = render(view(stateWith({ current: 1, open: [1] })))
  expect(heading()).toBe('Alpha')
  rerender(view(stateWith({ current: 2, open: [1, 2] })))
  expect(heading()).toBe('Beta')
})

test('keeps a voter who started rating, and offers the new team', () => {
  const { rerender } = render(view(stateWith({ current: 1, open: [1] })))
  pick(4)
  rerender(view(stateWith({ current: 2, open: [1, 2] })))
  expect(heading()).toBe('Alpha')
  fireEvent.click(screen.getByRole('button', { name: 'Go' }))
  expect(heading()).toBe('Beta')
})

test('a half-finished rating restored after a reload also counts as started', () => {
  const first = render(view(stateWith({ current: 1, open: [1] })))
  pick(4)
  first.unmount()
  const { rerender } = render(view(stateWith({ current: 1, open: [1] })))
  rerender(view(stateWith({ current: 2, open: [1, 2] })))
  expect(heading()).toBe('Alpha')
})

test('moves on when a new team went on stage while the rating was being sent', async () => {
  let finish = () => {}
  const rate = () => new Promise<void>((resolve) => { finish = resolve })
  const { rerender } = render(view(stateWith({ current: 1, open: [1] }), rate))
  for (let i = 0; i < 5; i++) pick(3)
  fireEvent.click(screen.getByRole('button', { name: 'Submit rating' }))
  rerender(view(stateWith({ current: 2, open: [1, 2], rated: [1] }), rate))
  expect(heading()).toBe('Alpha')
  await act(async () => finish())
  expect(heading()).toBe('Beta')
})

test('goes to the list after rating the current team, even before the server list catches up', async () => {
  render(view(stateWith({ current: 1, open: [1] })))
  for (let i = 0; i < 5; i++) pick(3)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Submit rating' })) })
  expect(heading()).toBe('Teams')
  expect(screen.getByText('Your rating of Alpha is saved')).toBeTruthy()
})

test('follows again after the team being rated was hidden', () => {
  const { rerender } = render(view(stateWith({ current: 1, open: [1] })))
  pick(4)
  rerender(view(stateWith({ current: null, open: [] })))
  rerender(view(stateWith({ current: 2, open: [2] })))
  expect(heading()).toBe('Beta')
})

test('locks the form while sending and shows when a rating was not saved', async () => {
  let fail = (_: Error) => {}
  const rate = () => new Promise<void>((_, reject) => { fail = reject })
  render(view(stateWith({ current: 1, open: [1] }), rate))
  for (let i = 0; i < 5; i++) pick(3)
  fireEvent.click(screen.getByRole('button', { name: 'Submit rating' }))
  expect(screen.getByRole('button', { name: 'All teams' }).hasAttribute('disabled')).toBe(true)
  await act(async () => fail(new Error('boom')))
  expect(heading()).toBe('Alpha')
  expect(screen.getByRole('alert').textContent).toContain('was not saved')
})

test('drops drafts from before a reset', () => {
  const first = render(view(stateWith({ current: 1, open: [1], round: 1 })))
  pick(4)
  first.unmount()
  render(view(stateWith({ current: 1, open: [1], round: 2 })))
  expect(screen.getByText('1 of 5')).toBeTruthy()
})
