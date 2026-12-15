const { Prisma } = require('.prisma/integra-app-client');
const ApiError = require('../../utils/api-error');
const mensajeExplicacionExcepcional = 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.';
const mensajeDocumentosPendientes = 'Existen documentos pendientes de revisión. Debe aceptar o rechazar individualmente todos los documentos antes de continuar';

const TIPOS = ['COT01', 'PLANILLAS', 'LIQUIDACION', 'PAGO', 'GESTORA', 'PAGO_GESTORA'];
const NOMBRES = ['Formulario COT-01', 'Planillas de sueldos', 'Liquidación de aportes devengados',
  'Comprobante de pago', 'Formulario de la Gestora', 'Comprobante de pago de la Gestora'];
const falla = (mensaje, status = 400) => { throw new ApiError(status, 'gestion_planillas', mensaje); };
function diaBolivia(valor = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(valor));
}
function fechaCivil(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || !Number.isFinite(Date.parse(valor)) || new Date(valor).toISOString().slice(0, 10) !== valor) falla('Fecha inválida. Use AAAA-MM-DD.');
  return valor;
}
function vencimiento(gestion, mes, excepcion) {
  if (!Number.isInteger(gestion) || gestion < 1900 || gestion > 2200 || !Number.isInteger(mes) || mes < 1 || mes > 12) falla('Periodo inválido.');
  // Política de este módulo. No modifica el calendario de liquidación financiera.
  return excepcion ? fechaCivil(excepcion) : require('../../services/liquidacion-portal').fechaObligacion(gestion, mes);
}
function dinero(valor) {
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(String(valor))) falla('Importe inválido: máximo dos decimales, sin negativos.');
  return new Prisma.Decimal(valor).toFixed(2);
}
const mensajePagoTotal = 'El importe del comprobante debe coincidir con el total liquidado';
function coincidePagoTotal(monto, total) {
  const pago = new Prisma.Decimal(monto);
  return pago.gt(0) && pago.eq(total);
}
function validarPagoTotal(valor, total) {
  const monto = dinero(valor);
  if (!coincidePagoTotal(monto, total)) falla(mensajePagoTotal + '.', 422);
  return monto;
}
function situacion(declaracion, pago) {
  const presentacionTardia = declaracion.diaPresentacion > declaracion.fechaLimite;
  const pagoTardio = Boolean(pago && pago.fechaPago > declaracion.fechaLimite);
  return { fueraPlazo: presentacionTardia || pagoTardio, presentacionTardia, pagoTardio,
    pago: pago ? (pagoTardio ? 'Pago fuera del plazo' : 'Pago dentro del plazo') : 'Pago pendiente de acreditación' };
}
function verificacionesVigentes(d, tipo) {
  const vigentes = new Map();
  for (const v of d.verificaciones || []) {
    const instancia = v.instancia || 'principal';
    if (v.tipo === tipo && !vigentes.has(instancia)) vigentes.set(instancia, v);
  }
  return vigentes;
}
function estadoDocumental(v) {
  if (v?.inconsistencia && v.faltante) return 'EN_REVISION';
  if (v?.inconsistencia || v?.faltante) return !v.verificado && v.observaciones?.trim() ? 'RECHAZADO' : 'EN_REVISION';
  return v?.verificado ? 'ACEPTADO' : 'EN_REVISION';
}
function documentoConDatos(v) {
  return Boolean(v?.verificado || v?.inconsistencia || v?.faltante || v?.presentado || v?.observaciones?.trim() || v?.archivoId || v?.pago);
}
function requiereExplicacionExcepcional(d) {
  return d.excepcional && !d.justificacionExcepcional?.trim();
}
function exigirExplicacionExcepcional() {
  throw new ApiError(422, 'explicacion_excepcional_requerida', mensajeExplicacionExcepcional);
}
function pagoConsolidado(d) {
  if (!d.excepcional) return d.pagoVerificado;
  const adicionales = [...verificacionesVigentes(d, 'PAGO').values()]
    .filter(v => v.instancia !== 'principal' && !v.retirado && estadoDocumental(v) === 'ACEPTADO' && v.pago).reverse();
  if (!adicionales.length) return d.pagoVerificado;
  const pagos = [d.pagoVerificado, ...adicionales.map(v => v.pago)].filter(Boolean);
  const monto = pagos.reduce((total, pago) => total.plus(pago.monto), new Prisma.Decimal(0)).toFixed(2);
  const fechaPago = pagos.map(p => p.fechaPago).sort().at(-1);
  return { ...pagos[0], monto, fechaPago, pagos };
}
function requisitos(d, pago = pagoConsolidado(d)) {
  const mora = situacion(d, pago).fueraPlazo;
  return TIPOS.map((tipo, i) => {
    const archivos = (d.documentos || []).filter(a => a.tipo === tipo);
    const vigentes = verificacionesVigentes(d, tipo);
    const verificacion = vigentes.get('principal');
    const aplica = tipo !== 'LIQUIDACION' || mora;
    const estadoRevision = aplica ? estadoDocumental(verificacion) : 'NO_APLICA';
    const verificado = estadoRevision === 'ACEPTADO';
    const orden = new Set(d.excepcional ? (d.verificaciones || []).filter(v => v.tipo === tipo && v.instancia && v.instancia !== 'principal').map(v => v.instancia).reverse() : []);
    const adicionales = [...orden].map(instancia => vigentes.get(instancia)).filter(v => !v.retirado);
    return { tipo, nombre: NOMBRES[i], origen: i < 3 ? 'DIGITAL' : 'PRESENCIAL', aplica, archivos, estadoRevision,
      verificacion: verificacion || null, verificado, adicionales,
      fuenteDisponible: i < 3 && Boolean(d.datos?.portal), disponible: true };
  });
}
function documentosPendientes(revision) {
  return revision.some(r => r.estadoRevision === 'EN_REVISION' || r.adicionales.some(v => estadoDocumental(v) === 'EN_REVISION'));
}
function impedimentosCierre(d, revision = requisitos(d)) {
  const errores = [];
  if (requiereExplicacionExcepcional(d)) errores.push(mensajeExplicacionExcepcional);
  if (documentosPendientes(revision)) errores.push(mensajeDocumentosPendientes);
  return errores;
}
function impedimentos(d) {
  const revision = requisitos(d);
  const pendientes = impedimentosCierre(d, revision);
  for (const r of revision) {
    if (r.estadoRevision === 'RECHAZADO') pendientes.push(`${r.nombre}: documento rechazado`);
    if (r.adicionales.some(v => estadoDocumental(v) === 'RECHAZADO')) pendientes.push(`${r.nombre}: hay documentos adicionales rechazados`);
  }
  const pago = pagoConsolidado(d);
  if (d.estado === 'PENDIENTE' && pago && !coincidePagoTotal(pago.monto, d.total)) pendientes.push(mensajePagoTotal);
  if (d.estado === 'PENDIENTE' && !d.pagoVerificado && revision.find(r => r.tipo === 'PAGO')?.verificado) pendientes.push('Debe acreditar el pago total');
  if (d.datos.inconsistencias?.length) pendientes.push(...d.datos.inconsistencias);
  if (d.estado !== 'PENDIENTE') pendientes.push('La declaración ya tiene una decisión definitiva');
  return pendientes;
}
module.exports = { TIPOS, NOMBRES, estadoDocumental, falla, diaBolivia, fechaCivil, vencimiento, dinero, validarPagoTotal, coincidePagoTotal, situacion, requisitos, impedimentos,
  impedimentosCierre, documentosPendientes, mensajeDocumentosPendientes, verificacionesVigentes, pagoConsolidado,
  documentoConDatos, requiereExplicacionExcepcional, exigirExplicacionExcepcional };
