# FRD — BrotaFit (Girona Activa)
**Documento de requisitos funcionales**
Versión: 2.6 | Última actualización: 2026-11-09 | Repo: `deepanshidrone/girona-activa-app`

Este es el **documento de producto** de BrotaFit: qué hace la app, qué está hecho y qué falta. Se mantiene al día con cada funcionalidad (ver [§7](#7-cómo-se-mantiene-este-documento)). El detalle técnico (convenciones de código, migraciones, RLS) está en `CLAUDE.md`. Las especificaciones de módulos concretos están en `docs/spec-*.md`.

**Leyenda:** ✅ implementado · 🟡 parcial · ⏳ pendiente · ❌ fuera de alcance

---

## Índice
1. [Visión general](#1-visión-general)
2. [Usuarios y roles](#2-usuarios-y-roles)
3. [Mapa de módulos](#3-mapa-de-módulos)
4. [Módulos](#4-módulos)
5. [Requisitos transversales](#5-requisitos-transversales)
6. [Roadmap](#6-roadmap)
7. [Cómo se mantiene este documento](#7-cómo-se-mantiene-este-documento)
8. [Historial de versiones](#8-historial-de-versiones)

---

## 1. Visión general

Herramienta web para gestionar los entrenamientos de un centro: los entrenadores crean planes individuales y ciclos grupales, registran las sesiones y siguen a sus clientes. Los clientes, opcionalmente, consultan su plan desde el móvil.

Nació como app a medida de **Girona Activa** (centro de entrenamiento personal y fisioterapia en Girona) y se comercializa como **BrotaFit** a otros centros. El módulo opcional **TrainWall** muestra el entrenamiento en pantallas físicas de la sala.

| | |
|---|---|
| **Estado** | MVP en desarrollo activo en la rama `dev`. Sin versión en producción (sin go-live) |
| **URL dev** | `girona-activa-app-git-dev-brota-ai.vercel.app` (preview de Vercel) |
| **URL producción** | `app.gironaactiva.com` (DNS pendiente) / `girona-activa-app.vercel.app` |
| **Idioma** | Interfaz en castellano. Contenido de la galería de ejercicios en catalán |
| **Dispositivos** | Personal: PC y tablet. Clientes: móvil (mobile-first) |
| **Stack** | Next.js 16 (App Router, Server Actions) · Supabase (PostgreSQL, Auth, RLS, Storage, Realtime) · Vercel · Tailwind v4 + shadcn/ui · Resend (correo) |

**Marca blanca:** decidido que cada centro tendrá su propia instancia (mismo repo, un proyecto de Vercel y uno de Supabase por centro, con la configuración en la tabla `center_settings`). No se construye hasta que firme un segundo centro. Mientras tanto, no se añaden más textos ni datos de Girona Activa fijos en el código.

---

## 2. Usuarios y roles

| Rol | Quién es | Acceso |
|---|---|---|
| **admin** | Jefe del centro (también entrena). Puede haber varios | Todo |
| **employee** | Entrenador contratado | Todo el dashboard salvo **borrar clientes** y **gestionar empleados** (valores por defecto hasta que exista la página de Configuración) |
| **client** | Socio del centro | Solo su área `/client`, y solo si se le ha dado acceso. Muchos socios no usarán la app |

- El rol vive en `app_metadata.role` de Supabase Auth (viaja en el token y solo se cambia desde el servidor). `profiles.role` es una copia que mantiene un trigger.
- `proxy.ts` deniega por defecto: `/dashboard` solo para personal, `/client` solo para clientes.
- La base de datos aplica lo mismo con RLS (BUG-002): el personal ve todo el centro y el cliente no tiene acceso directo a ninguna tabla.

---

## 3. Mapa de módulos

| # | Módulo | Ruta | Estado |
|---|---|---|---|
| 4.1 | Acceso y cuentas | `/login`, `/auth/*` | ✅ |
| 4.2 | Clientes | `/dashboard/clientes` | ✅ |
| 4.3 | Empleados | `/dashboard/empleados` | ✅ |
| 4.4 | Galería de ejercicios | `/dashboard/ejercicios` | 🟡 faltan imágenes, edición y zonas |
| 4.5 | Planes individuales | `/dashboard/planes` | ✅ |
| 4.6 | Sesiones grupales (ciclos, plantillas, festivos) | `/dashboard/sesiones` | ✅ |
| 4.7 | Agenda del día y registro de sesión | `/dashboard/hoy` | ✅ individuales y clases grupales (pendiente: planes grupales del wizard) |
| 4.8 | TrainWall (pantallas en sala) | `/dashboard/pantallas`, `/pantalla/[id]` | 🟡 software hecho, hardware sin confirmar |
| 4.9 | Vista de cliente (móvil) | `/client` | 🟡 v1 construida (6 pantallas y feedback); faltan marca configurable, PWA y QA |
| 4.10 | Perfil del personal | `/dashboard/perfil` | ✅ |
| 4.11 | Panel | `/dashboard` | ✅ |
| 4.12 | Configuración del centro | `/dashboard/configuracion` | ⏳ |
| 4.13 | Informes, ranking, comunidad, nutrición | — | ⏳ fases posteriores |
| 4.14 | Indicadores del centro (KPIs, solo admin) | `/dashboard/indicadores` | 🟡 v1 implementada (con dolor reportado), pendiente de QA |
| 4.15 | CRM: leads de la web (solo admin) | `/dashboard/crm/leads` | 🟡 funcionando con la web de producción (2026-11-09); faltan QA, vista móvil y revisión legal |

---

## 4. Módulos

### 4.1 Acceso y cuentas ✅

- Login con email y contraseña (Supabase Auth). Sesión persistente. Textos del login en castellano (2026-11-08; antes había restos en catalán).
- Nadie se registra solo: el personal crea las cuentas.
- **Activación de cuenta:** el correo de invitación (Resend) lleva a `/auth/confirm`, que valida el enlace y manda a `/auth/set-password` ("Elige tu contraseña" → "Guardar y entrar"; el mismo texto sirve para la invitación y para la recuperación). Esta página es común a todos los roles (BUG-001). Después, cada rol va a su inicio: el personal a `/dashboard` y los clientes a `/client`.
- El enlace de invitación caduca a las 24 horas; se puede reenviar.
- **Recuperar contraseña** (2026-11-08): enlace "¿Has olvidado tu contraseña?" en el login → `/auth/recuperar`.
  - El usuario escribe su email y recibe un correo (Resend, con la marca del centro) con un enlace que lleva al mismo flujo de la invitación (`/auth/confirm` → `/auth/set-password`). Sirve para clientes y personal.
  - La respuesta es siempre la misma, exista o no la cuenta, y el correo se envía después de responder: no sirve para averiguar quién tiene cuenta.
  - Límites: 1 correo cada 2 minutos y 5 al día por email, y 10 solicitudes por hora desde la misma conexión. Se guardan en `password_reset_requests` (solo servidor) y se borran a los 7 días.
- **Cuentas y datos de prueba** (las credenciales no van en el repo):
  - **"Cliente Test":** cliente con login. Tiene un plan individual (lunes de noviembre a enero) y un ciclo de prueba, "Prueba vista de cliente (Cliente Test)", con tres clases grupales:
    - **4 nov, bloque B:** registrada desde la pantalla de pasar lista. Cliente Test vino, con un ejercicio detallado; una clienta de la demo consta como "No vino".
    - **6 nov, bloque C:** completada y registrada.
    - **11 nov, bloque A:** prevista.
    - Tiene además un feedback de prueba con dolor, ya leído.
  - **`entrenador1@demo.brotafit.invalid`** ("Demo · Lucía Entrenadora"): empleada de la demo de KPIs, con contraseña de prueba para probar el dashboard como employee.
  - Todo se borra con la limpieza de antes del go-live.

### 4.2 Clientes ✅

**Listado:** estadísticas (activos, nuevos este mes) y tabla de clientes.

**Alta de cliente** (`/clientes/nuevo`): crea **solo la ficha**, sin cuenta de acceso.

| Campo | Obligatorio |
|---|---|
| Nombre, apellido | ✅ |
| Sexo (Hombre / Mujer / Otro) | ✅ |
| Fecha de nacimiento | ✅ |
| Altura (cm), peso (kg) | ✅ |
| Fecha de inicio | ✅ |
| Email | ❌ Solo hace falta si el cliente va a usar la app |
| Comentarios (notas internas) | ❌ |

**Ficha del cliente** (`/clientes/[id]`):
- Datos personales y notas internas.
- **Acceso a la app** (opcional, decidido 2026-11-05): estado *sin acceso*, *invitado* o *activo*. Botones "Enviar invitación", "Reenviar invitación" y "Guardar email e invitar". Al invitar se crea la cuenta con rol `client` y se enlaza a la ficha.
  - No se puede invitar con un email de personal ni con uno ya enlazado a otro cliente.
  - Si el cliente ya ha entrado, no se reenvía.
- Plan activo con enlace a editar, botón "Nuevo plan" (preselecciona al cliente en el wizard) e historial de planes.
- **Adherencia** por plan: sesiones completadas / expiradas / pendientes y % de adherencia.
- **Feedback del cliente** (2026-11-08): lo que el cliente cuenta tras cada sesión desde la app (4.9).
  - Cada feedback muestra la sesión, si hubo dolor (resaltado en rojo, con la zona) y el comentario. Lo no leído lleva "Nuevo", y el botón "Marcar como leído" lo marca todo.
  - Solo aparece si el cliente tiene acceso a la app o ya ha dejado feedback.
- Eliminar cliente (solo admin).

Reglas: un cliente solo tiene un plan activo a la vez.

✅ **Estados y baja** ([`spec-kpis.md`](./spec-kpis.md) §8): estados Activo (con plan vigente), Inactivo (de alta sin plan vigente) y Baja. Cualquier miembro del personal da de baja (fecha y motivo obligatorios) y reactiva la misma ficha. Se guarda el historial de periodos de alta y baja. El borrado físico queda solo para el RGPD.

- **Decidido (2026-12-05):** un cliente cuyo plan aún no ha empezado sale como "Inactivo, sin plan vigente" hasta la fecha de inicio (coherente con los indicadores). En el historial, ese plan lleva la etiqueta "Próximo".

### 4.3 Empleados ✅

Solo el admin gestiona empleados; el employee puede ver el listado.

- Listado del personal con su rol y estado.
- Alta de empleado o admin: crea la cuenta y envía la invitación con diseño corporativo.
- Ficha: editar datos y rol, activar o desactivar, cambiar la contraseña y ver las sesiones asignadas.
- ⏳ Pendiente: ocultar al employee los botones que no puede usar (hoy los ve, pero el servidor los rechaza).
- Horas semanales disponibles por empleado (base del % de ocupación de los indicadores, `spec-kpis.md` §7.5).

### 4.4 Galería de ejercicios 🟡

- Catálogo en Supabase, ampliable desde la app. Hoy hay **238 ejercicios**: cadera (Maluc) 88, rodilla (Genoll) 59, core 50 y tobillo/pie (Turmell i peu) 41.
- Los primeros se importaron desde los Excel del cliente (script Python → SQL / CSV).
- **Filtros:** zona corporal, nivel, patrón de movimiento, grupo muscular, equipamiento, objetivo, nivel técnico y búsqueda por nombre.
- **Alta de ejercicio** (`/ejercicios/nuevo`): formulario completo. Los catálogos (por ejemplo, grupos musculares) se pueden crear al vuelo.
- **Campos:** nombre (catalán), nombre técnico, código, subpatrón, nivel 1-3, nivel técnico, progresión y regresión (FK a otro ejercicio), músculos secundarios, contraindicaciones, notas técnicas, errores comunes, zona, patrón, equipamiento y objetivo.
- **Pendiente:**
  - ⏳ Editar y borrar ejercicios desde la app.
  - ⏳ Imagen por ejercicio (Supabase Storage).
  - ⏳ Zona de hombro.
  - ⏳ Completar `regression_id` / `progression_id`. Mientras estén vacíos, el código usa el ejercicio base.
  - ❌ Vídeo (fase posterior).
- La galería es propiedad de Girona Activa: otro centro usaría la suya (o se le podría vender aparte).

**Selector de ejercicios (`ExercisePickerModal`)**, compartido por el wizard y la edición de planes:
- Modal a pantalla completa con los mismos filtros que la galería.
- Por ejercicio se configuran series, repeticiones, peso (opcional) y notas (opcional).
- El panel "En este día" muestra los ejercicios añadidos, con editar y eliminar.

### 4.5 Planes individuales ✅

**Wizard de creación** (`/planes/nuevo`), en 6 pasos:

| Paso | Contenido |
|---|---|
| 1. Cliente | Clientes activos. Se salta si se llega con `?client=uuid` |
| 2. Entrenador | Empleado asignado al plan |
| 3. Tipo | Individual o grupal (con elección de ciclo; ver 4.6) |
| 4. Nivel | 1 Regresión · 2 Base · 3 Progresión |
| 5. Parámetros | Fecha de inicio, hora, meses de duración, frecuencia semanal, días de la semana, duración por sesión (30 o 60 min) |
| 6. Calendario | Vista mensual; clic en un día abre el selector de ejercicios. La `×` roja quita una sesión. Guardar deja el plan activo |

**Edición de plan** (`/planes/[id]/editar`):
- Calendario mensual con estados de cada sesión: verde (completada), naranja (pendiente) y gris (expirada).
- Al pulsar un día se abre una hoja inferior con los ejercicios: añadir (con el selector), editar, eliminar y mover la sesión a otro día.

**Listado de planes**, con acceso a la edición de los activos.

### 4.6 Sesiones grupales ✅

El centro trabaja con **ciclos de 4 semanas** (20 días laborables). Cada día toca un bloque A, B o C. Cada bloque tiene ejercicios en **3 dificultades**: regresión, base y progresión.

**Plantillas de ciclo** (`/sesiones/plantillas`):
- Patrón mensual: cuadrícula de 4 semanas × 5 días; un clic cambia A → B → C.
- Franjas del día por día de la semana: hora, solapamiento y máximo de clientes (normalmente 6).
- Crear, editar, duplicar y eliminar plantillas. La "Plantilla estàndard" es la de por defecto y no se puede borrar.

**Nuevo ciclo** (`/sesiones/nuevo`):
1. Elegir la plantilla.
2. Fecha de inicio (cualquier día laborable), notas y ejercicios de A/B/C por dificultad.

Al guardar se generan las sesiones de los 20 días laborables, saltando fines de semana y festivos activos.

**Detalle del ciclo** (`/sesiones/[id]`):
- Pestaña **Ejercicios:** bloques A/B/C × 3 dificultades, con el selector con filtros.
- Pestaña **Planificación:** calendario de 4 semanas × 5 días. Cada franja abre un panel lateral para:
  - editar los ejercicios del bloque;
  - asignar el entrenador;
  - asignar clientes (máximo 6), cada uno con su dificultad.
  - Los festivos salen en gris, con un botón "Revertir".
- **Requisitos (octubre 2026):**
  - varias sesiones por día;
  - entrenador distinto por sesión;
  - poder cambiar el bloque de una sesión concreta;
  - máximo 6 clientes;
  - cada sesión grupal visible por separado en "Hoy".

**Listado de ciclos:** calendario de 4 semanas y estado (Activo / Próximo / Expirado).

**Plan grupal de un cliente** (wizard, tipo grupal): asigna al cliente a un ciclo con su nivel.
- Rotación A/B/C.
- Nivel 1 usa la regresión de cada ejercicio, nivel 2 la base y nivel 3 la progresión.

**Festivos** (`public_holidays`):
- Cargados de 2026 a 2027: nacionales, Cataluña y Sant Narcís (Girona).
- Cada festivo se puede desactivar (`is_active`), y el cambio manual queda protegido (`is_override`).
- `syncHolidaysFromApiAction(año)` carga un año desde la API Nager.Date, pero todavía no tiene interfaz (irá a Configuración).

### 4.7 Agenda del día y registro de sesión 🟡

**Hoy** (`/dashboard/hoy`):
- Sesiones del día, individuales y franjas grupales.
- Primero salen las del usuario conectado; el resto, agrupadas por entrenador.
- Estadísticas: total, completadas y pendientes.
- Las sesiones se muestran con su rango horario (07:00–08:00).
- **Feedback de clientes sin leer** (2026-11-08): arriba de la agenda, una fila por cliente con feedback pendiente. Los que marcan dolor salen primero, en rojo, y llevan a la ficha del cliente. Lo ve todo el personal; pendiente destacar los clientes del propio entrenador (spec P4).

**Registro de sesión** (`/dashboard/hoy/[sessionId]`):
- El entrenador va ejercicio a ejercicio desde la tablet: series, reps, carga (kg), RPE (1-10), RIR (0-10), comentarios y opción "Saltar".
- Colores: RPE verde ≤ 3, amarillo ≤ 6, rojo > 6. RIR al revés (rojo ≤ 2, amarillo ≤ 5, verde > 5).
- "Completar sesión" se activa cuando todos los ejercicios están guardados.
**Registro de clase grupal** (`/dashboard/hoy/grupo/[id]`, 2026-11-08):
1. **Pasar lista (obligatorio):** cada cliente apuntado se marca como "Vino" o "No vino", con un atajo "Todos han venido".
   - Se puede corregir después. Marcar como "No vino" a alguien con detalle registrado lo borra, y la pantalla avisa antes.
   - No se puede pasar lista de una sesión futura ni de una cancelada.
2. **Detalle por asistente (opcional):** por cada cliente que vino, los ejercicios del bloque en **su dificultad**, con series, reps, carga, RPE, RIR, nota interna y "Saltado". Se guarda ejercicio a ejercicio.
- En "Hoy", cada clase grupal lleva a esta pantalla y muestra "Pasar lista" o "N/M vinieron". Cuentan en los totales de completadas y pendientes.
- Aviso **"Clases grupales sin pasar lista"** con las de los últimos 7 días, para registrarlas a posteriori.
- "No vino" se guarda como un registro `absent`. Así "no vino nadie" se distingue de "no se pasó lista".
- Con esto, la asistencia, la racha y la adherencia de los clientes de ciclo se calculan en la vista de cliente y en los KPIs, igual que el RPE y el RIR frente al objetivo del ciclo.
- ⏳ **Planes grupales del wizard** (clientes con un plan de tipo grupal, en `plan_sessions`): siguen abriendo el registro individual, que no muestra sus ejercicios porque viven en el ciclo. Pendiente de decidir si se registran como las clases o si se unifican (deuda §5).

### 4.8 TrainWall — pantallas en sala 🟡

Módulo opcional. Diseño en `docs/arquitectura-pantallas.md` y propuesta comercial en `brota-ai-web/comercial/trainwall.html`.

- **Check-in** (`/dashboard/pantallas`): el entrenador elige el cliente o la clase, la sesión (sugerida por fecha) y la pantalla de destino. También puede finalizar la asignación.
- **Pantalla** (`/pantalla/[screenId]?token=…`): ruta pública protegida por un token no adivinable. Se actualiza en tiempo real (Supabase Realtime).
  - Sesión individual: tabla por bloques.
  - Sesión grupal: 3 columnas (regresión / base / progresión).
  - Sin sesión: reposo con el logo del centro.
- Hay 4 pantallas dadas de alta en la BD.
- **Pendiente:**
  - confirmar el número y el tamaño de las pantallas con Girona Activa, y comprar el hardware (monitor de 32" + Android TV box + Fully Kiosk);
  - decidir si "finalizar sesión" es manual o automático.

### 4.9 Vista de cliente (móvil) 🟡

**Especificación completa:** [`docs/spec-vista-cliente.md`](./spec-vista-cliente.md) (aprobada el 2026-11-06; orden de trabajo en su §9).

**Implementado (primera entrega, 2026-11-08):**
- Vista móvil con tema oscuro y barra inferior: Hoy · Calendario · Progreso · Perfil.
- **Hoy:** la sesión de hoy o la próxima, con la hora, el tipo (individual, o grupal con bloque), el entrenador y los ejercicios de su nivel. También las sesiones completadas este mes y la racha. Aviso para clientes de baja y estado vacío sin sesiones.
- **Calendario:** mes a mes, con el estado de cada día (hecha, no asistida, prevista, festivo, cancelada) y la lista de sesiones del día elegido.
- **Detalle de sesión:** los ejercicios previstos con las indicaciones del entrenador y, si está registrada, lo hecho (series, reps, carga, RPE, RIR o "saltado"). Sin notas internas.
- Muestra sesiones individuales, de plan grupal y de ciclo. Lee solo las vistas `mi_*`, con la sesión del cliente.
- La marca sigue fija, pero en un solo archivo (`lib/brand.ts`), que también usan el login de recuperación y su correo.

**Implementado (segunda entrega, 2026-11-08):**
- **Historial:** sesiones pasadas por mes y planes (actual y terminados).
- **Progreso:** sesiones del mes y del año, racha actual y récord, asistencia al plan vigente con la definición única de los KPIs y gráfico de sesiones hechas por mes (6 meses).
- **Perfil:** ficha en solo lectura, cambio de contraseña (pide la actual) y cerrar sesión.

**Implementado (feedback, 2026-11-08):**
- Tras una sesión, el cliente cuenta si ha tenido dolor (sí/no, con la zona opcional) y deja un comentario para el entrenador.
- Puede hacerlo o cambiarlo hasta 7 días después de la sesión, y ve si el entrenador ya lo ha leído.
- Hoy le recuerda la última sesión completada sin feedback.
- El personal lo ve en la ficha del cliente y en la agenda "Hoy", con el dolor resaltado, y lo marca como leído.
- Alimenta el indicador "Dolor reportado" (4.14).

**Pendiente:**
- **Marca configurable:** leer nombre, logo y color de `center_settings` en lugar de `lib/brand.ts`.
- **PWA:** instalable en la pantalla de inicio, sin notificaciones.
- **Ronda de QA** con un cliente individual, uno de plan grupal y uno de ciclo.
- Destacar en "Hoy" el feedback de los clientes del propio entrenador (spec P4).

**Hecho como requisito previo:**
- RLS por rol (BUG-002) y alta con acceso opcional (4.2).
- Con los KPIs: la vista `client_sessions`, `session_logs.training_session_id` y la tabla `center_settings` (solo con la zona horaria).
- **Acceso de lectura del cliente** (2026-11-08): el cliente lee solo sus datos a través de las vistas `mi_*`, sin notas internas y sin acceso a las tablas. Incluye sesiones individuales, de plan grupal y de ciclo, con los ejercicios de su dificultad. Helper `requireClient()` para sus acciones.

**v1 decidida:**
- Solo consulta, con feedback opcional (sin registrar pesos).
- Del entrenador, el cliente solo ve las indicaciones de cada ejercicio; las notas internas no.
- Pantallas:
  - Hoy;
  - Calendario;
  - Detalle de sesión;
  - Historial de sesiones seguidas;
  - Mi progreso;
  - Perfil.
- Los datos se le darán con vistas de solo lectura, sin columnas internas.
- La adherencia usa la definición única de los KPIs (`spec-kpis.md` §5.3).
- Un cliente de baja o sin plan vigente puede entrar y ver su historial, su progreso y su perfil en solo lectura, sin dejar feedback nuevo (spec P9).

### 4.10 Perfil del personal ✅

- Editar el nombre visible y subir foto (bucket `avatars`). El email se ve, pero no se edita.
- El nombre, el avatar y el rol se muestran en el pie del sidebar.

### 4.11 Panel ✅

`/dashboard`: estadísticas y accesos rápidos.

El admin ve además una franja con 4 indicadores clave del mes (clientes activos, churn, adherencia y alertas) y el enlace al panel de indicadores (§4.14).

### 4.12 Configuración del centro ⏳

Página `/dashboard/configuracion`, todavía sin crear:

| Sección | Quién |
|---|---|
| Festivos: listado con interruptor, alta de festivos locales y cierres, botón "Cargar festivos [año]" | employee y admin |
| Horarios del centro | employee y admin |
| Permisos por rol: qué puede hacer el employee (hoy fijo en `lib/auth/permissions.ts`) | solo admin |
| Marca y módulos: nombre, logo, color y módulos activos (`center_settings`) | solo admin |

### 4.13 Fases posteriores ⏳

Preparados en el modelo de datos de la spec de la vista de cliente, pero sin construir:
- **Informes del cliente:** evolución de RPE, RIR y carga por ejercicio. Las métricas del centro pasan al módulo de indicadores (§4.14).
- **Ranking:** con consentimiento del cliente (`ranking_opt_in`).
- **Comunidad.**
- **Nutrición:** para el prospecto Pragma Health Club.

### 4.14 Indicadores del centro (KPIs) 🟡

**Especificación completa:** [`docs/spec-kpis.md`](./spec-kpis.md) (aprobada el 2026-11-06; implementación en su §15). Falta la ronda de QA.

Panel en `/dashboard/indicadores`, **solo para el admin** (permiso `indicadores.ver`, con el employee en `false`). Responde a los KPIs que pide Girona Activa.

- **v1:** todos los indicadores se implementan aunque hoy salgan vacíos, con estados vacíos explícitos.
  - Clientes por estado.
  - Altas (nuevas y reactivaciones) y bajas con su motivo.
  - Churn mensual y retención (renovación en 14 días).
  - Adherencia del centro.
  - Ocupación grupal por franja y ocupación por entrenador (horas asignadas ÷ horas semanales).
  - Tabla de entrenadores.
  - Progreso de los clientes: progresión de carga, RPE y RIR frente al objetivo de la semana del ciclo, y dolor reportado.
  - Alertas para actuar: inactivos hace más de 30 días, planes que terminan sin renovar y adherencia baja.
- **Uso:**
  - Periodo mensual (mes, trimestre, año y últimos 12 meses), con comparativa frente al periodo anterior o al mismo periodo del año anterior.
  - Objetivos editables con semáforo.
  - Filtros por entrenador y tipo de plan.
  - Exportación a CSV.
  - Escritorio y tablet; en móvil, una columna.
- **Datos nuevos:**
  - Historial de periodos de alta y baja (`client_periods`) y motivos de baja.
  - Fin efectivo del plan y estado `cancelled`; entrenador obligatorio en el plan.
  - Horas semanales del empleado y duración de las sesiones grupales.
  - Objetivos de los KPIs y de las 4 semanas del ciclo.
- **Datos de prueba:** script de demo determinista (12 meses y escenarios) en el proyecto de Supabase actual. Antes del go-live se limpian todos los datos de prueba.
- **Dependencias compartidas con la vista de cliente:**
  - ✅ vista `client_sessions`;
  - ✅ `client_feedback`: desde el 2026-11-08 el indicador **"Dolor reportado"** muestra el % de sesiones con feedback que marcaron dolor, con filtros y comparativa;
  - ✅ registro de clases grupales (2026-11-08): la asistencia, la adherencia y el RPE/RIR de los grupales se llenan a medida que el personal pasa lista y registra el detalle.
- **Fuera de la v1:** leads (CRM fase 1, §4.15), indicadores económicos (fase 2), resumen con IA e informe en PDF.

### 4.15 CRM: leads de la web 🟡

**Especificación:** [`docs/spec-crm.md`](./spec-crm.md) (aprobada el 2026-11-08; orden de trabajo en su §13).

**Fase 1:** los contactos que llegan por el formulario de la web del centro se ven en la app.
- **Entrada:** la función de Netlify de la web envía cada lead a `/api/leads`, firmado con HMAC, y sigue escribiendo en Notion hasta que el propietario decida retirarlo (doble envío). Hasta el go-live envía al preview de `dev`, que usa la misma BD. Los leads antiguos de Notion no se importan. Si BrotaFit no responde, hay 3 intentos y un script de reenvío desde Netlify Forms, sin duplicados.
- **Datos:** contacto, canal ("cómo nos ha conocido"), respuestas del formulario tal como las ve la persona, origen, fecha y prueba del consentimiento RGPD. Sin consentimiento no se guarda.
- **Pantallas:** menú "CRM" con contador de no vistos → Leads. Listado con filtros (periodo, visto, canal, respuesta, búsqueda y spam) y detalle con llamar, WhatsApp y email, nota interna, marcar como spam y borrar. Se señalan los duplicados ("Ha escrito N veces", "Ya es cliente").
- **Permiso:** `leads.gestionar`, solo admin por defecto. La tabla solo es accesible desde el servidor.
- **Marca blanca:** contrato de entrada genérico; las preguntas y los canales llegan como datos.
- **Fase 1.1 (2026-11-11, `spec-crm.md` §16 y §17):**
  - **Alta manual** ("Nuevo lead", solo admin) para quien se interesa en el propio centro: mismas preguntas y canales que la web (sacados de los leads recibidos), casilla de consentimiento obligatoria, comentario a la nota interna; entra como visto y se marca "En el centro".
  - **Estado del lead:** Nuevo, Contactado, Sin contestación, Entrenamiento iniciado y No convertido (pedido por Girona Activa). Se cambia con un desplegable en cada fila del listado o en el detalle, y queda quién y cuándo lo cambió; filtro por estado en el listado.
- **Después (fase 2):** seguimiento de llamadas (incluidos los contactos fallidos), conversión a cliente, quién lo atendió, indicadores de leads y alertas por tiempo en un estado.
- **Hecho (2026-11-08):** tabla `leads` (solo accesible desde el servidor), permiso `leads.gestionar`, entrada `/api/leads` y las pantallas (menú CRM con contador, listado con filtros y detalle con contacto, nota, spam y borrado), con sus tests.
- **Hecho (2026-11-09):** web de Girona Activa conectada y en producción. Cada envío del formulario de `gironaactiva.com` llega a Notion y a BrotaFit (preview de `dev`, misma BD), con campo trampa antispam y logs sin datos personales. Secreto configurado en Vercel y Netlify. Probado con un envío real que aparece en CRM → Leads. Detalle y diferencias con la spec en `spec-crm.md` §15.
- **A tener en cuenta:** Akismet (antispam de Netlify) puede marcar un lead real como spam y entonces no llega a ningún sitio; hay que revisar de vez en cuando la carpeta de spam de Netlify Forms. Para usar el script de reenvío hay que rotar antes el secreto, porque no se puede leer en ningún sitio.
- **Pendiente:** ronda de QA, revisar la vista móvil y revisión legal con Girona Activa de los datos de los leads (conservación, datos de salud, encargado del tratamiento y política de privacidad de la web, que no menciona BrotaFit). En el go-live, cambiar `BROTAFIT_LEADS_URL` en Netlify a producción; retirar Notion cuando lo decida el propietario.

---

## 5. Requisitos transversales

- **Seguridad:**
  - Toda Server Action comprueba la sesión y el rol (`requireStaff()` / `requirePermission()`; `requireClient()` en las del cliente) antes de tocar datos.
  - Solo dos acciones son públicas a propósito: el token de las pantallas de TrainWall y "Olvidé mi contraseña" (respuesta siempre igual y límites de envío). La entrada de leads (`/api/leads`, §4.15) es la tercera, autenticada con firma HMAC.
  - RLS por rol en todas las tablas (BUG-002). El cliente no lee tablas: solo sus vistas `mi_*`, que filtran por su cuenta y no tienen notas internas.
  - Las claves secretas nunca llegan al navegador.
- **Privacidad:**
  - Las notas internas solo las ve el personal.
  - Los datos de salud (datos físicos y el dolor del feedback) solo los ven el propio cliente y el personal. Nunca salen en exportaciones fuera de la sección de bajas ni en el ranking.
- **Tema:** el dashboard usa fondo oscuro con naranja `#FF914D` como color primario.
- **Base de datos versionada:** los cambios de esquema van en `supabase/migrations/`.
- **Sin dependencias de un solo centro nuevas:** no se añaden más textos ni datos de Girona Activa fijos (ver marca blanca, §1).
- **Deuda conocida:**
  - Las sesiones individuales siguen en `plan_sessions`. Solo los ciclos grupales usan `training_sessions`; la unificación está a medias. Las filas individuales copiadas a `training_sessions` en octubre no se mantienen. Decisión pendiente: terminarla o renunciar a ella.
  - Hay dos tipos de cliente grupal: los apuntados a franjas de un ciclo (`training_session_clients`) y los que tienen un plan grupal del wizard (`plan_sessions`). Los segundos no tienen todavía un registro que muestre sus ejercicios (4.7).
  - Marca de Girona Activa fija en el login, `/auth/set-password`, el sidebar del dashboard y los correos de invitación (`clients.ts`, `employees.ts`). La vista de cliente, la recuperación de contraseña y su correo ya la leen de `lib/brand.ts`.
  - El menú dice "Empleats" (en catalán).
  - El asistente de planes (`planes/nuevo/wizard.tsx`) usa tarjetas claras y avisa de los errores con `alert()`; la página 404 es la genérica de Next, en blanco.
  - La fecha de la agenda "Hoy" del dashboard sale como "Domingo, 8 De Noviembre De 2026" (mayúscula en cada palabra).
  - El estado de los planes no es fiable: un plan sigue `active` después de su fecha de fin. Los indicadores calculan la vigencia con las fechas (`spec-kpis.md` §5.2).

---

## 6. Roadmap

### Antes del go-live (MVP)
- [x] Vista de cliente v1: acceso de lectura, 6 pantallas y feedback (2026-11-08)
- [x] Recuperar contraseña desde el login (2026-11-08)
- [ ] Vista de cliente: marca desde `center_settings`, PWA y ronda de QA
- [x] Registro de clases grupales: pasar lista y detalle opcional (2026-11-08)
- [ ] Registro de los planes grupales del wizard (`plan_sessions` de tipo grupal)
- [ ] Página de Configuración (festivos y permisos como mínimo)
- [ ] Imágenes de ejercicios y edición de ejercicios
- [ ] Zona de hombro en la galería
- [ ] Ocultar al employee las acciones sin permiso
- [ ] Limpiar la BD de todos los datos de prueba, incluida la demo de indicadores, conservando los catálogos (`spec-kpis.md` §11.4)
- [ ] Proyecto de Supabase de pruebas (`brotafit-dev`) para probar las migraciones (opcional; de momento no se crea)
- [ ] Planes de pago de Vercel (Pro) y Supabase (Pro, con backups) antes del uso comercial
- [ ] DNS `app.gironaactiva.com`, merge `dev` → `main` y tag `v1.0.0`

### Gestión del centro: KPIs y CRM (por fases, decidido 2026-11-06)
Panel solo para el admin con los indicadores que pide Girona Activa (`input-negocio-GA/`). Especificación: [`docs/spec-kpis.md`](./spec-kpis.md).
1. [ ] **KPIs v1** (§4.14): indicadores de clientes, retención, asistencia, ocupación, entrenadores y progreso, con alertas. Incluye registrar los datos que hoy no existen: baja de cliente con fecha y motivo, estados Activo / Inactivo / Baja, horas de los empleados y el script de datos de demo.
2. [ ] **CRM fase 1, leads** (§4.15, [`spec-crm.md`](./spec-crm.md)): todos los contactos que llegan por la web quedan registrados en BrotaFit y se ven en la app (integración con el formulario web, que también es nuestro). Va justo después de los KPIs v1.
   - [x] Entrada, pantallas y web de Girona Activa conectada en producción (2026-11-09). Falta la ronda de QA y la vista móvil.
   - [ ] Revisar con Girona Activa los temas legales de los datos de los leads: plazo de conservación, datos de salud en las respuestas, encargado del tratamiento y política de privacidad (`spec-crm.md` §10.3).
   - [ ] **CRM fase 2:** seguimiento de cada contacto (incluidos los contactos fallidos), conversión a cliente, quién lo atendió, indicadores de leads y **alertas** para los leads que llevan un tiempo en un estado (retomar el contacto o enviar promociones; pedido por Girona Activa el 2026-11-11) (`spec-crm.md` §11).
3. [ ] **KPIs fase 2, económicos:** facturación, gastos, ticket medio y LTV. Antes hay que definir cómo se registran los ingresos en la app (por ejemplo, la cuota por plan).

### Mejoras de producto (backlog; incluye el antiguo `FASE2.md`)
| Área | Mejora |
|---|---|
| Planes | Duplicar el plan anterior como base de uno nuevo; sugerencias de ejercicios a partir del plan anterior |
| Planes | Cambiar los días de la semana de todo el plan a la vez (por ejemplo, de L/X a M/J) |
| Planes | Arrastrar sesiones en el calendario de edición (drag & drop) |
| Planes | Al crear un plan, replicar los ejercicios de un día o de una semana al resto |
| Planes | Pulsación larga en el calendario del wizard para borrar una sesión (alternativa móvil a la `×`) |
| Galería | Vídeo por ejercicio |
| Galería | Vista visual por zona corporal (clic en el cuerpo → ejercicios) |
| ~~Clientes~~ | ~~El cliente cambia su contraseña desde la app~~ ✅ hecho en Perfil (2026-11-08) |
| Clientes | Destacar en "Hoy" el feedback de los clientes del propio entrenador (spec P4) |
| Clientes | Falta justificada: que el entrenador marque una ausencia como justificada para no romper la racha del cliente (spec P1) |
| Informes | Gráficos de evolución de RPE, RIR y carga por ejercicio |
| Calidad | Tests automáticos e2e con Playwright: acceso por rol y 7 flujos críticos hechos (19 tests, 2026-12-05); falta GitHub Actions ([`qa-automatico.md`](./qa-automatico.md)). Vitest para el calendario |

### Si se vende a más centros
- [ ] Marca blanca: `center_settings`, textos y correo parametrizados, una instancia por centro

### Fuera de alcance por ahora
- ❌ App nativa (iOS / Android): la vista de cliente es web móvil
- ❌ Notificaciones push
- ❌ Multi-idioma de la interfaz
- ❌ Integración con wearables o apps de fitness
- ❌ Registro de pesos por parte del cliente (v1 solo consulta y feedback)

---

## 7. Cómo se mantiene este documento

- **Cada commit `feat:` actualiza este FRD en el mismo commit:**
  - cambiar el estado del módulo;
  - describir la funcionalidad;
  - mover del roadmap a "implementado".
- Las ideas nuevas van al roadmap (§6), no a archivos sueltos.
- Una funcionalidad grande tiene su propia `docs/spec-<tema>.md`, enlazada desde su módulo.
- Al cambiar de versión, se añade una fila en §8.

---

## 8. Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 1.0 | 2026-08-14 | Primera versión (organizada por perfiles) |
| 1.1 | 2026-08-14 | Estrategia de ramas y versionado; modal de ejercicios |
| 2.0 | 2026-11-06 | Reorganizado por módulos. Incluye lo hecho de agosto a noviembre: entrenador asignado, agenda "Hoy" y registro con RPE/RIR, adherencia, ciclos de 4 semanas con plantillas, franjas y 3 dificultades, festivos, TrainWall, empleados, roles admin/employee/client con RLS (BUG-002) y alta de cliente con acceso opcional. Integra `FASE2.md` en el roadmap |
| 2.1 | 2026-11-06 | Módulo 4.14 Indicadores del centro (KPIs) especificado en `spec-kpis.md`: estados del cliente y flujo de baja (4.2), horas de los empleados (4.3), franja en el Panel (4.11). Roadmap de gestión del centro por fases: KPIs v1 → CRM fase 1 (leads) → KPIs económicos |
| 2.2 | 2026-11-06 | 4.9 Vista de cliente: spec aprobada y puesta al día tras BUG-002, BUG-003 y los KPIs |
| 2.4 | 2026-11-08 | 4.7 Registro de clases grupales: pasar lista (con estado `absent`) y detalle opcional por asistente; aviso de clases sin pasar lista en "Hoy" |
| 2.3 | 2026-11-08 | 4.9 Vista de cliente v1 construida: acceso de lectura con vistas `mi_*`, Hoy, Calendario, Detalle, Historial, Progreso y Perfil (con cambio de contraseña) y feedback tras la sesión. 4.1 Recuperar contraseña desde el login y textos del login en castellano. 4.2 y 4.7 feedback del cliente para el personal. 4.14 indicador "Dolor reportado". §5 seguridad y privacidad del cliente. Datos de prueba de la vista de cliente |
| 2.5 | 2026-11-08 | 4.15 CRM fase 1 (leads de la web) especificado en `spec-crm.md`, en borrador. Roadmap: el seguimiento de los contactos pasa a la fase 2 del CRM y se añade la revisión legal de los datos de los leads |
| 2.7 | 2026-11-11 | 4.15 CRM fase 1.1: alta manual de leads y estado del lead (Nuevo, Contactado, Sin contestación, Entrenamiento iniciado, No convertido). Roadmap: alertas de seguimiento en la fase 2 del CRM |
| 2.6 | 2026-11-09 | 4.15 CRM fase 1: web de Girona Activa conectada y en producción (doble envío a Notion y BrotaFit, honeypot, Node 22 y script de reenvío), secreto en Vercel y Netlify y prueba real de extremo a extremo. Avisos sobre el spam de Akismet y el secreto no recuperable |
