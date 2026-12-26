import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  main: {
    build: { bytecode: false, sourcemap: false }
  },
  preload: {
    build: { bytecode: false, sourcemap: false }
  },
  renderer: {
    build: { sourcemap: false },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [vue()]
  }
})

