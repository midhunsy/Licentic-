import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Production bundles drop debug logging (API responses must not end up in users' consoles);
  // console.warn / console.error stay
  esbuild: mode === 'production' ? { pure: ['console.log', 'console.debug', 'console.info'] } : {},
  server: {
    proxy: {
      // Trailing slash: dashboard routes like /api-keys must not be proxied
      '/api/': {
        target: process.env.VITE_API_PROXY || 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
}))
