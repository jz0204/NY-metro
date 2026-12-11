import { notices } from './scripts/notices.mjs'
import { defineConfig } from 'vite'
import * as http from 'node:http'
import { decode, feeds, feedURL } from './src/feeds.js'

http.setGlobalProxyFromEnv?.()
const cache = new Map()
async function requestFeed(name) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(feedURL(name), { signal: AbortSignal.timeout(4000) })
      if (!res.ok) throw Error('MTA HTTP ' + res.status)
      const bytes = Buffer.from(await res.arrayBuffer())
      // The upstream can return a short or empty 200 during a refresh.
      decode(bytes)
      return bytes
    } catch (error) {
      if (attempt) throw error
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }
}
function proxy(server) {
  server.middlewares.use('/api/feed', async (req, res) => {
    const name = req.url.slice(1)
    if (!Object.hasOwn(feeds, name)) return res.writeHead(404).end()
    let entry = cache.get(name)
    if (!entry || Date.now() - entry.time > 12000) {
      const data = requestFeed(name)
      cache.set(name, (entry = { data, time: Date.now() }))
    }
    try {
      const bytes = await entry.data
      res.writeHead(200, { 'Content-Type': 'application/x-protobuf', 'Cache-Control': 'no-store' }).end(bytes)
    } catch {
      cache.delete(name)
      res.writeHead(502).end()
    }
  })
}
export default defineConfig({
  plugins: [
    { name: 'mta-realtime', configureServer: proxy, configurePreviewServer: proxy },
    {
      name: 'bundle-notices',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: notices.join('\n\n') })
      },
    },
  ],
  build: { chunkSizeWarningLimit: 800 },
})
