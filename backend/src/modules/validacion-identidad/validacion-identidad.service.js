const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const proveedor = require('../../integrations/identidad.provider');

/**
 * Traducción del resultado de la fuente externa al estado de identidad de la
 * persona. Este módulo es el ÚNICO que escribe Persona.estadoIdentidad; el resto
 * del sistema solo lo lee.
 */
const ESTADO_POR_RESULTADO = {
  COINCIDE: 'VALIDADO',
  NO_COINCIDE: 'OBSERVADO',
  NO_ENCONTRADO: 'NO_VALIDADO',
  ERROR: 'PENDIENTE',
};

function mapValidacion(v) {
  return {
    id: v.id,
    personaId: v.personaId,
    fuente: v.fuente,
    resultado: v.resultado,
    estadoResultante: v.estadoResultante,
    camposObservados: v.camposObservados ?? [],
    mensaje: v.mensaje,
    fechaConsulta: v.fechaConsulta,
  };
}

/** Historial de intentos de una persona, del más reciente al más antiguo. */
async function historialDe(personaId) {
  const filas = await prisma.validacionIdentidad.findMany({
    where: { personaId: Number(personaId) },
    orderBy: { fechaConsulta: 'desc' },
  });
  return filas.map(mapValidacion);
}

/** Contrasta una persona contra la fuente y deja el intento registrado. */
async function validarPersona(personaId, { fuente = 'SEGIP' } = {}, req) {
  const persona = await prisma.persona.findUnique({ where: { id: Number(personaId) } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');

  const respuesta = await proveedor.validar(persona, fuente);
  const estadoResultante = ESTADO_POR_RESULTADO[respuesta.resultado] ?? 'PENDIENTE';

  const [validacion] = await prisma.$transaction([
    prisma.validacionIdentidad.create({
      data: {
        personaId: persona.id,
        fuente,
        resultado: respuesta.resultado,
        estadoResultante,
        camposObservados: respuesta.camposObservados ?? [],
        respuestaCruda: respuesta.respuestaCruda ?? undefined,
        mensaje: respuesta.mensaje ?? null,
        usuarioId: req?.usuario?.id ?? null,
      },
    }),
    prisma.persona.update({
      where: { id: persona.id },
      data: { estadoIdentidad: estadoResultante },
    }),
  ]);

  await auditoria.registrar(req, {
    operacion: 'VALIDACION_IDENTIDAD',
    entidad: 'persona',
    entidadId: persona.id,
    campo: 'estadoIdentidad',
    valorAnterior: persona.estadoIdentidad,
    valorNuevo: estadoResultante,
    motivo: `Contrastación con ${fuente}: ${respuesta.resultado}`,
  });

  return mapValidacion(validacion);
}

/**
 * Vuelve a PENDIENTE a quien cambió los datos que el SEGIP contrasta. Vive acá
 * y no en el módulo de personas para que este siga siendo el único que escribe
 * `Persona.estadoIdentidad`.
 */
async function invalidarPorCambioDeDatos(persona, campos, req, db = prisma) {
  if (persona.estadoIdentidad === 'PENDIENTE') return;

  await db.persona.update({
    where: { id: persona.id },
    data: { estadoIdentidad: 'PENDIENTE' },
  });

  await auditoria.registrar(req, {
    operacion: 'VALIDACION_IDENTIDAD',
    entidad: 'persona',
    entidadId: persona.id,
    campo: 'estadoIdentidad',
    valorAnterior: persona.estadoIdentidad,
    valorNuevo: 'PENDIENTE',
    motivo: `Se modificaron datos de identidad (${campos.join(', ')}); requiere nueva contrastación`,
  }, db);
}

/**
 * Cola de saneamiento: los registros observados o no validados no se borran —
 * se listan para que el ente gestor los corrija.
 */
async function colaSaneamiento({ page = 1, limit = 25 } = {}) {
  const tomar = Math.min(Number(limit) || 25, 100);
  const saltar = (Math.max(Number(page) || 1, 1) - 1) * tomar;
  const where = { estadoIdentidad: { in: ['OBSERVADO', 'NO_VALIDADO', 'PENDIENTE'] } };

  const [total, personas] = await Promise.all([
    prisma.persona.count({ where }),
    prisma.persona.findMany({
      where,
      include: { validaciones: { orderBy: { fechaConsulta: 'desc' }, take: 1 } },
      orderBy: [{ estadoIdentidad: 'asc' }, { primerApellido: 'asc' }],
      skip: saltar,
      take: tomar,
    }),
  ]);

  return {
    total,
    page: Number(page) || 1,
    limit: tomar,
    items: personas.map((p) => ({
      personaId: p.id,
      nombreCompleto: `${[p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')}, ${p.nombres}`,
      tipoDocumento: p.tipoDocumento,
      numeroDocumento: p.numeroDocumento,
      estadoIdentidad: p.estadoIdentidad,
      ultimaValidacion: p.validaciones[0] ? mapValidacion(p.validaciones[0]) : null,
    })),
  };
}

module.exports = { validarPersona, historialDe, colaSaneamiento, invalidarPorCambioDeDatos, ESTADO_POR_RESULTADO };
