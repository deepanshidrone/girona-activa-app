import { defineConfig, devices } from '@playwright/test'

// Tests de extremo a extremo (docs/qa-automatico.md). Usan la BD compartida con las
// cuentas fijas de QA (scripts/qa.mts); todo lo que crean lleva "-test" al final.
export default defineConfig({
  testDir: './e2e',
  // Una sola BD compartida: los tests van en serie para no pisarse los datos
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e-report' }]],
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] } },
  ],
  // En local arranca `npm run dev` si no está ya en marcha
  webServer: process.env.E2E_BASE_URL ? undefined : {
    command: 'npm run dev',
    url: 'http://localhost:3000/login',
    reuseExistingServer: true,
    timeout: 180_000,
  },
})
