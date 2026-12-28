const prisma = require('../../config/prisma-client');

/**
 * Nota de Consulta Externa: cubre dos escrituras del mismo flujo de atención
 * (admisión → signos vitales → consulta) que antes no persistían nada.
 * - signos-vitales.page.ts crea una fila solo con los campos de vitales.
 * - consulta.page.ts crea una fila con la nota SOAP + diagnóstico.
 * No se fuerza un único registro por atención: cada pantalla persiste el
 * momento en que el usuario la completa, igual que EvolucionMedica en
 * Internación (crear + listar, sin upsert).
 */
async function crear(datos, tx = prisma, fichaje = {}) {
  const creado = await tx.notaConsulta.create({
    data: {
      pacienteId: datos.pacienteId != null ? Number(datos.pacienteId) : null,
      reservaId: datos.reservaId != null ? Number(datos.reservaId) : null,
      subjetivo: datos.subjetivo ?? null,
      objetivo: datos.objetivo ?? null,
      analisis: datos.analisis ?? null,
      plan: datos.plan ?? null,
      diagnosticoId: datos.diagnosticoId != null ? Number(datos.diagnosticoId) : null,
      diagnosticoTipo: datos.diagnosticoTipo ?? null,
      indicaciones: datos.indicaciones ?? null,
      observaciones: datos.observaciones != null ? String(datos.observaciones).trim() || null : null,
      peso: datos.peso != null ? Number(datos.peso) : null,
      talla: datos.talla != null ? Number(datos.talla) : null,
      perimetroCefalico: datos.perimetroCefalico != null ? Number(datos.perimetroCefalico) : null,
      temperatura: datos.temperatura != null ? Number(datos.temperatura) : null,
      presionArterial: datos.presionArterial ?? null,
      saturacion: datos.saturacion != null ? Number(datos.saturacion) : null,
      frecuenciaCardiaca: datos.frecuenciaCardiaca != null ? Number(datos.frecuenciaCardiaca) : null,
      frecuenciaRespiratoria: datos.frecuenciaRespiratoria != null ? Number(datos.frecuenciaRespiratoria) : null,
      ...(fichaje.fichajeUsuarioId != null ? { fichajeUsuarioId: Number(fichaje.fichajeUsuarioId) } : {}),
      ...(fichaje.fichajeRiesgo != null ? { fichajeRiesgo: fichaje.fichajeRiesgo } : {}),
      ...(fichaje.fichajeGlucemia != null ? { fichajeGlucemia: Number(fichaje.fichajeGlucemia) } : {}),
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
    observaciones: n.observaciones ?? null,
    peso: n.peso,
    talla: n.talla,
    perimetroCefalico: n.perimetroCefalico,
    temperatura: n.temperatura,
    presionArterial: n.presionArterial,
    saturacion: n.saturacion,
    frecuenciaCardiaca: n.frecuenciaCardiaca,
    frecuenciaRespiratoria: n.frecuenciaRespiratoria,
    fichajeUsuarioId: n.fichajeUsuarioId ?? null,
    fichajeRiesgo: n.fichajeRiesgo ?? null,
    fichajeGlucemia: n.fichajeGlucemia ?? null,
  };
}

module.exports = {
  crear,
  listar,
};
