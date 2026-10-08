const prisma = require('../../config/prisma-client');
const personas = require('../personas/personas.service');
const fichas = require('../fichas-especialidad/fichas.service');

/**
 * Lo que la historia clínica todavía no mostraba y el sistema ya guarda:
 * fichas de especialidad, cirugías, interconsultas, transfusiones y
 * notificaciones epidemiológicas.
 *
 * Misma regla que el resumen: lo que se relaciona con el paciente por el CI en
 * texto (las cirugías) no se consulta si la persona no tiene documento —sin
 * clave no hay nada que buscar, y un CI vacío traería datos ajenos—. Lo que va
 * por id de persona entra siempre.
 */

const dia = (f) => (f instanceof Date ? f.toISOString().slice(0, 10) : f ?? null);

const si_no = (v) => (v === true ? 'Sí' : v === false ? 'No' : null);

/** Etiquetas de las fichas: sólo se muestran los campos que tienen valor. */
const CAMPOS_FICHA = {
  ginecologica: [
    ['fum', 'FUM'], ['menarquiaEdad', 'Menarquia (años)'], ['cicloRegular', 'Ciclo regular', si_no],
    ['metodoAnticonceptivo', 'Método anticonceptivo'], ['antecedentesGinecologicos', 'Antecedentes ginecológicos'],
    ['hallazgos', 'Hallazgos'], ['papFecha', 'PAP (fecha)'], ['papResultado', 'PAP (resultado)'],
    ['hpvResultado', 'HPV (resultado)'], ['mamografiaResultado', 'Mamografía (resultado)'],
    ['procedimientos', 'Procedimientos'],
  ],
  obstetrica: [
    ['gestaciones', 'Gestaciones'], ['partos', 'Partos'], ['cesareas', 'Cesáreas'], ['abortos', 'Abortos'],
    ['fum', 'FUM'], ['fpp', 'Fecha probable de parto'], ['edadGestacionalSemanas', 'Edad gestacional (semanas)'],
    ['embarazoRiesgo', 'Embarazo de riesgo', si_no], ['motivoRiesgo', 'Motivo de riesgo'],
    ['presionArterial', 'Presión arterial'], ['signosAlarma', 'Signos de alarma'], ['grupoRh', 'Grupo y Rh'],
    ['ecografia', 'Ecografía'],
  ],
  pediatrica: [
    ['desarrolloMotor', 'Desarrollo motor'], ['desarrolloLenguaje', 'Desarrollo del lenguaje'],
    ['desarrolloSocial', 'Desarrollo social'], ['hitosAlcanzados', 'Hitos alcanzados'],
    ['lactancia', 'Lactancia'], ['alimentacionActual', 'Alimentación actual'],
    ['evaluacionNutricional', 'Evaluación nutricional'], ['prematuridad', 'Prematuridad', si_no],
    ['pesoNacer', 'Peso al nacer (kg)'], ['hospitalizaciones', 'Hospitalizaciones'],
    ['responsableNombre', 'Responsable'],
  ],
  oftalmologica: [
    ['avScOd', 'AV sin corrección OD'], ['avScOi', 'AV sin corrección OI'],
    ['avCcOd', 'AV con corrección OD'], ['avCcOi', 'AV con corrección OI'],
    ['pioOd', 'PIO OD'], ['pioOi', 'PIO OI'], ['diplopia', 'Diplopía', si_no],
    ['diagnosticoDetalle', 'Diagnóstico'],
  ],
};

const NOMBRE_FICHA = {
  ginecologica: 'Ginecológica', obstetrica: 'Obstétrica', pediatrica: 'Pediátrica', oftalmologica: 'Oftalmológica',
};

/** Una ficha como lista de etiqueta/valor, sin los campos vacíos. */
function resumirFicha(tipo, ficha) {
  const campos = (CAMPOS_FICHA[tipo] || [])
    .map(([clave, etiqueta, formato]) => {
      const bruto = ficha[clave];
      const valor = formato ? formato(bruto) : bruto;
      return valor === null || valor === undefined || valor === '' ? null : { etiqueta, valor: String(valor) };
    })
    .filter(Boolean);
  return { id: ficha.id, tipo, nombre: NOMBRE_FICHA[tipo] || tipo, fecha: dia(ficha.fecha), campos };
}

