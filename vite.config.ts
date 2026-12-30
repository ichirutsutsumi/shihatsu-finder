import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: '/shihatsu-finder/',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,json}'] },
      manifest: {
        name: '始発ねらい',
        short_name: '始発ねらい',
        description: '始発駅が近い電車だけを探すアプリ',
        lang: 'ja',
        display: 'standalone',
        theme_color: '#12324a',
        background_color: '#f3f6f8',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
    }),
  ],
})
