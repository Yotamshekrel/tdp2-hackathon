import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Relative paths, so the build works under any GitHub Pages address.
  base: './',
  plugins: [react()],
  server: { port: 5199, strictPort: true, proxy: { '/api': 'http://127.0.0.1:54329' } },
})
