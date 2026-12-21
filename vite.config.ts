import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'
import { VitePWA } from 'vite-plugin-pwa'
import { routeApi } from './server/routeApi.mjs'
import { githubProxy } from './server/githubProxy.mjs'
import { folderStore } from './server/folderStore.mjs'

export default defineConfig({
  plugins: [
    preact(),
    folderStore(fileURLToPath(new URL('./data', import.meta.url))),
    githubProxy(fileURLToPath(new URL('.', import.meta.url))),
    routeApi(fileURLToPath(new URL('.', import.meta.url))),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'emblem.svg', 'favicon.svg', 'favicon.ico'],
      manifest: {
        name: '여행 정산',
        short_name: '정산',
        lang: 'ko',
        start_url: '/',
        display: 'standalone',
        background_color: '#EEF0F6',
        theme_color: '#DDE3FB',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,ico}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        // 글꼴은 글자 묶음별로 나뉘어 있어, 쓰인 것만 받아 두고 오프라인에서도 쓴다
        runtimeCaching: [{
          urlPattern: /\.woff2$/,
          handler: 'CacheFirst',
          options: { cacheName: 'fonts', expiration: { maxEntries: 300 } },
        }],
      },
    }),
  ],
  server: {
    // 기록 파일은 화면 코드가 아니므로 감시하지도, 주소로 내주지도 않는다
    watch: { ignored: ['**/data/**'] },
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '.dev.vars', '**/data/**'] },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
} as any)
