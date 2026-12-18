import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the Python API runs on :8000 (backend/server.py).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
