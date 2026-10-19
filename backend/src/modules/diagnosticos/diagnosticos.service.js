const prisma = require('../../config/prisma-client');

async function listar() {
  const registros = await prisma.diagnostico.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapDiagnostico);
}

function mapDiagnostico(d) {
  return {
    dgn_id: d.id,
    dgn_codigo_cie10: d.codigoCie10,
    dgn_nombre: d.nombre,
    dgn_categoria: d.categoria,
    dgn_activo: d.activo,
  };
}

module.exports = { listar, mapDiagnostico };
