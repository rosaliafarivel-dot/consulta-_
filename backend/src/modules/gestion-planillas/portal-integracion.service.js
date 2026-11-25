const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma-client');
const { falla, dinero, diaBolivia } = require('./reglas');
const portalPeriodos = require('../cotizaciones/portal-empleador-periodos.service');
const json = v => JSON.parse(JSON.stringify(v));

function huellaSolicitud(payload, canonica = true) {
  const formulario = Object.fromEntries(['tipoTramiteCot01', 'formCot02Nro', 'formCot03Nro', 'formularioInspeccion', 'seccionC', 'seccionD', 'representanteLegal', 'regionalMora'].map(k => [k, payload[k]]));
  const valor = { gestion: Number(payload.gestion || payload.periodoGestion), mes: Number(payload.mes || payload.periodoMes),
    trabajadores: payload.trabajadores || payload.lineas || payload.detalles, fechaPago: payload.fechaPago, formulario };
  const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v;
  return crypto.createHash('sha256').update(JSON.stringify(canonica ? ordenar(valor) : valor)).digest('hex');
}
async function recuperarEnvio(empresaId, payload, db = prisma) {
  if (payload.presentar !== true) return null;
  if (!/^[a-f0-9-]{36}$/i.test(payload.claveOperacion || '')) falla('Se requiere el identificador de confirmación de presentación.');
  const expediente = await db.declaracionGestion.findUnique({ where: { envioId: `PORTAL:${payload.claveOperacion}` } });
  const p = expediente?.datos?.original || await db.planillaSalarios.findUnique({ where: { clavePresentacion: payload.claveOperacion }, include: { detalles: true } });
  if (!p) return null;
  if (p.empresaId !== empresaId || ![huellaSolicitud(payload), huellaSolicitud(payload, false)].includes(p.portalDatos?.huella)) falla('El identificador de presentación pertenece a otro contenido.', 409);
  return p;
}

async function presentar(tx, p, clave) {
  const datos = p.portalDatos;
  if (!datos?.liquidacion?.resultado || !p.codigoTramite) falla('Este borrador histórico no conserva una liquidación digital completa. Revise y confirme la planilla desde el portal.', 422);
  const fecha = new Date();
  const fechaLimite = datos.liquidacion.fechaObligacionFormal;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaLimite || '')) falla('No se dispone del vencimiento confirmado por el motor de liquidación.', 422);
  const total = dinero(datos.liquidacion.resultado.totalLiquidacionMora);
  const aporte = dinero(p.totalAporte.toString());
  const recargos = new Prisma.Decimal(total).minus(aporte).toFixed(2);
  const d = await tx.declaracionGestion.create({ data: {
    envioId: `PORTAL:${clave}`, codigo: p.codigoTramite, planillaId: p.id, empresaId: p.empresaId,
    periodo: `${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`, recibidoEn: fecha, diaPresentacion: diaBolivia(fecha),
    fechaLimite, fueraPlazo: diaBolivia(fecha) > fechaLimite, total,
    datos: json({ razonSocial: datos.empresa.razonSocial, nit: datos.empresa.nit, codigoPatronal: datos.empresa.numeroPatronal,
      dependientes: p.numeroEmpleados, aporte, complementarios: '0.00', recargos, totalCalculado: total,
      creadoEn: p.creadoEn, presentadoEn: fecha, horaPresentacionDisponible: true, horaRecepcionDisponible: true,
      fuente: 'Portal del Empleador', detalles: p.detalles, portal: datos, inconsistencias: [],
      original: { ...p, estado: 'PRESENTADA', presentadaEn: fecha, clavePresentacion: clave, versionPortal: p.versionPortal + 1 } }),
  } });
  await tx.planillaSalarios.update({ where: { id: p.id }, data: { estado: 'PRESENTADA', presentadaEn: fecha, clavePresentacion: clave, versionPortal: { increment: 1 } } });
  await tx.eventoGestion.create({ data: { declaracionId: d.id, operacion: 'PRESENTACION_PORTAL', resultado: 'Presentación y recepción confirmadas en una transacción' } });
  return d;
}

