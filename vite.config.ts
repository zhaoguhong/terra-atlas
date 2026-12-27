import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'
import {readFileSync} from 'node:fs'

export default defineConfig({
  server: {watch: {ignored: ['**/.local/**', '**/data/raw/**']}},
  plugins: [
    react(),
    {
      name: 'static-entry-recovery',
      apply: 'build',
      transformIndexHtml(html) {
        // The character encoding must still be declared in the first 1024 bytes.
        const script=readFileSync('scripts/recover-entry.js','utf8')
        return html.replace(/<meta charset=[^>]+>/i,tag=>tag+'\n    <script>'+script+'</script>')
      },
    },
    {
      name: 'interactive-story-pages',
      configureServer(server) {
        // During development, serve the same entry used to generate each static story.
        server.middlewares.use((request, _response, next) => {
          const base = server.config.base
          if (request.url?.startsWith(base+'explore/')) {
            const route = request.url.slice(base.length)
            if (/^explore\/[a-z0-9-]+\/(?:index\.html)?(?:\?|$)/.test(route)) {
              request.url = base+'explore/index.html'+route.slice(route.indexOf('?') < 0 ? route.length : route.indexOf('?'))
            }
          }
          next()
        })
      },
    },
  ],
  worker: {format: 'es'},
  build: {
    // Keep min/max-width queries readable by older in-app WebViews.
    cssTarget: ['chrome96', 'safari15', 'ios15'],
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      input: {main: 'index.html', explore: 'explore/index.html', routes: 'routes/index.html', qinling: 'routes/qinling/index.html'},
      output: {
        manualChunks(id: string) {
          if (id.includes('maplibre-gl')) return 'map'
          // Distinguish the shared map icon from the lazy map engine in network traces.
          if (id.includes('/lucide-react/')) return 'icons'
        },
      },
    },
  },
})
