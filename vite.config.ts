import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { VitePWA } from 'vite-plugin-pwa'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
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
  ],
})
