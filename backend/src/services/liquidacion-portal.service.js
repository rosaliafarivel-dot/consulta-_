const UfvService = require('./ufv.service');
const ApiError = require('../utils/api-error');
const { fechaIso, hoyBolivia, desplazarFecha, fechaObligacion, rechazarUfvManual, calcularHojaMora } = require('./liquidacion-portal');

function parametroNumero(valor, defecto, nombre) {
  const numero = valor === undefined ? defecto : Number(valor);
  if (!Number.isFinite(numero) || numero < 0) throw new ApiError(400, 'parametro_invalido', nombre + ' debe ser un número no negativo.');
  return numero;
}

const ESTADOS_PLANILLA_PRESENTADA = ['PRESENTADA', 'APROBADA', 'PARCIAL', 'VIGENTE'];
const tasaInteresAnualMora = () => parametroNumero(process.env.TASA_INTERES_ANUAL_MORA, 0.0999, 'Tasa anual institucional');

async function obtenerBaseUltimaPlanillaPresentada(empresaId, gestion, mes, db = null) {
  const empId = Number(empresaId);
  if (!Number.isInteger(empId) || empId <= 0) return null;
  const prismaClient = db || require('../config/prisma-client');
  const anterior = await prismaClient.planillaSalarios.findFirst({
    where: {
      empresaId: empId,
      estado: { in: ESTADOS_PLANILLA_PRESENTADA },
      NOT: {
        matrizControl: {
          estadoAporte: 'EN_CONVENIO',
        },
      },
      OR: [
        { periodoGestion: { lt: gestion } },
        { periodoGestion: gestion, periodoMes: { lt: mes } },
      ],
    },
    orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }, { id: 'desc' }],
    select: {
      totalAporte: true,
      portalDatos: true,
      detalles: { select: { totalGanado: true } },
    },
  });
  if (!anterior) {
    return { salarioCotizableUltimaPlanilla: 0, cotizacionUltimaPlanilla: 0 };
  }
  const cotizacion = Number(Number(anterior.totalAporte || 0).toFixed(2));
  const salarioPortal = anterior.portalDatos?.totales?.totalGanadoGlobal;
  const salarioDetalles = Array.isArray(anterior.detalles) && anterior.detalles.length > 0
    ? anterior.detalles.reduce((acc, d) => acc + Number(d.totalGanado || 0), 0)
    : null;
  const salario = salarioPortal !== undefined && salarioPortal !== null
    ? Number(Number(salarioPortal).toFixed(2))
    : salarioDetalles !== null
    ? Number(salarioDetalles.toFixed(2))
    : Number((cotizacion / 0.10).toFixed(2));
  return {
    salarioCotizableUltimaPlanilla: salario,
    cotizacionUltimaPlanilla: cotizacion,
  };
}

async function previsualizar(payload, nomina, db = null) {
  rechazarUfvManual(payload);
  const gestion = Number(payload.gestion || payload.periodoGestion);
  const mes = Number(payload.mes || payload.periodoMes);
  const fechaPago = fechaIso(payload.fechaPago || hoyBolivia());
  const fechaObligacionFormal = fechaObligacion(gestion, mes);
  const fechaAnteriorPago = desplazarFecha(fechaPago, -1);
  const hoy = hoyBolivia();
  const fechas = [fechaObligacionFormal, fechaAnteriorPago, hoy].sort();
  const consultarFechas = () => {
    if (Date.parse(fechas[2]) - Date.parse(fechas[0]) <= 3660 * 86400000) {
      return UfvService.consultarRango(fechas[0], fechas[2]);
    }
    const unicas = [...new Set(fechas)];
    return Promise.all(unicas.map(f => UfvService.consultarRango(f, f))).then(resultados => {
      const porDia = new Map();
      let ultimaFechaDisponible = null;
      let falloProveedor = false;
      for (const r of resultados) {
        if (r.falloProveedor) falloProveedor = true;
        if (r.ultimaFechaDisponible && (!ultimaFechaDisponible || r.ultimaFechaDisponible > ultimaFechaDisponible)) {
          ultimaFechaDisponible = r.ultimaFechaDisponible;
        }
        for (const reg of (r.registros || [])) porDia.set(reg.fecha, reg);
      }
      return { registros: [...porDia.values()].sort((a, b) => a.fecha.localeCompare(b.fecha)), ultimaFechaDisponible, falloProveedor };
    });
  };
  const [datos, basePrevia] = await Promise.all([
    consultarFechas(),
    obtenerBaseUltimaPlanillaPresentada(payload.empresaId, gestion, mes, db),
  ]);
  const porFecha = new Map(datos.registros.map(r => [r.fecha, r]));
  const ufvObligacion = porFecha.get(fechaObligacionFormal) || null;
  const ufvPago = porFecha.get(fechaAnteriorPago) || null;
  const salarioCotizableUltimaPlanilla = basePrevia
    ? basePrevia.salarioCotizableUltimaPlanilla
    : nomina.totales.totalGanadoGlobal;
  const cotizacionUltimaPlanilla = basePrevia
    ? basePrevia.cotizacionUltimaPlanilla
    : Number(((salarioCotizableUltimaPlanilla || 0) * 0.10).toFixed(2));
  const parametros = {
    fechaPago, fechaObligacionFormal, aporteBase: nomina.totales.totalConsolidadoAporte,
    // El navegador no fija parámetros financieros institucionales.
    salarioCotizableUltimaPlanilla,
    cotizacionUltimaPlanilla: basePrevia ? basePrevia.cotizacionUltimaPlanilla : undefined,
    tasaInteresAnualMora: tasaInteresAnualMora(),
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
    parametrosInstitucionales: {
      tasaInteresAnualMora: parametros.tasaInteresAnualMora,
      salarioCotizableUltimaPlanilla,
      cotizacionUltimaPlanilla,
      gastosJudicialesMora: parametros.gastosJudicialesMora,
    },
    mensaje: faltantes.length
      ? (datos.falloProveedor ? 'No se pudieron verificar todas las UFV oficiales. Reintente la consulta.' : 'UFV todavía no disponible. La liquidación definitiva requiere los valores oficiales de las fechas indicadas.')
      : '',
  };
}
module.exports = { previsualizar, obtenerBaseUltimaPlanillaPresentada, ESTADOS_PLANILLA_PRESENTADA, tasaInteresAnualMora };
