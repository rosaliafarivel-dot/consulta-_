const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const TIPOS_ALERGIA = ['medicamento', 'alimento', 'ambiental', 'otro'];
const GRAVEDADES = ['leve', 'moderada', 'grave'];
const ESTADOS_ALERGIA = ['activa', 'inactiva'];

const CATEGORIAS_ANTECEDENTE = ['personal', 'familiar', 'quirurgico', 'cronico', 'habito', 'medicacion_habitual'];
const ESTADOS_ANTECEDENTE = ['activo', 'resuelto'];

const orden = { grave: 0, moderada: 1, leve: 2 };

function texto(valor) {
  const t = typeof valor === 'string' ? valor.trim() : '';
  return t || null;
}

function enLista(valor, lista, campo) {
  if (!lista.includes(valor)) {
    throw new ApiError(400, 'dato_invalido', `${campo} debe ser uno de: ${lista.join(', ')}`);
  }
  return valor;
}

async function exigirPersona(personaId) {
  const persona = await prisma.persona.findUnique({ where: { id: Number(personaId) } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
  return persona;
}

// ── Alergias ───────────────────────────────────────────────────────────────

function mapAlergia(a) {
  return {
    id: a.id,
    personaId: a.personaId,
    tipo: a.tipo,
    sustancia: a.sustancia,
    reaccion: a.reaccion,
    gravedad: a.gravedad,
    estado: a.estado,
    observaciones: a.observaciones,
    creadoEn: a.creadoEn.toISOString(),
  };
}

/** Las activas primero, y dentro de ellas las graves antes que las leves. */
async function listarAlergias(personaId, { incluirInactivas = false } = {}) {
  const filas = await prisma.alergiaPaciente.findMany({
    where: { personaId: Number(personaId), ...(incluirInactivas ? {} : { estado: 'activa' }) },
    orderBy: { id: 'asc' },
  });
  return filas
    .map(mapAlergia)
    .sort((a, b) => (a.estado === b.estado ? 0 : a.estado === 'activa' ? -1 : 1)
      || (orden[a.gravedad] ?? 3) - (orden[b.gravedad] ?? 3));
}

async function crearAlergia(personaId, datos, usuarioId) {
  await exigirPersona(personaId);
  const sustancia = texto(datos.sustancia);
  if (!sustancia) throw new ApiError(400, 'dato_invalido', 'La sustancia es obligatoria');

  const tipo = enLista(datos.tipo || 'medicamento', TIPOS_ALERGIA, 'tipo');
  const gravedad = enLista(datos.gravedad || 'leve', GRAVEDADES, 'gravedad');

  // No se duplica una alergia activa a la misma sustancia.
  const repetida = await prisma.alergiaPaciente.findFirst({
    where: { personaId: Number(personaId), estado: 'activa', sustancia: { equals: sustancia, mode: 'insensitive' } },
  });
  if (repetida) {
    throw new ApiError(409, 'alergia_duplicada', 'El paciente ya tiene registrada una alergia activa a esa sustancia');
  }

  const creada = await prisma.alergiaPaciente.create({
    data: {
      personaId: Number(personaId),
      tipo,
      sustancia,
      reaccion: texto(datos.reaccion),
      gravedad,
      observaciones: texto(datos.observaciones),
      registradoPor: usuarioId ? Number(usuarioId) : null,
    },
  });
  return mapAlergia(creada);
}

async function obtenerAlergia(id) {
  const alergia = await prisma.alergiaPaciente.findUnique({ where: { id: Number(id) } });
  if (!alergia) throw new ApiError(404, 'alergia_no_encontrada', 'La alergia no existe');
  return alergia;
}

async function actualizarAlergia(id, datos) {
  await obtenerAlergia(id);
  const data = {};
  if (datos.reaccion !== undefined) data.reaccion = texto(datos.reaccion);
  if (datos.observaciones !== undefined) data.observaciones = texto(datos.observaciones);
  if (datos.gravedad !== undefined) data.gravedad = enLista(datos.gravedad, GRAVEDADES, 'gravedad');
  if (datos.estado !== undefined) data.estado = enLista(datos.estado, ESTADOS_ALERGIA, 'estado');
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, 'dato_invalido', 'No hay nada para actualizar');
  }
  return mapAlergia(await prisma.alergiaPaciente.update({ where: { id: Number(id) }, data }));
}

