const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const personas = require('../personas/personas.service');
const prescripciones = require('../prescripciones/prescripciones.service');
const diagnosticos = require('../diagnosticos/diagnosticos.service');
const internacion = require('../internacion/internacion.service');
const emergencias = require('../emergencias/emergencias.service');
const laboratorio = require('../laboratorio/laboratorio.service');
const imagenologia = require('../imagenologia/imagenologia.service');
const trabajoSocial = require('../trabajo-social/trabajo-social.service');
const vacunacion = require('../vacunacion/vacunacion.service');
const odontologia = require('../odontologia/odontologia.service');
const notasConsulta = require('../notas-consulta/notas-consulta.service');
const alertas = require('./alertas.service');

async function listarTrazabilidad() {
  const registros = await prisma.eventoTrazabilidad.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEvento);
}

/**
 * Resumen clínico real: agrega datos de los servicios de dominio ya
 * existentes (internación, emergencias, prescripciones, laboratorio,
 * imagenología) filtrando por el CI del asegurado — reemplaza los valores
 * hardcodeados que tenía el frontend (obtenerResumenHistoria simulaba todo).
 * Las alergias y los antecedentes vienen de su propio registro (alertas.service),
 * por id de persona: entran siempre, tenga o no documento.
 */
async function obtenerResumenClinico(personaId) {
  const asegurado = await personas.obtenerPaciente(personaId);
  // Un documento de sólo espacios no es un documento: se trata igual que su ausencia.
  const ci = (asegurado.numeroDocumento ?? '').trim() || null;

  /**
   * Ocho de estos dominios se relacionan con el paciente por el CI en texto,
   * no por el id de la persona. Una persona sin documento es un caso legítimo
   * —un recién nacido se afilia antes de tener CI—, y para ella esos dominios
   * no tienen nada que devolver: no hay clave con la cual buscar.
   *
   * Se corta acá, además de en `porCi`, para que la regla se vea al leer el
   * agregador y no dependa de un detalle a tres archivos de distancia.
   */
  const sinDocumento = () => Promise.resolve([]);
  const porDocumento = (consulta) => (ci ? consulta() : sinDocumento());

  const [
    internacionesPaciente, observacionesPaciente, triajePaciente,
    prescripcionesPaciente, listaDiagnosticos, notasPaciente,
    resultadosPaciente, informesPaciente, casosSocialesPaciente,
    vacunasPaciente, consultasOdontologicasPaciente,
    alergiasPaciente, antecedentesPaciente,
  ] = await Promise.all([
    porDocumento(() => internacion.listarPacientes({ ci })),
    porDocumento(() => emergencias.listarObservacion({ ci })),
    porDocumento(() => emergencias.listarTriaje({ ci })),
    prescripciones.listar({ pacienteId: personaId }),
    diagnosticos.listar(),
    // La nota SOAP va por id de persona, no por CI: entra siempre, tenga o no documento.
    notasConsulta.listar({ pacienteId: personaId }),
    porDocumento(() => laboratorio.listarResultados({ ci })),
    porDocumento(() => imagenologia.listarInformes({ ci })),
    trabajoSocial.listar({ personaId }),
    porDocumento(() => vacunacion.listarAplicaciones({ ci })),
    porDocumento(() => odontologia.listarConsultas({ ci })),
    alertas.listarAlergias(personaId, { incluirInactivas: true }),
    alertas.listarAntecedentes(personaId),
  ]);

  const encuentros = [
    ...internacionesPaciente.map((p) => ({
      tipo: 'internacion', origenId: p.id, fecha: p.fechaIngreso,
      detalle: `${p.servicio} — ${p.diagnostico}`, estado: p.estado,
    })),
    ...observacionesPaciente.map((o) => ({
      tipo: 'emergencia_observacion', origenId: o.id, fecha: null,
      detalle: o.diagnostico, estado: o.estado,
    })),
    ...triajePaciente.map((t) => ({
      tipo: 'emergencia_triaje', origenId: t.id, fecha: null,
      detalle: t.motivo, estado: t.estado,
    })),
  ];

  const porId = new Map(listaDiagnosticos.map((d) => [d.dgn_id, d]));

  // La consulta es la nota SOAP; se devuelve con su diagnóstico ya resuelto para
  // que la pantalla no tenga que cruzar el catálogo CIE-10 por su cuenta.
  const consultas = notasPaciente
    .map((n) => ({ ...n, diagnostico: porId.get(n.diagnosticoId) ?? null }))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));

  // Diagnósticos de toda la historia: los de las notas y los de las recetas, sin
  // repetir. Antes salían sólo de las recetas y se repetían una vez por receta.
  const idsDiagnosticos = [
    ...notasPaciente.map((n) => n.diagnosticoId),
    ...prescripcionesPaciente.map((p) => p.prs_diagnostico_id),
  ].filter((id) => id != null);
  const diagnosticosPaciente = [...new Set(idsDiagnosticos)]
    .map((id) => porId.get(id))
    .filter(Boolean);

  // Última consulta de verdad: la fecha de la nota más reciente. Antes se derivaba
  // de las prescripciones, así que un paciente atendido sin receta no tenía ninguna.
  const ultimaConsulta = consultas.length ? consultas[0].fecha : null;

  return {
    asegurado,
    numero_historia: `HC-${String(asegurado.id).padStart(6, '0')}`,
    ultima_consulta: ultimaConsulta,
    internaciones_activas: internacionesPaciente.filter((p) => p.estado === 'activa').length,
    prescripciones_vigentes: prescripcionesPaciente.filter((p) => p.prs_estado === 'emitida').length,
    alergias: alergiasPaciente,
    antecedentes: antecedentesPaciente,
    encuentros,
    consultas,
    diagnosticos: diagnosticosPaciente,
    prescripciones: prescripcionesPaciente,
    resultados_laboratorio: resultadosPaciente,
    informes_imagen: informesPaciente,
    // Ambulancias no se incluye aquí: ningún registro clínico (Triaje/
    // PacienteObservacion/PacienteInternado) guarda una referencia a un
    // traslado en ambulancia — no existe el dato que agregar todavía.
    casos_sociales: casosSocialesPaciente,
    vacunas_aplicadas: vacunasPaciente,
    consultas_odontologicas: consultasOdontologicasPaciente,
  };
}

