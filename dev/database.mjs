// In-process Postgres used by the tests and by the local dev server.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const DB_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'db')
const FUNCTION_NAME = /^hack_[a-z_]+$/
const ARGUMENT_NAME = /^p_[a-z_]+$/

export async function createDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } })
  await db.exec('create role anonymous nologin;')
  const migrations = readdirSync(DB_DIR)
    .filter((file) => /^\d+_.*\.sql$/.test(file) && !file.endsWith('.local.sql'))
    .sort()
  for (const file of migrations) {
    await db.exec(readFileSync(join(DB_DIR, file), 'utf8'))
  }
  return db
}

/** Calls an API function the way PostgREST does: named arguments, as the anonymous role. */
export async function callFunction(db, name, args = {}) {
  if (!FUNCTION_NAME.test(name)) throw new Error(`Unknown function: ${name}`)
  const names = Object.keys(args)
  if (!names.every((arg) => ARGUMENT_NAME.test(arg))) throw new Error('Invalid argument name')
  const placeholders = names.map((arg, index) => `${arg} => $${index + 1}`).join(', ')
  return db.transaction(async (tx) => {
    await tx.exec('set local role anonymous')
    const { rows } = await tx.query(`select public.${name}(${placeholders}) as result`, Object.values(args))
    return rows[0].result
  })
}
