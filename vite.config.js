import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'FromageKimbap — Révision de coréen',
        short_name: 'FromageKimbap',
        description:
          'Réviser le coréen : vocabulaire, grammaire, terminaisons verbales et exercices.',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#5a3ea1',
        background_color: '#f5f0ff',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // Ancien nom du logo, gardé pour compatibilité ; favicon.svg le remplace
        globIgnores: ['**/Baguette kimbap.svg'],
        navigateFallback: '/index.html',
        runtimeCaching: [
          {
            // Lectures Supabase pour réviser hors-ligne : uniquement les tables
            // de contenu, communes à tous les comptes. Jamais auth, rpc ni
            // user_*. Regex en dur : le service worker généré ne voit pas les
            // variables de ce fichier.
            urlPattern:
              /^https:\/\/[^/]+\.supabase\.co\/rest\/v1\/(vocabulaire|verbes|grammaire|exercices)(\?|$)/,
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-fiches',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 30 * 24 * 60 * 60,
                purgeOnQuotaError: true,
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-css',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 10 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              cacheableResponse: { statuses: [0, 200] },
              expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ],
})
