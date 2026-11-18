const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_VALIDOS = ['activo', 'inactivo'];

async function listar({ paraLogin = false } = {}) {
  const registros = await prisma.establecimiento.findMany({ orderBy: { id: 'asc' } });
  const opciones = registros.map(mapEstablecimiento);
  const principal = require('../../config/servidor-principal-local');
  return paraLogin && principal.habilitado() ? [principal.opcionPrincipal(), ...opciones] : opciones;
}

/**
 * Antes de esto, `Establecimiento` no tenía ningún endpoint de escritura en
 * todo el backend — el sistema quedaba topado en los establecimientos
 * sembrados, ya que decenas de módulos (Ambulancias, Personal de Salud,
 * Trabajo Social, Almacenes, Médicos, Reservas...) dependen de un
 * establecimientoId real.
 */
async function crear(datos) {
  const creado = await prisma.establecimiento.create({ data: datosDesdeEntrada(datos) });
  return mapEstablecimiento(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.establecimiento.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'establecimiento_no_encontrado', 'El establecimiento no existe');
  }
  const actualizado = await prisma.establecimiento.update({ where: { id: existente.id }, data: datosDesdeEntrada(datos, true) });
  return mapEstablecimiento(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  if (d.stb_estado !== undefined && !ESTADOS_VALIDOS.includes(d.stb_estado)) {
    throw new ApiError(400, 'estado_invalido', `stb_estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.stb_nombre !== undefined) set('nombre', d.stb_nombre);
  if (d.stb_tipo !== undefined) set('tipo', d.stb_tipo);
  if (d.stb_departamento !== undefined) set('departamento', d.stb_departamento);
  if (d.stb_ciudad !== undefined) set('ciudad', d.stb_ciudad);
  if (d.stb_direccion !== undefined) set('direccion', d.stb_direccion);
  if (d.stb_telefono !== undefined) set('telefono', d.stb_telefono);
  if (d.stb_nivel !== undefined) set('nivel', d.stb_nivel);
  if (d.stb_ente_gestor !== undefined) set('enteGestor', d.stb_ente_gestor);
  if (d.stb_estado !== undefined) set('estado', d.stb_estado);
  if (d.stb_admin_usuario_id !== undefined) set('adminUsuarioId', d.stb_admin_usuario_id || null);
  if (!parcial) data.estado = data.estado ?? 'activo';
  return data;
}

function mapEstablecimiento(e) {
  return {
    stb_id: e.id,
    stb_nombre: e.nombre,
    stb_tipo: e.tipo,
    stb_departamento: e.departamento,
    stb_ciudad: e.ciudad,
    stb_direccion: e.direccion,
    stb_telefono: e.telefono,
    stb_nivel: e.nivel,
    stb_ente_gestor: e.enteGestor,
    stb_estado: e.estado,
    stb_admin_usuario_id: e.adminUsuarioId,
  };
}

module.exports = { listar, crear, actualizar, mapEstablecimiento };
