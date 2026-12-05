import { execFileSync } from 'node:child_process'

// Al terminar, borra lo que hayan creado los tests ("-test"), para que no aparezca
// en los listados ni en los indicadores del centro. Las cuentas fijas se mantienen.
export default async function globalTeardown() {
  execFileSync(process.execPath, ['scripts/qa.mts', 'limpiar'], {
    stdio: 'inherit',
    env: { ...process.env, ALLOW_QA: 'true' },
  })
}
