import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so tests do not start the Cloudflare plugin.
// Three projects: unit tests (node), client integration tests (jsdom + fake-indexeddb), Worker integration tests (node).
const define = { __APP_VERSION__: JSON.stringify('test') }

export default defineConfig({
  test: {
    projects: [
      {
        define,
        test: {
          name: 'unit',
          include: ['src/**/*.test.ts', 'worker/**/*.test.ts'],
          exclude: ['**/__integration__/**', '**/node_modules/**'],
        },
      },
      {
        define,
        test: {
          name: 'integration-client',
          include: ['src/**/*.integration.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['src/__integration__/setup.ts'],
          testTimeout: 20000,
        },
      },
      {
        define,
        test: {
          name: 'integration-worker',
          include: ['worker/**/*.integration.test.ts'],
        },
      },
    ],
  },
})
