import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 1,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  forbidOnly: true,
  projects: [
    { name: 'local', testIgnore: /live\// },
    { name: 'live', testMatch: /live\/.*\.spec\.ts/, timeout: 60_000 },
  ],
});
