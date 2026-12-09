# Reglas de negocio

> Verificado en código el 2026-12-08 salvo marca **[POR CONFIRMAR]**. Normativa citada por el proyecto: Ley 924, D.S. 25714, Ley 2434, R.A. ASUSS 035/2026. Este documento no valida la normativa, solo describe lo implementado/documentado.

## 1. Aportes patronales
Implementación: `backend/src/modules/cotizaciones/cotizaciones.service.js` (`calcularAporte`, `TIPOS_PLANILLA`, `SMN_VIGENTE_DEFECTO = 3300`), `backend/src/services/liquidacion-portal.js`.

| Regla | Valor en código |
|---|---|
| Tipos de planilla | `ACTIVO_10`, `PASIVO_3`, `DIFERENCIA_SMN` |
| Aporte activo | 10 % de `totalGanado` (`aporteBase10`) |
| Aporte rentista/pasivo | 3 % (`esRentistaPortal ? 0.03 : 0.10`) |
| Nivelación SMN | Si `haberBasico < 3300` (activos, no rentistas): `diferenciaSmn = 3300 − haberBasico`; `aporteDiferencia10 = diferenciaSmn × 0.10` |
| Total trabajador | `aporteBase10 + aporteDiferencia10` (ej. HB 2.500 + bonos 1.000 → TG 3.500 → 350 + 80 = **430,00**) |
| Redondeo | `toFixed(2)` / `redondear` por línea |
| Jornada derivada | `horasDia = 4` si `hb < 3300` y no rentista, si no 8 (`cotizaciones.service.js`) |

> [!IMPORTANT]
> `AGENTS.md` fija estas fórmulas como regla institucional. No cambiarlas sin ejemplos reproducibles y aprobación. `SMN_VIGENTE_DEFECTO` está codificado como constante; **[POR CONFIRMAR]** si debe variar por período.

## 2. Mora y recargos
Implementación: `liquidacion-portal.js`, `cotizaciones.service.js` (`liquidarMora`, `calcularMulta…`), `cotizaciones/detalle-mora.service.js`, `mora-periodos.js`, `feriados-mora.js`, `mora.scheduler.js`, `backend/src/services/ufv.service.js`.

- Actualización: monto × (UFV pago / UFV vencimiento).
- Interés de mora: aporte actualizado × (tasa anual / **360**) × días. Tasa por defecto `0.0999` (env `TASA_INTERES_ANUAL_MORA`).
- Multa sobre interés: **10 %** del interés.
- Sanción por presentación tardía (`SancionPlanilla`): `totalAporte × 0.01 × mesesAtraso` (1 % por mes).
- Gastos judiciales: **3 %** de (aportes devengados + actualizaciones), se habilita con la Nota de Cargo.
- Discrepancia a conocer: `AGENTS.md`/`ESTADO_ACTUAL_SISTEMA.md` mencionan `/365`; el código usa `/360`.
- UFV: tabla `CotizacionUfv`; sincronización BCB (cron día 10, 02:00; verificación al arrancar; `POST /api/cotizaciones/ufv/sync`, `GET /ufv/hoy|:fecha`, estos sin `authJwt`).
- Corte diario por empresa a las 00:05 `America/La_Paz` y al iniciar el backend (`docs/mora-2026.md`). Histórico en `CorteMora`/`PeriodoCorteMora`; congelamiento jurídico inmutable.
- Período original y fecha de ingreso en mora se conservan separados (enero entra en marzo, febrero en abril, según vencimiento).

## 3. Cobranza coactiva y convenios
- Cadena: Nota de Aviso (plazo 10 días) → Nota de Cargo (recargo 3 %) → Informe Coactivo (espera de 10 días hábiles desde la Nota de Cargo). Correlativo de informes `CSC/DGE/DNAF/DS/COT/ITC…` (`correlativo-informe-coactivo.js`).
- Acceso: `rolesMora = ['admin','cotizaciones','juridica']` (`cotizaciones.routes.js`). Congelamiento jurídico: administración o jurídica.
- La API rechaza acceso patronal y envío externo de la etapa de Informe Coactivo (`docs/mora-2026.md`).
- Convenios (`ConvenioPago`): tasa mensual por defecto 1 %; amortización `(Total×0.01)/(1−(1.01)^−n)`; cuota inicial mínima y plazo máximo documentados como 30 % y 60 cuotas (`ESTADO_ACTUAL_SISTEMA.md` en la raíz) — **[POR CONFIRMAR]** validación en código (`crearConvenio`). Hay habilitaciones de planillas por convenio (`/convenios/habilitaciones-planillas`) y resolución por incumplimiento.
- Bloqueo preventivo de salud (`BloqueoMora`, `soloEmergencias = true` por defecto). En el Portal, `bloquearSiProcesoCoactivo` impide autogenerar, declarar y previsualizar liquidación cuando hay proceso coactivo activo.

