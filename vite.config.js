import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], base: '/', build: { assetsInlineLimit: 100000 }, server: { port: 5174, strictPort: true, proxy: { '/api': { target: 'http://127.0.0.1:8788', headers: { 'oai-authenticated-user-id': 'local-preview' } } } } });
