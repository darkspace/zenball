import { defineConfig } from 'vite';
import os from 'node:os';
const host = os.hostname().toLowerCase();
export default defineConfig({
  base: './',
  // development server: this computer only (it exposes source files)
  server: { host: 'localhost', port: 5179, strictPort: true },
  // finished game: every device on the LAN
  preview: { host: '0.0.0.0', port: 5178, strictPort: true, allowedHosts: [host, `${host}.local`] },
  build: { target: 'esnext', chunkSizeWarningLimit: 1200 },
});
