import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { VitePWA } from 'vite-plugin-pwa'
import { sentryVitePlugin } from '@sentry/vite-plugin'

// The version is the last commit that changed the app, for example 2026.12.27-6db72ee: Settings shows it, and Sentry knows
// which deploy an error comes from. A commit to the docs or tests keeps it, so users get no "new version" for nothing.
// The CI deploy job needs the full history for this (fetch-depth: 0).
const APP_FILES = 'src worker public index.html package-lock.json vite.config.ts wrangler.jsonc'
const version = execSync(`git log -1 --abbrev=7 --date=format:%Y.%m.%d --format=%cd-%h -- ${APP_FILES} ":(exclude)*.test.*"`, { cwd: import.meta.dirname, encoding: 'utf8' }).trim()

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Source maps go to Sentry only: 'hidden' leaves no sourceMappingURL, and the upload deletes the .map files.
  build: {
    sourcemap: 'hidden',
    // Item symbols stay separate hashed files (not data URIs) so the CSS mask loads them and the service worker precaches them.
    assetsInlineLimit: (file) => (file.includes('/src/assets/symbols/') ? false : undefined),
  },
  plugins: [
    react(),
    // CI has no Cloudflare token; e2e mocks the AI endpoints, so no remote session there.
    cloudflare({ remoteBindings: !process.env.CI }),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'favicon-32x32.png', 'apple-touch-icon.png'],
      workbox: {
        // Never serve the SPA shell for Worker routes.
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/bring\//],
        runtimeCaching: [], // nothing cached at runtime: /api is always network
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,webmanifest}'],
      },
      manifest: {
        id: '/',
        name: 'Meal Chaser',
        short_name: 'Meal Chaser',
        description: 'Pin favourite recipes to weekdays, rotate them week by week.',
        lang: 'en',
        categories: ['food', 'lifestyle'],
        theme_color: '#EDF1F0',
        background_color: '#EDF1F0',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        share_target: { action: '/?share', method: 'GET', params: { title: 'title', text: 'text', url: 'url' } },
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
    // Last plugin. Uploads only where SENTRY_AUTH_TOKEN is set (the CI deploy job); without it, it only deletes the maps.
    sentryVitePlugin({
      org: 'ainabler',
      project: 'meal-chaser',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      release: { name: version },
      sourcemaps: { delete: true }, // also without a token, so no build ships .map files
      telemetry: false,
      // A Sentry outage must not block a deploy: warn in the CI log instead.
      errorHandler: (err) => console.warn('Sentry source-map upload failed:', err.message),
    }),
  ],
})
