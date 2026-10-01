const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.medicamento.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapMedicamento);
}

async function crear(datos) {
  const existente = await prisma.medicamento.findUnique({ where: { codigo: datos.mdm_codigo } });
  if (existente) {
    throw new ApiError(409, 'codigo_duplicado', 'Ya existe un medicamento con ese código');
  }
  const creado = await prisma.medicamento.create({
    data: {
      codigo: datos.mdm_codigo,
      nombreComercial: datos.mdm_nombre_comercial,
      principioActivo: datos.mdm_principio_activo,
      concentracion: datos.mdm_concentracion,
      formaFarmaceutica: datos.mdm_forma_farmaceutica,
      viaAdministracion: datos.mdm_via_administracion,
      grupoTerapeutico: datos.mdm_grupo_terapeutico,
      estado: datos.mdm_estado || 'activo',
    },
  });
  return mapMedicamento(creado);
}

function mapMedicamento(m) {
  return {
    mdm_id: m.id,
    mdm_codigo: m.codigo,
    mdm_nombre_comercial: m.nombreComercial,
    mdm_principio_activo: m.principioActivo,
    mdm_concentracion: m.concentracion,
    mdm_forma_farmaceutica: m.formaFarmaceutica,
    mdm_via_administracion: m.viaAdministracion,
    mdm_grupo_terapeutico: m.grupoTerapeutico,
    mdm_estado: m.estado,
  };
}

async function actualizar(id, datos) {
  const existente = await prisma.medicamento.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'medicamento_no_encontrado', 'El medicamento no existe');
  }
  const data = {};
  const set = (campo, valor) => { if (valor !== undefined) data[campo] = valor; };
  set('nombreComercial', datos.mdm_nombre_comercial);
  set('principioActivo', datos.mdm_principio_activo);
  set('concentracion', datos.mdm_concentracion);
  set('formaFarmaceutica', datos.mdm_forma_farmaceutica);
  set('viaAdministracion', datos.mdm_via_administracion);
  set('grupoTerapeutico', datos.mdm_grupo_terapeutico);
  set('estado', datos.mdm_estado);
  const actualizado = await prisma.medicamento.update({ where: { id: Number(id) }, data });
  return mapMedicamento(actualizado);
}

module.exports = { listar, crear, actualizar, mapMedicamento };
