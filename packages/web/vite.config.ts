import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5227, // Use a different port than the StandaloneScoringApp
    open: true
  },
  preview: {
    port: 4227 // Preview port is also different
  }
})
