# Base de datos

> Verificado el 2026-12-09 (`backend/prisma/schema.prisma`, `backend/prisma/migrations/`). No se leyó ninguna base real.

## Datos generales
- PostgreSQL + Prisma 5. Esquema: 6.412 líneas, **276 modelos**, **1 enum** (`EstadoDocumentoEmitido`: VIGENTE, SUSTITUIDO, ANULADO). Archivo auxiliar `backend/prisma/inventario-institucional.prisma`.
- **102 migraciones** en `backend/prisma/migrations/` (de `20260911180053_fase0_fundaciones` a `20261208140000_validacion_planillas_sigep_metadatos`).
- Instancia local del proyecto: puerto 5433, BD `integra` (`scripts/iniciar-local.ps1`). Respaldo demo: `backend/demo/base-compartida.manifest.json` (SHA-256 y conteos; ver `docs/BASE-COMPARTIDA.md`). Las credenciales demo están en `backend/demo/accesos-demo.json`: **no copiarlas a documentación**.

## Convenciones
- Modelos PascalCase mapeados a tablas `@@map("snake_case")`; en código JS los campos van en camelCase.
- Prefijo de columna por tabla vía `@map` en los modelos históricos (`pls_`, `dap_`, `mca_`, `lqm_`, `spl_`, `nav_`, `nca_`, `ipc_`, `cvp_`, `cuc_`, `blm_`, `ufv_`…). **Los modelos recientes de gestión de planillas y portal no usan prefijo** (`DeclaracionGestion`, `AccesoPortal`…, con `id String @default(uuid())`). No asumir uniformidad.
- Estados como `String` con constante en código; única excepción el enum de documentos.
- Importes: `Decimal(14,2)`; UFV `Decimal(14,6)`.
- JSON de entrada se normaliza con whitelist en el service (modelos: `odontologia.service.js`, `fichas-especialidad/fichas.service.js`).
- Auditoría: middleware `auditoria`; `sede` en sesión.

## Dominios y modelos clave (Cotizaciones/Mora/Portal)
| Dominio | Modelos (tabla) | Notas |
|---|---|---|
| Planillas | `PlanillaSalarios` (`planillas_salarios`), `DetalleAporte` (`detalles_aporte`) | Único `[empresaId, periodoGestion, periodoMes]`; tipos `ACTIVO_10`, `PASIVO_3`, `DIFERENCIA_SMN`; estados BORRADOR/PRESENTADA/OBSERVADA/APROBADA; `codigoTramite`, `portalDatos`, `versionPortal` |
| Matriz | `MatrizControlAportes` | Estados PENDIENTE/VIGENTE/EN_MORA/EN_CONVENIO/COACTIVO; 1-1 con planilla |
| Mora | `LiquidacionMora`, `SancionPlanilla`, `CotizacionUfv`, `BloqueoMora`, `NotificacionMora`, `CorteMora`/`PeriodoCorteMora` (tablas `mora_cortes`, `mora_cortes_periodos`), `CongelamientoMora`/`PeriodoCongelamientoMora` | Histórico y congelamiento inmutables (docs/mora-2026.md) |
| Cobranza | `NotaAviso`, `NotaCargo` (recargo 3 %), `InformeCoactivo`, `ConvenioPago`, `CuotaConvenio` | Correlativos únicos |
| Gestión (ventanilla) | `DeclaracionGestion`, `DocumentoGestion`, `VerificacionGestion`, `DecisionGestion`, `ReciboGestion`, `EventoGestion` (`gestion_*`) | `onDelete: Restrict`; `DocumentoGestion` único `[declaracionId,tipo,sha256]`; `DecisionGestion.claveOperacion` única (idempotencia) |
| Portal | `AccesoPortal` (`portal_accesos`), `SincronizacionPortal`, validación (`portal_planilla_validacion`, `…_evento`) | `passwordHash` bcrypt |
| Trazabilidad | `ExpedienteDocumental`, `DocumentoEmitido` (`expedientes_documentales`, `documentos_emitidos`) y eventos | Triggers protegen identidad/huella/PDF |
| Representante pagador | migración `20261204150000_gestion_representante_pagador` | |

> Una copia de modelos extraída de `ESTADO_ACTUAL_SISTEMA.md` (13-nov) puede estar desactualizada; la fuente es `schema.prisma`.

## Otros dominios (alto nivel)
Identidad y seguridad (`Usuario`, `Rol`, módulos/permisos, API tokens), sedes (`Establecimiento`, catálogos de sede), afiliación (`Persona`, `Afiliacion`, `Empresa`, relaciones familiares, padrón y padrón legado), consulta/reservas/fichas, clínico (historia clínica, internación, emergencias, quirúrgico, laboratorio, imagenología, UTI, vacunación, odontología, banco de sangre, epidemiología), farmacia/almacenes/farmadoc/inventario institucional, activos, vehículos/ambulancias/cafetería, RRHH/incapacidades. **[POR CONFIRMAR]** relaciones detalladas de cada dominio; ejecutar `npx prisma format`/inspección del esquema antes de modificar.

## Migraciones y entornos
- Producción/compartido: `npx prisma migrate deploy` (`npm run prisma:deploy`). Desarrollo: `prisma migrate dev`.
- `iniciar-local.ps1` ejecuta además `prisma db push --skip-generate` porque el esquema tiene "modelos recientes sin migración versionada" → **existe riesgo de deriva esquema↔migraciones [POR CONFIRMAR qué modelos]**.
- Nunca `migrate reset` ni `--accept-data-loss` en bases con datos; todo lo nuevo requiere semilla (`backend/seed/seed.js`) si se debe sobrevivir a un reset.
- Alerta de estado: en la instancia local (`127.0.0.1:5433`), `npx prisma migrate deploy` reportó `P3009` por la migración fallida `20261128200000_cotizaciones_portal_mora` (iniciada `2026-12-07 14:44:30 UTC`), lo que bloquea la aplicación automática de `20261208140000_validacion_planillas_sigep_metadatos` hasta resolverla.

## Scripts de datos (`backend/package.json`)
`db:restaurar`, `db:exportar`, `seed*`, `demo:migrar-csc`, `rrhh:*`, `farmadoc:*`. Algunos son destructivos o escriben datos: no ejecutar sin autorización.
