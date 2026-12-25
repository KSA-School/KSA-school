import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const ADMIN_LAZY_CHUNKS = [
  'AdminPanel',
  'TempVoiceNumberTool',
  'QuizAdminView',
  'GalleryUploadView',
  'StudentDirectoryManager',
  'MarksheetManager',
  'AiConfigAdminView',
  'HomeNoticeAdminView',
  'WhatsAppCodeAdminView',
  'QuotaLimitsView',
] as const;

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // autoUpdate enables skipWaiting + clientsClaim automatically so updated
        // service workers activate silently in the background without blocking users
        // on a manual refresh prompt. Pairs with registerSW({ immediate: true }) in
        // src/main.tsx and cleanupOutdatedCaches: true below.
        registerType: 'autoUpdate',
        manifest: {
          id: '/',
          name: 'কুড়িঘর শিশু একাডেমী',
          short_name: 'KSA',
          description: 'কুড়িঘর শিশু একাডেমীর অফিসিয়াল স্কুল ও যোগাযোগ অ্যাপ।',
          theme_color: '#f8fafc',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          prefer_related_applications: false,
          related_applications: [
            {
              platform: 'webapp',
              url: 'https://kurighar-shishu-academy.pages.dev/manifest.webmanifest',
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Remove outdated Workbox precaches automatically when a new build activates
          cleanupOutdatedCaches: true,
          // Precache ONLY the App Shell: JS/CSS bundles, HTML, manifest, webfonts,
          // and root-level icons. Root-only "*.{ico,png,svg}" avoids pulling in
          // nested gallery/user-uploaded media folders (e.g. public/assets/aistudio/).
          globPatterns: [
            '**/*.{js,css,html,webmanifest,woff,woff2}',
            '*.{ico,png,svg}',
          ],
          globIgnores: [
            '**/assets/aistudio/**',
            '**/src/assets/**',
            '**/node_modules/**',
            '**/*.{jpg,jpeg,webp,gif,avif,mp4,webm,mp3,wav}',
            ...ADMIN_LAZY_CHUNKS.map((name) => `**/assets/${name}-*.js`),
          ],
          navigateFallbackDenylist: [/^\/__\//, /^\/api\//],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          runtimeCaching: [
            {
              // On-demand cache for lazy-loaded admin-only JS chunks:
              // downloaded only when an admin actually opens the view.
              urlPattern: new RegExp(
                `/assets/(?:${ADMIN_LAZY_CHUNKS.join('|')})-[^/]+\\.js$`,
                'i'
              ),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'ksa-admin-chunks-cache',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              // Runtime cache for remote Cloudinary / Firebase Storage media:
              // serve cached copy immediately and revalidate in the background.
              urlPattern:
                /^https:\/\/(res\.cloudinary\.com|firebasestorage\.googleapis\.com|storage\.googleapis\.com|[^/]+\.firebasestorage\.app)\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'ksa-media-cache',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
