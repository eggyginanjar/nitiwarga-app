import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  // tes berbagi satu emulator, jadi tidak boleh berjalan paralel
  test: { fileParallelism: false },
  plugins: [
    vue(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: { navigateFallbackDenylist: [/\.xlsx$/], globPatterns: ['**/*.{js,css,html,woff2}'] },
      manifest: {
        name: 'NitiWarga',
        short_name: 'NitiWarga',
        description: 'Urusan warga, tertata.',
        lang: 'id',
        theme_color: '#0f766e',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
