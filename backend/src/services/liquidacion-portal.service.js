const UfvService = require('./ufv.service');
const ApiError = require('../utils/api-error');
const { fechaIso, hoyBolivia, desplazarFecha, fechaObligacion, rechazarUfvManual, calcularHojaMora } = require('./liquidacion-portal');

function parametroNumero(valor, defecto, nombre) {
  const numero = valor === undefined ? defecto : Number(valor);
  if (!Number.isFinite(numero) || numero < 0) throw new ApiError(400, 'parametro_invalido', nombre + ' debe ser un número no negativo.');
  return numero;
}

async function previsualizar(payload, nomina) {
  rechazarUfvManual(payload);
  const fechaPago = fechaIso(payload.fechaPago || hoyBolivia());
  const fechaObligacionFormal = fechaObligacion(Number(payload.gestion || payload.periodoGestion), Number(payload.mes || payload.periodoMes));
  const fechaAnteriorPago = desplazarFecha(fechaPago, -1);
  const hoy = hoyBolivia();
  const fechas = [fechaObligacionFormal, fechaAnteriorPago, hoy].sort();
  const datos = await UfvService.consultarRango(fechas[0], fechas[2]);
  const porFecha = new Map(datos.registros.map(r => [r.fecha, r]));
  const ufvObligacion = porFecha.get(fechaObligacionFormal) || null;
  const ufvPago = porFecha.get(fechaAnteriorPago) || null;
  const parametros = {
    fechaPago, fechaObligacionFormal, aporteBase: nomina.totales.totalConsolidadoAporte,
    // El navegador no fija parámetros financieros institucionales.
    salarioCotizableUltimaPlanilla: nomina.totales.totalGanadoGlobal,
    tasaInteresAnualMora: parametroNumero(process.env.TASA_INTERES_ANUAL_MORA, 0.0999, 'Tasa anual institucional'),
    gastosJudicialesMora: 0,
  };
  const faltantes = fechaPago > fechaObligacionFormal
    ? [!ufvObligacion && fechaObligacionFormal, !ufvPago && fechaAnteriorPago].filter(Boolean) : [];
  const calcular = (fecha) => calcularHojaMora({ ...parametros, fechaPago: fecha }, ufvObligacion?.valor, porFecha.get(desplazarFecha(fecha, -1))?.valor);
  const resultado = faltantes.length ? null : calcular(fechaPago);
  const puntos = [];
  // Cada punto es una liquidación con la misma función. Los huecos no se interpolan.
  for (let fecha = fechaPago < fechaObligacionFormal ? fechaPago : fechaObligacionFormal; fecha <= fechaPago; fecha = desplazarFecha(fecha, 1)) {
    const ufv = porFecha.get(desplazarFecha(fecha, -1)) || null;
    if (fecha > fechaObligacionFormal && (!ufvObligacion || !ufv)) continue;
    puntos.push({ ...calcular(fecha), ufv, fechaUfv: desplazarFecha(fecha, -1) });
  }
  return {
    fechaHoy: hoy, fechaPago, fechaObligacionFormal, fechaAnteriorPago,
    ufvHoy: porFecha.get(hoy) || null, ufvObligacion, ufvPago,
    ultimaFechaDisponible: datos.ultimaFechaDisponible, faltantes, resultado, puntos,
    parametrosInstitucionales: { tasaInteresAnualMora: parametros.tasaInteresAnualMora, salarioCotizableUltimaPlanilla: parametros.salarioCotizableUltimaPlanilla, gastosJudicialesMora: parametros.gastosJudicialesMora },
    mensaje: faltantes.length
      ? (datos.falloProveedor ? 'No se pudieron verificar todas las UFV oficiales. Reintente la consulta.' : 'UFV todavía no disponible. La liquidación definitiva requiere los valores oficiales de las fechas indicadas.')
      : '',
  };
}
module.exports = { previsualizar };
