const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_EQUIPO_VALIDOS = ['operativo', 'en_uso', 'mantenimiento', 'fuera_servicio'];
const ESTADOS_CAMA_VALIDOS = ['disponible', 'ocupada', 'aislamiento', 'mantenimiento'];

async function listarCamas() {
  const registros = await prisma.camaUti.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapCama);
}

/** Da de alta una nueva cama de UTI en el catálogo (antes solo se agregaba a un arreglo en memoria del frontend). */
async function crearCama({ numero, sector, estado }) {
  if (!numero || !String(numero).trim()) {
    throw new ApiError(400, 'numero_requerido', 'El número de cama es obligatorio');
  }
  if (!sector || !String(sector).trim()) {
    throw new ApiError(400, 'sector_requerido', 'El sector es obligatorio');
  }
  const estadoFinal = estado ?? 'disponible';
  if (!ESTADOS_CAMA_VALIDOS.includes(estadoFinal)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_CAMA_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.camaUti.findFirst({ where: { numero: String(numero).trim(), eliminado: false } });
  if (existente) {
    throw new ApiError(409, 'numero_duplicado', `Ya existe una cama con el número "${numero}"`);
  }
  const creada = await prisma.camaUti.create({
    data: {
      numero: String(numero).trim(),
      sector: String(sector).trim(),
      estado: estadoFinal,
      diasInternado: 0,
      pa: '-',
      spo2: 0,
      fc: 0,
      temp: 0,
      fr: 0,
      eliminado: false,
    },
  });
  return mapCama(creada);
}

/** Baja lógica de una cama de UTI (nunca se borra el registro por su historial de FK con monitoreo). */
async function eliminarCama(id) {
  const cama = await prisma.camaUti.findUnique({ where: { id: Number(id) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama de UTI no existe');
  }
  if (cama.estado === 'ocupada') {
    throw new ApiError(409, 'cama_ocupada', 'No se puede eliminar una cama ocupada; dé de alta al paciente primero');
  }
  const actualizada = await prisma.camaUti.update({ where: { id: cama.id }, data: { eliminado: true } });
  return mapCama(actualizada);
}

/** Ocupa una cama de UTI con un paciente (admisión real, antes solo existía como dato estático). */
async function admitirPaciente(id, { paciente, ci, diagnostico, medico }) {
  const cama = await prisma.camaUti.findUnique({ where: { id: Number(id) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama de UTI no existe');
  }
  if (cama.estado !== 'disponible') {
    throw new ApiError(409, 'cama_ocupada', 'La cama seleccionada no está disponible');
  }
  const actualizada = await prisma.camaUti.update({
    where: { id: cama.id },
    data: { paciente, ci, diagnostico, medico, estado: 'ocupada', diasInternado: 0 },
  });
  return mapCama(actualizada);
}

/** Da de alta a un paciente de UTI y libera la cama. */
async function darDeAlta(id) {
  const cama = await prisma.camaUti.findUnique({ where: { id: Number(id) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama de UTI no existe');
  }
  const actualizada = await prisma.camaUti.update({
    where: { id: cama.id },
    data: { paciente: null, ci: null, diagnostico: null, medico: null, estado: 'disponible', diasInternado: 0 },
  });
  return mapCama(actualizada);
}

/** Edición cosmética (número/sector) de una cama, separada de admitir/alta. */
async function actualizarDatos(id, { numero, sector }) {
  const cama = await prisma.camaUti.findUnique({ where: { id: Number(id) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama de UTI no existe');
  }
  const data = {};
  if (numero !== undefined) data.numero = numero;
  if (sector !== undefined) data.sector = sector;
  const actualizada = await prisma.camaUti.update({ where: { id: cama.id }, data });
  return mapCama(actualizada);
}

async function listarMonitoreo() {
  const registros = await prisma.monitoreoUti.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapMonitoreo);
}

async function listarEquipos() {
  const registros = await prisma.equipoUti.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEquipo);
}

/** Registra un nuevo equipo de UTI (antes solo se agregaba a un arreglo en memoria del frontend). */
async function crearEquipo(datos) {
  const creado = await prisma.equipoUti.create({ data: datosEquipoDesdeEntrada(datos) });
  return mapEquipo(creado);
}

async function actualizarEquipo(id, datos) {
  const existente = await prisma.equipoUti.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'equipo_no_encontrado', 'El equipo de UTI no existe');
  }
  const actualizado = await prisma.equipoUti.update({
    where: { id: existente.id },
    data: datosEquipoDesdeEntrada(datos, true),
  });
  return mapEquipo(actualizado);
}

/** Baja lógica del equipo (eliminación soft, nunca se borra el registro). */
async function eliminarEquipo(id) {
  const existente = await prisma.equipoUti.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'equipo_no_encontrado', 'El equipo de UTI no existe');
  }
  const actualizado = await prisma.equipoUti.update({ where: { id: existente.id }, data: { eliminado: true } });
  return mapEquipo(actualizado);
}

function datosEquipoDesdeEntrada(d, parcial = false) {
  if (d.estado !== undefined && !ESTADOS_EQUIPO_VALIDOS.includes(d.estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_EQUIPO_VALIDOS.join(', ')}`);
  }
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.nombre !== undefined) set('nombre', d.nombre);
  if (d.tipo !== undefined) set('tipo', d.tipo);
  if (d.marca !== undefined) set('marca', d.marca);
  if (d.cama !== undefined) set('cama', d.cama || null);
  if (d.estado !== undefined) set('estado', d.estado);
  if (d.cantidad !== undefined) set('cantidad', d.cantidad);
  if (d.numeroSerie !== undefined) set('numeroSerie', d.numeroSerie);
  if (!parcial) data.estado = data.estado ?? 'operativo';
  return data;
}

function mapCama(c) {
  return {
    id: c.id,
    numero: c.numero,
    sector: c.sector,
    paciente: c.paciente,
    ci: c.ci,
    diagnostico: c.diagnostico,
    medico: c.medico,
    diasInternado: c.diasInternado,
    estado: c.estado,
    pa: c.pa,
    spo2: c.spo2,
    fc: c.fc,
    temp: c.temp,
    fr: c.fr,
    eliminado: c.eliminado,
  };
}

function mapMonitoreo(m) {
  return {
    id: m.id,
    paciente: m.paciente,
    cama: m.cama,
    ci: m.ci,
    pa: m.pa,
    spo2: m.spo2,
    fc: m.fc,
    temp: m.temp,
    fr: m.fr,
    vm: m.vm,
    glasgow: m.glasgow,
    diuresis: m.diuresis,
    ultimaActualizacion: m.ultimaActualizacion,
    alertas: m.alertas,
  };
}

function mapEquipo(e) {
  return {
    id: e.id,
    nombre: e.nombre,
    tipo: e.tipo,
    marca: e.marca,
    cama: e.cama,
    estado: e.estado,
    cantidad: e.cantidad,
    numeroSerie: e.numeroSerie,
    eliminado: e.eliminado,
  };
}

module.exports = {
  listarCamas, admitirPaciente, darDeAlta, actualizarDatos, listarMonitoreo,
  crearCama, eliminarCama,
  listarEquipos, crearEquipo, actualizarEquipo, eliminarEquipo,
};
