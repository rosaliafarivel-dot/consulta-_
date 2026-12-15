const ApiError = require('../utils/api-error');

const DIA = 86400000;
function fechaIso(fecha) {
  const texto = fecha instanceof Date ? fecha.toISOString().slice(0, 10) : fecha;
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto) ||
      !Number.isFinite(Date.parse(texto)) || new Date(texto).toISOString().slice(0, 10) !== texto) {
    throw new ApiError(400, 'fecha_invalida', 'Seleccione una fecha válida (AAAA-MM-DD).');
  }
  return texto;
}
function hoyBolivia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function desplazarFecha(fecha, dias) {
  return new Date(Date.parse(fechaIso(fecha)) + dias * DIA).toISOString().slice(0, 10);
}
function fechaObligacion(gestion, mes) {
  if (!Number.isInteger(gestion) || gestion < 2001 || gestion > 2100 || !Number.isInteger(mes) || mes < 1 || mes > 12) {
    throw new ApiError(400, 'periodo_invalido', 'Seleccione un período válido.');
  }
  // Último día calendario del mes siguiente, sin retroceder sábados, domingos ni feriados.
  // La mora empieza a contar desde el día 1 del mes subsiguiente.
  const fecha = new Date(Date.UTC(gestion, mes + 1, 0));
  return fecha.toISOString().slice(0, 10);
}
function rechazarUfvManual(params) {
  if (Object.keys(params || {}).some(clave => /ufv/i.test(clave))) {
    throw new ApiError(400, 'ufv_no_editable', 'Los valores UFV son oficiales y no se aceptan desde el navegador.');
  }
}

/** Traslado de recalcularHojaMora del portal: se conservan operaciones y redondeos. */
function calcularHojaMora({ fechaPago, fechaObligacionFormal, aporteBase, salarioCotizableUltimaPlanilla,
  cotizacionUltimaPlanilla: cotizacionExplicita, tasaInteresAnualMora = 0.0999, gastosJudicialesMora = 0 }, ufvFechaObligacion, ufvFechaAnteriorPago) {
  const diasRetrasoMora = Math.max(0, Math.floor((Date.parse(fechaIso(fechaPago)) - Date.parse(fechaIso(fechaObligacionFormal))) / DIA));
  const esPeriodoEnMora = diasRetrasoMora > 0;
  if (esPeriodoEnMora && (!(ufvFechaObligacion > 0) || !(ufvFechaAnteriorPago > 0))) {
    throw new ApiError(422, 'ufv_no_disponible', 'Faltan valores UFV oficiales para esta liquidación.');
  }
  const factorUfvMora = ufvFechaObligacion > 0 && ufvFechaAnteriorPago > 0
    ? Number((ufvFechaAnteriorPago / ufvFechaObligacion).toFixed(8)) : 1;
  const aporteBaseMora = Number((aporteBase || 0).toFixed(2));
  const cotizacionUltimaPlanilla = cotizacionExplicita !== undefined && cotizacionExplicita !== null
    ? Number(Number(cotizacionExplicita || 0).toFixed(2))
    : Number(((salarioCotizableUltimaPlanilla || 0) * 0.10).toFixed(2));
  let aporteActualizadoMora = aporteBaseMora;
  let actualizacionMora = 0, interesMora = 0, multa10InteresMora = 0, multa1PorcientoPlazoMora = 0;
  let cotizacionUltimaActualizada = cotizacionUltimaPlanilla;
  let totalRecargosMora = 0, totalLiquidacionMora = aporteBaseMora;
  if (esPeriodoEnMora) {
    aporteActualizadoMora = Number((aporteBaseMora * factorUfvMora).toFixed(4));
    actualizacionMora = Number((aporteActualizadoMora - aporteBaseMora).toFixed(2));
    const tasaDiaria = (tasaInteresAnualMora ?? 0.0999) / 360;
    interesMora = Number((aporteActualizadoMora * tasaDiaria * diasRetrasoMora).toFixed(2));
    multa10InteresMora = Number((interesMora * 0.10).toFixed(2));
    cotizacionUltimaActualizada = Number((cotizacionUltimaPlanilla * factorUfvMora).toFixed(2));
    multa1PorcientoPlazoMora = Number((cotizacionUltimaActualizada * 0.01).toFixed(2));
    totalRecargosMora = Number((actualizacionMora + interesMora + multa10InteresMora + multa1PorcientoPlazoMora).toFixed(2));
    totalLiquidacionMora = Number((aporteBaseMora + totalRecargosMora + (gastosJudicialesMora || 0)).toFixed(2));
  }
  return { fechaPago, diasRetrasoMora, esPeriodoEnMora, factorUfvMora, aporteBaseMora,
    aporteActualizadoMora, actualizacionMora, interesMora, multa10InteresMora, cotizacionUltimaPlanilla,
    cotizacionUltimaActualizada, multa1PorcientoPlazoMora, totalRecargosMora, totalLiquidacionMora };
}
module.exports = { fechaIso, hoyBolivia, desplazarFecha, fechaObligacion, rechazarUfvManual, calcularHojaMora };
