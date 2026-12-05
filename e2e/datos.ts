import { readFileSync } from 'node:fs'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// Datos previos de los tests, creados directamente en la BD (con la secret key, solo
// en el proceso de Playwright, nunca en el navegador). Así cada test prueba su propia
// pantalla sin rehacer antes otros flujos. Todo lleva "-test" y lo borra la limpieza
// (scripts/qa.mts): al borrar el cliente se borran en cascada sus planes y registros.

let admin: SupabaseClient | null = null

export function db(): SupabaseClient {
  if (admin) return admin
  try {
    for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
    }
  } catch { /* variables del entorno */ }
  admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  })
  return admin
}

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(`${what}: ${error.message}`)
  return data
}

/** Fecha de hoy (AAAA-MM-DD) tal como la calcula la agenda "Hoy" (UTC). */
export const hoyUTC = () => new Date().toISOString().slice(0, 10)

export async function idDePersonal(nombre: string): Promise<string> {
  const row = await must(db().from('profiles').select('id').eq('full_name', nombre).single(), `perfil ${nombre}`)
  return (row as { id: string }).id
}

/** Dos ejercicios cualesquiera de la galería (solo se leen). */
export async function ejerciciosDeGaleria(n = 2): Promise<{ id: string; name: string }[]> {
  const rows = await must(db().from('exercises').select('id, name').order('name').limit(n), 'ejercicios')
  if (!rows || (rows as unknown[]).length < n) throw new Error('La galería no tiene ejercicios suficientes')
  return rows as { id: string; name: string }[]
}

export async function crearClienteBD(apellido: string): Promise<string> {
  if (!apellido.endsWith('-test')) throw new Error('El apellido de un cliente de test debe acabar en "-test"')
  const adminId = await idDePersonal('Admin QA-test')
  const row = await must(db().from('clients').insert({
    first_name: 'Ana', last_name: apellido, sex: 'female', birth_date: '1992-03-15',
    height_cm: 165, weight_kg: 60, start_date: hoyCentro(), created_by: adminId,
  }).select('id').single(), 'cliente')
  return (row as { id: string }).id
}

/**
 * Cliente "-test" con un plan individual activo y una sesión hoy, asignada al
 * Entrenador QA-test, con ejercicios prescritos (3×10 con 20 kg).
 */
export async function clienteConSesionHoy(apellido: string) {
  const clientId = await crearClienteBD(apellido)
  const entrenadorId = await idDePersonal('Entrenador QA-test')
  const hoy = hoyCentro()
  const plan = await must(db().from('training_plans').insert({
    client_id: clientId, type: 'individual', level: 2, status: 'active', duration_months: 1,
    weekly_frequency: 2, session_duration: 60, start_date: hoy,
    end_date: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
    assigned_employee_id: entrenadorId, created_by: entrenadorId,
  }).select('id').single(), 'plan') as { id: string }
  const sesion = await must(db().from('plan_sessions').insert({
    plan_id: plan.id, session_date: hoy, session_time: '10:00', order_index: 0,
  }).select('id').single(), 'sesión') as { id: string }
  const ejercicios = await ejerciciosDeGaleria(2)
  const prescritos = await must(db().from('plan_session_exercises').insert(
    ejercicios.map((e, i) => ({ session_id: sesion.id, exercise_id: e.id, sets: 3, reps: 10, weight_kg: 20, order_index: i })),
  ).select('id, exercise_id'), 'ejercicios prescritos') as { id: string; exercise_id: string }[]
  return { clientId, planId: plan.id, sessionId: sesion.id, ejercicios, prescritos }
}

/** Fecha de hoy (AAAA-MM-DD) en la zona del centro, como las clases grupales de "Hoy". */
export const hoyCentro = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())

/**
 * Ciclo grupal "-test" con una clase hoy (bloque A, 19:00) del Entrenador QA-test y
 * los clientes indicados apuntados en nivel base.
 */
export async function claseGrupalHoy(clientIds: string[]) {
  const entrenadorId = await idDePersonal('Entrenador QA-test')
  const hoy = hoyCentro()
  const ciclo = await must(db().from('group_cycles').insert({
    start_date: hoy, notes: 'Ciclo QA-test', created_by: entrenadorId,
  }).select('id').single(), 'ciclo') as { id: string }
  const sesion = await must(db().from('training_sessions').insert({
    type: 'group', session_date: hoy, session_time: '19:00', session_label: 'A', cycle_id: ciclo.id,
    day_index: 0, max_clients: 6, assigned_employee_id: entrenadorId,
  }).select('id').single(), 'clase') as { id: string }
  await must(db().from('training_session_clients').insert(
    clientIds.map(client_id => ({ session_id: sesion.id, client_id, difficulty: 'base' })),
  ).select('id'), 'apuntados')
  return { cycleId: ciclo.id, sessionId: sesion.id }
}

/**
 * Sesión individual de hoy, ya completada, del cliente fijo "Cliente QA-test" (el que
 * tiene cuenta). La limpieza borra sus planes y su feedback al terminar.
 */
export async function sesionCompletadaClienteQA() {
  const cliente = await must(db().from('clients').select('id')
    .eq('email', 'qa-cliente-test@demo.brotafit.invalid').single(), 'cliente fijo') as { id: string }
  const entrenadorId = await idDePersonal('Entrenador QA-test')
  const hoy = hoyCentro()
  const plan = await must(db().from('training_plans').insert({
    client_id: cliente.id, type: 'individual', level: 2, status: 'active', duration_months: 1,
    weekly_frequency: 2, session_duration: 60, start_date: hoy,
    end_date: new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10),
    assigned_employee_id: entrenadorId, created_by: entrenadorId,
  }).select('id').single(), 'plan') as { id: string }
  const sesion = await must(db().from('plan_sessions').insert({
    plan_id: plan.id, session_date: hoy, session_time: '09:00', order_index: 0,
  }).select('id').single(), 'sesión') as { id: string }
  const [ej] = await ejerciciosDeGaleria(1)
  await must(db().from('plan_session_exercises').insert({
    session_id: sesion.id, exercise_id: ej.id, sets: 3, reps: 10, weight_kg: 20, order_index: 0,
  }).select('id'), 'ejercicio')
  const now = new Date().toISOString()
  await must(db().from('session_logs').insert({
    plan_session_id: sesion.id, client_id: cliente.id, employee_id: entrenadorId, date: hoy,
    status: 'completed', started_at: now, completed_at: now,
  }).select('id'), 'registro')
  return { clientId: cliente.id, sessionId: sesion.id }
}

export { must }
