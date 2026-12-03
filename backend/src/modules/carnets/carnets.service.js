const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { historialDe } = require('../afiliaciones/afiliaciones.service');
const { listar: listarRelaciones } = require('../relaciones-familiares/relaciones-familiares.service');
const { nombreCompleto } = require('../personas/paciente.mapper');

const MAX_EMISIONES_RECIENTES = 20;
const POR_PAGINA = 30;
const NUMERO_EMISION = { personaId: true, gestion: true, numero: true, emitidoEn: true };
const anioBolivia = new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', year: 'numeric' });

function validarId(valor) {
  const id = Number(valor);
  if (!/^\d+$/.test(String(valor)) || !Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new ApiError(400, 'persona_invalida', 'El identificador de la persona debe ser un entero positivo');
  }
  return id;
}

async function comprobarPersona(db, id) {
  const existe = await db.persona.findUnique({ where: { id }, select: { id: true } });
  if (!existe) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
}

async function conteos(db, titularPersonaId) {
  const filas = await db.carnetEmitido.groupBy({
    by: ['personaId'],
    where: { titularPersonaId },
    _count: { _all: true },
  });
  const porPersona = Object.fromEntries(filas.map(({ personaId, _count }) => [personaId, _count._all]));
  return {
    titular: porPersona[titularPersonaId] ?? 0,
    grupo: filas.reduce((total, fila) => total + fila._count._all, 0),
    porPersona,
  };
}

async function registrar(tx, titularPersonaId, personaIds, operacionId, usuarioId, emitidoEn) {
  // El mismo envío puede repetirse si se pierde la respuesta. Su clave se
  // conserva al reintentar y el índice impide volver a contar sus carnets.
  const registrados = await tx.carnetEmitido.findMany({
    where: { titularPersonaId, operacionId }, select: NUMERO_EMISION,
  });
  if (registrados.length) {
    const mismos = registrados.length === personaIds.length && registrados.every(({ personaId }) => personaIds.includes(personaId));
    if (!mismos) throw new ApiError(409, 'emision_distinta', 'El número de operación ya corresponde a otro conjunto de carnets');
    return registrados;
  }

  await comprobarPersona(tx, titularPersonaId);
  const beneficiarios = personaIds.filter(id => id !== titularPersonaId);
  if (beneficiarios.length) {
    const relaciones = await tx.relacionFamiliar.findMany({
      where: {
        titularPersonaId, beneficiarioPersonaId: { in: beneficiarios }, fechaFin: null,
        estado: { notIn: ['TERMINADA', 'BAJA'] },
      },
      distinct: ['beneficiarioPersonaId'],
      select: { beneficiarioPersonaId: true },
    });
    if (relaciones.length !== beneficiarios.length) {
      throw new ApiError(409, 'beneficiario_fuera_del_grupo', 'Hay personas que ya no pertenecen al grupo familiar del titular');
    }
  }

  const gestion = Number(anioBolivia.format(emitidoEn));
  const { ultimoNumero } = await tx.correlativoCarnet.upsert({
    where: { gestion },
    create: { gestion, ultimoNumero: personaIds.length },
    update: { ultimoNumero: { increment: personaIds.length } },
  });
  const emisiones = personaIds.map((personaId, indice) => ({
    personaId, gestion, numero: ultimoNumero - personaIds.length + indice + 1, emitidoEn,
  }));
  await tx.carnetEmitido.createMany({
    data: emisiones.map(emision => ({ ...emision, titularPersonaId, operacionId, usuarioId })),
  });
  return emisiones;
}

