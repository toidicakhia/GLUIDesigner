import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// This repo's GitHub Pages custom domain serves the app at the domain root
// (https://ui.bloomprojects.indevs.in/), so the Pages workflow keeps the
// root base (/), same as local dev and the rsync deploy.
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [svelte(), tailwindcss()],
  resolve: {
    alias: {
      $lib: path.resolve(import.meta.dirname, './src/lib'),
    },
  },
})
