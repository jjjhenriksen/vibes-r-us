import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loadBrand } from './scripts/deployment-config.mjs';

export default defineConfig(async () => ({
  plugins: [react()],
  define: { __VIBES_BRAND__: JSON.stringify(await loadBrand(process.env.VIBES_BRAND_FILE)) },
  base: '/',
  build: { assetsInlineLimit: 100000 },
  server: { port: 5174, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:8788', headers: { 'oai-authenticated-user-id': 'local-preview' } } } },
}));
