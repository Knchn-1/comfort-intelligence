import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api':       { target: 'http://localhost:8000', changeOrigin: true },
      '/ws':        { target: 'ws://localhost:8000',   ws: true },
      '/artifacts': { target: 'http://localhost:8000', changeOrigin: true },
      '/config':    { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
})
