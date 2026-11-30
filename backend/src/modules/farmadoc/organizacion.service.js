const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { esDuplicado, textoObligatorio, idPositivo, fechaHora } = require('./farmadoc.util');

const mapDepartamento = (d) => ({
  fdd_id: d.id,
  fdd_nombre: d.nombre,
  fdd_descripcion: d.descripcion,
  fdd_activo: d.activo,
  fdd_creado_en: fechaHora(d.creadoEn),
  fdd_sucursales_activas: d._count?.sucursales ?? 0,
});

const mapSucursal = (s) => ({
  fds_id: s.id,
  fds_nombre: s.nombre,
  fds_direccion: s.direccion,
  fds_departamento_id: s.departamentoId,
  fds_departamento_nombre: s.departamento?.nombre ?? null,
  fds_activo: s.activo,
  fds_creado_en: fechaHora(s.creadoEn),
});

// ── Departamentos ────────────────────────────────────────────────────

async function listarDepartamentos() {
  const filas = await prisma.farmadocDepartamento.findMany({
    orderBy: { nombre: 'asc' },
    include: { _count: { select: { sucursales: { where: { activo: true } } } } },
  });
  return filas.map(mapDepartamento);
}

/** Un departamento nace con su primera sucursal (así ningún departamento activo queda vacío). */
async function crearDepartamento({ fdd_nombre, fdd_descripcion, sucursal_inicial }) {
  const nombre = textoObligatorio(fdd_nombre);
  const sucursalNombre = textoObligatorio(sucursal_inicial?.fds_nombre);
  if (!nombre || !sucursalNombre) {
    throw new ApiError(400, 'datos_invalidos', 'El nombre del departamento y el de su primera sucursal son obligatorios.');
  }
  try {
    const creado = await prisma.$transaction(async (tx) => {
      const departamento = await tx.farmadocDepartamento.create({
        data: { nombre, descripcion: textoObligatorio(fdd_descripcion) || null },
      });
      await tx.farmadocSucursal.create({
        data: {
          nombre: sucursalNombre,
          direccion: textoObligatorio(sucursal_inicial?.fds_direccion) || null,
          departamentoId: departamento.id,
        },
      });
      return departamento;
    });
    return mapDepartamento({ ...creado, _count: { sucursales: 1 } });
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe un departamento con ese nombre.');
    throw err;
  }
}

async function editarDepartamento(id, { fdd_nombre, fdd_descripcion }) {
  const nombre = textoObligatorio(fdd_nombre);
  if (!nombre) throw new ApiError(400, 'datos_invalidos', 'El nombre del departamento es obligatorio.');
  const idNum = idPositivo(id, 'Departamento inválido.');
  try {
    const actualizado = await prisma.farmadocDepartamento.update({
      where: { id: idNum },
      data: { nombre, descripcion: textoObligatorio(fdd_descripcion) || null },
    });
    return mapDepartamento(actualizado);
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe otro departamento con ese nombre.');
    if (err.code === 'P2025') throw new ApiError(404, 'no_encontrado', 'El departamento no existe.');
    throw err;
  }
}

async function cambiarEstadoDepartamento(id, activo) {
  const idNum = idPositivo(id, 'Departamento inválido.');
  if (typeof activo !== 'boolean') throw new ApiError(400, 'datos_invalidos', 'activo debe ser true o false.');
  if (!activo) {
    const activas = await prisma.farmadocSucursal.count({ where: { departamentoId: idNum, activo: true } });
    if (activas > 0) {
      throw new ApiError(409, 'departamento_con_sucursales',
        'No se puede dar de baja: este departamento todavía tiene sucursales activas. Desactívalas o reasígnalas primero.');
    }
  }
  try {
    const d = await prisma.farmadocDepartamento.update({ where: { id: idNum }, data: { activo } });
    return mapDepartamento(d);
  } catch (err) {
    if (err.code === 'P2025') throw new ApiError(404, 'no_encontrado', 'El departamento no existe.');
    throw err;
  }
}

// ── Sucursales ───────────────────────────────────────────────────────

async function listarSucursales() {
  const filas = await prisma.farmadocSucursal.findMany({
    orderBy: [{ departamento: { nombre: 'asc' } }, { nombre: 'asc' }],
    include: { departamento: true },
  });
  return filas.map(mapSucursal);
}

async function validarDatosSucursal({ fds_nombre, fds_direccion, fds_departamento_id }) {
  const nombre = textoObligatorio(fds_nombre);
  const departamentoId = Number(fds_departamento_id);
  if (!nombre || !Number.isInteger(departamentoId) || departamentoId <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'El nombre de la sucursal y el departamento son obligatorios.');
  }
  const departamento = await prisma.farmadocDepartamento.findFirst({ where: { id: departamentoId, activo: true } });
  if (!departamento) throw new ApiError(400, 'departamento_invalido', 'El departamento elegido no existe o está inactivo.');
  return { nombre, direccion: textoObligatorio(fds_direccion) || null, departamentoId };
}

async function crearSucursal(datos) {
  const data = await validarDatosSucursal(datos);
  try {
    const s = await prisma.farmadocSucursal.create({ data, include: { departamento: true } });
    return mapSucursal(s);
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe una sucursal con ese nombre en ese departamento.');
    throw err;
  }
}

