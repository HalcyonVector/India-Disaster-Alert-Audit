import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative paths, so the build works under the GitHub Pages project folder.
export default defineConfig({
  base: './',
  plugins: [react()],
})
