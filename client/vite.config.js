
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the API runs on :4000; Vite forwards /api and /uploads to it.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: ['patchwork-willing-colossal.ngrok-free.dev'],
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
});
