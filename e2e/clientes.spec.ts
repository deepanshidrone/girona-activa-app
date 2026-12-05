import { test, type Page } from '@playwright/test'
import { authFile, expect, testName } from './helpers'

// Ciclo de vida de un cliente desde el dashboard (casos CLI del Excel de QA).

async function crearCliente(page: Page, apellido: string) {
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
}

test.describe('admin', () => {
  test.use({ storageState: authFile('admin') })

  test('alta, baja, reactivación y borrado de un cliente', async ({ page }) => {
    const apellido = testName(`Alta${Date.now()}`)
    await crearCliente(page, apellido)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(apellido)
    const fichaUrl = page.url()

    // Aparece en el listado
    await page.goto('/dashboard/clientes')
    await expect(page.getByText(apellido).first()).toBeVisible()

    // Baja con motivo
    await page.goto(fichaUrl)
    await page.getByRole('button', { name: 'Dar de baja' }).click()
    const motivo = page.locator('select').filter({ hasText: 'Elige un motivo' })
    await motivo.selectOption({ index: 1 })
    const comentario = page.locator('textarea').last()
    await comentario.fill('Baja del test automático')
    await page.getByRole('button', { name: 'Confirmar baja' }).click()
    await expect(page.getByRole('button', { name: 'Reactivar' })).toBeVisible()

    // Reactivación
    await page.getByRole('button', { name: 'Reactivar' }).click()
    await page.getByRole('button', { name: 'Reactivar' }).last().click()
    await expect(page.getByRole('button', { name: 'Dar de baja' })).toBeVisible()

    // Borrado (solo admin), con confirmación en la propia página
    await page.getByRole('button', { name: 'Eliminar cliente' }).click()
    await page.getByRole('button', { name: 'Confirmar' }).click()
    await page.waitForURL(/\/dashboard\/clientes$/)
    await expect(page.getByText(apellido)).toHaveCount(0)
  })

  test('el formulario no deja crear un cliente sin el sexo', async ({ page }) => {
    await page.goto('/dashboard/clientes/nuevo')
    await page.locator('#first_name').fill('Ana')
    await page.locator('#last_name').fill(testName('SinSexo'))
    await expect(page.getByRole('button', { name: 'Crear cliente' })).toBeDisabled()
  })
})

test.describe('entrenador (employee)', () => {
  test.use({ storageState: authFile('entrenador') })

  test('puede dar de alta un cliente, pero el servidor no le deja eliminarlo', async ({ page }) => {
    const apellido = testName(`Empleado${Date.now()}`)
    await crearCliente(page, apellido)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(apellido)

    // Hoy el employee aún ve el botón (FRD §6: "Ocultar al employee las acciones sin
    // permiso"). Cuando se oculte, cambiar esto por: el botón no aparece.
    await page.getByRole('button', { name: 'Eliminar cliente' }).click()
    await page.getByRole('button', { name: 'Confirmar' }).click()
    await expect(page.getByText(/no autorizad|permiso/i)).toBeVisible()

    // Sigue existiendo (lo borra la limpieza al final de la ejecución)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toContainText(apellido)
  })
})