// ── Antecedentes ───────────────────────────────────────────────────────────

function mapAntecedente(a) {
  return {
    id: a.id,
    personaId: a.personaId,
    categoria: a.categoria,
    descripcion: a.descripcion,
    parentesco: a.parentesco,
    anioInicio: a.anioInicio,
    estado: a.estado,
    observaciones: a.observaciones,
    creadoEn: a.creadoEn.toISOString(),
  };
}

async function listarAntecedentes(personaId) {
  const filas = await prisma.antecedentePaciente.findMany({
    where: { personaId: Number(personaId) },
    orderBy: { id: 'asc' },
  });
  return filas.map(mapAntecedente);
}

function validarAnio(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  const anio = Number(valor);
  const actual = new Date().getFullYear();
  if (!Number.isInteger(anio) || anio < 1900 || anio > actual) {
    throw new ApiError(400, 'dato_invalido', `anioInicio debe ser un año entre 1900 y ${actual}`);
  }
  return anio;
}

async function crearAntecedente(personaId, datos, usuarioId) {
  await exigirPersona(personaId);
  const descripcion = texto(datos.descripcion);
  if (!descripcion) throw new ApiError(400, 'dato_invalido', 'La descripción es obligatoria');

  const categoria = enLista(datos.categoria, CATEGORIAS_ANTECEDENTE, 'categoria');
  const parentesco = categoria === 'familiar' ? texto(datos.parentesco) : null;
  if (categoria === 'familiar' && !parentesco) {
    throw new ApiError(400, 'dato_invalido', 'Un antecedente familiar necesita el parentesco');
  }

  const creado = await prisma.antecedentePaciente.create({
    data: {
      personaId: Number(personaId),
      categoria,
      descripcion,
      parentesco,
      anioInicio: validarAnio(datos.anioInicio),
      observaciones: texto(datos.observaciones),
      registradoPor: usuarioId ? Number(usuarioId) : null,
    },
  });
  return mapAntecedente(creado);
}

async function obtenerAntecedente(id) {
  const antecedente = await prisma.antecedentePaciente.findUnique({ where: { id: Number(id) } });
  if (!antecedente) throw new ApiError(404, 'antecedente_no_encontrado', 'El antecedente no existe');
  return antecedente;
}

async function actualizarAntecedente(id, datos) {
  await obtenerAntecedente(id);
  const data = {};
  if (datos.descripcion !== undefined) {
    const d = texto(datos.descripcion);
    if (!d) throw new ApiError(400, 'dato_invalido', 'La descripción no puede quedar vacía');
    data.descripcion = d;
  }
  if (datos.observaciones !== undefined) data.observaciones = texto(datos.observaciones);
  if (datos.anioInicio !== undefined) data.anioInicio = validarAnio(datos.anioInicio);
  if (datos.estado !== undefined) data.estado = enLista(datos.estado, ESTADOS_ANTECEDENTE, 'estado');
  if (Object.keys(data).length === 0) {
    throw new ApiError(400, 'dato_invalido', 'No hay nada para actualizar');
  }
  return mapAntecedente(await prisma.antecedentePaciente.update({ where: { id: Number(id) }, data }));
}

module.exports = {
  TIPOS_ALERGIA, GRAVEDADES, CATEGORIAS_ANTECEDENTE,
  listarAlergias, crearAlergia, obtenerAlergia, actualizarAlergia,
  listarAntecedentes, crearAntecedente, obtenerAntecedente, actualizarAntecedente,
};
