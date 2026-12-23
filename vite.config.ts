/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages liefert die App unter /dosenfinder/ aus.
const base = '/dosenfinder/';
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon.svg'],
      manifest: {
        name: 'Dosenfinder',
        short_name: 'Dosenfinder',
        description: 'Caches aus GPX-Dateien offline finden',
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#000000',
        theme_color: '#2a2a2a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png}'],
        // Die Karten-Bibliothek ist groß, soll aber offline verfügbar sein
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        // Angesehene Kartenkacheln merken, damit die Karte dort auch offline geht.
        // StaleWhileRevalidate: online wird jede Kachel normal neu geladen (kein Vorab-Download),
        // offline kommt die zuletzt gesehene Version aus dem Speicher.
        runtimeCaching: [
          // Bilder aus Cache-Beschreibungen: einmal geladen, bleiben sie für unterwegs auf dem Gerät.
          // Der Name muss zu IMAGE_CACHE in src/images.ts passen.
          {
            urlPattern: ({ request, sameOrigin, url }) => request.destination === 'image' && !sameOrigin && url.hostname !== 'tile.openstreetmap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'cache-bilder',
              expiration: { maxEntries: 5000, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
              matchOptions: { ignoreVary: true },
            },
          },
          // Angesehene Kacheln der Wanderkarte. Downloads für Offline-Karten landen in einer eigenen
          // Datenbank und sind am Accept-Header zu erkennen (siehe DOWNLOAD in src/map/offline.ts).
          {
            urlPattern: ({ request, url }) => url.hostname === 'tiles.openfreemap.org' && url.pathname.endsWith('.pbf') && !request.headers.get('accept')?.includes('x-protobuf'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'wanderkarte',
              expiration: { maxEntries: 1500, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 3000, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
  },
});
