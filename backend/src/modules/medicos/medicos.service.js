const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.medico.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapMedico);
}

async function crear(datos) {
  const existente = await prisma.medico.findFirst({ where: { ci: datos.mdc_ci } });
  if (existente) {
    throw new ApiError(409, 'ci_duplicado', 'Ya existe un médico con ese CI');
  }
  const creado = await prisma.medico.create({ data: datosDesdeEntrada(datos) });
  return mapMedico(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.medico.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'medico_no_encontrado', 'El médico no existe');
  }
  const actualizado = await prisma.medico.update({ where: { id: Number(id) }, data: datosDesdeEntrada(datos, true) });
  return mapMedico(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const mayusculas = valor => typeof valor === 'string' ? valor.trim().replace(/\s+/g, ' ').toUpperCase() : valor;
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.mdc_ci !== undefined) set('ci', mayusculas(d.mdc_ci));
  if (d.mdc_nombre !== undefined) set('nombre', mayusculas(d.mdc_nombre));
  if (d.mdc_apellido_paterno !== undefined) set('apellidoPaterno', mayusculas(d.mdc_apellido_paterno));
  if (d.mdc_apellido_materno !== undefined) set('apellidoMaterno', mayusculas(d.mdc_apellido_materno));
  if (d.mdc_registro_profesional !== undefined) set('registroProfesional', mayusculas(d.mdc_registro_profesional));
  if (d.mdc_especialidad_id !== undefined) set('especialidadId', d.mdc_especialidad_id);
  if (d.mdc_establecimiento_id !== undefined) set('establecimientoId', d.mdc_establecimiento_id);
  if (d.mdc_telefono !== undefined) set('telefono', typeof d.mdc_telefono === 'string' ? d.mdc_telefono.trim() : d.mdc_telefono);
  if (d.mdc_email !== undefined) set('email', typeof d.mdc_email === 'string' ? d.mdc_email.trim().toLowerCase() : d.mdc_email);
  if (d.mdc_usuario_id !== undefined) set('usuarioId', d.mdc_usuario_id || null);
  if (d.mdc_estado !== undefined) set('estado', d.mdc_estado);
  if (d.mdc_costo_hora !== undefined) set('costoHora', d.mdc_costo_hora || null);
  if (!parcial) {
    data.establecimientoId = data.establecimientoId ?? 1;
    data.estado = data.estado ?? 'activo';
  }
  return data;
}

function mapMedico(m) {
  return {
    mdc_id: m.id,
    mdc_ci: m.ci,
    mdc_nombre: m.nombre,
    mdc_apellido_paterno: m.apellidoPaterno,
    mdc_apellido_materno: m.apellidoMaterno,
    mdc_registro_profesional: m.registroProfesional,
    mdc_especialidad_id: m.especialidadId,
    mdc_establecimiento_id: m.establecimientoId,
    mdc_sede_id: m.sedeId ?? m.establecimientoId,
    mdc_telefono: m.telefono,
    mdc_email: m.email,
    mdc_usuario_id: m.usuarioId ?? 0,
    mdc_estado: m.estado,
    mdc_costo_hora: m.costoHora ?? undefined,
  };
}

module.exports = { listar, crear, actualizar, mapMedico };
