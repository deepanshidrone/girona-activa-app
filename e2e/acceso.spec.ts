import { test } from '@playwright/test'
import { QA, authFile, expect, login, qaPassword } from './helpers'

// Acceso y permisos por rol (casos AUT del Excel de QA).

test.describe('sin sesión', () => {
  test('el dashboard y el área de cliente redirigen al login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
    await page.goto('/client')
    await expect(page).toHaveURL(/\/login/)
  })

  test('una contraseña incorrecta muestra un error y no entra', async ({ page }) => {
    await login(page, QA.admin, 'contraseña-equivocada-123')
    await expect(page.getByText('Email o contraseña incorrectos')).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })

  test('el admin entra al dashboard con su contraseña', async ({ page }) => {
    await login(page, QA.admin, qaPassword())
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('el cliente entra a su área, no al dashboard', async ({ page }) => {
    await login(page, QA.cliente, qaPassword())
    await expect(page).toHaveURL(/\/client/)
  })
})

test.describe('cliente', () => {
  test.use({ storageState: authFile('cliente') })

  test('no puede abrir el dashboard: vuelve a su área', async ({ page }) => {
    await page.goto('/dashboard/clientes')
    await expect(page).toHaveURL(/\/client/)
  })
})

test.describe('entrenador (employee)', () => {
  test.use({ storageState: authFile('entrenador') })

  test('entra al dashboard pero no al área de cliente', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/dashboard/)
    await page.goto('/client')
    await expect(page).toHaveURL(/\/dashboard/)
  })
})

test.describe('admin', () => {
  test.use({ storageState: authFile('admin') })

  test('abre las secciones principales sin errores', async ({ page }) => {
    for (const path of ['/dashboard', '/dashboard/clientes', '/dashboard/planes', '/dashboard/sesiones', '/dashboard/hoy']) {
      const res = await page.goto(path)
      expect(res?.status(), path).toBeLessThan(400)
      await expect(page).toHaveURL(new RegExp(path))
      await expect(page.getByText(/Application error|Unhandled Runtime Error/)).toHaveCount(0)
    }
  })
})
