import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // npm run server answers these while you work on the page
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } } },
  // one chunk is fine: the default gear catalog is part of the app and it all caches offline
  build: { chunkSizeWarningLimit: 800 },
})
