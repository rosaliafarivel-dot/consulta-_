const prisma = require('../../config/prisma-client');
const { evaluarPlazo } = require('../../utils/baja');
const ApiError = require('../../utils/api-error');

async function avisoCotizacion(id) {
  const empresaId = Number(id);
  if (!Number.isSafeInteger(empresaId) || empresaId < 1) throw new ApiError(400, 'empresa_invalida', 'Empresa inválida');
  const [bajas, filasDeuda] = await Promise.all([
    prisma.baja.findMany({
      where: { empresaId, tipo: 'TITULAR', estado: 'REGISTRADA' },
      select: { fechaHechoGenerador: true, fechaPresentacion: true },
    }),
    // Afiliaciones solo lee los saldos asentados por Cotizaciones. No liquida
    // aportes ni mora; esa responsabilidad pertenece al módulo Cotizaciones.
    prisma.matrizControlAportes.findMany({
      where: {
        empresaId,
        estadoAporte: { in: ['EN_MORA', 'EN_CONVENIO', 'COACTIVO'] },
        montoAdeudado: { gt: 0 },
      },
      select: { periodoGestion: true, periodoMes: true, estadoAporte: true, montoAdeudado: true, fechaVencimiento: true, observaciones: true },
      orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
    }),
  ]);
  const tramites = bajas.filter(b => evaluarPlazo(b.fechaHechoGenerador, b.fechaPresentacion).fueraDePlazo).length;
  const adeudos = filasDeuda.map(fila => ({
    periodo: `${fila.periodoGestion}-${String(fila.periodoMes).padStart(2, '0')}`,
    estado: fila.estadoAporte,
    montoAdeudado: fila.montoAdeudado.toString(),
    fechaVencimiento: fila.fechaVencimiento,
    observaciones: fila.observaciones,
  }));
  return { tramites, adeudos };
}
module.exports = { avisoCotizacion };
