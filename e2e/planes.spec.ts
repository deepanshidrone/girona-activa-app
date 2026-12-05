import { test } from '@playwright/test'
import { authFile, crearCliente, expect, proximoLunes, testName } from './helpers'

// Creación de un plan individual con el asistente de 6 pasos (casos PLA del Excel de QA).

test.use({ storageState: authFile('admin') })

test('el admin crea un plan individual desde la ficha del cliente', async ({ page }) => {
  // El asistente avisa de los errores con alert(): que el test falle con el mensaje
  const alertas: string[] = []
  page.on('dialog', d => { alertas.push(d.message()); d.dismiss() })

  const apellido = testName(`Plan${Date.now()}`)
  const clientId = await crearCliente(page, apellido)

  // Con ?client= el paso 1 (cliente) ya viene elegido
  await page.goto(`/dashboard/planes/nuevo?client=${clientId}`)
  const siguiente = page.getByRole('button', { name: 'Siguiente' })

  // Paso 2: entrenador
  await page.getByRole('button', { name: /Entrenador QA-test/ }).click()
  await siguiente.click()

  // Paso 3: tipo
  await page.getByRole('button', { name: /Individual/ }).click()
  await siguiente.click()

  // Paso 4: nivel
  await page.getByRole('button', { name: /Nivel 2/ }).click()
  await siguiente.click()

  // Paso 5: parámetros. 1 mes, 2 días por semana (lunes y miércoles), 60 min
  await page.locator('input[type=date]').fill(proximoLunes())
  await page.locator('input[type=time]').fill('10:00')
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await page.getByRole('button', { name: '2', exact: true }).nth(1).click()
  await page.getByRole('button', { name: 'Lun', exact: true }).click()
  await page.getByRole('button', { name: 'Mié', exact: true }).click()
  await page.getByRole('button', { name: '60 min' }).click()
  await page.getByRole('button', { name: /Generar calendario/ }).click()

  // Paso 6: calendario. 1 mes (de lunes a lunes, ambos incluidos) a 2 días por semana: 8 a 10 sesiones
  await expect(page.getByText(/^(8|9|10) sesiones en total/)).toBeVisible()
  await page.getByRole('button', { name: /Guardar plan/ }).click()
  await expect(page.getByText('Plan creado correctamente')).toBeVisible({ timeout: 20_000 })
  expect(alertas, 'el asistente mostró un error').toEqual([])

  // El plan empieza el próximo lunes: la ficha lo muestra como "Próximo", con sus
  // sesiones, y no como "Finalizado" (BUG-006)
  await page.goto(`/dashboard/clientes/${clientId}`)
  const tarjeta = page.getByText('Individual · Intermedio').locator('xpath=ancestor::div[contains(@class,"rounded-xl")][1]')
  await expect(tarjeta).toContainText('Próximo')
  await expect(tarjeta).not.toContainText('Finalizado')
  await expect(tarjeta).toContainText(/(8|9|10) sesiones/)

  // Y aparece en el listado de planes
  await page.goto('/dashboard/planes')
  await expect(page.getByText(apellido).first()).toBeVisible()
})
