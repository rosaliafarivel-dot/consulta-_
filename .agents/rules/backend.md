---
trigger: glob
globs: "**/backend/src/**/*.js, **/backend/prisma/**/*, **/backend/seed/**/*, **/backend/scripts/**/*"
description: "Reglas del backend Express + Prisma + PostgreSQL de INTEGRA."
---

# Reglas de backend (`backend/`)

Contexto: `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/BUSINESS_RULES.md`, `docs/TRAZABILIDAD_DOCUMENTAL.md`.

- **Estructura:** `src/modules/<dominio>/{*.routes,*.controller,*.service}.js`. Solo el service habla con Prisma (`config/prisma-client.js`). Los routers se montan en `src/app.js`; respeta el orden (el router anidado `/api/empresas/:empresaId/cotizaciones` va antes de `/api/empresas`).
- **Respuestas:** éxito `{ data }`; error con `ApiError` y `asyncHandler` → `{ error:{code,message} }`. No filtrar mensajes internos al cliente.
- **Auth:** rutas internas con `authJwt` (+ `requireRole` o permisos por recurso). Las rutas del portal usan `acceso.autenticarPeticion` + `limitarEmpresa`; el alcance viene de la identidad del token, nunca del body/params (`empresaId`). Las acciones ocultas en UI deben estar protegidas en la API.
- **Validación:** normalizar y validar JSON de entrada con whitelist (modelos: `odontologia.service.js`, `fichas-especialidad/fichas.service.js`) o `zod`.
- **Prisma:** modelos PascalCase con `@@map`; estados `String` (único enum: `EstadoDocumentoEmitido`); importes `Decimal`. Registros financieros/documentales con `onDelete: Restrict` y estado lógico, no borrado físico. Múltiples escrituras relacionadas en `$transaction`; operaciones de decisión idempotentes (clave única).
- **Migraciones:** crear con `prisma migrate dev --name …`; **nunca editar una migración ya aplicada/commiteada**, **nunca** `migrate reset` ni `--accept-data-loss` sobre datos existentes. Si el dato debe sobrevivir a un reset, añadir semilla en `seed/seed.js`. Tras tocar el esquema: `npx prisma generate`.
- **Cotizaciones:** no cambiar fórmulas (10 %, 3 %, SMN 3.300, mora UFV, interés `/360`, multa 10 %, sanción 1 %/mes) sin ejemplos reproducibles y aprobación. Reutilizar `calcularAporte`, `services/liquidacion-portal.js` y los redondeos existentes.
- **PDF oficiales:** emitir con el motor `modules/trazabilidad-documental` (`documentos.emitir` / `documentos.enviar`); prohibido emitir sin registro, UUID, QR, SHA-256, versión y expediente. Registrar el tipo en el inventario y en su prueba de arquitectura.
- **Multi-sede:** respetar `establecimientoId` de sesión y los filtros `sede-afiliacion`/`regional-afiliacion`; no asumir que los IDs enteros coinciden entre servidores.
- **Cron/arranque:** los schedulers viven en `server.js`/`mora.scheduler.js`; no registrar tareas nuevas en módulos sin aviso.
- **Logs:** no registrar contraseñas, hashes, tokens, documentos de identidad ni datos clínicos.
- **Restricciones de la IA:** no ejecutar scripts de datos (`db:restaurar`, `seed*`, `demo:*`, importadores) ni conectar a producción sin autorización explícita.
