import { test, request as apiRequest } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { authFile, expect, testName } from './helpers'
import { db } from './datos'

// Leads de la web en el CRM (casos CRM del Excel de QA). El lead entra por /api/leads
// firmado como lo hace la web del centro, así que también prueba la integración.

test.describe.configure({ mode: 'serial' })

const nombre = testName(`Lead QA ${Date.now()}`)
let leadId = ''

function secreto(): string {
  if (process.env.LEADS_WEBHOOK_SECRET) return process.env.LEADS_WEBHOOK_SECRET
  db() // carga .env.local en process.env
  if (!process.env.LEADS_WEBHOOK_SECRET) throw new Error('Falta LEADS_WEBHOOK_SECRET en .env.local')
  return process.env.LEADS_WEBHOOK_SECRET
}

test('la web envía un lead firmado y entra en el CRM', async ({ baseURL }) => {
  const body = JSON.stringify({
    version: 1, source: 'web', form: 'contacte', external_id: `qa-${Date.now()}`,
    submitted_at: new Date().toISOString(), page_url: 'https://qa.brotafit.invalid/',
    contact: { full_name: nombre, email: `lead-${Date.now()}-test@demo.brotafit.invalid`, phone: null },
    channel: { key: 'instagram', label: 'Instagram' }, message: null,
    answers: [{ key: 'objectiu', label: 'Objectiu', value: 'Prova automàtica' }],
    consent: { accepted: true, text: 'Accepto la política', policy_url: 'https://qa.brotafit.invalid/privacitat.html' },
  })
  const ts = String(Math.floor(Date.now() / 1000))
  const firma = 'sha256=' + createHmac('sha256', secreto()).update(`${ts}.${body}`).digest('hex')
  const api = await apiRequest.newContext({ baseURL })

  // Sin firma válida se rechaza
  const mala = await api.post('/api/leads', {
    data: body, headers: { 'content-type': 'application/json', 'x-brotafit-timestamp': ts, 'x-brotafit-signature': 'sha256=00' },
  })
  expect(mala.status()).toBe(401)

  const res = await api.post('/api/leads', {
    data: body, headers: { 'content-type': 'application/json', 'x-brotafit-timestamp': ts, 'x-brotafit-signature': firma },
  })
  expect(res.status(), await res.text()).toBeLessThan(300)

  const { data } = await db().from('leads').select('id, status, seen_at').eq('full_name', nombre).single()
  expect(data?.status).toBe('nuevo')
  expect(data?.seen_at).toBeNull()
  leadId = data!.id
})

test.describe('admin', () => {
  test.use({ storageState: authFile('admin') })

  test('cambia el estado desde el listado, añade una nota y lo borra', async ({ page }) => {
    await page.goto('/dashboard/crm/leads')
    // Desplegable de estado en la fila (sin entrar en la ficha); no lo marca como visto
    const estado = page.getByLabel(`Estado de ${nombre}`).first()
    await expect(estado).toHaveValue('nuevo')
    const guardado = page.waitForResponse(r => r.request().method() === 'POST' && r.status() === 200)
    await estado.selectOption({ label: 'Contactado' })
    await guardado
    await expect.poll(async () => (await db().from('leads').select('status').eq('id', leadId).single()).data?.status).toBe('contactado')
    expect((await db().from('leads').select('seen_at').eq('id', leadId).single()).data?.seen_at).toBeNull()

    // Ficha: nota interna
    await page.goto(`/dashboard/crm/leads/${leadId}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(nombre)
    const nota = 'Llamar por la tarde (nota QA-test)'
    await page.getByPlaceholder(/Solo la ve el personal del centro/).fill(nota)
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect.poll(async () => (await db().from('leads').select('internal_notes').eq('id', leadId).single()).data?.internal_notes).toBe(nota)

    // Borrar, con confirmación en la propia página
    await page.getByRole('button', { name: 'Borrar lead' }).click()
    await page.getByRole('button', { name: 'Borrar', exact: true }).click()
    await page.waitForURL(/\/dashboard\/crm\/leads(\?.*)?$/, { timeout: 15_000 })
    expect((await db().from('leads').select('id').eq('id', leadId)).data).toHaveLength(0)
  })
})

test.describe('entrenador (employee)', () => {
  test.use({ storageState: authFile('entrenador') })

  test('no tiene acceso al CRM (la página no existe para él)', async ({ page }) => {
    const res = await page.goto('/dashboard/crm/leads')
    expect(res?.status()).toBe(404)
    await expect(page.getByLabel(/^Estado de /)).toHaveCount(0)
  })
})
