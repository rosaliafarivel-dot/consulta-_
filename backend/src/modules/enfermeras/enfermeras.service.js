const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.enfermera.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEnfermera);
}

async function crear(datos) {
  const existente = await prisma.enfermera.findFirst({ where: { ci: datos.enf_ci } });
  if (existente) {
    throw new ApiError(409, 'ci_duplicado', 'Ya existe una enfermera/o con ese CI');
  }
  const creado = await prisma.enfermera.create({ data: datosDesdeEntrada(datos) });
  return mapEnfermera(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.enfermera.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'enfermera_no_encontrada', 'La enfermera/o no existe');
  }
  const actualizado = await prisma.enfermera.update({ where: { id: Number(id) }, data: datosDesdeEntrada(datos, true) });
  return mapEnfermera(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.enf_ci !== undefined) set('ci', d.enf_ci);
  if (d.enf_nombre !== undefined) set('nombre', d.enf_nombre?.trim().toUpperCase());
  if (d.enf_apellido_paterno !== undefined) set('apellidoPaterno', d.enf_apellido_paterno?.trim().toUpperCase());
  if (d.enf_apellido_materno !== undefined) set('apellidoMaterno', d.enf_apellido_materno == null ? null : d.enf_apellido_materno.trim().toUpperCase());
  if (d.enf_registro_profesional !== undefined) set('registroProfesional', d.enf_registro_profesional);
  if (d.enf_area !== undefined) set('area', d.enf_area);
  if (d.enf_establecimiento_id !== undefined) set('establecimientoId', d.enf_establecimiento_id);
  if (d.enf_telefono !== undefined) set('telefono', d.enf_telefono);
  if (d.enf_email !== undefined) set('email', d.enf_email);
  if (d.enf_usuario_id !== undefined) set('usuarioId', d.enf_usuario_id || null);
  if (d.enf_estado !== undefined) set('estado', d.enf_estado);
  if (d.enf_categoria !== undefined) set('categoria', d.enf_categoria);
  if (d.enf_vinculo !== undefined) set('vinculo', d.enf_vinculo || null);
  if (d.enf_no_sabados !== undefined) set('noSabados', !!d.enf_no_sabados);
  if (d.enf_fecha_ingreso !== undefined) set('fechaIngreso', d.enf_fecha_ingreso ? new Date(`${String(d.enf_fecha_ingreso).slice(0, 10)}T00:00:00Z`) : null);
  if (d.enf_fecha_baja !== undefined) set('fechaBaja', d.enf_fecha_baja ? new Date(`${String(d.enf_fecha_baja).slice(0, 10)}T00:00:00Z`) : null);
  if (!parcial) {
    data.establecimientoId = data.establecimientoId ?? 1;
    data.estado = data.estado ?? 'activo';
  }
  return data;
}

function mapEnfermera(e) {
  return {
    enf_id: e.id,
    enf_ci: e.ci,
    enf_nombre: e.nombre,
    enf_apellido_paterno: e.apellidoPaterno,
    enf_apellido_materno: e.apellidoMaterno ?? '',
    enf_registro_profesional: e.registroProfesional ?? '',
    enf_area: e.area,
    enf_establecimiento_id: e.establecimientoId,
    enf_telefono: e.telefono ?? '',
    enf_email: e.email ?? '',
    enf_usuario_id: e.usuarioId ?? 0,
    enf_estado: e.estado,
    enf_categoria: e.categoria,
    enf_vinculo: e.vinculo ?? '',
    enf_no_sabados: e.noSabados,
    enf_fecha_ingreso: e.fechaIngreso ? e.fechaIngreso.toISOString().slice(0, 10) : null,
    enf_fecha_baja: e.fechaBaja ? e.fechaBaja.toISOString().slice(0, 10) : null,
  };
}

module.exports = { listar, crear, actualizar, mapEnfermera };
