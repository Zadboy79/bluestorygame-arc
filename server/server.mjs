// Blue Story game server (testnet only).
// Today it does three small things: answers /health, shows the address that signs scores,
// and accepts WebSocket connections on /hub. The Tournament signing and the shared Hub come next.
import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'
import { keccak256, toHex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'

const PORT = Number(process.env.PORT) || 3001
const SECRET = process.env.SIGNER_SECRET

if (!SECRET || SECRET.length < 16) {
  console.error('SIGNER_SECRET is missing or too short. On Render it is created for you by render.yaml.')
  process.exit(1)
}

// The signing key is made from the secret and never leaves this server. Only the public address is shown.
const signer = privateKeyToAccount(keccak256(toHex(`blue-story-signer:${SECRET}`)))
const startedAt = Date.now()

const json = (res, status, body) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'cache-control': 'no-store',
  })
  res.end(JSON.stringify(body))
}

const server = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0]
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'content-type' })
    return res.end()
  }
  if (path === '/health') {
    return json(res, 200, {
      ok: true,
      service: 'blue-story-server',
      network: 'Arc Testnet',
      signer: signer.address,
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      playersInHub: wss.clients.size,
    })
  }
  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
    return res.end('Blue Story game server is running. Testnet only.\n')
  }
  return json(res, 404, { ok: false, error: 'Not found' })
})

const wss = new WebSocketServer({ server, path: '/hub', maxPayload: 4096 })

wss.on('connection', (socket) => {
  socket.isAlive = true
  socket.on('pong', () => (socket.isAlive = true))
  socket.send(JSON.stringify({ type: 'hello', players: wss.clients.size }))
  socket.on('message', (data) => {
    let msg
    try {
      msg = JSON.parse(data.toString())
    } catch {
      return
    }
    if (msg?.type === 'ping') socket.send(JSON.stringify({ type: 'pong', t: msg.t ?? null }))
  })
})

// drop connections that stopped answering
const sweep = setInterval(() => {
  for (const socket of wss.clients) {
    if (!socket.isAlive) {
      socket.terminate()
      continue
    }
    socket.isAlive = false
    socket.ping()
  }
}, 30_000)

const shutdown = () => {
  clearInterval(sweep)
  wss.close()
  server.close(() => process.exit(0))
  setTimeout(() => process.exit(0), 3000).unref()
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Blue Story server listening on port ${PORT}`)
  console.log(`Signer address: ${signer.address}`)
})
