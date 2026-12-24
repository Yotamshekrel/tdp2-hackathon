// Local stand-in for the hosted database API. Data lives in memory and is lost on restart.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { callFunction, createDatabase } from './database.mjs'

const PORT = 54329
const MAX_BODY_BYTES = 10_000
const LOCAL_SEED = new URL('../db/seed.local.sql', import.meta.url)
const DEMO_SEED = new URL('./demo-seed.sql', import.meta.url)

const db = await createDatabase()
await db.exec(readFileSync(DEMO_SEED, 'utf8'))
if (existsSync(LOCAL_SEED)) await db.exec(readFileSync(LOCAL_SEED, 'utf8'))

async function readBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error('Body too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
}

createServer(async (request, response) => {
  const send = (status, body) =>
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  const name = request.url?.match(/^\/api\/rpc\/(\w+)$/)?.[1]
  if (request.method !== 'POST' || !name) return send(404, { message: 'Not found' })
  try {
    send(200, await callFunction(db, name, await readBody(request)))
  } catch (error) {
    console.error(name, error)
    send(400, { message: String(error.message) })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Local database API on http://127.0.0.1:${PORT}`))
