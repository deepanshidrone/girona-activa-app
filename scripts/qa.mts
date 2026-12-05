// Datos de los tests automáticos (e2e/, Playwright) en la BD compartida.
//
// Regla del propietario (2026-12-05): todo lo que crean los tests lleva "-test" al
// final (apellido del cliente, nombre del lead, nombre del personal, parte local del
// email). Este script solo borra lo que cumple esa regla.
//
// Uso (desde la carpeta brotafit, lee .env.local):
//   ALLOW_QA=true node scripts/qa.mts cuentas         crea o repara las 3 cuentas fijas de QA
//   ALLOW_QA=true node scripts/qa.mts limpiar         borra lo creado por los tests (no las cuentas fijas)
//   ALLOW_QA=true node scripts/qa.mts limpiar --todo  además borra las cuentas fijas (limpieza del go-live)
// En PowerShell: $env:ALLOW_QA='true'; node scripts/qa.mts cuentas
//
// La contraseña de las cuentas fijas es QA_PASSWORD de .env.local. Si no existe, se
// genera y se añade a .env.local sin mostrarla. Nunca se escribe en el repo (es público).

import { appendFileSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

export const QA_DOMAIN = 'demo.brotafit.invalid'
export const QA_ACCOUNTS = {
  admin: { email: `qa-admin-test@${QA_DOMAIN}`, role: 'admin', name: 'Admin QA-test' },
  entrenador: { email: `qa-entrenador-test@${QA_DOMAIN}`, role: 'employee', name: 'Entrenador QA-test' },
  cliente: { email: `qa-cliente-test@${QA_DOMAIN}`, role: 'client', name: 'Cliente QA-test' },
} as const
const FIXTURE_CLIENT = {
  first_name: 'Cliente', last_name: 'QA-test', sex: 'other', birth_date: '1990-01-01', height_cm: 170, weight_kg: 70,
}

function loadEnv() {
  try {
    for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
    }
  } catch {
    // sin .env.local: se usan las variables del entorno
  }
}

function ensurePassword(): string {
  if (process.env.QA_PASSWORD) return process.env.QA_PASSWORD
  const pwd = randomBytes(18).toString('base64url')
  appendFileSync('.env.local', `\n# Contraseña de las cuentas fijas de QA (scripts/qa.mts)\nQA_PASSWORD=${pwd}\n`)
  process.env.QA_PASSWORD = pwd
  console.log('QA_PASSWORD generada y guardada en .env.local')
  return pwd
}

const isTestEmail = (email?: string | null) => !!email && /-test@/i.test(email)

async function main() {
  loadEnv()
  if (process.env.ALLOW_QA !== 'true') {
    console.error('Falta ALLOW_QA=true (protección para no ejecutarlo sin querer).')
    process.exit(1)
  }
  const [cmd, flag] = process.argv.slice(2)
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
  })

  async function listTestUsers() {
    const users = []
    for (let page = 1; ; page++) {
      const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 })
      if (error) throw error
      users.push(...data.users.filter(u => isTestEmail(u.email)))
      if (data.users.length < 200) break
    }
    return users
  }

  if (cmd === 'cuentas') {
    const password = ensurePassword()
    const existing = await listTestUsers()
    const ids: Record<string, string> = {}
    for (const [key, acc] of Object.entries(QA_ACCOUNTS)) {
      let user = existing.find(u => u.email === acc.email)
      if (!user) {
        const { data, error } = await sb.auth.admin.createUser({
          email: acc.email, password, email_confirm: true,
          app_metadata: { role: acc.role }, user_metadata: { full_name: acc.name },
        })
        if (error) throw error
        user = data.user
        console.log(`creada  ${acc.email} (${acc.role})`)
      } else {
        // Repara rol y contraseña por si alguien los cambió desde la app
        const { error } = await sb.auth.admin.updateUserById(user.id, { password, app_metadata: { role: acc.role } })
        if (error) throw error
        console.log(`ok      ${acc.email} (${acc.role})`)
      }
      ids[key] = user.id
      const { error } = await sb.from('profiles').update({ full_name: acc.name }).eq('id', user.id)
      if (error) throw error
    }

    const { data: client } = await sb.from('clients').select('id').eq('user_id', ids.cliente).maybeSingle()
    if (!client) {
      const { error } = await sb.from('clients').insert({
        ...FIXTURE_CLIENT, email: QA_ACCOUNTS.cliente.email, user_id: ids.cliente,
        start_date: new Date().toISOString().slice(0, 10), created_by: ids.admin,
      })
      if (error) throw error
      console.log('creada  ficha de cliente "Cliente QA-test"')
    } else {
      console.log('ok      ficha de cliente "Cliente QA-test"')
    }
    return
  }

  if (cmd === 'limpiar') {
    const todo = flag === '--todo'
    const fixtureEmails = new Set<string>(Object.values(QA_ACCOUNTS).map(a => a.email))

    // Clientes "-test" (el borrado en cascada se lleva sus planes, sesiones y registros)
    const { data: clients, error: ce } = await sb.from('clients').select('id, last_name, email, user_id').ilike('last_name', '%-test')
    if (ce) throw ce
    const clientsToDelete = (clients ?? []).filter(c => todo || !fixtureEmails.has(c.email ?? ''))
    for (const c of clientsToDelete) {
      const { error } = await sb.from('clients').delete().eq('id', c.id)
      if (error) throw new Error(`cliente ${c.id}: ${error.message}`)
    }

    // Lo creado por los tests para el cliente fijo "Cliente QA-test" (planes, sesiones,
    // registros y feedback). La ficha y la cuenta se mantienen salvo con --todo.
    const fixture = (clients ?? []).find(c => fixtureEmails.has(c.email ?? ''))
    let fixtureItems = 0
    if (fixture && !todo) {
      const { data: fb, error: fe } = await sb.from('client_feedback').delete().eq('client_id', fixture.id).select('id')
      if (fe) throw fe
      const { data: pl, error: pe } = await sb.from('training_plans').delete().eq('client_id', fixture.id).select('id')
      if (pe) throw pe
      fixtureItems = (fb?.length ?? 0) + (pl?.length ?? 0)
    }

    // Ciclos grupales "-test" (por sus notas; el borrado en cascada se lleva sus
    // sesiones, plantillas de ejercicios y apuntados)
    const { data: cycles, error: gce } = await sb.from('group_cycles').delete().ilike('notes', '%-test').select('id')
    if (gce) throw gce

    // Leads "-test"
    const { data: leads, error: le } = await sb.from('leads').delete().ilike('full_name', '%-test').select('id')
    if (le) throw le

    // Cuentas de Auth "-test" (las fijas solo con --todo)
    const users = (await listTestUsers()).filter(u => todo || !fixtureEmails.has(u.email ?? ''))
    for (const u of users) {
      const { error } = await sb.auth.admin.deleteUser(u.id)
      if (error) throw new Error(`usuario ${u.email}: ${error.message}`)
    }

    console.log(`borrados: ${clientsToDelete.length} clientes, ${cycles?.length ?? 0} ciclos, ${leads?.length ?? 0} leads, ${users.length} cuentas, ${fixtureItems} datos del cliente fijo${todo ? ' (incluidas las fijas)' : ''}`)
    return
  }

  console.error('Uso: node scripts/qa.mts cuentas | limpiar [--todo]')
  process.exit(1)
}

main().catch(e => { console.error(e.message ?? e); process.exit(1) })
