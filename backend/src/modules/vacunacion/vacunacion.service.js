const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');

const ESTADOS_VACUNA = ['activo', 'inactivo'];

function mapVacuna(v) {
  return {
    vac_id: v.id,
    vac_nombre: v.nombre,
    vac_fabricante: v.fabricante,
    vac_enfermedad_prevenida: v.enfermedadPrevenida,
    vac_dosis_requeridas: v.dosisRequeridas,
    vac_estado: v.estado,
  };
}

function mapAplicacion(a) {
  return {
    apv_id: a.id,
    apv_persona_id: a.personaId,
    apv_ci: a.ci,
    apv_paciente: a.paciente,
    apv_vacuna_id: a.vacunaId,
    apv_vacuna_nombre: a.vacuna ? a.vacuna.nombre : undefined,
    apv_dosis_numero: a.dosisNumero,
    apv_fecha_aplicacion: a.fechaAplicacion,
    apv_lote: a.lote,
    apv_sitio_aplicacion: a.sitioAplicacion,
    apv_establecimiento_id: a.establecimientoId,
    apv_aplicado_por: a.aplicadoPor,
    apv_reaccion_adversa: a.reaccionAdversa,
    apv_estado: a.estado,
  };
}

async function listarCatalogo() {
  const registros = await prisma.vacuna.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapVacuna);
}

async function crearVacuna(datos) {
  const { nombre, fabricante, enfermedadPrevenida, dosisRequeridas } = datos || {};
  if (!nombre || !fabricante || !enfermedadPrevenida || !dosisRequeridas) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, fabricante, enfermedadPrevenida y dosisRequeridas son requeridos');
  }
  const dosis = Number(dosisRequeridas);
  if (!Number.isInteger(dosis) || dosis <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'dosisRequeridas debe ser un número entero positivo');
  }
  const creada = await prisma.vacuna.create({
    data: {
      nombre,
      fabricante,
      enfermedadPrevenida,
      dosisRequeridas: dosis,
      estado: 'activo',
    },
  });
  return mapVacuna(creada);
}

async function actualizarVacuna(id, datos) {
  const existente = await prisma.vacuna.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'vacuna_no_encontrada', 'La vacuna no existe');
  }
  if (datos.estado !== undefined && !ESTADOS_VACUNA.includes(datos.estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VACUNA.join(', ')}`);
  }
  const data = {};
  const set = (campo, valor) => { if (valor !== undefined) data[campo] = valor; };
  set('nombre', datos.nombre);
  set('fabricante', datos.fabricante);
  set('enfermedadPrevenida', datos.enfermedadPrevenida);
  if (datos.dosisRequeridas !== undefined) {
    const dosis = Number(datos.dosisRequeridas);
    if (!Number.isInteger(dosis) || dosis <= 0) {
      throw new ApiError(400, 'datos_invalidos', 'dosisRequeridas debe ser un número entero positivo');
    }
    data.dosisRequeridas = dosis;
  }
  set('estado', datos.estado);
  const actualizada = await prisma.vacuna.update({ where: { id: Number(id) }, data });
  return mapVacuna(actualizada);
}

async function listarAplicaciones(filtro = {}) {
  const registros = await prisma.aplicacionVacuna.findMany({
    where: porCi(filtro),
    orderBy: { id: 'desc' },
    include: { vacuna: true },
  });
  return registros.map(mapAplicacion);
}

async function registrarAplicacion(datos) {
  const {
    personaId, ci, paciente, vacunaId, dosisNumero, fechaAplicacion,
    lote, sitioAplicacion, establecimientoId, aplicadoPor,
  } = datos || {};

  if (!ci || !paciente || !vacunaId || !dosisNumero || !fechaAplicacion || !lote || !aplicadoPor) {
    throw new ApiError(400, 'datos_invalidos', 'ci, paciente, vacunaId, dosisNumero, fechaAplicacion, lote y aplicadoPor son requeridos');
  }

  const vacuna = await prisma.vacuna.findUnique({ where: { id: Number(vacunaId) } });
  if (!vacuna) {
    throw new ApiError(404, 'vacuna_no_encontrada', 'La vacuna no existe');
  }

  const dosis = Number(dosisNumero);
  if (!Number.isInteger(dosis) || dosis <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'dosisNumero debe ser un número entero positivo');
  }
  if (dosis > vacuna.dosisRequeridas) {
    throw new ApiError(400, 'dosis_invalida', `La vacuna ${vacuna.nombre} solo requiere ${vacuna.dosisRequeridas} dosis`);
  }

  const creada = await prisma.aplicacionVacuna.create({
    data: {
      personaId: personaId != null ? Number(personaId) : null,
      ci,
      paciente,
      vacunaId: Number(vacunaId),
      dosisNumero: dosis,
      fechaAplicacion: new Date(fechaAplicacion),
      lote,
      sitioAplicacion: sitioAplicacion || null,
      establecimientoId: establecimientoId != null ? Number(establecimientoId) : null,
      aplicadoPor,
      estado: 'aplicada',
    },
    include: { vacuna: true },
  });
  return mapAplicacion(creada);
}

async function anularAplicacion(id) {
  const existente = await prisma.aplicacionVacuna.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'aplicacion_no_encontrada', 'La aplicación no existe');
  }
  if (existente.estado === 'anulada') {
    throw new ApiError(409, 'ya_anulada', 'La aplicación ya se encuentra anulada');
  }
  const actualizada = await prisma.aplicacionVacuna.update({
    where: { id: Number(id) },
    data: { estado: 'anulada' },
    include: { vacuna: true },
  });
  return mapAplicacion(actualizada);
}

module.exports = {
  listarCatalogo,
  crearVacuna,
  actualizarVacuna,
  listarAplicaciones,
  registrarAplicacion,
  anularAplicacion,
  mapVacuna,
  mapAplicacion,
};
