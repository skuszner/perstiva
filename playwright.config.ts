import { defineConfig, devices } from '@playwright/test';

const WEB = 'http://localhost:4199/';

/** Tests the production build against the local Supabase, which has to be running (`npm run db`). */
export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/setup.ts',
  timeout: 45_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 10,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: WEB, channel: process.env.CI ? undefined : 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 860 } }, grep: /@desktop/ },
  ],
  webServer: {
    // Development mode only picks the settings: it's still an optimised build, pointed at the local Supabase.
    command:
      'npm run build -w @perstiva/web -- --mode development --outDir dist-e2e && npm run preview -w @perstiva/web -- --outDir dist-e2e --port 4199 --strictPort',
    url: WEB,
    env: { NODE_ENV: 'production' },
    timeout: 120_000,
  },
});
