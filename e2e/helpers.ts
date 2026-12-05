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

/** Da de alta un cliente desde el dashboard y devuelve su id. El apellido debe acabar en "-test". */
export async function crearCliente(page: Page, apellido: string): Promise<string> {
  await page.goto('/dashboard/clientes/nuevo')
  await page.locator('#first_name').fill('Ana')
  await page.locator('#last_name').fill(apellido)
  await page.getByRole('combobox').first().click()
  await page.getByRole('option', { name: 'Mujer' }).click()
  await page.locator('#birth_date').fill('1992-03-15')
  await page.locator('#height_cm').fill('165')
  await page.locator('#weight_kg').fill('60')
  await page.locator('#start_date').fill(new Date().toISOString().slice(0, 10))
  await page.getByRole('button', { name: 'Crear cliente' }).click()
  // Tras guardar, la app lleva a la ficha del cliente
  await page.waitForURL(/\/dashboard\/clientes\/[0-9a-f-]{36}$/, { timeout: 15_000 })
  return page.url().split('/').pop()!
}

/** Próximo lunes (AAAA-MM-DD), para que los planes empiecen en un día laborable futuro. */
export function proximoLunes(): string {
  const d = new Date()
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
  return d.toISOString().slice(0, 10)
}

export { expect }
