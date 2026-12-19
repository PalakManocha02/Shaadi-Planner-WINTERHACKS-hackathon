import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// backend/dev.py supplies a free port. The standalone server defaults to 8000.
const apiPort = process.env.SHAADI_API_PORT ?? '8000'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': `http://127.0.0.1:${apiPort}` },
  },
})
