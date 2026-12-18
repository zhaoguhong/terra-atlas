import {defineConfig} from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  server: {watch: {ignored: ['**/.local/**', '**/data/raw/**']}},
  plugins: [react()],
  worker: {format: 'es'},
  build: {
    // Keep min/max-width queries readable by older in-app WebViews.
    cssTarget: ['chrome96', 'safari15', 'ios15'],
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      input: {main: 'index.html', routes: 'routes/index.html', qinling: 'routes/qinling/index.html'},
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
