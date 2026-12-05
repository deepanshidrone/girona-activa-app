import { chromium, type FullConfig } from '@playwright/test'
import { QA, authFile, login, qaPassword, type QaRole } from './helpers'

// Inicia sesión una vez con cada cuenta de QA y guarda la sesión, para que los tests
// empiecen ya dentro de la app sin repetir el login.
export default async function globalSetup(config: FullConfig) {
  const baseURL = config.projects[0].use.baseURL!
  const password = qaPassword()
  const browser = await chromium.launch()
  for (const role of Object.keys(QA) as QaRole[]) {
    const page = await browser.newPage({ baseURL })
    await login(page, QA[role], password)
    await page.waitForURL(role === 'cliente' ? /\/client/ : /\/dashboard/, { timeout: 60_000 })
    await page.context().storageState({ path: authFile(role) })
    await page.close()
  }
  await browser.close()
}
