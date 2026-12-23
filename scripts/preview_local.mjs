// Preview the current source on loopback with the corrected 119-station database, read-only.
// Never opens .wrangler, never contacts Cloudflare. Usage: node scripts/preview_local.mjs [port]
import { createServer } from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { localApp } from './local_app.mjs'

const port = Number(process.argv[2] ?? 4180), host = '127.0.0.1:' + port
const { app, env } = await localApp()
const files = new Set(['city.js', 'home.css', 'home.js', 'hero/day.webp', 'hero/dusk.webp', 'hero/night.webp', 'method-math.js', 'mrt-map.js', 'pages.css', 'select.js', 'station.js', 'stations-fallback.json', 'study.css', 'study.js', 'styles.css'])
const mime = { '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' }
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (![host, 'localhost:' + port].includes(req.headers.host) || req.method !== 'GET') return res.writeHead(403).end()
  try {
    const url = new URL(req.url, 'http://' + host)
    const name = url.pathname.replace(/^\/static\//, '')
    if (files.has(name)) return res.writeHead(200, { 'Content-Type': mime[extname(name)] }).end(readFileSync('public/static/' + name))
    if (/^\/data\/[\w-]+(\/od)?(\/[^/]+)?\.json$/.test(decodeURIComponent(url.pathname))) {
      const file = 'public' + decodeURIComponent(url.pathname)
      return existsSync(file) ? res.writeHead(200, { 'Content-Type': mime['.json'] }).end(readFileSync(file)) : res.writeHead(404).end()
    }
    const r = await app.fetch(new Request(url), env)
    res.writeHead(r.status, Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
  } catch (error) {
    console.error(error)
    res.writeHead(500).end()
  }
}).listen(port, '127.0.0.1', () => console.log('http://' + host + '/'))