async function emitir(titularId, { personas, operacionId }, usuarioId) {
  const titularPersonaId = validarId(titularId);
  if (typeof operacionId !== 'string' || !/^[a-f0-9]{32}$/.test(operacionId)) {
    throw new ApiError(400, 'operacion_invalida', 'La emisión requiere un identificador de operación válido');
  }
  if (!Array.isArray(personas) || !personas.length) {
    throw new ApiError(400, 'carnets_invalidos', 'Debe indicar al menos una persona');
  }
  // Orden fijo para que solicitudes simultáneas tomen bloqueos en el mismo orden.
  const personaIds = [...new Set(personas.map(validarId))].sort((a, b) => a - b);
  const emitidoEn = new Date();
  let emisiones;
  for (let intento = 1; ; intento += 1) {
    try {
      emisiones = await prisma.$transaction(tx => registrar(tx, titularPersonaId, personaIds, operacionId, Number(usuarioId), emitidoEn), {
        isolationLevel: 'Serializable',
      });
      break;
    } catch (error) {
      if (!['P2034', 'P2002'].includes(error.code) || intento >= 5) throw error;
    }
  }
  return { ...await conteos(prisma, titularPersonaId), emisiones };
}

async function bitacora({ gestion, pagina }) {
  const actual = Number(anioBolivia.format(new Date()));
  const anio = gestion === undefined ? actual : Number(gestion);
  const numeroPagina = pagina === undefined ? 1 : Number(pagina);
  if (!Number.isInteger(anio) || anio < 1900 || anio > 9999
    || !Number.isInteger(numeroPagina) || numeroPagina < 1 || numeroPagina > 1000000) {
    throw new ApiError(400, 'filtro_invalido', 'Indique una gestión y una página válidas');
  }
  const [agrupados, filas] = await Promise.all([
    prisma.carnetEmitido.groupBy({ by: ['gestion'], _count: { _all: true }, orderBy: { gestion: 'desc' } }),
    prisma.carnetEmitido.findMany({
      where: { gestion: anio },
      orderBy: { numero: 'desc' },
      skip: (numeroPagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        ...NUMERO_EMISION, usuarioId: true,
        persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, matricula: true } },
      }
    }),
  ]);
  const total = agrupados.find(fila => fila.gestion === anio)?._count._all ?? 0;
  const gestiones = [...new Set([actual, ...agrupados.map(fila => fila.gestion)])].sort((a, b) => b - a);
  const usuarios = await prisma.usuario.findMany({
    where: { id: { in: [...new Set(filas.map(fila => fila.usuarioId))] } },
    select: { id: true, usuario: true },
  });
  const porUsuario = new Map(usuarios.map(usuario => [usuario.id, usuario.usuario]));
  return {
    gestion: anio, gestiones, pagina: numeroPagina, total, totalPaginas: Math.ceil(total / POR_PAGINA),
    emisiones: filas.map(({ persona, usuarioId, ...emision }) => ({
      ...emision, nombreCompleto: nombreCompleto(persona), matricula: persona.matricula,
      usuario: porUsuario.get(usuarioId) ?? null,
    })),
  };
}

async function kardex(titularId) {
  const titularPersonaId = validarId(titularId);
  await comprobarPersona(prisma, titularPersonaId);
  const [afiliaciones, relaciones, bajas, emisiones, totales] = await Promise.all([
    historialDe(titularPersonaId),
    listarRelaciones({ titularPersonaId }),
    prisma.baja.findMany({
      where: { personaId: titularPersonaId },
      orderBy: [{ fechaHechoGenerador: 'desc' }, { id: 'desc' }],
      select: { id: true, causal: true, estado: true, fechaHechoGenerador: true, cesantiaHasta: true },
    }),
    prisma.carnetEmitido.findMany({
      where: { titularPersonaId },
      orderBy: [{ emitidoEn: 'desc' }, { operacionId: 'asc' }, { personaId: 'asc' }],
      take: MAX_EMISIONES_RECIENTES,
      select: {
        ...NUMERO_EMISION,
        persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, matricula: true } },
      },
    }),
    conteos(prisma, titularPersonaId),
  ]);
  return {
    afiliaciones,
    relaciones,
    bajas,
    totales,
    emisiones: emisiones.map(({ persona, ...emision }) => ({
      ...emision, nombreCompleto: nombreCompleto(persona), matricula: persona.matricula,
    })),
  };
}

module.exports = { emitir, kardex, bitacora };
