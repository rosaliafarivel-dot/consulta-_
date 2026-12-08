const prisma = require('../../config/prisma-client');
const { evaluarPlazo } = require('../../utils/baja');
const ApiError = require('../../utils/api-error');
const { Prisma } = require('.prisma/integra-app-client');

// Parámetros de simulación; no crean un cargo contable.
const TASA_PROPUESTA = 0.10;
async function avisoCotizacion(id) {
  const empresaId = Number(id);
  if (!Number.isSafeInteger(empresaId) || empresaId < 1) throw new ApiError(400, 'empresa_invalida', 'Empresa inválida');
  const bajas = await prisma.baja.findMany({
    where: { empresaId, tipo: 'TITULAR', estado: 'REGISTRADA' },
    select: { afiliacionId: true, fechaHechoGenerador: true, fechaPresentacion: true },
  });
  const tardias = bajas.map(b => ({ ...b, ...evaluarPlazo(b.fechaHechoGenerador, b.fechaPresentacion) }))
    .filter(b => b.fueraDePlazo);
  const afiliaciones = await prisma.afiliacion.findMany({
    where: { empleadorId: empresaId, id: { in: tardias.map(b => b.afiliacionId).filter(Boolean) } },
    select: { id: true, totalGanado: true },
  });
  const salarios = new Map(afiliaciones.map(a => [a.id, a.totalGanado]));
  let centavos = 0, sinBase = 0;
  for (const b of tardias) {
    const base = salarios.get(b.afiliacionId);
    if (base == null) sinBase++;
    else centavos += new Prisma.Decimal(base).times(TASA_PROPUESTA).times(b.diasDeAtraso)
      .times(100).div(30).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
  }
  return { tramites: tardias.length, sinBase, estimado: centavos / 100 };
}
module.exports = { avisoCotizacion };
