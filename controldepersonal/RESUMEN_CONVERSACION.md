# Resumen de Conversación y Cambios — Control de Personal (Caja de Salud de Caminos y R.A.)

Rama de respaldo: `respaldo-personal`

## Reglas y Funcionalidades Implementadas

### 1. Bajas Médicas y Vacaciones (Personal por Ítem y Laboral)
- **Certificado de Incapacidad Temporal (Baja Médica):** actualización de opciones (`Primera Baja` / `Baja Continua`, `Enfermedad 75%` / `Maternidad 90%` / `Riesgo Profesional 90%`) y flujo de registro.
- **Vacaciones (`ITEM`):**
  - Regla de acumulación máxima de **2 años** (saldos anteriores a 2 años se anulan automáticamente).
  - Solicitud de **medio día (0.5)** en la mañana o en la tarde/noche.
  - Eliminación del campo innecesario de **N° de Folio** en solicitud.
  - Validación para no permitir solicitar más días que el saldo disponible.
- **Portales por modalidad (`ITEM`, `LABORAL`, `CONSULTOR`):**
  - Identificación visible de la modalidad en **Inicio** (`/home`) y **Mi File Personal** (`/mi-file`).
  - Ocultamiento de *Mis Vacaciones* para `LABORAL` y de *Vacaciones* / *Baja Médica* para `CONSULTOR`.
  - Eliminación del botón *Ver Subidos y Faltantes* en **Mi File Personal** (`mi-file.component.ts`).

### 2. Consultores y Contratos Modificatorios
- En **Mi File Personal** (`mi-file.component.ts`), la tabla **Contratos del Personal** muestra **Modificatorios** en lugar de *Adendas* cuando el funcionario es `CONSULTOR`.
- En **Adendas y Modificatorios** (`adendas.component.ts`, `adendas.routes.ts`, `contratos.routes.ts`):
  - El modal de **Nuevo Contrato Modificatorio** filtra únicamente contratos de Consultor (`X/2 mod.`) y adapta etiquetas/botones.
  - El backend valida y bloquea registrar más de **2 contratos modificatorios vigentes** por contrato de consultoría.
- En **Contratos** (`contratos.component.ts`), se eliminó el selector redundante *Tipo* dejando las píldoras de **Modalidad** y el filtro **Vence**.

### 3. Gestor Nacional y Regionales
- **API de Regionales** (`backend/src/routes/regionales.routes.ts`, montada en `backend/src/server.ts`): creación, edición y activación/desactivación exclusiva para el usuario `gestor`.
- **Usuarios por Regional** (`backend/src/routes/usuarios.routes.ts` y `frontend/src/app/pages/usuarios.component.ts`):
  - Pestaña **Regionales** dentro de **Usuarios del Sistema** solo visible para `gestor`.
  - Regla de **máximo 1 usuario activo por rol en cada regional** (solo `gestor` crea usuarios para regionales; los administradores regionales crean usuarios `Empleado` para sus funcionarios).
- **Limpieza de regionales de prueba:** eliminadas `El Alto`, `Hospital Obrajes Calle 14`, `Policonsultorio` y `Policonsultorio El Alto` (quedan 10 regionales activas en `backup_controldepersonal.sql`).

### 4. Diseño UI (Tarjetas KPI)
- Nuevas tarjetas KPI unificadas (`.kpi-card` en `frontend/src/styles.scss`) con ícono circular, etiqueta clara y número grande, compatibles con **Modo Día** y **Modo Noche**, aplicadas en `dashboard.component.ts`, `contratos.component.ts`, `adendas.component.ts`, `bajas-medicas.component.ts`, `file.component.ts` y `mi-file.component.ts`.

## Base de Datos Incluida
- `backup_controldepersonal.sql`: respaldo completo de PostgreSQL (`controldepersonal_pg`, puerto `5434`) generado con `pg_dump --clean --if-exists`.
- Para restaurar:
  ```bash
  psql -h 127.0.0.1 -p 5434 -U postgres -d controldepersonal_pg -f backup_controldepersonal.sql
  ```
