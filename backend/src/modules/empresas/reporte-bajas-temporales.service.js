const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const regionales = new Map([
  ['01', 'LA PAZ'], ['03', 'SANTA CRUZ'], ['02', 'COCHABAMBA'], ['04', 'ORURO'],
  ['05', 'POTOSÍ'], ['07', 'TARIJA'], ['06', 'CHUQUISACA'], ['09', 'PANDO'],
  ['08', 'TRINIDAD'], ['10', 'TUPIZA'], ['21', 'RIBERALTA'],
]);

const fechaBolivia = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
});

async function reporteBajasTemporales(gestionSolicitada, mesSolicitado) {
  const [gestionActual, mesActual] = fechaBolivia.format(new Date()).split('-').map(Number);
  const gestion = gestionSolicitada === undefined ? gestionActual : Number(gestionSolicitada);
  const ultimoMes = gestion === gestionActual ? mesActual : 12;
  const mesHasta = mesSolicitado === undefined ? ultimoMes : Number(mesSolicitado);
  if ((gestionSolicitada !== undefined && (typeof gestionSolicitada !== 'string' || !/^\d{4}$/.test(gestionSolicitada))) ||
      gestion < 1900 || gestion > gestionActual ||
      (mesSolicitado !== undefined && (typeof mesSolicitado !== 'string' || !/^\d{1,2}$/.test(mesSolicitado))) ||
      mesHasta < 1 || mesHasta > ultimoMes) {
    throw new ApiError(400, 'periodo_invalido', 'Selecciona una gestión y un mes de corte válidos');
  }

  const [control, conteos] = await Promise.all([
    prisma.reporteBajasTemporalesControl.findUniqueOrThrow({ where: { id: true } }),
    prisma.bajaTemporalEmpleador.groupBy({
      by: ['codigoRegional', 'fecha'],
      where: { fecha: {
        gte: new Date(Date.UTC(gestion, 0, 1)),
        lt: new Date(Date.UTC(gestion, mesHasta, 1)),
      } },
      _count: { _all: true },
    }),
  ]);
  const capturaDesde = control.capturaDesde.toISOString().slice(0, 10);

  const mesesBase = Array.from({ length: mesHasta }, (_, indice) => {
    const mes = `${gestion}-${String(indice + 1).padStart(2, '0')}`;
    return mes < capturaDesde.slice(0, 7) ? null : 0;
  });
  const crearFila = regional => ({ regional, meses: [...mesesBase], total: null });
  const filas = new Map(Array.from(regionales, ([codigo, regional]) => [codigo, crearFila(regional)]));
  for (const { codigoRegional, fecha, _count } of conteos) {
    const clave = regionales.has(codigoRegional) ? codigoRegional : 'sin_regional';
    if (!filas.has(clave)) filas.set(clave, crearFila('SIN REGIONAL'));
    const fila = filas.get(clave);
    const indice = fecha.getUTCMonth();
    fila.meses[indice] = (fila.meses[indice] ?? 0) + _count._all;
  }

  const totales = crearFila('TOTALES');
  for (const fila of filas.values()) {
    fila.meses.forEach((cantidad, indice) => {
      if (cantidad === null) return;
      fila.total = (fila.total ?? 0) + cantidad;
      totales.meses[indice] = (totales.meses[indice] ?? 0) + cantidad;
      totales.total = (totales.total ?? 0) + cantidad;
    });
  }

  return { gestion, mesHasta, gestionActual, mesActual, capturaDesde, filas: [...filas.values()], totales };
}

module.exports = { reporteBajasTemporales, regionales };
