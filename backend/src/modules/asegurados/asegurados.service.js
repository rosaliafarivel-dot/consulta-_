const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.asegurado.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapAsegurado);
}

async function crear(datos) {
  const existente = await prisma.asegurado.findUnique({ where: { ci: datos.sgr_ci } });
  if (existente) {
    throw new ApiError(409, 'ci_duplicado', 'Ya existe un asegurado con ese CI');
  }
  const creado = await prisma.asegurado.create({ data: datosDesdeEntrada(datos) });
  return mapAsegurado(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.asegurado.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'asegurado_no_encontrado', 'El asegurado no existe');
  }
  const actualizado = await prisma.asegurado.update({ where: { id: Number(id) }, data: datosDesdeEntrada(datos, true) });
  return mapAsegurado(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.sgr_ci !== undefined) set('ci', d.sgr_ci);
  if (d.sgr_ci_complemento !== undefined) set('ciComplemento', d.sgr_ci_complemento || null);
  if (d.sgr_ci_expedicion !== undefined) set('ciExpedicion', d.sgr_ci_expedicion);
  if (d.sgr_nombre !== undefined) set('nombre', d.sgr_nombre);
  if (d.sgr_apellido_paterno !== undefined) set('apellidoPaterno', d.sgr_apellido_paterno);
  if (d.sgr_apellido_materno !== undefined) set('apellidoMaterno', d.sgr_apellido_materno);
  if (d.sgr_fecha_nacimiento !== undefined) set('fechaNacimiento', new Date(d.sgr_fecha_nacimiento));
  if (d.sgr_genero !== undefined) set('genero', d.sgr_genero);
  if (d.sgr_telefono !== undefined) set('telefono', d.sgr_telefono);
  if (d.sgr_direccion !== undefined) set('direccion', d.sgr_direccion);
  if (d.sgr_empresa_id !== undefined) set('empresaId', d.sgr_empresa_id);
  if (d.sgr_num_patronal !== undefined) set('numPatronal', d.sgr_num_patronal);
  if (d.sgr_fecha_afiliacion !== undefined) set('fechaAfiliacion', new Date(d.sgr_fecha_afiliacion));
  if (d.sgr_estado !== undefined) set('estado', d.sgr_estado);
  if (d.sgr_tipo_asegurado !== undefined) set('tipoAsegurado', d.sgr_tipo_asegurado);
  if (d.sgr_grupo_sanguineo !== undefined) set('grupoSanguineo', d.sgr_grupo_sanguineo || null);
  if (!parcial) {
    data.tipoAsegurado = data.tipoAsegurado ?? 'titular';
    data.estado = data.estado ?? 'activo';
  }
  return data;
}

function mapAsegurado(a) {
  return {
    sgr_id: a.id,
    sgr_ci: a.ci,
    sgr_ci_complemento: a.ciComplemento ?? null,
    sgr_ci_expedicion: a.ciExpedicion,
    sgr_nombre: a.nombre,
    sgr_apellido_paterno: a.apellidoPaterno,
    sgr_apellido_materno: a.apellidoMaterno,
    sgr_fecha_nacimiento: a.fechaNacimiento.toISOString().slice(0, 10),
    sgr_genero: a.genero,
    sgr_telefono: a.telefono,
    sgr_direccion: a.direccion,
    sgr_empresa_id: a.empresaId,
    sgr_num_patronal: a.numPatronal,
    sgr_fecha_afiliacion: a.fechaAfiliacion.toISOString().slice(0, 10),
    sgr_estado: a.estado,
    sgr_tipo_asegurado: a.tipoAsegurado,
    sgr_grupo_sanguineo: a.grupoSanguineo ?? undefined,
  };
}

module.exports = { listar, crear, actualizar, mapAsegurado };
