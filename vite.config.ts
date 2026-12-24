import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // one chunk is fine: the default gear catalog is part of the app and it all caches offline
  build: { chunkSizeWarningLimit: 800 },
})
