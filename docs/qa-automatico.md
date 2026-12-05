# QA automático — BrotaFit

**Estado:** fase 1 hecha (2026-12-05): Playwright montado, cuentas fijas de QA y tests de acceso por rol.
**Objetivo:** que los flujos de la app se prueben solos, sin recorrerlos a mano uno por uno. El Excel de `qa/` queda para lo que no se puede automatizar (diseño, sensaciones en el móvil).

## Qué tipos de test hay

| Tipo | Herramienta | Dónde | Qué prueba |
|---|---|---|---|
| Unitarios | Vitest (`npm test`) | `tests/` | Lógica suelta: cálculos, filtros, validaciones. Sin navegador ni BD |
| Integración con BD | Vitest (`npm run test:db`) | `tests/kpis/db.test.ts` | Consultas y funciones de la BD |
| Extremo a extremo (e2e) | Playwright (`npm run test:e2e`) | `e2e/` | Un navegador automático usa la app como una persona: login, pantallas, flujos |

## Regla de los datos de prueba (decidida 2026-12-05)

Los tests e2e usan **la misma BD que la app** (no hay proyecto de Supabase de pruebas). Por eso:

- **Todo lo que crean los tests lleva `-test` al final**: apellido del cliente, nombre del lead, nombre del personal y parte local del email (`qa-admin-test@demo.brotafit.invalid`). En el código, con `testName()` de `e2e/helpers.ts`.
- **Al terminar cada ejecución se borra** lo creado (`e2e/global-teardown.ts` → `npm run qa:limpiar`), para que no salga en los listados ni en los indicadores. El script solo borra lo que acaba en `-test`.
- **Cuentas fijas de QA** (no se borran en cada ejecución): admin, entrenador y cliente (`Admin QA-test`, `Entrenador QA-test`, `Cliente QA-test`). Aparecen en Empleats y en la lista de clientes. Las crea o repara `npm run qa:cuentas`.
- **Antes del go-live**: `node scripts/qa.mts limpiar --todo` borra también las cuentas fijas.
- Los emails usan el dominio `demo.brotafit.invalid`, que no existe: ningún correo llega a una persona. Los tests no deben lanzar flujos que envíen correos reales (invitaciones, recuperar contraseña) salvo a ese dominio.

## Cómo se ejecuta (en local)

```powershell
# Solo la primera vez (o si alguien cambió las cuentas desde la app):
$env:ALLOW_QA='true'; npm run qa:cuentas

npm run test:e2e        # todos los tests; arranca `npm run dev` si no está en marcha
npm run test:e2e:ui     # modo visual: ver cada paso en el navegador
npx.cmd playwright show-report e2e-report   # informe HTML con capturas y vídeo de los fallos
```

- La contraseña de las cuentas fijas es `QA_PASSWORD` en `.env.local` (generada por `qa:cuentas`). Nunca va al repo, que es público.
- Los tests van en serie (`workers: 1`) porque comparten la BD.
- `npm run dev` y `npm run build` no deben ejecutarse a la vez (comparten `.next`).

## Cómo se preparan los datos

- El flujo que se prueba se hace **por la interfaz**, como una persona.
- Lo que hace falta antes (un cliente con una sesión hoy, una clase grupal, una sesión completada del cliente fijo) se crea **directamente en la BD** con `e2e/datos.ts`, con la marca `-test`. Así cada test es independiente y rápido.
- Los ciclos grupales de test se reconocen por sus notas (`Ciclo QA-test`). Los planes y el feedback que se crean al cliente fijo se borran en cada limpieza.
- Además de lo que se ve en pantalla, los tests comprueban en la BD lo que se guardó.

## Tests que hay

| Archivo | Casos |
|---|---|
| `e2e/acceso.spec.ts` | Sin sesión → login; contraseña incorrecta; login de admin y de cliente; el cliente no entra al dashboard; el employee no entra al área de cliente; el admin abre las secciones principales sin errores |
| `e2e/clientes.spec.ts` | Alta, baja con motivo, reactivación y borrado (admin); el formulario exige el sexo; el employee da de alta pero el servidor no le deja borrar. Encontró BUG-005 |
| `e2e/planes.spec.ts` | El admin crea un plan individual con el asistente (entrenador, tipo, nivel, parámetros, calendario); la ficha lo muestra como "Próximo" y sale en el listado de planes. Encontró BUG-006 |
| `e2e/registro-sesion.spec.ts` | El entrenador abre su sesión de hoy desde "Hoy", registra un ejercicio (series, reps, carga, RPE, RIR), omite otro y completa la sesión; se comprueba lo guardado en la BD |
| `e2e/clase-grupal.spec.ts` | La clase grupal sale en "Hoy"; pasar lista (no deja guardar sin marcar a todos), "Vino" / "No vino" quedan como `completed` / `absent` y "Hoy" la muestra registrada |
| `e2e/vista-cliente.spec.ts` | En móvil, el cliente entra desde "Hoy" a su sesión completada y deja feedback con dolor; sus 5 pantallas abren; el admin ve el feedback en la ficha y lo marca como leído. Encontró BUG-008 |
| `e2e/crm-leads.spec.ts` | Un lead entra por `/api/leads` con firma HMAC (y sin firma se rechaza); el admin cambia el estado desde el listado (sin marcarlo como visto), añade una nota y lo borra; el employee recibe 404 |

## Plan

1. [x] **Montaje:** Playwright, cuentas fijas, limpieza automática, tests de acceso (2026-12-05)
2. [x] **Flujos críticos** (2026-12-05): alta de cliente, plan individual, registro de sesión, pasar lista en clase grupal, vista de cliente con feedback, leads del CRM y permisos del employee. 19 tests, ~1,2 min. Encontraron BUG-005 a BUG-008
3. [x] **GitHub Actions** (`.github/workflows/e2e.yml`): ejecuta todo en cada push a `dev` y a mano desde la pestaña Actions. Sin los 5 secretos se salta con un aviso. **No sube informes ni capturas** (repo público: saldrían clientes reales y la cookie de la cuenta admin de QA); si falla, se reproduce en local
4. [ ] **Excel de QA:** marcar cada caso como automatizado (con el test que lo cubre) o manual
