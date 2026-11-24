import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests run the Angular app against a real Spring Boot backend.
 *
 * Use a throwaway backend (in-memory database, dev SMS logger) so tests never touch real data:
 *   JFM_API      backend base URL (default http://127.0.0.1:8081)
 *   E2E_OTP_LOG  path of that backend's log file, from which the tests read the SMS codes
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD  an administrator account on that backend
 *
 * The tests use the installed Google Chrome (channel "chrome"); no browser download is needed.
 */
const api = process.env['JFM_API'] ?? 'http://127.0.0.1:8081';

export default defineConfig({
  testDir: './e2e',
  // Generous limits: on a memory-constrained development machine the backend JVM can pause for
  // more than a minute while Windows pages memory back in. Tests still fail on real errors.
  timeout: 900_000,
  expect: { timeout: 150_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4300',
    channel: 'chrome',
    headless: true,
    locale: 'fr-FR',
    viewport: { width: 1366, height: 900 },
    actionTimeout: 150_000,
    navigationTimeout: 240_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node node_modules/@angular/cli/bin/ng.js serve --port 4300 --proxy-config proxy.conf.mjs',
    url: 'http://localhost:4300',
    timeout: 900_000,
    reuseExistingServer: true,
    env: { JFM_API: api, NG_CLI_ANALYTICS: 'false' },
  },
});
