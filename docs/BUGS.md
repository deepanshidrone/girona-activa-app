# Registro de bugs — BrotaFit

Registro de bugs abiertos y resueltos. Se mantiene en cada sesión de trabajo.

## Cómo se usa

- Cada bug tiene un ID correlativo `BUG-NNN` que no se reutiliza.
- **Al detectar un bug:** se añade en **Abiertos** con la plantilla de abajo.
- **Al arreglarlo:** el mensaje del commit lleva el ID, por ejemplo `fix(BUG-002): descripción corta`. Si un commit toca varios bugs, se listan todos (`fix(BUG-002, BUG-003): ...`).
- **Después del commit:** el bug se mueve a **Resueltos** con el hash del commit y la forma de verificarlo. Esto va en un commit `docs:` posterior, porque el hash solo se conoce después de commitear.
- Para encontrar el cambio de un bug: `git log --grep BUG-001`.

### Plantilla

```
### BUG-NNN — Título corto
- **Detectado:** AAAA-MM-DD
- **Caso QA:** ID del caso de `qa/` que falló (si viene de una ronda de pruebas)
- **Síntoma:** qué ve el usuario
- **Dónde:** pantalla o archivo
- **Causa:** (cuando se conozca)
- **Solución:** qué se cambió
- **Commit:** hash
- **Verificado:** quién y cómo
```

---

## Abiertos

### BUG-004 — El login dice "contraseña incorrecta" ante cualquier error
- **Detectado:** 2026-12-05 (Ezequiel y el propietario no podían entrar con su contraseña de siempre)
- **Síntoma:** el login muestra "Email o contraseña incorrectos" aunque la contraseña sea correcta, por ejemplo cuando Supabase no responde. El 2026-12-05 el proyecto estaba pausado (`status: INACTIVE`, plan Free: pausa tras 7 días sin actividad) y parecía un problema de contraseña.
- **Dónde:** `app/login/page.tsx` (línea 25)
- **Causa:** cualquier `error` de `signInWithPassword` se traduce al mismo mensaje.
- **Solución:** distinguir credenciales incorrectas (`invalid_credentials`) de errores de red o del servidor ("No se puede conectar, inténtalo más tarde").
- **Commit:**
- **Verificado:**

---

## Resueltos

### BUG-007 — "Hoy" calcula la fecha de las sesiones individuales en UTC
- **Detectado:** 2026-12-05, al preparar los tests de "Hoy" (`e2e/registro-sesion.spec.ts`, `e2e/clase-grupal.spec.ts`)
- **Síntoma:** entre medianoche y la 01:00 (las 02:00 en verano), hora de Girona, la agenda "Hoy" muestra las sesiones individuales del día anterior (las clases grupales sí salen bien), y el registro de sesión y Pantallas usan esa misma fecha. Además, el editor de ciclos (`/dashboard/sesiones/[id]`) toma **siempre** el día anterior como "hoy".
- **Dónde:** `app/actions/session-logs.ts`, `app/dashboard/pantallas/page.tsx`, `app/dashboard/sesiones/[id]/cycle-editor.tsx` y la fecha inicial de `planes/nuevo/wizard.tsx`, `sesiones/nuevo/cycle-form.tsx` y `planes/[id]/editar/edit-plan-calendar.tsx`
- **Causa:** "hoy" se calculaba con `new Date().toISOString()` (UTC). En el editor de ciclos se ponía antes la hora a medianoche local, que en UTC cae en el día anterior.
- **Solución:** en el servidor, `getCenterToday()` (zona del centro); en el navegador, `todayIn()` de `lib/center.ts`.
- **Commit:** `0898063`
- **Verificado:** 2026-12-05, por Claude: suite e2e completa (19 tests) en verde; `e2e/vista-cliente.spec.ts` comprueba el aviso.

