const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.beneficiario.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapBeneficiario);
}

async function crear(datos) {
  const asegurado = await prisma.asegurado.findUnique({ where: { id: Number(datos.bnf_asegurado_id) } });
  if (!asegurado) {
    throw new ApiError(404, 'asegurado_no_encontrado', 'El asegurado titular no existe');
  }
  const existente = await prisma.beneficiario.findUnique({ where: { ci: datos.bnf_ci } });
  if (existente) {
    throw new ApiError(409, 'ci_duplicado', 'Ya existe un beneficiario con ese CI');
  }
  const creado = await prisma.beneficiario.create({ data: datosDesdeEntrada(datos) });
  return mapBeneficiario(creado);
}

async function actualizar(id, datos) {
  const existente = await prisma.beneficiario.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'beneficiario_no_encontrado', 'El beneficiario no existe');
  }
  const actualizado = await prisma.beneficiario.update({ where: { id: Number(id) }, data: datosDesdeEntrada(datos, true) });
  return mapBeneficiario(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.bnf_asegurado_id !== undefined) set('aseguradoId', d.bnf_asegurado_id);
  if (d.bnf_ci !== undefined) set('ci', d.bnf_ci);
  if (d.bnf_ci_complemento !== undefined) set('ciComplemento', d.bnf_ci_complemento || null);
  if (d.bnf_ci_expedicion !== undefined) set('ciExpedicion', d.bnf_ci_expedicion);
  if (d.bnf_nombre !== undefined) set('nombre', d.bnf_nombre);
  if (d.bnf_apellido_paterno !== undefined) set('apellidoPaterno', d.bnf_apellido_paterno);
  if (d.bnf_apellido_materno !== undefined) set('apellidoMaterno', d.bnf_apellido_materno);
  if (d.bnf_fecha_nacimiento !== undefined) set('fechaNacimiento', new Date(d.bnf_fecha_nacimiento));
  if (d.bnf_genero !== undefined) set('genero', d.bnf_genero);
  if (d.bnf_relacion_familiar !== undefined) set('relacionFamiliar', d.bnf_relacion_familiar);
  if (d.bnf_fecha_afiliacion !== undefined) set('fechaAfiliacion', new Date(d.bnf_fecha_afiliacion));
  if (d.bnf_estado !== undefined) set('estado', d.bnf_estado);
  if (!parcial) data.estado = data.estado ?? 'activo';
  return data;
}

function mapBeneficiario(b) {
  return {
    bnf_id: b.id,
    bnf_asegurado_id: b.aseguradoId,
    bnf_ci: b.ci,
    bnf_ci_complemento: b.ciComplemento ?? null,
    bnf_ci_expedicion: b.ciExpedicion,
    bnf_nombre: b.nombre,
    bnf_apellido_paterno: b.apellidoPaterno,
    bnf_apellido_materno: b.apellidoMaterno,
    bnf_fecha_nacimiento: b.fechaNacimiento.toISOString().slice(0, 10),
    bnf_genero: b.genero,
    bnf_relacion_familiar: b.relacionFamiliar,
    bnf_fecha_afiliacion: b.fechaAfiliacion.toISOString().slice(0, 10),
    bnf_estado: b.estado,
  };
}

module.exports = { listar, crear, actualizar, mapBeneficiario };
