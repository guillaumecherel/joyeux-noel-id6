import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'test',
  testMatch: '*.spec.js',
  use: { baseURL: 'http://localhost:8080', browserName: 'chromium' },
  webServer: { command: 'npm start', url: 'http://localhost:8080', reuseExistingServer: true },
});
