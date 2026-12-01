import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  plugins: process.env.VITEST ? [viteReact()] : [tanstackStart(), viteReact()],
})
