import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'

// Cuentas fijas de QA: deben coincidir con QA_ACCOUNTS de scripts/qa.mts
export const QA = {
  admin: 'qa-admin-test@demo.brotafit.invalid',
  entrenador: 'qa-entrenador-test@demo.brotafit.invalid',
  cliente: 'qa-cliente-test@demo.brotafit.invalid',
} as const
export type QaRole = keyof typeof QA

export const authFile = (role: QaRole) => `e2e/.auth/${role}.json`

export function qaPassword(): string {
  if (process.env.QA_PASSWORD) return process.env.QA_PASSWORD
  try {
    const m = readFileSync('.env.local', 'utf8').match(/^QA_PASSWORD=(.*)$/m)
    if (m) return m[1].trim()
  } catch { /* sin .env.local */ }
  throw new Error('Falta QA_PASSWORD. Ejecuta antes: ALLOW_QA=true node scripts/qa.mts cuentas')
}

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password)
  await page.locator('button[type=submit]').click()
}

/** Sufijo obligatorio para todo lo que crean los tests (regla del propietario). */
export const testName = (base: string) => `${base}-test`

export { expect }
