const prisma = require('../../config/prisma-client');

async function listar() {
  const registros = await prisma.inventario.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapInventario);
}

function mapInventario(i) {
  return {
    nvn_id: i.id,
    nvn_medicamento_id: i.medicamentoId,
    nvn_farmacia_id: i.farmaciaId,
    nvn_existencia: i.existencia,
    nvn_stock_minimo: i.stockMinimo,
    nvn_stock_maximo: i.stockMaximo,
    nvn_lote: i.lote,
    nvn_fecha_vencimiento: i.fechaVencimiento.toISOString().slice(0, 10),
    nvn_proveedor: i.proveedor,
    nvn_actualizado_en: i.actualizadoEn.toISOString(),
  };
}

module.exports = { listar, mapInventario };
