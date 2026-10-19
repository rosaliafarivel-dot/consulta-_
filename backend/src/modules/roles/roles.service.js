const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_VALIDOS = ['activo', 'inactivo'];

async function listar() {
  const registros = await prisma.rol.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapRol);
}

async function crear({ rls_nombre, rls_codigo, rls_descripcion }) {
  const existente = await prisma.rol.findUnique({ where: { codigo: rls_codigo } });
  if (existente) {
    throw new ApiError(409, 'codigo_duplicado', 'Ya existe un rol con ese código');
  }
  const creado = await prisma.rol.create({
    data: { nombre: rls_nombre, codigo: rls_codigo, descripcion: rls_descripcion ?? null, estado: 'activo' },
  });
  return mapRol(creado);
}

async function actualizar(id, { rls_nombre, rls_descripcion, rls_estado }) {
  if (rls_estado !== undefined && !ESTADOS_VALIDOS.includes(rls_estado)) {
    throw new ApiError(400, 'estado_invalido', `rls_estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.rol.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'rol_no_encontrado', 'El rol no existe');
  }
  const data = {};
  if (rls_nombre !== undefined) data.nombre = rls_nombre;
  if (rls_descripcion !== undefined) data.descripcion = rls_descripcion;
  if (rls_estado !== undefined) data.estado = rls_estado;
  const actualizado = await prisma.rol.update({ where: { id: existente.id }, data });
  return mapRol(actualizado);
}

function mapRol(r) {
  return {
    rls_id: r.id,
    rls_nombre: r.nombre,
    rls_codigo: r.codigo,
    rls_descripcion: r.descripcion,
    rls_estado: r.estado,
  };
}

module.exports = { listar, crear, actualizar };
