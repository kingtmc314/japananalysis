import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
  worker: {
    format: 'es',
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '日脈通 JP Pulse — 日本實時地理・鐵道・防災與旅遊打卡圖譜',
        short_name: '日脈通 JP Pulse',
        description:
          '全日本 47 都道府縣實時地理 GIS、新幹線與在來線時刻表、地震火山防災、以及日本 34 模組旅遊打卡系統。',
        theme_color: '#1e3a8a',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: './',
        icons: [
          {
            src: './favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,mjs}'],
        runtimeCaching: [
          {
            urlPattern: /\/data\/jp-(47-prefectures|volcanoes-base|geo-seismic|rail-geo|expressways-geo|future-infra|checkin-catalog)\./i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'jp-pulse-gis-data-v4',
              expiration: { maxEntries: 24, maxAgeSeconds: 7 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /^https:\/\/cyberjapandata\.gsi\.go\.jp\/xyz\//i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'jp-pulse-gsi-tiles-v4',
              expiration: { maxEntries: 250, maxAgeSeconds: 14 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/terrarium\//i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'jp-pulse-3d-dem-v4',
              expiration: { maxEntries: 180, maxAgeSeconds: 14 * 24 * 60 * 60 },
            },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\//i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'jp-pulse-openfreemap-v4',
              expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return undefined;
          if (id.includes('/node_modules/maplibre-gl/')) return 'vendor-maplibre';
          if (id.includes('/node_modules/leaflet/')) return 'vendor-leaflet';
          if (id.includes('/node_modules/supercluster/') || id.includes('/node_modules/kdbush/')) return 'vendor-geo';
          if (id.includes('/node_modules/fuse.js/') || id.includes('/node_modules/cmdk/')) return 'vendor-search';
          if (id.includes('/node_modules/lucide-react/') || id.includes('/node_modules/sonner/') || id.includes('/node_modules/canvas-confetti/')) return 'vendor-ui';
          if (id.includes('/node_modules/react-dom/') || id.includes('/node_modules/react/') || id.includes('/node_modules/scheduler/')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
});
