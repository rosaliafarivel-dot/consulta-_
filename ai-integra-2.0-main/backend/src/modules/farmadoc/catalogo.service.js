const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { esDuplicado, textoObligatorio, numeroNoNegativo, aNumero } = require('./farmadoc.util');

const mapCategoria = (c) => ({ fdc_id: c.id, fdc_nombre: c.nombre, fdc_activo: c.activo });

const mapInsumo = (i) => ({
  fdi_id: i.id,
  fdi_nombre: i.nombre,
  fdi_categoria_id: i.categoriaId,
  fdi_categoria_nombre: i.categoria?.nombre ?? null,
  fdi_unidad_medida: i.unidadMedida,
  fdi_stock_minimo: aNumero(i.stockMinimo),
  fdi_activo: i.activo,
});

async function listarCategorias() {
  const filas = await prisma.farmadocCategoria.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
  return filas.map(mapCategoria);
}

async function listarInsumos({ soloActivos = false } = {}) {
  const filas = await prisma.farmadocInsumo.findMany({
    where: soloActivos ? { activo: true } : undefined,
    orderBy: [{ categoria: { nombre: 'asc' } }, { nombre: 'asc' }],
    include: { categoria: true },
  });
  return filas.map(mapInsumo);
}

async function validarInsumo({ fdi_nombre, fdi_categoria_id, fdi_unidad_medida, fdi_stock_minimo }) {
  const nombre = textoObligatorio(fdi_nombre);
  const categoriaId = Number(fdi_categoria_id);
  const unidadMedida = textoObligatorio(fdi_unidad_medida);
  const stockMinimo = numeroNoNegativo(fdi_stock_minimo);
  if (!nombre || !Number.isInteger(categoriaId) || categoriaId <= 0 || !unidadMedida || stockMinimo === null) {
    throw new ApiError(400, 'datos_invalidos',
      'Completa nombre, categoría, unidad de medida y un stock mínimo válido (número mayor o igual a 0).');
  }
  const categoria = await prisma.farmadocCategoria.findUnique({ where: { id: categoriaId } });
  if (!categoria) throw new ApiError(400, 'categoria_invalida', 'La categoría elegida no existe.');
  return { nombre, categoriaId, unidadMedida, stockMinimo };
}

async function crearInsumo(datos) {
  const data = await validarInsumo(datos);
  try {
    const creado = await prisma.farmadocInsumo.create({ data: { ...data, activo: true }, include: { categoria: true } });
    return mapInsumo(creado);
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe un insumo con ese nombre en esa categoría.');
    throw err;
  }
}

async function editarInsumo(id, datos) {
  const idNum = Number(id);
  if (!Number.isInteger(idNum) || idNum <= 0) throw new ApiError(400, 'datos_invalidos', 'Insumo inválido.');
  const data = await validarInsumo(datos);
  try {
    const actualizado = await prisma.farmadocInsumo.update({ where: { id: idNum }, data, include: { categoria: true } });
    return mapInsumo(actualizado);
  } catch (err) {
    if (esDuplicado(err)) throw new ApiError(409, 'duplicado', 'Ya existe otro insumo con ese nombre en esa categoría.');
    if (err.code === 'P2025') throw new ApiError(404, 'no_encontrado', 'El insumo no existe.');
    throw err;
  }
}

module.exports = { listarCategorias, listarInsumos, crearInsumo, editarInsumo, mapCategoria, mapInsumo };
