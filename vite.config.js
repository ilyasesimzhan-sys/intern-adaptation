import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command }) => ({
  // На GitHub Pages сайт живёт по пути /intern-adaptation/, а не в корне домена.
  base: command === 'build' ? '/intern-adaptation/' : '/',
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Библиотеки меняются редко — держим их в отдельных файлах, чтобы после обновления сайта
        // браузер скачивал заново только наш код, а React и Firebase брал из кэша.
        manualChunks(id) {
          const p = id.replace(/\\/g, '/')
          if (/node_modules\/(@firebase|firebase)\//.test(p)) return 'firebase'
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run)\//.test(p)) return 'react'
        },
      },
    },
  },
  server: {
    port: 5173,
  },
}))
