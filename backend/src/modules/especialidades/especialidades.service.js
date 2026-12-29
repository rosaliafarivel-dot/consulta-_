const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

function normalizarClaveEspecialidad(valor) {
  return String(valor ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
}

function formatearMayus(valor) {
  return String(valor ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
}

async function validarNoDuplicada(nombre, excluirId = null) {
  const clave = normalizarClaveEspecialidad(nombre);
  if (!clave) {
    throw new ApiError(400, 'nombre_requerido', 'El nombre de la especialidad es obligatorio.');
  }
  const existentes = await prisma.especialidad.findMany({
    select: { id: true, nombre: true },
  });
  const duplicada = existentes.find(e =>
    (excluirId === null || e.id !== Number(excluirId)) &&
    normalizarClaveEspecialidad(e.nombre) === clave
  );
  if (duplicada) {
    throw new ApiError(
      400,
      'especialidad_duplicada',
      `Ya existe una especialidad equivalente: "${duplicada.nombre}". No se permiten especialidades duplicadas.`
    );
  }
}

async function listar() {
  const registros = await prisma.especialidad.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEspecialidad);
}

async function crear(datos) {
  const nombre = formatearMayus(datos.spc_nombre);
  await validarNoDuplicada(nombre);
  const registro = await prisma.especialidad.create({
    data: {
      nombre,
      codigo: datos.spc_codigo ? formatearMayus(datos.spc_codigo) : null,
      descripcion: datos.spc_descripcion ? formatearMayus(datos.spc_descripcion) : '',
      duracionConsulta: Number(datos.spc_duracion_consulta) || 20,
      fichasVirtuales: Number(datos.spc_fichas_virtuales) || 0,
      fichasPresenciales: Number(datos.spc_fichas_presenciales) || 0,
      activa: datos.spc_activa ?? true,
    },
  });
  return mapEspecialidad(registro);
}

async function actualizar(id, datos) {
  const existente = await prisma.especialidad.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'especialidad_no_encontrada', 'La especialidad no existe');
  }
  const data = {};
  if (datos.spc_nombre !== undefined) {
    const nombre = formatearMayus(datos.spc_nombre);
    await validarNoDuplicada(nombre, id);
    data.nombre = nombre;
  }
  if (datos.spc_codigo !== undefined) data.codigo = datos.spc_codigo ? formatearMayus(datos.spc_codigo) : null;
  if (datos.spc_descripcion !== undefined) data.descripcion = datos.spc_descripcion ? formatearMayus(datos.spc_descripcion) : '';
  if (datos.spc_duracion_consulta !== undefined) data.duracionConsulta = Number(datos.spc_duracion_consulta);
  if (datos.spc_fichas_virtuales !== undefined) data.fichasVirtuales = Number(datos.spc_fichas_virtuales);
  if (datos.spc_fichas_presenciales !== undefined) data.fichasPresenciales = Number(datos.spc_fichas_presenciales);
  if (datos.spc_activa !== undefined) data.activa = datos.spc_activa;

  const actualizado = await prisma.especialidad.update({ where: { id: Number(id) }, data });
  return mapEspecialidad(actualizado);
}

function mapEspecialidad(e) {
  return {
    spc_id: e.id,
    spc_nombre: e.nombre,
    spc_codigo: e.codigo,
    spc_descripcion: e.descripcion,
    spc_duracion_consulta: e.duracionConsulta,
    spc_fichas_virtuales: e.fichasVirtuales,
    spc_fichas_presenciales: e.fichasPresenciales,
    spc_activa: e.activa,
  };
}

module.exports = { listar, crear, actualizar, mapEspecialidad };
