const prisma = require('../../config/prisma-client');
const { evaluarPlazo } = require('../../utils/baja');
const ApiError = require('../../utils/api-error');

async function avisoCotizacion(id) {
  const empresaId = Number(id);
  if (!Number.isSafeInteger(empresaId) || empresaId < 1) throw new ApiError(400, 'empresa_invalida', 'Empresa inválida');
  const bajas = await prisma.baja.findMany({
    where: { empresaId, tipo: 'TITULAR', estado: 'REGISTRADA' },
    select: { fechaHechoGenerador: true, fechaPresentacion: true },
  });
  const tramites = bajas.filter(b => evaluarPlazo(b.fechaHechoGenerador, b.fechaPresentacion).fueraDePlazo).length;
  return { tramites };
}
module.exports = { avisoCotizacion };
