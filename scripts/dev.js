import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'application/javascript',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain',
  gz: 'application/octet-stream',
  json: 'application/json',
}
export const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost')
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    if (!/^[a-zA-Z0-9_.-]+$/.test(path)) throw Error()
    const data = await readFile('docs/' + path)
    res
      .writeHead(200, {
        'Content-Type':
          types[path.split('.').at(-1)] || 'application/octet-stream',
      })
      .end(data)
  } catch {
    res.writeHead(404).end()
  }
})
if (import.meta.main)
  server.listen(Number(process.env.PORT || 3000), '127.0.0.1')
