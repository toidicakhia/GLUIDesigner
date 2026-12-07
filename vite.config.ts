import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// GitHub Pages serves project sites from /<repo>/, so the Pages workflow
// sets VITE_BASE_PATH=/GLUIDesigner/. Local dev and the rsync deploy keep
// the root base (/).
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [svelte(), tailwindcss()],
  resolve: {
    alias: {
      $lib: path.resolve(import.meta.dirname, './src/lib'),
    },
  },
})
