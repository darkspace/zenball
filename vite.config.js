import { defineConfig } from 'vite';
import os from 'node:os'; import { execFileSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
const host = os.hostname().toLowerCase();
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
function version() { // 1.<number of commits>, so it goes up by itself with every commit. A + means changes that are not committed yet
  try { return `1.${git('rev-list', '--count', 'HEAD')}${git('status', '--porcelain') ? '+' : ''}`; } catch { return JSON.parse(readFileSync(new URL('package.json', import.meta.url))).version; } // a copy without its git history
}
export default defineConfig({
  plugins: [{ name: 'version', transformIndexHtml: (html) => html.replace('%VERSION%', version()) }],
  base: './',
  // development server: this computer only (it exposes source files)
  server: { host: 'localhost', port: 5179, strictPort: true },
  // finished game: every device on the LAN
  preview: { host: '0.0.0.0', port: 5178, strictPort: true, allowedHosts: [host, `${host}.local`] },
  build: { target: 'esnext', chunkSizeWarningLimit: 1200 },
});