async function guardar({ empresaId, gestion, mes, lineas, datos, observaciones, usuarioId, payload }) {
  const formal = payload.presentar === true;
  if (formal && !/^[a-f0-9-]{36}$/i.test(payload.claveOperacion || '')) falla('Se requiere el identificador de confirmación de presentación.');
  const huella = huellaSolicitud(payload);
  return prisma.$transaction(async tx => {
    // Serializa creación, edición y presentación por empresa; no se pierde una versión por concurrencia.
    await tx.$queryRaw`SELECT mpr_id FROM empresas WHERE mpr_id = ${empresaId} FOR UPDATE`;
    const anterior = await recuperarEnvio(empresaId, payload, tx);
    if (anterior) return anterior;
    await portalPeriodos.validarPeriodoDeclarablePortal(empresaId, gestion, mes, new Date(), tx);
    let p = await tx.planillaSalarios.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId, periodoGestion: gestion, periodoMes: mes } } });
    if (p && !['BORRADOR', 'RECHAZADA'].includes(p.estado)) falla('La declaración presentada o resuelta no puede sobrescribirse.', 409);
    if (p && payload.versionPortal !== p.versionPortal) falla('El borrador cambió. Consulte su versión actual antes de continuar.', 409);
    if (p?.estado === 'RECHAZADA') {
      const rechazada = await tx.declaracionGestion.findFirst({ where: { planillaId: p.id }, orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }] });
      p = await tx.planillaSalarios.update({ where: { id: p.id }, data: { estado: 'BORRADOR', presentadaEn: null, clavePresentacion: null, codigoTramite: null, versionPortal: { increment: 1 } } });
      if (rechazada?.id) {
        await tx.eventoGestion.create({ data: { declaracionId: rechazada.id, operacion: 'RECTIFICACION_PORTAL', resultado: 'Nueva versión; el expediente rechazado conserva sus datos y documentos originales.' } });
      }
    }
    const regional = payload.regionalMora || datos.formulario?.regionalMora || datos.empresa?.regional || 'LP';
    const codigoTramite = p?.codigoTramite || await portalPeriodos.generarSiguienteCodigoNtc(tx, { regional, gestion });
    const persistido = json({ ...datos, codigoTramite, huella });
    const valores = { numeroEmpleados: lineas.length, totalAporte: datos.totales.totalConsolidadoAporte,
      codigoTramite, portalDatos: persistido, observaciones: observaciones.replace('PENDIENTE_DE_CONFIRMACION', codigoTramite), usuarioRegistroId: Number.isSafeInteger(usuarioId) ? usuarioId : null,
      versionPortal: { increment: 1 }, detalles: { create: lineas } };
    let guardada;
    if (p) {
      await tx.detalleAporte.deleteMany({ where: { planillaId: p.id } });
      guardada = await tx.planillaSalarios.update({ where: { id: p.id }, data: valores, include: { detalles: true } });
    } else {
      guardada = await tx.planillaSalarios.create({ data: { ...valores, empresaId, periodoGestion: gestion, periodoMes: mes,
        fechaPresentacion: new Date(), tipoPlanilla: 'ACTIVO_10', estado: 'BORRADOR', versionPortal: 1 }, include: { detalles: true } });
    }
    if (formal) {
      await presentar(tx, guardada, payload.claveOperacion);
      await portalPeriodos.sincronizarMatrizPortalTx(tx, {
        empresaId,
        periodoGestion: gestion,
        periodoMes: mes,
        planillaSalariosId: guardada.id,
        montoAdeudado: datos.liquidacion.resultado.totalLiquidacionMora,
        observacion: `Declarada en Portal (${codigoTramite})`,
      });
      guardada = await recuperarEnvio(empresaId, payload, tx);
    }
    return guardada;
  }, { timeout: 30000, maxWait: 15000 });
}
async function historial(empresaId) {
  const filas = await prisma.planillaSalarios.findMany({ where: { empresaId }, orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }], take: 120,
    include: { detalles: true, declaracionesGestion: { orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }], include: { decision: { select: { tipo: true, fecha: true, motivo: true,
      recibo: { select: require('./operaciones').selectRecibo }, operacion: { select: { recibo: { select: require('./operaciones').selectRecibo } } } } } } } } });
  return filas.flatMap(actual => {
    const versiones = actual.declaracionesGestion.length ? actual.declaracionesGestion : [null];
    if (actual.estado === 'BORRADOR' && actual.declaracionesGestion.length) versiones.unshift(null);
    return versiones.map(d => {
    const p = d?.datos?.original || actual;
    const estado = d ? (d.estado === 'PENDIENTE' ? 'PRESENTADA' : d.estado) : p.estado;
    const motivoRechazo = d?.decision?.motivo || portalPeriodos.extraerMotivoRechazo(p) || null;
    return { estado, periodoGestion: p.periodoGestion, periodoMes: p.periodoMes, numeroEmpleados: p.numeroEmpleados,
      subtotalAporteGeneral: p.portalDatos?.totales?.subtotalPlanillaGeneral ?? null, subtotalAporteDiferenciaSmn: p.portalDatos?.totales?.subtotalPlanillaDiferencia ?? null,
      totalAporteConsolidado: p.totalAporte.toString(), pls_id: p.id, pls_periodo_gestion: p.periodoGestion, pls_periodo_mes: p.periodoMes, pls_numero_empleados: p.numeroEmpleados,
      pls_total_aporte: p.totalAporte.toString(), importeTotalACancelar: d?.total.toString() || p.portalDatos?.liquidacion?.resultado?.totalLiquidacionMora,
      pls_estado: d ? (d.estado === 'PENDIENTE' ? 'PRESENTADA' : d.estado) : p.estado,
      codigoTramite: d?.codigo || p.codigoTramite || /(?:Trámite:|COT-01:|NTC:|CUT:)\s*([A-Z0-9-]+)/i.exec(p.observaciones || '')?.[1] || null,
      creadoEn: p.creadoEn, presentadaEn: p.presentadaEn, decision: d?.decision ? {
        tipo: d.decision.tipo, fecha: d.decision.fecha, motivo: d.decision.motivo,
        recibo: d.decision.recibo || d.decision.operacion?.recibo || null,
      } : null, versionPortal: actual.versionPortal,
      motivoRechazo,
      editableEnPortal: ['BORRADOR', 'RECHAZADA'].includes(estado) && (!d || d.id === actual.declaracionesGestion[0]?.id) && ['BORRADOR', 'RECHAZADA'].includes(actual.estado),
      detalles: p.detalles || [],
      portalDatos: p.portalDatos || null,
      estadoDescripcion: d?.estado === 'APROBADA' ? 'Aprobado' : d?.estado === 'RECHAZADA' ? 'Rechazado' : p.estado === 'BORRADOR' ? 'En preparación · No presentada' : 'Presentada · Pendiente de revisión' };
    });
  });
}
async function consultaPropia(codigo, empresaId) {
  const fila = (await historial(empresaId)).find(p => p.codigoTramite === codigo);
  if (!fila) falla('Declaración no encontrada en su empresa.', 404);
  return fila;
}
module.exports = { guardar, presentar, historial, consultaPropia, recuperarEnvio, huellaSolicitud };
