import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.VITE_BASE ?? '/MANI/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three']
        }
      }
    }
  },
  server: {
    port: 5173
  }
})
