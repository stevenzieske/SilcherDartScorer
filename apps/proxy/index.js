#!/usr/bin/env node
'use strict'

const http = require('http')
const { createProxyServer } = require('http-proxy')
const mdns = require('multicast-dns')
const os = require('os')
const { findLan, isLanPeer, mdnsAnswer } = require('./network')

const PORT     = parseInt(process.env.PORT     ?? '80',                    10)
const UPSTREAM = process.env.UPSTREAM          ?? 'http://127.0.0.1:5173'
const HOSTNAME = process.env.MDNS_HOST         ?? 'darts'  // advertised as <HOSTNAME>.local

// ── LAN IP ────────────────────────────────────────────────────────────────────

const getLanIp = () => findLan(os.networkInterfaces())?.address ?? null

// The LAN address another device last reached us on: a new network has to be proven again
let seenOnIp = null

// ── Proxy server ──────────────────────────────────────────────────────────────

const proxy = createProxyServer({ target: UPSTREAM, ws: true })

proxy.on('error', (_err, _req, res) => {
    if (res && typeof res.writeHead === 'function' && !res.headersSent) {
        // HTTP request — return a readable error page
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Dart scorer not started.\n\nRun:  pnpm dev\n')
    } else if (res && typeof res.end === 'function') {
        // WebSocket socket — just close it cleanly
        res.end()
    }
})

// The backend limits PIN guessing per device. Set here, over anything the device sent
const tagClient = req => { req.headers['x-client-ip'] = req.socket.remoteAddress }

const server = http.createServer((req, res) => {
    tagClient(req)
    if (req.url !== '/proxy-status') return proxy.web(req, res)

    // Answered here: only the host knows its network and who reaches it
    const lanIp = getLanIp()
    const subnet = findLan(os.networkInterfaces())?.cidr ?? null
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ lanIp, subnet, port: PORT, seenRemote: lanIp !== null && seenOnIp === lanIp }))
})

server.on('connection', socket => {
    if (isLanPeer(socket.remoteAddress, os.networkInterfaces())) seenOnIp = getLanIp()
})

// Forward WebSocket upgrades (Socket.IO / Vite HMR)
server.on('upgrade', (req, socket, head) => {
    tagClient(req)
    socket.on('error', () => socket.destroy())
    proxy.ws(req, socket, head)
})

server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} already in use — kill it with:  lsof -ti:${PORT} | xargs kill`)
    } else if (err.code === 'EACCES') {
        console.error(`Port ${PORT} needs elevated privileges. Either run on another port (PORT=8080 pnpm start)`)
        console.error('or allow it once:  sudo sysctl net.ipv4.ip_unprivileged_port_start=80   (Linux)')
    } else {
        console.error('Server error:', err.message)
    }
    process.exit(1)
})

server.listen(PORT, '0.0.0.0', () => {
    const lanIp = getLanIp()
    const fqdn  = `${HOSTNAME}.local`
    const portSuffix = PORT === 80 ? '' : `:${PORT}`

    console.log(`\nProxy  :${PORT}  →  ${UPSTREAM}`)

    if (!lanIp) {
        console.warn('No LAN IP found — mDNS registration skipped.')
        console.log(`Local access only: http://localhost:${PORT}\n`)
        return
    }

    registerMdns({ ip: lanIp, hostname: HOSTNAME })

    console.log(`\n  ✓  http://${fqdn}${portSuffix}`)
    console.log(`     or by IP: http://${lanIp}${portSuffix}`)
    console.log('     (Android often cannot resolve .local names: use the IP, or a router DNS entry)\n')
})

// ── mDNS (pure JS, same on macOS, Linux and Windows) ─────────────────────────

// Answers for <hostname>.local with the LAN address only (a library that advertises every
// interface would also hand out Docker bridge addresses).
function registerMdns({ ip, hostname }) {
    const fqdn = `${hostname}.local`
    const responder = mdns()
    responder.on('query', (q, from) => {
        const reply = mdnsAnswer(q.questions, fqdn, ip)
        if (!reply) return
        responder.respond(reply)
        // Also straight to the sender: some Wi-Fi access points drop multicast
        responder.respond(reply, from)
    })

    const stop = () => {
        responder.destroy()
        server.close()
        process.exit(0)
    }
    process.on('SIGINT',  stop)
    process.on('SIGTERM', stop)
}
