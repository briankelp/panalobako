import './build.js'
import { createServer } from 'node:http'
import { once } from 'node:events'
const { default: worker } = await import('../dist/server/index.js')
const args = process.argv.slice(2)
const port = Number(
  args.includes('--port')
    ? args[args.indexOf('--port') + 1]
    : process.env.PORT || 3000,
)
const server = createServer(async (req, res) => {
  try {
    const response = await worker.fetch(
      new Request(new URL(req.url, 'http://localhost'), { method: req.method }),
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    if (response.body)
      for await (const chunk of response.body) {
        if (!res.write(chunk)) await once(res, 'drain')
      }
    res.end()
  } catch {
    res.writeHead(500).end()
  }
})
server.listen(port, '0.0.0.0', () => console.log('Listening on port', port))
