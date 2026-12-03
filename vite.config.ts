import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'

const mockTarget = process.env.API_MOCK_TARGET ?? 'http://127.0.0.1:4010'

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true })],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // ブラウザは相対 URL の /api を呼び、Vite が Prism へ中継する（CORS を発生させない）。
    proxy: { '/api': { target: mockTarget, changeOrigin: true } },
  },
})
