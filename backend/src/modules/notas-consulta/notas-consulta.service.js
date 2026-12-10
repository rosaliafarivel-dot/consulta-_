const prisma = require('../../config/prisma-client');
const { validarAfiliadoParaConsulta } = require('../consulta-externa/afiliado-consulta.helper');

/**
 * Nota de Consulta Externa: cubre dos escrituras del mismo flujo de atención
 * (admisión → signos vitales → consulta) que antes no persistían nada.
 * Exige obligatoriamente que el paciente exista en Afiliaciones y tenga
 * derechos vigentes (incluyendo período de cesantía activo).
 */
async function crear(datos) {
  await validarAfiliadoParaConsulta(datos.pacienteId);

  const creado = await prisma.notaConsulta.create({
    data: {
      pacienteId: Number(datos.pacienteId),
      reservaId: datos.reservaId != null ? Number(datos.reservaId) : null,
      subjetivo: datos.subjetivo ?? null,
      objetivo: datos.objetivo ?? null,
      analisis: datos.analisis ?? null,
      plan: datos.plan ?? null,
      diagnosticoId: datos.diagnosticoId != null ? Number(datos.diagnosticoId) : null,
      diagnosticoTipo: datos.diagnosticoTipo ?? null,
      indicaciones: datos.indicaciones ?? null,
      peso: datos.peso != null ? Number(datos.peso) : null,
      talla: datos.talla != null ? Number(datos.talla) : null,
      perimetroCefalico: datos.perimetroCefalico != null ? Number(datos.perimetroCefalico) : null,
      temperatura: datos.temperatura != null ? Number(datos.temperatura) : null,
      presionArterial: datos.presionArterial ?? null,
      saturacion: datos.saturacion != null ? Number(datos.saturacion) : null,
      frecuenciaCardiaca: datos.frecuenciaCardiaca != null ? Number(datos.frecuenciaCardiaca) : null,
      frecuenciaRespiratoria: datos.frecuenciaRespiratoria != null ? Number(datos.frecuenciaRespiratoria) : null,
    },
  });
  return mapNota(creado);
}

async function listar({ pacienteId, reservaId } = {}) {
  const where = {};
  if (pacienteId != null) where.pacienteId = Number(pacienteId);
  if (reservaId != null) where.reservaId = Number(reservaId);
  const registros = await prisma.notaConsulta.findMany({ where, orderBy: { id: 'asc' } });
  return registros.map(mapNota);
}

function mapNota(n) {
  return {
    id: n.id,
    pacienteId: n.pacienteId,
    reservaId: n.reservaId,
    fecha: n.fecha.toISOString(),
    subjetivo: n.subjetivo,
    objetivo: n.objetivo,
    analisis: n.analisis,
    plan: n.plan,
    diagnosticoId: n.diagnosticoId,
    diagnosticoTipo: n.diagnosticoTipo,
    indicaciones: n.indicaciones,
    peso: n.peso,
    talla: n.talla,
    perimetroCefalico: n.perimetroCefalico,
    temperatura: n.temperatura,
    presionArterial: n.presionArterial,
    saturacion: n.saturacion,
    frecuenciaCardiaca: n.frecuenciaCardiaca,
    frecuenciaRespiratoria: n.frecuenciaRespiratoria,
  };
}

module.exports = {
  crear,
  listar,
};