### BUG-008 — Tras enviar el feedback, el cliente no ve "Enviado a tu entrenador."
- **Detectado:** 2026-12-05, por `e2e/vista-cliente.spec.ts`
- **Síntoma:** al enviar el feedback de una sesión se guarda bien, pero en lugar del aviso "Enviado a tu entrenador." sale directamente "Pendiente de que lo lea tu entrenador.". Solo cambia el texto de confirmación.
- **Dónde:** `app/client/sesion/[id]/feedback-section.tsx` (estado `saved`)
- **Causa:** tras guardar, `router.refresh()` trae el feedback con un `updated_at` nuevo; el componente tiene `key={updated_at}`, se vuelve a montar y pierde el estado `saved`.
- **Solución:** la marca de "recién enviado" se guarda un momento en `sessionStorage` y se lee al volver a montarse.
- **Commit:** `0898063`
- **Verificado:** 2026-12-05, por Claude: suite e2e completa (19 tests) en verde; `e2e/vista-cliente.spec.ts` comprueba el aviso.

### BUG-006 — Un plan que aún no ha empezado aparece como "Finalizado"
- **Detectado:** 2026-12-05, por el test automático `e2e/planes.spec.ts`
- **Síntoma:** al crear un plan que empieza en una fecha futura (por ejemplo, el lunes siguiente), la ficha del cliente lo muestra en "Historial de planes" con la etiqueta "Finalizado".
- **Dónde:** `app/dashboard/clientes/[id]/page.tsx` (`PlanCard`)
- **Causa:** la etiqueta "Finalizado" se ponía a todo plan que no estuviera vigente hoy, sin distinguir los que todavía no han empezado.
- **Solución:** etiqueta "Próximo" (naranja) si `start_date` es posterior a hoy; "Finalizado" solo para los que ya empezaron.
- **Commit:** `5c76289`
- **Verificado:** 2026-12-05, por Claude: `e2e/planes.spec.ts` (plan que empieza el próximo lunes → "Próximo").

### BUG-005 — Eliminar un cliente se queda en "Eliminando..." para siempre
- **Detectado:** 2026-12-05, por el test automático `e2e/clientes.spec.ts` (primer flujo de QA automático)
- **Síntoma:** en la ficha del cliente, al confirmar "Eliminar cliente" el botón se queda en "Eliminando..." y no vuelve al listado, aunque el cliente sí se borra. Si el borrado fallaba (por ejemplo, un employee sin permiso), el error no se veía.
- **Dónde:** `app/actions/delete-client.ts` y `app/dashboard/clientes/[id]/delete-button.tsx`
- **Causa:** al comprobar el permiso, Supabase renueva las cookies de la sesión. Cuando una Server Action cambia cookies, Next vuelve a pintar la página actual, que es la ficha del cliente recién borrado, y la respuesta de la acción no termina. Además, el botón cerraba la confirmación al fallar, y el error solo se pintaba dentro de ella.
- **Solución:** la acción redirige al listado desde el servidor (`revalidatePath` + `redirect`, patrón de la guía de Next 16) y el botón mantiene visible el error.
- **Commit:** `9765272`
- **Verificado:** 2026-12-05, por Claude: `e2e/clientes.spec.ts` (el admin borra y vuelve al listado; el employee ve "No autorizado" y el cliente sigue existiendo).

