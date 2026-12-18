import { defineConfig } from 'vite';
import { pwa } from './build/pwa-plugin';
// Relative asset paths by default, so the same build runs at /herd-io/ or /play/herd-io/.
export default defineConfig({
  base: process.env.BASE_PATH || './',
  plugins: [pwa('herd-io')],
  server: { host: '127.0.0.1', port: 5451, strictPort: true },
  preview: { host: '127.0.0.1', port: 5452, strictPort: true },
});