## 4. Portal del Empleador
Implementación: `cotizaciones.routes.js` (`portalEmpleador`), `gestion-planillas/*`, `validacion-planillas/*`, `portal-empleador-periodos.service.js`.
- Acceso con N° patronal o NIT; cambio de contraseña obligatorio en primer ingreso (`debeCambiarPassword`); bcrypt 12 rondas al cambiar; JWT 8 h.
- Correlatividad mensual: períodos sugeridos y detección de mora (`periodos-sugeridos`).
- **Segmento Público vs Privado** (`tipoEmpleador`: `PUBLICO` | `PRIVADO`): empresas públicas pasan por validación/convalidación de planilla salarial (escenarios SIN_PLANILLA, OBSERVADA, VIGENCIA_PERDIDA, REVALIDACION_REQUERIDA, VALIDADA) contra Afiliaciones; las privadas conservan el ciclo digital sin Excel obligatorio (`docs/PORTAL-PUBLICO-Y-RECTIFICACIONES.md`, `docs/segmentacion-portal-empleador.md`).
- Rectificación: una declaración OBSERVADA se corrige con control de versiones e historial (`DeclaracionGestion.revision`; migración `20261207120000`); la versión previa de PDF se conserva como "sustituido".
- Código de trámite: formato `NTC-<REGIONAL>-<AA>-<correlativo>` (ej. `NTC-LP-26-000020` en `docs/segmentacion-portal-empleador.md`). **El CUT del Portal es el NTC** (no el formato `CUT-2026-…` del doc de stack).
- Representante pagador y recibos: `docs/REPRESENTANTE-PAGADOR-Y-RECIBOS.md`.

## 5. Ventanilla de Cotizaciones (`/cotizaciones/planillas`)
- Búsqueda por CUT/NTC o N° patronal; expediente con documentos, checklist (`VerificacionGestion`) y decisión única (`DecisionGestion.claveOperacion` única → idempotente).
- Cotejo bancario; pago exacto → recibo oficial sellado (`RECIBO_SELLADO_CLAVE`, `ReciboGestion`); pago parcial → boleta complementaria. Los estados de planilla pasan por `PRESENTADA` → `APROBADA`/`OBSERVADA`.
- Reportes: Kárdex, Matriz general, Estado de ingresos, Detalle Mora (`/cotizaciones/reportes-generales/*`).

## 6. Trazabilidad documental (obligatoria)
Todo PDF oficial debe emitirse con `documentos.emitir`/`documentos.enviar` (UUID v4, QR, SHA-256, versionado, expediente). `control-emision` bloquea PDF sin clasificación. Anulación: `PATCH /api/cotizaciones/trazabilidad-documental/:uuid/anular` con motivo. Detalle: `docs/TRAZABILIDAD_DOCUMENTAL.md`.

## 7. Validaciones y seguridad de reglas
- Unicidad planilla `[empresaId, periodoGestion, periodoMes]`.
- Registros financieros con `onDelete: Restrict` (gestión) — no borrar físicamente.
- Entradas JSON con normalizador whitelist; `zod` disponible.

## 8. Reglas de otros dominios
Reglas clínicas/administrativas (afiliación y vigencia, bajas, reservas, farmacia, almacenes, vehículos, RRHH) existen en `backend/src/modules/*` y `backend/src/utils/*` (`baja.js`, `matricula.js`, `obstetricia.js`, `sangre.js`, `filtro-ci.js`…). **[POR CONFIRMAR]**: no fueron analizadas en profundidad.
