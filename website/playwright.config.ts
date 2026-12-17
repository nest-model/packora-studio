import { defineConfig, devices } from '@playwright/test';

// E2E: по умолчанию поднимает собранную версию (vite preview) с base как на GitHub Pages.
// PACKORA_E2E_URL=https://<user>.github.io/packora-studio/ — прогон по опубликованному сайту.
const remote = process.env.PACKORA_E2E_URL;
const port = 4321;

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: remote ?? `http://localhost:${port}/packora-studio/`,
    trace: 'retain-on-failure',
    launchOptions: { args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: remote
    ? undefined
    : {
        command: `npx vite preview --port ${port} --strictPort`,
        url: `http://localhost:${port}/packora-studio/`,
        reuseExistingServer: true,
        env: { PACKORA_BASE: '/packora-studio/' },
        timeout: 60_000,
      },
});
