// Blue Story game server (testnet only).
// It signs Tournament scores after checking them, serves the weekly leaderboard and the end-of-week result,
// keeps the shared Hub in sync and runs the weekend Boss Raid. It holds no money and keeps no data of its own.
import { createServer } from 'node:http'
import { account } from './sign.mjs'
import { TOURNAMENT, currentWeek, TEST_MODE } from './chain.mjs'
import { handleAttest, limited } from './attest.mjs'
import { leaderboard, weekResult } from './board.mjs'
import { hubWss, hubCount } from './presence.mjs'
import { raidWss, raidInfo } from './raid.mjs'

const PORT = Number(process.env.PORT) || 3001
const startedAt = Date.now()

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
}
const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS })
  res.end(JSON.stringify(body))
}
const ipOf = (req) => String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim()

function readBody(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(new Error('too-big'))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS)
      return res.end()
    }
    if (path === '/health') {
      let week = null
      if (TOURNAMENT) week = await currentWeek().catch(() => null)
      return json(res, 200, {
        ok: true,
        service: 'blue-story-server',
        network: 'Arc Testnet',
        signer: account.address,
        tournament: TOURNAMENT || null,
        week,
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        playersInHub: hubCount(),
        raid: raidInfo(),
        testMode: TEST_MODE,
      })
    }
    if (path === '/') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
      return res.end('Blue Story game server is running. Testnet only.\n')
    }
    if (path === '/api/attest' && req.method === 'POST') {
      if (!TOURNAMENT) return json(res, 503, { ok: false, error: 'tournament-not-configured' })
      let body
      try {
        body = JSON.parse(await readBody(req))
      } catch {
        return json(res, 400, { ok: false, error: 'bad-json' })
      }
      const out = await handleAttest(body, ipOf(req))
      return json(res, out.status, out.body)
    }
    if ((path === '/api/leaderboard' || path === '/api/result') && req.method === 'GET') {
      if (!TOURNAMENT) return json(res, 503, { ok: false, error: 'tournament-not-configured' })
      if (limited(`read:${ipOf(req)}`, 120, 60_000)) return json(res, 429, { ok: false, error: 'slow-down' })
      const week = url.searchParams.has('week') ? Number(url.searchParams.get('week')) : await currentWeek()
      if (!Number.isInteger(week) || week < 0 || week > 100000) return json(res, 400, { ok: false, error: 'bad-week' })
      const out = path === '/api/leaderboard' ? await leaderboard(week) : await weekResult(week)
      return json(res, out.ok === false ? 409 : 200, out)
    }
    return json(res, 404, { ok: false, error: 'Not found' })
  } catch (error) {
    console.error('request failed', path, error?.shortMessage ?? error?.message ?? error)
    return json(res, 500, { ok: false, error: 'server-error' })
  }
})

server.on('upgrade', (req, socket, head) => {
  const path = (req.url ?? '').split('?')[0]
  const target = path === '/hub' ? hubWss : path === '/raid' ? raidWss : null
  if (!target) return socket.destroy()
  target.handleUpgrade(req, socket, head, (ws) => target.emit('connection', ws, req))
})

const shutdown = () => {
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Blue Story server listening on port ${PORT}`)
  console.log(`Signer address: ${account.address}`)
  console.log(`Tournament contract: ${TOURNAMENT || '(not set)'}`)
})
