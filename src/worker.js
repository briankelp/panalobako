import { results } from './results.js'
import assets from '../dist/assets.json'

export default {
  async fetch(request) {
    if (!['HEAD', 'GET'].includes(request.method))
      return new Response(null, { status: 405 })
    const path = new URL(request.url).pathname
    if (path === '/api/results') {
      try {
        return Response.json(await results(), {
          headers: { 'Cache-Control': 'no-store' },
        })
      } catch {
        return Response.json({ error: 'Unavailable' }, { status: 503 })
      }
    }
    if (!Object.hasOwn(assets, path)) return new Response(null, { status: 404 })
    const [type, body, encoded] = assets[path]
    const headers = {
      'Content-Type': type,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': path === '/' ? 'no-store' : 'private, max-age=3600',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'none'",
    }
    if (request.method === 'HEAD') return new Response(null, { headers })
    if (!encoded) return new Response(body, { headers })
    if (Uint8Array.fromBase64)
      return new Response(Uint8Array.fromBase64(body), { headers })
    const raw = atob(body)
    const bytes = new Uint8Array(raw.length)
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
    return new Response(bytes, { headers })
  },
}
