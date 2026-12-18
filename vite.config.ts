import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    cloudflare(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      workbox: {
        // Never serve the SPA shell for Worker routes.
        navigateFallbackDenylist: [/^\/api\//, /^\/bring\//],
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2,webmanifest}'],
      },
      manifest: {
        name: 'Meal Chaser',
        short_name: 'Meal Chaser',
        description: 'Pin favourite recipes to weekdays, rotate them week by week.',
        theme_color: '#EDF1F0',
        background_color: '#EDF1F0',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
