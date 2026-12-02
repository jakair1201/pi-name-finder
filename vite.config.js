import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The app lives at /pi on the website. In development, Vite serves the React app and
// forwards /pi/api/* to the Express server (npm run server-dev) with the /pi stripped,
// which is exactly what Caddy does in production.
export default defineConfig({
  root: 'client',
  base: '/pi/',
  plugins: [react()],
  build: { outDir: 'dist', emptyOutDir: true },
  server: {
    port: 5173,
    proxy: {
      '/pi/api': {
        target: `http://localhost:${process.env.PORT || 3001}`,
        rewrite: p => p.replace(/^\/pi/, ''),
      },
    },
  },
});
