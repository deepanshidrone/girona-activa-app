import { test, type Locator } from '@playwright/test'
import { authFile, expect, testName } from './helpers'
import { clienteConSesionHoy, db } from './datos'

// Registro de una sesión individual desde "Hoy" (casos REG del Excel de QA).

test.use({ storageState: authFile('entrenador') })

/** Botón de una escala (RPE o RIR) dentro del bloque de su etiqueta. */
const escala = (tarjeta: Locator, etiqueta: string, valor: string) =>
  tarjeta.locator('div').filter({ has: tarjeta.page().locator('label', { hasText: etiqueta }) }).last()
    .getByRole('button', { name: valor, exact: true })

test('el entrenador registra una sesión de hoy ejercicio por ejercicio', async ({ page }) => {
  const apellido = testName(`Registro${Date.now()}`)
  const datos = await clienteConSesionHoy(apellido)
  const [ej1, ej2] = datos.ejercicios

  // La sesión sale en la agenda de hoy y lleva al registro
  await page.goto('/dashboard/hoy')
  await page.getByRole('link', { name: new RegExp(apellido) }).click()
  await page.waitForURL(`**/dashboard/hoy/${datos.sessionId}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(apellido)

  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  const completar = page.getByRole('button', { name: /Registra todos los ejercicios \(0\/2\)/ })
  await expect(completar).toBeDisabled()

  // Ejercicio 1: lo hecho, con RPE 7 y RIR 2
  const cabecera = (n: number) => page.getByRole('button', { name: new RegExp(`^${n} `) })
  const tarjeta = (n: number) => page.locator('div.rounded-2xl').filter({ has: cabecera(n) }).last()
  await cabecera(1).click()
  const tarjeta1 = tarjeta(1)
  await tarjeta1.getByPlaceholder('3', { exact: true }).fill('3')
  await tarjeta1.getByPlaceholder('10', { exact: true }).fill('8')
  await tarjeta1.getByPlaceholder('20', { exact: true }).fill('22.5')
  await escala(tarjeta1, 'RPE (1-10)', '7').click()
  await escala(tarjeta1, 'RIR (0-10)', '2').click()
  await tarjeta1.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('button', { name: /Registra todos los ejercicios \(1\/2\)/ })).toBeVisible()

  // Ejercicio 2: omitido
  await cabecera(2).click()
  const tarjeta2 = tarjeta(2)
  await tarjeta2.getByRole('button', { name: 'Omitir ejercicio' }).click()
  await tarjeta2.getByRole('button', { name: 'Guardar', exact: true }).click()

  // Con todo guardado se puede completar, y vuelve a "Hoy"
  await page.getByRole('button', { name: 'Completar sesión' }).click()
  await page.waitForURL(/\/dashboard\/hoy$/)

  // Comprobación en la BD: registro completado con lo que se introdujo
  const { data: log } = await db().from('session_logs')
    .select('id, status, completed_at, client_id').eq('plan_session_id', datos.sessionId).single()
  expect(log?.status).toBe('completed')
  expect(log?.completed_at).toBeTruthy()
  expect(log?.client_id).toBe(datos.clientId)

  const { data: ejercicios } = await db().from('exercise_logs')
    .select('exercise_id, sets_done, reps_done, load_kg, rpe, rir, skipped').eq('session_log_id', log!.id)
  const r1 = ejercicios?.find(e => e.exercise_id === ej1.id)
  const r2 = ejercicios?.find(e => e.exercise_id === ej2.id)
  expect(r1).toMatchObject({ sets_done: 3, reps_done: 8, rpe: 7, rir: 2, skipped: false })
  expect(Number(r1?.load_kg)).toBe(22.5)
  expect(r2?.skipped).toBe(true)
})
