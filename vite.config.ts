import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {watch:{ignored:['**/.tools/**']}},
  build: {rollupOptions:{output:{manualChunks:{framework:['react','react-dom/client'],animation:['motion/react']}}}},
})
