const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const bitacora = require('./bitacora.service');

async function listar(tipo) {
  const registros = await prisma.almacen.findMany({ ...(tipo ? { where: { tipo } } : {}), orderBy: { id: 'asc' } });
  return registros.map(mapAlmacen);
}

/** Reporte agregado de Almacenes: primer reporte real del módulo. */
async function obtenerReporte() {
  const [almacenes, medicamentos, ingresos, ingresoDetalles, remisiones, remisionDetalles] = await Promise.all([
    prisma.almacen.findMany(),
    prisma.medicamento.findMany(),
    prisma.ingresoCabecera.findMany(),
    prisma.ingresoDetalle.findMany({ include: { cabecera: true } }),
    prisma.remisionCabecera.findMany(),
    prisma.remisionDetalle.findMany({ include: { cabecera: true } }),
  ]);

  const nombreMedicamento = (id) => medicamentos.find((m) => m.id === id)?.nombreComercial ?? `Medicamento #${id}`;

  const movimientosPorAlmacen = almacenes.map((a) => ({
    almacenId: a.id,
    nombre: a.nombre,
    ingresos: ingresos.filter((i) => i.almacenId === a.id).length,
    remisiones: remisiones.filter((r) => r.almacenId === a.id).length,
  }));

  const sumarPorMedicamento = (detalles, filtroEstado) => {
    const mapa = new Map();
    for (const d of detalles) {
      if (d.cabecera.estado !== filtroEstado) continue;
      mapa.set(d.medicamentoId, (mapa.get(d.medicamentoId) ?? 0) + d.cantidad);
    }
    return [...mapa.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([medicamentoId, cantidad]) => ({ medicamentoId, nombre: nombreMedicamento(medicamentoId), cantidad }));
  };

  return {
    resumen: {
      total_almacenes: almacenes.filter((a) => a.activo).length,
      ingresos_pendientes: ingresos.filter((i) => i.estado === 'pendiente').length,
      ingresos_confirmados: ingresos.filter((i) => i.estado === 'confirmado').length,
      remisiones_pendientes: remisiones.filter((r) => r.estado === 'pendiente').length,
      remisiones_confirmadas: remisiones.filter((r) => r.estado === 'confirmada').length,
    },
    movimientos_por_almacen: movimientosPorAlmacen,
    top_medicamentos_ingresados: sumarPorMedicamento(ingresoDetalles, 'confirmado'),
    top_medicamentos_remitidos: sumarPorMedicamento(remisionDetalles, 'confirmada'),
  };
}

async function crear({ alm_codigo, alm_nombre, alm_ubicacion, alm_tipo }) {
  const existente = await prisma.almacen.findUnique({ where: { codigo: alm_codigo } });
  if (existente) {
    throw new ApiError(409, 'codigo_duplicado', 'Ya existe un almacén con ese código');
  }
  const actor = bitacora.actor();
  const creado = await prisma.almacen.create({
    data: { codigo: alm_codigo, nombre: alm_nombre, ubicacion: alm_ubicacion, tipo: alm_tipo, activo: true },
  });
  await bitacora.registrar(prisma, {
    actor, accion: 'almacen.crear', entidad: 'almacen', entidadId: creado.id, documento: creado.codigo, almacenId: creado.id,
    resumen: `Almacén ${creado.codigo} «${creado.nombre}» creado (${creado.tipo})`,
    datos: { codigo: creado.codigo, nombre: creado.nombre, ubicacion: creado.ubicacion, tipo: creado.tipo },
  });
  return mapAlmacen(creado);
}

function mapAlmacen(a) {
  return {
    alm_id: a.id,
    alm_codigo: a.codigo,
    alm_nombre: a.nombre,
    alm_ubicacion: a.ubicacion,
    alm_tipo: a.tipo,
    alm_activo: a.activo,
  };
}

module.exports = { listar, crear, obtenerReporte, mapAlmacen };
