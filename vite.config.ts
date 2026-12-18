import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  server:{watch:{ignored:['**/.local/**','**/data/raw/**']}},
  plugins: [react()],
  worker: { format: 'es' },
  build: {
    // Keep min/max-width queries readable by older in-app WebViews.
    cssTarget: ['chrome96', 'safari15', 'ios15'],
    chunkSizeWarningLimit: 1100, rollupOptions: { input: { main: 'index.html', routes: 'routes/index.html', qinling: 'routes/qinling/index.html' }, output: { manualChunks: (id: string) => id.includes('maplibre-gl') ? 'map' : undefined } } },
})
