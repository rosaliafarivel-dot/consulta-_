const prisma = require('../../config/prisma-client');

async function listarIndicadores() {
  const registros = await prisma.indicadorAsuss.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapIndicador);
}

async function listarAuditoria() {
  const registros = await prisma.eventoAuditoria.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapAuditoria);
}

async function listarReportes() {
  const registros = await prisma.reporteAsuss.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapReporte);
}

function mapIndicador(i) {
  return {
    id: i.id,
    nombre: i.nombre,
    valor: i.valor,
    meta: i.meta,
    unidad: i.unidad,
    tendencia: i.tendencia,
    categoria: i.categoria,
    descripcion: i.descripcion,
    cumple: i.cumple,
  };
}

function mapAuditoria(a) {
  return {
    id: a.id,
    fecha: a.fecha.toISOString().slice(0, 10),
    hora: a.hora,
    usuario: a.usuario,
    tipo: a.tipo,
    modulo: a.modulo,
    descripcion: a.descripcion,
    resultado: a.resultado,
  };
}

function mapReporte(r) {
  return {
    id: r.id,
    nombre: r.nombre,
    descripcion: r.descripcion,
    categoria: r.categoria,
    formato: r.formato,
    periodicidad: r.periodicidad,
    ultimaGeneracion: r.ultimaGeneracion.toISOString().slice(0, 10),
  };
}

module.exports = { listarIndicadores, listarAuditoria, listarReportes };
