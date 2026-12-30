import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const files = new Map([
  ['/', 'text/html'],
  ['/app.js', 'text/javascript'],
  ['/style.css', 'text/css'],
  ['/clavis.svg', 'image/svg+xml'],
])
createServer(async (req, res) => {
  const type = files.get(req.url)
  if (!type || req.method !== 'GET') return res.writeHead(404).end()
  try {
    const payload = await readFile(
      'dist' + (req.url === '/' ? '/index.html' : req.url),
    )
    res
      .writeHead(200, {
        'Content-Type': type + '; charset=utf-8',
        'Content-Security-Policy':
          "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      .end(payload)
  } catch {
    res.writeHead(503).end()
  }
}).listen(3000, process.argv.includes('--preview') ? '0.0.0.0' : '127.0.0.1')
