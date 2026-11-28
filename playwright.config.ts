import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });
const base = process.env.APP_BASE_URL;
if (!base) throw new Error('Set APP_BASE_URL for the disposable local test app.');
const url = new URL(base);
if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
  throw new Error('Browser tests require a local HTTP origin and a disposable database.');
}

export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: false, workers: 1, retries: 0, timeout: 60000,
  use: { baseURL: url.origin, browserName: 'chromium', channel: process.env.CI ? undefined : 'chrome', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: `npm run dev -- --hostname ${url.hostname === '[::1]' ? '::1' : url.hostname} --port ${url.port || 80}`,
    url: new URL('/login', url).href,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },
});
