const { Prisma } = require('@prisma/client');
const ApiError = require('../../utils/api-error');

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
function requisitos(d) {
  const mora = situacion(d, d.pagoVerificado).fueraPlazo;
  return TIPOS.map((tipo, i) => {
    const archivos = (d.documentos || []).filter(a => a.tipo === tipo);
    const verificacion = (d.verificaciones || []).find(v => v.tipo === tipo);
    const aplica = tipo !== 'LIQUIDACION' || mora;
    const verificado = Boolean(verificacion?.verificado && !verificacion.inconsistencia && !verificacion.faltante);
    const estadoRevision = !aplica ? 'NO_APLICA' : verificado ? 'VERIFICADO' : verificacion?.inconsistencia ? 'OBSERVADO' : verificacion?.faltante ? 'FALTANTE' : 'PENDIENTE';
    return { tipo, nombre: NOMBRES[i], origen: i < 3 ? 'DIGITAL' : 'PRESENCIAL', aplica, archivos, estadoRevision,
      verificacion: verificacion || null, verificado,
      fuenteDisponible: i < 3 && Boolean(d.datos?.portal), disponible: true };
  });
}
function impedimentos(d) {
  const pendientes = requisitos(d).filter(r => r.aplica && !r.verificado).map(r => `${r.nombre}: ${r.estadoRevision === 'OBSERVADO' ? 'documento observado' : r.estadoRevision === 'FALTANTE' ? 'no presentado' : 'pendiente de verificación'}`);
  if (d.estado === 'PENDIENTE' && d.pagoVerificado && !coincidePagoTotal(d.pagoVerificado.monto, d.total)) pendientes.push(mensajePagoTotal);
  if (d.estado === 'PENDIENTE' && !d.pagoVerificado && !pendientes.some(p => p.startsWith(NOMBRES[3] + ':'))) pendientes.push('Debe acreditar el pago total');
  if (d.datos.inconsistencias?.length) pendientes.push(...d.datos.inconsistencias);
  if (d.estado !== 'PENDIENTE') pendientes.push('La declaración ya tiene una decisión definitiva');
  return pendientes;
}
module.exports = { TIPOS, falla, diaBolivia, fechaCivil, vencimiento, dinero, validarPagoTotal, situacion, requisitos, impedimentos };