function mapCirugia(c) {
  return {
    id: c.id,
    fecha: dia(c.fecha),
    hora: c.hora,
    procedimiento: c.procedimiento,
    diagnostico: c.diagnostico,
    cirujano: c.cirujano,
    quirofano: c.quirofano,
    tipo: c.tipo,
    estado: c.estado,
    nota_operatoria: c.notaRegistrada
      ? { hallazgos: c.notaHallazgos, tecnica: c.notaTecnica, incidentes: c.notaIncidentes, anestesia: c.notaAnestesia, duracion_min: c.notaDuracionMin }
      : null,
  };
}

function mapInterconsulta(i) {
  return {
    id: i.id,
    fecha: dia(i.fechaSolicitud),
    especialidad: i.especialidad ? i.especialidad.nombre : null,
    medico_solicitante: i.medicoSolicitante,
    motivo: i.motivo,
    urgente: i.urgente,
    estado: i.estado,
    fecha_respuesta: dia(i.fechaRespuesta),
    respuesta: i.respuesta ?? null,
  };
}

function mapTransfusion(s) {
  return {
    id: s.id,
    fecha: s.creadoEn.toISOString(),
    tipo_sangre: s.tipoSangreRequerido,
    componente: s.componenteRequerido,
    unidades: s.cantidadUnidades,
    urgente: s.urgente,
    estado: s.estado,
  };
}

function mapNotificacion(n) {
  return {
    id: n.id,
    fecha: dia(n.fechaDiagnostico),
    enfermedad: n.enfermedad ? n.enfermedad.nombre : null,
    codigo_cie10: n.enfermedad ? n.enfermedad.codigoCie10 : null,
    estado: n.estado,
    observaciones: n.observaciones ?? null,
  };
}

function mapConsentimientoProcedimiento(c) {
  return {
    id: c.id,
    fecha: c.fechaOtorgado ? c.fechaOtorgado.toISOString() : c.creadoEn.toISOString(),
    origen: c.origenTipo,
    procedimiento: c.procedimientoDescripcion,
    estado: c.estado,
  };
}

async function obtenerExpediente(personaId) {
  const id = Number(personaId);
  const asegurado = await personas.obtenerPaciente(id);
  const ci = (asegurado.numeroDocumento ?? '').trim() || null;

  const [
    ginecologicas, obstetricas, pediatricas, oftalmologicas,
    cirugias, interconsultas, transfusiones, notificaciones, consentimientos,
  ] = await Promise.all([
    fichas.listar('ginecologica', { personaId: id }),
    fichas.listar('obstetrica', { personaId: id }),
    fichas.listar('pediatrica', { personaId: id }),
    fichas.listar('oftalmologica', { personaId: id }),
    // Las cirugías sólo se guardan con el CI en texto: sin documento no hay búsqueda posible.
    ci
      ? prisma.cirugia.findMany({ where: { ci, eliminado: false }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }] })
      : Promise.resolve([]),
    prisma.interconsulta.findMany({
      where: { pacienteId: id }, include: { especialidad: true }, orderBy: { id: 'desc' },
    }),
    prisma.solicitudTransfusion.findMany({ where: { personaId: id }, orderBy: { id: 'desc' } }),
    prisma.notificacionEpidemiologica.findMany({
      where: { personaId: id }, include: { enfermedad: true }, orderBy: { id: 'desc' },
    }),
    prisma.consentimientoProcedimiento.findMany({ where: { personaId: id }, orderBy: { id: 'desc' } }),
  ]);

  return {
    fichas: [
      ...ginecologicas.map((f) => resumirFicha('ginecologica', f)),
      ...obstetricas.map((f) => resumirFicha('obstetrica', f)),
      ...pediatricas.map((f) => resumirFicha('pediatrica', f)),
      ...oftalmologicas.map((f) => resumirFicha('oftalmologica', f)),
    ].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))),
    cirugias: cirugias.map(mapCirugia),
    consentimientos_procedimiento: consentimientos.map(mapConsentimientoProcedimiento),
    interconsultas: interconsultas.map(mapInterconsulta),
    transfusiones: transfusiones.map(mapTransfusion),
    notificaciones_epidemiologicas: notificaciones.map(mapNotificacion),
  };
}

module.exports = { obtenerExpediente, resumirFicha, CAMPOS_FICHA };
