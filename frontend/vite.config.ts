import { defineConfig, type Plugin, type Connect } from 'vite'
import react from '@vitejs/plugin-react'

const base = '/embedding-explorer/'
const canonicalBase: Connect.NextHandleFunction = (request, response, next) => {
  const url = new URL(request.url ?? '/', 'http://localhost')
  if (url.pathname === base.slice(0, -1)) {
    response.writeHead(302, { Location: `${base}${url.search}` })
    response.end()
    return
  }
  next()
}

const canonicalBasePlugin: Plugin = {
  name: 'artvis-canonical-base',
  configureServer(server) { server.middlewares.use(canonicalBase) },
  configurePreviewServer(server) { server.middlewares.use(canonicalBase) },
}

export default defineConfig({
  plugins: [canonicalBasePlugin, react()],
  base,
})
