import { test } from '@playwright/test'
import { authFile, expect } from './helpers'
import { db, sesionCompletadaClienteQA } from './datos'

// Vista de cliente (móvil) y feedback tras la sesión (casos CLV del Excel de QA).
// Usa la cuenta fija "Cliente QA-test"; la limpieza borra su plan y su feedback.

test.describe.configure({ mode: 'serial' })

let datos: Awaited<ReturnType<typeof sesionCompletadaClienteQA>>
const comentario = `Buena sesión, comentario QA-test ${Date.now()}`

test.beforeAll(async () => {
  datos = await sesionCompletadaClienteQA()
})

test.describe('cliente', () => {
  test.use({ storageState: authFile('cliente'), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('ve su sesión de hoy y deja feedback con dolor', async ({ page }) => {
    await page.goto('/client')
    // La pantalla Hoy le invita a dar feedback de la sesión completada
    await page.locator(`a[href="/client/sesion/${datos.sessionId}#feedback"]`).first().click()
    await page.waitForURL(`**/client/sesion/${datos.sessionId}*`)

    const feedback = page.locator('section#feedback')
    await feedback.getByRole('button', { name: 'Sí', exact: true }).click()
    await feedback.getByPlaceholder('Por ejemplo: rodilla derecha').fill('rodilla derecha')
    await feedback.getByPlaceholder('¿Cómo te has sentido?').fill(comentario)
    await feedback.getByRole('button', { name: 'Enviar' }).click()
    // Tras enviar se ve el feedback guardado (el aviso "Enviado a tu entrenador." no
    // llega a verse: la página se refresca y muestra directamente el estado "Pendiente")
    await expect(feedback.getByText(/Enviado a tu entrenador\.|Pendiente de que lo lea tu entrenador\./)).toBeVisible()
    await expect(feedback).toContainText('Sí · rodilla derecha')
    await expect(feedback).toContainText(comentario)

    const { data } = await db().from('client_feedback')
      .select('pain, pain_area, comment, target_type').eq('target_id', datos.sessionId).single()
    expect(data).toMatchObject({ pain: true, pain_area: 'rodilla derecha', comment: comentario, target_type: 'plan_session' })
  })

  test('las demás pantallas abren sin errores', async ({ page }) => {
    for (const path of ['/client', '/client/calendario', '/client/historial', '/client/progreso', '/client/perfil']) {
      const res = await page.goto(path)
      expect(res?.status(), path).toBeLessThan(400)
      await expect(page).toHaveURL(new RegExp(path))
    }
  })
})

test.describe('admin', () => {
  test.use({ storageState: authFile('admin') })

  test('ve el feedback en la ficha del cliente y lo marca como leído', async ({ page }) => {
    await page.goto(`/dashboard/clientes/${datos.clientId}`)
    const tarjeta = page.getByRole('heading', { name: 'Feedback del cliente' })
      .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]')
    await expect(tarjeta).toContainText(comentario)
    await expect(tarjeta).toContainText('Dolor: rodilla derecha')
    await tarjeta.getByRole('button', { name: 'Marcar como leído' }).click()
    // Mientras guarda, el botón dice "Marcando…": esperar a que quede marcado en la BD
    await expect.poll(async () => {
      const { data } = await db().from('client_feedback').select('read_at').eq('target_id', datos.sessionId).single()
      return data?.read_at ?? null
    }).not.toBeNull()
    await expect(tarjeta).not.toContainText('sin leer')
  })
})
