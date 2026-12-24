import type { Session } from './api/types'

// Storage can be blocked by the browser. The app then still works, but forgets on reload.
export function read<T>(key: string): T | null {
  try {
    const value = localStorage.getItem(key)
    return value === null ? null : (JSON.parse(value) as T)
  } catch {
    return null
  }
}
export function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.warn('Could not save to browser storage', error)
  }
}

export const SESSION_KEY = 'tdp2.session'
export const LANGUAGE_KEY = 'tdp2.language'

export const readSession = () => read<Session>(SESSION_KEY)