### BUG-002 — RLS abierta: un cliente con login puede leer y modificar datos de todos los clientes
- **Detectado:** 2026-11-04 (revisión de políticas para la especificación de la vista de cliente)
- **Síntoma:** no se ve en la interfaz. Un cliente con login puede usar la clave pública y su propia sesión para llamar a la API de Supabase (PostgREST) y leer o modificar `clients` (con `notes` internas y datos de salud de todos los clientes), `training_plans`, `plan_sessions`, `plan_session_exercises`, `training_sessions`, `training_session_clients`, `public_holidays`, catálogos de ejercicios, `screens` y `screen_assignments` (por ejemplo, cambiar lo que muestra una pantalla de TrainWall).
- **Dónde:** políticas RLS en Supabase (`woomjsjbmrasydpirwap`) y varias server actions de `app/actions/`.
- **Causa:** las políticas permisivas se combinan con OR. Las políticas genéricas `auth.role() = 'authenticated'` / `true` para el rol `authenticated` anulan las políticas específicas de cliente que ya existen ("Cliente lee sus planes", "Cliente lee sus sesiones", etc.). Además, varias server actions usan `createAdminClient()` sin comprobar sesión ni rol: `saveExerciseLogAction`, `completeSessionLogAction`, todo `holidays.ts`, y sin comprobar el rol en `group-sessions.ts`, `cycle-templates.ts`, `screens.ts`, `plans.ts` y `exercises.ts`.
- **Solución:** migración `20261105213646_bug002_rls_por_rol.sql` (políticas por rol con `is_staff()` leído del token; clientes sin acceso directo a tablas; `screens` cerrada; `profiles` solo editable en nombre y avatar). Helper `lib/auth/permissions.ts` y control de acceso en todas las Server Actions. `proxy.ts` deniega por defecto.
- **Commit:** `0fcbd86`
- **Verificado:** 2026-11-05, por Claude: migración aplicada; 26 pruebas por API con el usuario "Cliente Test" y sin sesión (no lee ni modifica datos del centro, no puede cambiarse el rol) y simulación en BD de sesiones employee/admin (ven todos los datos). Pendiente: prueba manual del dashboard por el propietario.

### BUG-003 — Los usuarios nuevos se crean con `profiles.role = 'employee'`
- **Detectado:** 2026-11-05 (al crear el usuario de prueba "Cliente Test")
- **Síntoma:** un cliente dado de alta desde el dashboard puede quedar con `profiles.role = 'employee'`. No da permisos (el acceso sale de `app_metadata.role`), pero `profiles.role` se usa para listar empleados y para elegir el entrenador de una sesión grupal, así que el cliente podría aparecer como entrenador.
- **Dónde:** trigger `on_auth_user_created` → `public.handle_new_user()`; `app/actions/clients.ts` y `app/actions/employees.ts`
- **Causa:** el trigger lee `app_metadata.role` al insertar el usuario y, si no lo encuentra, pone `'employee'`. Supabase crea el usuario antes de que el código fije `app_metadata.role` (con `generateLink` + `updateUserById`, o con `createUser`), así que el trigger no lo ve.
- **Solución:** migración `20261105224602_alta_clientes_email_y_bug003.sql`: `handle_new_user()` pone `client` por defecto y el nuevo trigger `on_auth_user_role_changed` copia `app_metadata.role` a `profiles.role` cada vez que cambia. Se corrigió el único perfil desincronizado.
- **Commit:** `7abbb63`
- **Verificado:** 2026-11-05, por Claude: con un usuario temporal, el perfil se crea como `client` y se sincroniza al cambiar el rol; 0 perfiles desincronizados en la BD.

### BUG-001 — El empleado nuevo entra sin fijar contraseña
- **Detectado:** 2026-11-01
- **Síntoma:** al pulsar "Activar el meu compte" en el correo de alta, el empleado o admin entraba directo al dashboard con la sesión iniciada, sin establecer contraseña. Al cerrar sesión no podía volver a entrar.
- **Dónde:** `app/auth/confirm/page.tsx`
- **Causa:** tras validar el enlace, solo los clientes iban a la pantalla de contraseña (`/client/set-password`). Empleados y admins iban a `/dashboard`.
- **Solución:** página compartida `app/auth/set-password/page.tsx` para todos los roles. `/auth/confirm` manda allí a cualquiera que llegue por el enlace del correo.
- **Commit:** `ff47534` (anterior a este registro, por eso su mensaje no lleva el ID)
- **Verificado:** 2026-11-01, por el propietario: alta de un empleado admin en el preview de `dev` y activación desde otro PC.
