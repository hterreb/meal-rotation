import { defineConfig } from 'vitest/config'

// Separate from vite.config.ts so tests do not start the Cloudflare plugin.
export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('test') },
  test: { include: ['src/**/*.test.ts', 'worker/**/*.test.ts'] },
})
