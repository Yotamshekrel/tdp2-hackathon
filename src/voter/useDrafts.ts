import { useState } from 'react'
import type { Scores } from '../api/types'
import { read, write } from '../storage'

export type Draft = Partial<Scores>
type Drafts = Record<number, Draft>
interface Stored { round: number; drafts: Drafts }

/** Ratings that were started but not sent. They survive a reload, but not an admin reset (a new round). */
export function useDrafts(attuid: string, round: number) {
  const key = `tdp2.drafts.${attuid}`
  const [stored, setStored] = useState<Stored>(() => read<Stored>(key) ?? { round, drafts: {} })
  const drafts = stored.round === round ? stored.drafts : {}

  const setDraft = (teamId: number, draft: Draft | null) => {
    const { [teamId]: _, ...others } = drafts
    const next = { round, drafts: draft ? { ...others, [teamId]: draft } : others }
    setStored(next)
    write(key, next)
  }
  return { drafts, setDraft }
}