async function editarSucursal(id, datos) {
  const idNum = idPositivo(id, 'Sucursal inválida.');
  const data = await validarDatosSucursal(datos);
  try {
    const s = await prisma.farmadocSucursal.update({ where: { id: idNum }, data, include: { departamento: true } });
    return mapSucursal(s);
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe otra sucursal con ese nombre en ese departamento.');
    if (err.code === 'P2025') throw new ApiError(404, 'no_encontrado', 'La sucursal indicada no existe.');
    throw err;
  }
}

/** No se puede desactivar la única sucursal activa de un departamento. */
async function cambiarEstadoSucursal(id, activo) {
  const idNum = idPositivo(id, 'Sucursal inválida.');
  if (typeof activo !== 'boolean') throw new ApiError(400, 'datos_invalidos', 'activo debe ser true o false.');
  const sucursal = await prisma.farmadocSucursal.findUnique({ where: { id: idNum } });
  if (!sucursal) throw new ApiError(404, 'no_encontrado', 'La sucursal indicada no existe.');
  if (!activo) {
    const activas = await prisma.farmadocSucursal.count({ where: { departamentoId: sucursal.departamentoId, activo: true } });
    if (activas <= 1) {
      throw new ApiError(409, 'ultima_sucursal_activa',
        'No se puede desactivar: es la única sucursal activa de su departamento. Desactiva el departamento en su lugar, o crea otra sucursal antes.');
    }
  }
  const s = await prisma.farmadocSucursal.update({ where: { id: idNum }, data: { activo }, include: { departamento: true } });
  return mapSucursal(s);
}

/**
 * Datos del mapa de inicio: departamentos activos con sus sucursales activas y el estado del
 * reporte del mes en curso de cada sucursal (null = todavía no hay movimiento cargado).
 * No exige permiso de Organización: lo ve cualquier usuario con acceso a Farmacia (como el
 * menú de inicio de Farmadoc).
 */
async function mapaSucursales(hoy = new Date()) {
  const mes = hoy.getMonth() + 1;
  const anio = hoy.getFullYear();
  const [departamentos, movimientos] = await Promise.all([
    prisma.farmadocDepartamento.findMany({
      where: { activo: true },
      orderBy: { nombre: 'asc' },
      include: { sucursales: { where: { activo: true }, orderBy: { nombre: 'asc' } } },
    }),
    prisma.farmadocMovimiento.findMany({ where: { mes, anio }, select: { sucursalId: true, estado: true } }),
  ]);
  const estadoPorSucursal = new Map(movimientos.map((m) => [m.sucursalId, m.estado]));
  return {
    periodo: { mes, anio },
    departamentos: departamentos
      .filter((d) => d.sucursales.length > 0)
      .map((d) => ({
        fdd_id: d.id,
        fdd_nombre: d.nombre,
        sucursales: d.sucursales.map((s) => ({
          fds_id: s.id,
          fds_nombre: s.nombre,
          fds_direccion: s.direccion,
          fds_estado_periodo: estadoPorSucursal.get(s.id) ?? null,
        })),
      })),
  };
}

/**
 * Existencias de una sucursal según su último reporte ENVIADO o VALIDADO (los borradores no cuentan:
 * todavía no son oficiales). Es el saldo de cierre de ese mes, no un inventario en tiempo real.
 * Lo ve cualquier usuario con sesión, igual que el mapa.
 */
async function stockSucursal(id) {
  const idNum = idPositivo(id, 'Sucursal inválida.');
  const sucursal = await prisma.farmadocSucursal.findUnique({ where: { id: idNum } });
  if (!sucursal) throw new ApiError(404, 'no_encontrado', 'La sucursal no existe.');
  const mov = await prisma.farmadocMovimiento.findFirst({
    where: { sucursalId: idNum, estado: { in: ['enviado', 'validado'] } },
    orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
    include: { lineas: { include: { insumo: { include: { categoria: true } } } } },
  });
  const base = { fds_id: sucursal.id, fds_nombre: sucursal.nombre };
  if (!mov) return { ...base, periodo: null, estado: null, insumos: [] };
  const insumos = mov.lineas
    .map((l) => {
      const saldo = Number(l.saldoActual);
      const minimo = Number(l.insumo.stockMinimo);
      return {
        fdi_id: l.insumo.id,
        fdi_nombre: l.insumo.nombre,
        fdi_categoria: l.insumo.categoria.nombre,
        fdi_unidad_medida: l.insumo.unidadMedida,
        fdi_stock_minimo: minimo,
        fdl_ingresos: Number(l.ingresos),
        fdl_egresos: Number(l.egresos),
        fdl_saldo_actual: saldo,
        bajo_minimo: minimo > 0 && saldo < minimo,
      };
    })
    .sort((a, b) => a.fdi_categoria.localeCompare(b.fdi_categoria, 'es') || a.fdi_nombre.localeCompare(b.fdi_nombre, 'es'));
  return { ...base, periodo: { mes: mov.mes, anio: mov.anio }, estado: mov.estado, insumos };
}

module.exports = {
  listarDepartamentos, crearDepartamento, editarDepartamento, cambiarEstadoDepartamento,
  listarSucursales, crearSucursal, editarSucursal, cambiarEstadoSucursal,
  mapDepartamento, mapSucursal, mapaSucursales, stockSucursal,
};
