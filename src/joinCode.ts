import { read, write } from './storage'

const JOIN_CODE_KEY = 'tdp2.joinCode'

/** The part after # never reaches a web server, so the code stays between the link and the database. */
export function rememberJoinCode(): void {
  const code = new URLSearchParams(location.hash.slice(1)).get('k')
  if (code) write(JOIN_CODE_KEY, code)
}
export const readJoinCode = () => read<string>(JOIN_CODE_KEY)
export const joinLink = (code: string | null) => `${location.origin}${location.pathname}${code ? `#k=${code}` : ''}`
