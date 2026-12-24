import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { executable } from './native/platform.ts'
import { execute } from './local.ts'
import { ZodError } from 'zod'
export type Files = Record<string, string>
declare const SF_ASSETS: Files
const types: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  woff2: 'font/woff2',
  txt: 'text/plain',
  xml: 'application/xml',
  json: 'application/json',
}
export async function serve(files: Files = SF_ASSETS) {
  const session = randomBytes(32).toString('hex')
  let host = '',
    running = false
  const server = createServer(async (req, res) => {
    const path = req.url === '/' ? '/index.html' : req.url || ''
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; base-uri 'none'; object-src 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'",
    )
    function fail(code: number) {
      res.writeHead(code)
      res.end()
    }
    if (req.headers.host !== host || req.headers['sec-fetch-site'] === 'cross-site') return fail(403)
    if (req.method === 'GET' && Object.hasOwn(files, path)) {
      const data = Buffer.from(files[path], 'base64')
      res.setHeader('Content-Type', types[path.split('.').pop()!] || 'application/octet-stream')
      return res.end(
        path === '/index.html'
          ? data
              .toString()
              .replace('name="sf-session" content=""', 'name="sf-session" content="' + session + '"')
          : data,
      )
    }
    if (path !== '/api' || req.method !== 'POST') return fail(404)
    if (
      req.headers.origin !== 'http://' + host ||
      req.headers['x-siliconfit'] !== session ||
      req.headers['content-type'] !== 'application/json'
    )
      return fail(403)
    const abort = new AbortController()
    res.on('close', () => abort.abort())
    let exclusive = false
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 131072) return fail(413)
        chunks.push(chunk)
      }
      const input = JSON.parse(Buffer.concat(chunks).toString())
      if (['benchmark', 'chat', 'pull'].includes(input?.action)) {
        if (running) return fail(409)
        exclusive = running = true
      }
      res.setHeader('Content-Type', 'application/x-ndjson')
      const send = (data: unknown) => res.write(JSON.stringify(data) + '\n')
      const result = await execute(input, abort.signal, (progress) => send({ progress }))
      send({ result })
      res.end()
    } catch (err) {
      if (err instanceof SyntaxError || err instanceof ZodError) {
        if (!res.headersSent) return fail(400)
      }
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Operation failed' }) + '\n')
    } finally {
      if (exclusive) running = false
    }
  })
  await new Promise<void>((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  )
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Local listener unavailable')
  host = '127.0.0.1:' + address.port
  return { url: 'http://' + host, server }
}
export async function desktop(open = true) {
  const { url, server } = await serve()
  console.log('SiliconFit · ' + url + '\nPress Ctrl+C to exit.')
  if (open) {
    const program = await executable(
      process.platform === 'win32' ? 'rundll32' : process.platform === 'darwin' ? 'open' : 'xdg-open',
    )
    const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url]
    if (program)
      spawn(program, args, { shell: false, detached: true, stdio: 'ignore' })
        .on('error', () => console.warn('Open the URL above in your browser.'))
        .unref()
  }
  process.once('SIGINT', () => {
    server.close()
    server.closeAllConnections()
  })
}
