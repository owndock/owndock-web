import react from '@vitejs/plugin-react'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), '')
  const apiTarget = environment.OWNDOCK_API_URL || 'http://127.0.0.1:8000'

  return {
    plugins: [react()],
    build: {
      sourcemap: false,
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('/node_modules/')) return undefined
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'vendor-react'
            if (id.includes('/@tanstack/')) return 'vendor-query'
            if (id.includes('/lucide-react/')) return 'vendor-icons'
            if (id.includes('/i18next') || id.includes('/react-i18next/')) return 'vendor-i18n'
            return undefined
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          // Terminal WebSockets compare the original Host (including port) with Origin.
          changeOrigin: false,
          ws: true,
        },
        '/livez': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/readyz': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      exclude: ['e2e/**', 'tools/**/*.test.mjs', 'node_modules/**', 'dist/**'],
      coverage: {
        provider: 'v8',
        reporter: ['text', 'html'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/shared/api/generated/**', 'src/main.tsx'],
      },
    },
  }
})
