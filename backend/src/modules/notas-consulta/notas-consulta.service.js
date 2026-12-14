const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { validarAfiliadoParaConsulta } = require('../consulta-externa/afiliado-consulta.helper');

function validarRangosVitales(datos) {
  const rangos = [
    ['peso', datos.peso, 0.5, 400, 'Peso (kg)'],
    ['talla', datos.talla, 20, 250, 'Talla (cm)'],
    ['perimetroCefalico', datos.perimetroCefalico, 25, 65, 'Perímetro cefálico (cm)'],
    ['temperatura', datos.temperatura, 30, 45, 'Temperatura (°C)'],
    ['saturacion', datos.saturacion, 50, 100, 'Saturación O₂ (%)'],
    ['frecuenciaCardiaca', datos.frecuenciaCardiaca, 20, 250, 'Frecuencia cardíaca (lpm)'],
    ['frecuenciaRespiratoria', datos.frecuenciaRespiratoria, 4, 80, 'Frecuencia respiratoria (rpm)'],
  ];
  for (const [, valor, min, max, etiqueta] of rangos) {
    if (valor == null || valor === '') continue;
    const num = Number(valor);
    if (!Number.isFinite(num) || num < min || num > max) {
      throw new ApiError(400, 'rango_vital_invalido', `${etiqueta} debe estar entre ${min} y ${max}.`);
    }
  }
  if (datos.presionArterial) {
    const m = /^(\d{2,3})\/(\d{2,3})$/.exec(String(datos.presionArterial).trim());
    if (!m) {
      throw new ApiError(400, 'presion_invalida', 'La presión arterial debe tener formato sistólica/diastólica (ej. 120/80).');
    }
    const sys = Number(m[1]);
    const dia = Number(m[2]);
    if (sys < 60 || sys > 260 || dia < 30 || dia > 160 || sys <= dia) {
      throw new ApiError(400, 'presion_fuera_de_rango', 'Presión arterial inválida: sistólica 60–260, diastólica 30–160 y sistólica > diastólica.');
    }
  }
}

/**
 * Nota de Consulta Externa: cubre dos escrituras del mismo flujo de atención
 * (admisión → signos vitales → consulta).
 * Exige obligatoriamente que el paciente exista en Afiliaciones y tenga
 * derechos vigentes (incluyendo período de cesantía activo).
 */
async function crear(datos) {
  await validarAfiliadoParaConsulta(datos.pacienteId);
  validarRangosVitales(datos);

  const reservaId = datos.reservaId != null ? Number(datos.reservaId) : null;
  const obsLimpia = datos.observaciones != null ? String(datos.observaciones).trim() || null : null;

  const creado = await prisma.$transaction(async (tx) => {
    const nota = await tx.notaConsulta.create({
      data: {
        pacienteId: Number(datos.pacienteId),
        reservaId,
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
        presionArterial: datos.presionArterial ? String(datos.presionArterial).trim() : null,
        saturacion: datos.saturacion != null ? Number(datos.saturacion) : null,
        frecuenciaCardiaca: datos.frecuenciaCardiaca != null ? Number(datos.frecuenciaCardiaca) : null,
        frecuenciaRespiratoria: datos.frecuenciaRespiratoria != null ? Number(datos.frecuenciaRespiratoria) : null,
        observaciones: obsLimpia,
      },
    });

    if (reservaId != null) {
      const esSoapMedico = Boolean(
        datos.subjetivo ||
        datos.analisis ||
        datos.plan ||
        datos.diagnosticoId != null ||
        datos.diagnosticoTipo ||
        datos.indicaciones,
      );
      const tieneSignosVitales = [
        datos.peso,
        datos.talla,
        datos.perimetroCefalico,
        datos.temperatura,
        datos.presionArterial,
        datos.saturacion,
        datos.frecuenciaCardiaca,
        datos.frecuenciaRespiratoria,
      ].some((v) => v != null && v !== '');

      await tx.reserva.updateMany({
        where: { id: reservaId, estado: { in: ['pendiente', 'confirmada'] } },
        data: { estado: 'atendida' },
      });

      if (esSoapMedico) {
        await tx.reserva.updateMany({
          where: { id: reservaId },
          data: { fichajeEstado: 'FINALIZADA' },
        });
      } else if (tieneSignosVitales) {
        await tx.reserva.updateMany({
          where: {
            id: reservaId,
            OR: [{ fichajeEstado: null }, { fichajeEstado: 'ESPERA_SIGNOS' }],
          },
          data: { fichajeEstado: 'ESPERA_CONSULTORIO' },
        });
      }
    }

    return nota;
  });

  if (reservaId != null) {
    try {
      const reservaMeta = await prisma.reserva.findUnique({
        where: { id: reservaId },
        select: { sedeId: true, establecimientoId: true, fichajeEstado: true },
      });
      const sedeDestino = reservaMeta?.sedeId ?? reservaMeta?.establecimientoId;
      if (sedeDestino) {
        const { notificar } = require('../fichaje/fichaje.socket');
        notificar(sedeDestino, 'signos-vitales', 'consultorios', 'gestion-consultorios', 'turnos');
      }
    } catch {
      // Opcional cuando no existe socket inicializado (tests unitarios).
    }
  }

  return mapNota(creado);
}

async function listar({ pacienteId, reservaId, reservaIds } = {}) {
  const where = {};
  if (pacienteId != null) where.pacienteId = Number(pacienteId);
  if (reservaId != null) where.reservaId = Number(reservaId);
  if (reservaIds) {
    const listaIds = (Array.isArray(reservaIds) ? reservaIds : String(reservaIds).split(','))
      .map(v => Number(String(v).trim()))
      .filter(n => Number.isSafeInteger(n) && n > 0);
    if (listaIds.length === 0) return [];
    where.reservaId = { in: listaIds };
  }
  const registros = await prisma.notaConsulta.findMany({ where, orderBy: { id: 'asc' } });
  return registros.map(mapNota);
}

function mapNota(n) {
  const imc = n.peso != null && n.talla != null && n.talla > 0
    ? Math.round((n.peso / Math.pow(n.talla / 100, 2)) * 10) / 10
    : null;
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
    imc,
    perimetroCefalico: n.perimetroCefalico,
    temperatura: n.temperatura,
    presionArterial: n.presionArterial,
    saturacion: n.saturacion,
    frecuenciaCardiaca: n.frecuenciaCardiaca,
    frecuenciaRespiratoria: n.frecuenciaRespiratoria,
    observaciones: n.observaciones ?? null,
  };
}

module.exports = {
  crear,
  listar,
};
