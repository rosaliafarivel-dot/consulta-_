/** Plantillas institucionales de la CSCyRA para las etapas de mora. */
const ETAPAS = ['NOTA_DE_AVISO', 'NOTA_DE_CARGO', 'PROCESO_COACTIVO'];
const NOMBRES = { NOTA_DE_AVISO: 'Nota de Aviso', NOTA_DE_CARGO: 'Nota de Cargo', PROCESO_COACTIVO: 'Inicio de Proceso Coactivo' };

const moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const bs = (n) => `Bs ${moneda.format(Number(n) || 0)}`;

const CIERRE = 'Caja de Salud de Caminos y R.A. (CSCyRA) - Cotizaciones y Mora';

function construirMensaje({ etapa, nombreEmpresa, numeroPatronal, periodosEnMora, montoDeuda }) {
  if (!ETAPAS.includes(etapa)) throw new Error(`Etapa de mora no soportada: ${etapa}`);
  const identificacion = `${nombreEmpresa} (N° patronal ${numeroPatronal || 'sin registro'})`;
  const detalle = `Períodos en mora: ${periodosEnMora}.\nMonto total adeudado a la fecha: ${bs(montoDeuda)}.`;
  const cuerpos = {
    NOTA_DE_AVISO: [
      `Estimado empleador ${identificacion}:`,
      'La CSCyRA le comunica que registra aportes de salud vencidos y no cancelados.',
      detalle,
      'Le otorgamos un plazo de 10 días hábiles, computables desde la fecha de esta notificación, para regularizar su situación o suscribir un Plan de Pagos con la institución. Vencido el plazo sin regularización, se emitirá la Nota de Cargo.',
    ],
    NOTA_DE_CARGO: [
      `Estimado empleador ${identificacion}:`,
      'Habiendo vencido el plazo de la Nota de Aviso sin regularización, la CSCyRA emite la presente Nota de Cargo por los aportes en mora.',
      detalle,
      'Dispone de 10 días hábiles adicionales para cancelar la deuda o suscribir un Plan de Pagos. De persistir el incumplimiento, el caso será remitido a la vía coactiva.',
    ],
    PROCESO_COACTIVO: [
      `Estimado empleador ${identificacion}:`,
      'Vencidos los plazos de la Nota de Aviso y de la Nota de Cargo, la CSCyRA comunica el inicio del proceso coactivo por los aportes en mora.',
      detalle,
      'La deuda será cobrada por la vía coactiva. Aún puede regularizar su situación apersonándose a la institución para cancelar o suscribir un Plan de Pagos.',
    ],
  };
  return {
    asunto: `CSCyRA - ${NOMBRES[etapa]}: aportes en mora de ${nombreEmpresa}`,
    mensaje: [...cuerpos[etapa], '', CIERRE].join('\n'),
  };
}

module.exports = { ETAPAS, NOMBRES, construirMensaje, bs };
