const prisma = require('../../config/prisma-client');

const DIAS_PROXIMO_VENCIMIENTO = 90;

/**
 * Reporte agregado de Farmacia: primer reporte real del módulo (antes solo
 * existían vistas de listado/filtro sin ningún resumen). Reutiliza las
 * mismas tablas ya escritas por prescripciones/inventario/reacciones-adversas,
 * sin duplicar lógica de negocio.
 */
async function obtenerReporte() {
  const [medicamentos, prescripciones, items, inventarios, reacciones] = await Promise.all([
    prisma.medicamento.findMany(),
    prisma.prescripcion.findMany(),
    prisma.itemPrescripcion.findMany({ include: { prescripcion: true } }),
    prisma.inventario.findMany(),
    prisma.reaccionAdversa.findMany(),
  ]);

  const dispensadas = prescripciones.filter((p) => p.estado === 'dispensada');
  const conteoPorMedicamento = new Map();
  for (const item of items) {
    if (item.prescripcion.estado !== 'dispensada' || !item.medicamentoId) continue;
    conteoPorMedicamento.set(item.medicamentoId, (conteoPorMedicamento.get(item.medicamentoId) ?? 0) + 1);
  }
  const medicamentosMasDispensados = [...conteoPorMedicamento.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([medicamentoId, veces]) => ({
      medicamentoId,
      nombre: medicamentos.find((m) => m.id === medicamentoId)?.nombreComercial ?? `Medicamento #${medicamentoId}`,
      veces,
    }));

  const stockBajo = inventarios
    .filter((i) => i.existencia <= i.stockMinimo)
    .map((i) => ({
      medicamentoId: i.medicamentoId,
      nombre: medicamentos.find((m) => m.id === i.medicamentoId)?.nombreComercial ?? `Medicamento #${i.medicamentoId}`,
      lote: i.lote,
      existencia: i.existencia,
      stockMinimo: i.stockMinimo,
    }));

  const limiteVencimiento = new Date(Date.now() + DIAS_PROXIMO_VENCIMIENTO * 24 * 60 * 60 * 1000);
  const proximosAVencer = inventarios
    .filter((i) => i.fechaVencimiento <= limiteVencimiento)
    .map((i) => ({
      medicamentoId: i.medicamentoId,
      nombre: medicamentos.find((m) => m.id === i.medicamentoId)?.nombreComercial ?? `Medicamento #${i.medicamentoId}`,
      lote: i.lote,
      existencia: i.existencia,
      fechaVencimiento: i.fechaVencimiento.toISOString().slice(0, 10),
    }));

  const reaccionesPorGravedad = { leve: 0, moderada: 0, grave: 0 };
  for (const r of reacciones) reaccionesPorGravedad[r.gravedad] = (reaccionesPorGravedad[r.gravedad] ?? 0) + 1;

  return {
    resumen: {
      total_medicamentos: medicamentos.length,
      total_prescripciones: prescripciones.length,
      prescripciones_dispensadas: dispensadas.length,
      prescripciones_pendientes: prescripciones.length - dispensadas.length,
      total_reacciones_adversas: reacciones.length,
      lotes_con_stock_bajo: stockBajo.length,
      lotes_proximos_a_vencer: proximosAVencer.length,
    },
    medicamentos_mas_dispensados: medicamentosMasDispensados,
    stock_bajo: stockBajo,
    proximos_a_vencer: proximosAVencer,
    reacciones_por_gravedad: reaccionesPorGravedad,
  };
}

module.exports = { obtenerReporte };
