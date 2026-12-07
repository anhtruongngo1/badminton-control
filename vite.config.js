import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { handlePushApiRequest } from './api/push.js';

function localPushApiPlugin(env) {
  const attachMiddleware = (server) => {
    server.middlewares.use('/api/push', (req, res, next) => {
      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }
      if (req.method !== 'POST') {
        next();
        return;
      }

      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', async () => {
        try {
          const parsed = raw ? JSON.parse(raw) : {};
          const outcome = await handlePushApiRequest(parsed, env);
          res.statusCode = outcome.status;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(outcome.body));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: err?.message || 'Lỗi local dev /api/push.',
            })
          );
        }
      });
    });
  };

  return {
    name: 'local-push-api',
    configureServer: attachMiddleware,
    configurePreviewServer: attachMiddleware,
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      localPushApiPlugin(env),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icons/icon.svg',
          'icons/apple-touch-icon.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-maskable-512.png',
        ],
        manifest: {
          name: 'Quản Lý Quỹ Cầu Lông',
          short_name: 'Quỹ Cầu Lông',
          description: 'Quản lý Quỹ Cầu Lông kết nối 2 chiều trực tiếp với Google Sheet',
          lang: 'vi',
          theme_color: '#059669',
          background_color: '#f4f7f6',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Tiền Quỹ',
              short_name: 'Tiền Quỹ',
              url: '/#fund',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Tiền Thu (Vãng lai)',
              short_name: 'Tiền Thu',
              url: '/#income',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Tiền Chi',
              short_name: 'Tiền Chi',
              url: '/#expense',
              icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          globIgnores: ['**/firebase-messaging-sw.js'],
          navigateFallbackDenylist: [/^\/firebase-messaging-sw\.js$/, /^\/api\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/script\.google(?:usercontent)?\.com\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/api\/.*/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 12,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
            {
              urlPattern: /^https:\/\/img\.vietqr\.io\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'vietqr-images',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
    server: {
      port: 5173,
      open: false,
    },
  };
});