const DURACION_CONSENTIMIENTO_MINUTOS = 5;
const ESTADOS_CONSENTIMIENTO = ['pendiente', 'otorgado', 'rechazado', 'expirado'];

/** Formaliza el flujo QR "Solicitar Autorización": crea un registro real de consentimiento pendiente. */
async function crearConsentimiento({ personaId, otorgadoPor, alcance, solicitanteId }) {
  const persona = await prisma.persona.findUnique({ where: { id: Number(personaId) } });
  if (!persona) {
    throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
  }
  const expiracion = new Date(Date.now() + DURACION_CONSENTIMIENTO_MINUTOS * 60 * 1000);
  const creado = await prisma.consentimientoAcceso.create({
    data: {
      personaId: persona.id,
      otorgadoPor,
      alcance: alcance || 'consulta_externa',
      expiracion,
      estado: 'pendiente',
      // Quién pidió el acceso: es a quien después habilita verificarAcceso().
      solicitanteId: solicitanteId ? Number(solicitanteId) : null,
    },
  });
  return mapConsentimiento(creado);
}

async function obtenerConsentimiento(id) {
  const consentimiento = await consentimientoVigente(id);
  return mapConsentimiento(consentimiento);
}

/**
 * `opciones.ci`/`opciones.usuarioId` solo aplican al otorgar: el otorgamiento
 * exige que el operador re-confirme el CI real del asegurado (verificación
 * física del paciente) antes de aceptar; si no coincide, se rechaza con un
 * error explícito. `otorgadoPor` se sobreescribe en ese momento para reflejar
 * quién verificó realmente la identidad y otorgó el acceso — ya no queda
 * copiado del médico que solo *solicitó* el acceso al crear el consentimiento.
 */
async function actualizarEstadoConsentimiento(id, estado, opciones = {}) {
  if (!ESTADOS_CONSENTIMIENTO.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_CONSENTIMIENTO.join(', ')}`);
  }
  const consentimiento = await consentimientoVigente(id); // valida existencia y expiración antes de mutar

  const data = { estado };

  if (estado === 'otorgado') {
    const ciIngresado = (opciones.ci || '').trim();
    if (!ciIngresado) {
      throw new ApiError(400, 'ci_requerido', 'Debe reconfirmar el CI del asegurado para otorgar el acceso');
    }
    const persona = await prisma.persona.findUnique({ where: { id: consentimiento.personaId } });
    if (!persona || persona.numeroDocumento !== ciIngresado) {
      throw new ApiError(400, 'ci_no_coincide', 'El documento ingresado no coincide con el titular de este consentimiento');
    }
    data.otorgadoPor = opciones.usuarioId
      ? `Identidad verificada en persona (CI) — operador #${opciones.usuarioId}`
      : 'Identidad verificada en persona (CI)';
    data.otorgadoEn = new Date();
  }

  const actualizado = await prisma.consentimientoAcceso.update({ where: { id: Number(id) }, data });
  return mapConsentimiento(actualizado);
}

async function consentimientoVigente(id) {
  const consentimiento = await prisma.consentimientoAcceso.findUnique({ where: { id: Number(id) } });
  if (!consentimiento) {
    throw new ApiError(404, 'consentimiento_no_encontrado', 'La solicitud de autorización no existe');
  }
  if (consentimiento.estado === 'pendiente' && consentimiento.expiracion < new Date()) {
    return prisma.consentimientoAcceso.update({ where: { id: consentimiento.id }, data: { estado: 'expirado' } });
  }
  return consentimiento;
}

function mapConsentimiento(c) {
  return {
    cac_id: c.id,
    cac_persona_id: c.personaId,
    cac_otorgado_por: c.otorgadoPor,
    cac_alcance: c.alcance,
    cac_expiracion: c.expiracion.toISOString(),
    cac_estado: c.estado,
    cac_creado_en: c.creadoEn.toISOString(),
  };
}

function mapEvento(t) {
  return {
    id: t.id,
    fecha: t.fecha.toISOString().slice(0, 10),
    hora: t.hora,
    usuario: t.usuario,
    tipo: t.tipo,
    accion: t.accion,
    modulo: t.modulo,
    detalle: t.detalle,
    ip: t.ip,
  };
}

async function listarConsentimientosPorAsegurado(personaId) {
  const registros = await prisma.consentimientoAcceso.findMany({
    where: { personaId: Number(personaId) },
    orderBy: { id: 'desc' },
  });
  return registros.map(mapConsentimiento);
}

module.exports = {
  listarTrazabilidad,
  obtenerResumenClinico,
  crearConsentimiento,
  obtenerConsentimiento,
  actualizarEstadoConsentimiento,
  listarConsentimientosPorAsegurado,
};
