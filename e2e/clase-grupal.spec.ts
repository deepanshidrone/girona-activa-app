import { test } from '@playwright/test'
import { authFile, expect, testName } from './helpers'
import { claseGrupalHoy, crearClienteBD, db } from './datos'

// Pasar lista en una clase grupal desde "Hoy" (casos GRU del Excel de QA).

test.use({ storageState: authFile('entrenador') })

test('el entrenador pasa lista en la clase grupal de hoy', async ({ page }) => {
  const sufijo = Date.now()
  const vino = testName(`Vino${sufijo}`)
  const falta = testName(`Falta${sufijo}`)
  const idVino = await crearClienteBD(vino)
  const idFalta = await crearClienteBD(falta)
  const clase = await claseGrupalHoy([idVino, idFalta])

  // La clase sale en "Hoy" con sus 2 apuntados
  await page.goto('/dashboard/hoy')
  const enlace = page.locator(`a[href="/dashboard/hoy/grupo/${clase.sessionId}"]`)
  await expect(enlace).toContainText('2/6 clientes')
  await enlace.click()
  await page.waitForURL(`**/dashboard/hoy/grupo/${clase.sessionId}`)

  // Hasta marcar a todos no se puede guardar
  const guardar = page.getByRole('button', { name: 'Guardar asistencia' })
  await expect(guardar).toBeDisabled()

  const fila = (apellido: string) => page.locator('li').filter({ hasText: apellido })
  await fila(vino).getByRole('button', { name: 'Vino', exact: true }).click()
  await expect(guardar).toBeDisabled()
  await fila(falta).getByRole('button', { name: 'No vino' }).click()
  await guardar.click()
  await expect(page.getByText('Asistencia guardada: 1 de 2.')).toBeVisible()

  // En la BD: un registro por cliente, "completed" el que vino y "absent" el que no
  const { data: logs } = await db().from('session_logs')
    .select('client_id, status').eq('training_session_id', clase.sessionId)
  expect(logs).toHaveLength(2)
  expect(logs?.find(l => l.client_id === idVino)?.status).toBe('completed')
  expect(logs?.find(l => l.client_id === idFalta)?.status).toBe('absent')

  // De vuelta en "Hoy", la clase figura como registrada
  await page.goto('/dashboard/hoy')
  await expect(enlace).toContainText('1/2 vinieron')
})
