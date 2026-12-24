import { CRITERIA, type AdminState } from '../api/types'
import type { Messages } from '../i18n/en'
import { toCsv } from './csv'
import { teamName } from './selectors'

const EXCEL_UTF8_MARK = '\uFEFF'

export function downloadResults(state: AdminState, t: Messages) {
  const { results: text, people } = t.admin
  const users = new Map(state.users.map((user) => [user.attuid, user]))
  const csv = toCsv([
    [text.place, text.team, text.score, text.judges, text.crowd],
    ...state.results.map((row) => [row.score === null ? '' : row.rank, teamName(state, row.teamId), row.score, row.judgeAverage, row.crowdAverage]),
    [],
    [text.team, 'ATTUID', people.name, people.role, people.status, ...CRITERIA.map((criterion) => t.criteria[criterion].name)],
    ...state.ratings.map((rating) => {
      const user = users.get(rating.attuid)
      return [teamName(state, rating.teamId), rating.attuid, user?.name, user && t.roles[user.role], user && people[user.status],
        ...CRITERIA.map((criterion) => rating[criterion])]
    }),
  ])
  const url = URL.createObjectURL(new Blob([EXCEL_UTF8_MARK + csv], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: 'tdp2-hackathon-results.csv' })
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
