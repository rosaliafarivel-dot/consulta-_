# Respaldo de Avance — INTEGRA 2.0 (Convenios y Cobranza / Portal del Empleador)

**Fecha de respaldo:** 2026-12-03  
**Conversación ID:** `0562d7a0-1ccf-438a-9b6d-3e7ea720b143`  

---

## 1. Reglas de Negocio Implementadas en Convenios y Plan de Pagos

### Regla 1: Períodos en mora con Informe Coactivo (Cálculo por Tasación)
- **Condición:** Si un período en mora cuenta con un `InformeCoactivo` activo (o `estadoAporte === 'COACTIVO'`).
- **Comportamiento:**
  - Se bloquea la regularización y subida retroactiva de planillas para ese período tanto en `prepararDeclaracionPortal` como en `subirPlanillaEndeudamientoPortal` (`409 periodo_en_informe_coactivo`), y se excluye de `mesesHabilitados` en `configurarHabilitacionPlanillasEmpresa`.
  - En `obtenerDesgloseDeudaConvenioEmpresa`, el cálculo de deuda (aportes, actualización UFV, intereses 9.99% anual + 10% multa sobre interés y multa del 1% por no presentación) se realiza automáticamente **por tasación**, tomando como referencia la última planilla declarada oficialmente antes del período en mora.
- **UI/UX:** En `convenios.page.html` se muestra el badge **`Calculado por Tasación (En Informe Coactivo)`**, la planilla de referencia (`Ref: ...`) y el estado **`🔒 Tasación (Sin subida retroactiva)`**, permitiendo avanzar directo a la Tabla de Amortización sin exigir cotejo físico.

### Regla 2: Períodos en mora sin Informe Coactivo (Regularización vía Afiliaciones y Portal del Empleador)
- **Condición:** Si el período en mora aún no llegó a la etapa de `InformeCoactivo` (incluso con Nota de Aviso o Nota de Cargo).
- **Comportamiento:** Se habilita al empleador para regularizar trabajadores en Afiliaciones y presentar su planilla en el Portal del Empleador. Al subirse la planilla, `obtenerDesgloseDeudaConvenioEmpresa` recalcula dinámicamente la mora e intereses con los montos reales declarados.
- **UI/UX:** En `convenios.page.html` se muestra el badge **`Pendiente de Planilla (Habilitado para regularizar)`** o **`✓ Planilla Regularizada`**.

### Eliminación del Paso Previo de Verificación Judicial
- Por definición funcional (todas las empresas pueden acogerse a Plan de Pagos), se eliminó el bloqueo y la pregunta *"¿La empresa se encuentra actualmente en Proceso Judicial?"* en **Generar Plan de Pagos**, dejando `estadoJudicialConfirmado = 'libre'` por defecto para pasar directo a la Tabla de Amortizaciones.

---

## 2. Correcciones Adicionales Realizadas
- **Exportación de `indexarDocumentos`:** Se agregó `indexarDocumentos` a `module.exports` en `backend/src/modules/cotizaciones/mora-periodos.js` para corregir el error interno al consultar el desglose de deuda por empresa.
- **Referencia de Tasación (`periodoTexto`):** Se incluyó `periodoTexto` en `planillaReferenciaTasacion` dentro de `backend/src/modules/cotizaciones/cotizaciones.service.js`.
- **Alineación de liquidación y tabla de amortizaciones** con el Excel institucional de referencia (D.S. 25714 / Ley 2434).

---

## 3. Archivos Modificados / Agregados en este Respaldo
- `backend/src/modules/cotizaciones/cotizaciones.service.js`
- `backend/src/modules/cotizaciones/cotizaciones.controller.js`
- `backend/src/modules/cotizaciones/cotizaciones.routes.js`
- `backend/src/modules/cotizaciones/mora-periodos.js`
- `backend/src/modules/cotizaciones/portal-empleador-periodos.service.js`
- `backend/src/services/liquidacion-portal.service.js`
- `backend/src/data/habilitaciones-planillas-convenio.json`
- `backend/scripts/crear-empresa-bolivian-traffic.cjs`
- `frontend/src/app/core/models/cotizaciones.model.ts`
- `frontend/src/app/core/services/cotizaciones.service.ts`
- `frontend/src/app/features/cotizaciones/convenios/convenios.page.ts`
- `frontend/src/app/features/cotizaciones/convenios/convenios.page.html`
- `frontend/src/app/features/cotizaciones/convenios/convenios.page.scss`
- `frontend/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.ts`
- `frontend/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.html`
- `respaldo-conversaciones/transcript.jsonl` (historial completo de la sesión)
