const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { INCLUDE_PACIENTE, mapPaciente } = require('../personas/paciente.mapper');

/**
 * Especialidades que operan dentro del Policlínico y a las cuales Medicina
 * General SÍ puede derivar directamente (nivel 1 -> especialidades internas).
 */
const CODIGOS_INTERNOS_POLICLINICO = new Set([
  'MG', 'MGE9',
  'MF',
  'MI',
  'GIN', 'GIN9',
  'ODO', 'ODO9',
  'CAR', 'CAR9',
  'PED', 'PED9',
  'OBS',
  'OFT', 'OFT9',
  'TRA', 'TRA9',
  'CIR',
  'LAB',
]);

/**
 * Especialidades de nivel 2 o consulta externa restringidas para derivación
 * directa desde Medicina General (requieren valoración previa de Medicina
 * Interna, Medicina Familiar u otra especialidad interna habilitada).
 */
const CODIGOS_NIVEL2_O_EXTERNOS = new Set([
  'NEU', 'NEU9',
  'DER', 'DER9',
  'END', 'END9',
  'NEF',
  'ONC',
  'PSI',
  'URO',
  'REU',
  'CIPED',
  'CAPED',
  'CIRVAS',
  'OFTPED',
]);

function codigoNormalizado(especialidad) {
  return String(especialidad?.codigo || '').trim().toUpperCase();
}

function esMedicinaGeneral(especialidad) {
  const cod = codigoNormalizado(especialidad);
  if (cod === 'MG' || cod === 'MGE9') return true;
  const nom = String(especialidad?.nombre || '').toLowerCase();
  return nom.includes('medicina general');
}

function esMedicinaInternaOFamiliar(especialidad) {
  const cod = codigoNormalizado(especialidad);
  if (cod === 'MI' || cod === 'MF') return true;
  const nom = String(especialidad?.nombre || '').toLowerCase();
  return nom.includes('medicina interna') || nom.includes('medicina familiar');
}

function esEspecialidadInterna(especialidad) {
  const cod = codigoNormalizado(especialidad);
  if (cod && CODIGOS_INTERNOS_POLICLINICO.has(cod)) return true;
  if (cod && CODIGOS_NIVEL2_O_EXTERNOS.has(cod)) return false;
  const nom = String(especialidad?.nombre || '').toLowerCase();
  return [
    'medicina general', 'medicina familiar', 'medicina interna',
    'ginecolog', 'odontolog', 'cardiolog', 'pediatr', 'obstetric',
    'oftalmolog', 'traumatolog', 'cirug',
  ].some(p => nom.includes(p)) && !nom.includes('pediátrica') && !nom.includes('neurolog');
}

/**
 * Verifica obligatoriamente contra Afiliaciones (Personas + Afiliación / Relación
 * Familiar + Cesantía) que el paciente exista y cuente con derechos vigentes.
 */
async function validarAfiliadoParaConsulta(personaId) {
  const id = Number(personaId);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new ApiError(
      400,
      'afiliado_requerido',
      'Para pasar a Consulta Externa el paciente debe estar registrado y verificado en Afiliaciones.'
    );
  }

  const row = await prisma.persona.findUnique({
    where: { id },
    include: INCLUDE_PACIENTE,
  });

  if (!row) {
    throw new ApiError(
      404,
      'afiliado_no_encontrado',
      'La persona indicada no figura en el padrón de Afiliaciones.'
    );
  }

  const paciente = mapPaciente(row);
  if (!paciente.derechos?.vigente) {
    throw new ApiError(
      409,
      'sin_derechos_vigentes',
      `${paciente.nombreCompleto} no cuenta con cobertura vigente en Afiliaciones (${paciente.derechos?.motivo || 'Sin vigencia'}).`
    );
  }

  return paciente;
}

/**
 * Regla médica institucional de derivación:
 * - Medicina General abre la carpeta y puede derivar únicamente dentro del Policlínico
 *   (Medicina Familiar, Medicina Interna, Ginecología, Odontología, Cardiología, etc.).
 * - Medicina General NO puede derivar directo a Neurología ni a Consultores Externos.
 * - Medicina Interna, Medicina Familiar y especialidades internas habilitadas SÍ pueden
 *   derivar según laboratorio/placa a Neurología y a Consultores Externos Asociados.
 */
async function validarReglaDerivacion({
  especialidadOrigenId,
  especialidadDestinoId,
  tipoDerivacion = 'INTERNA',
  consultorExternoId = null,
  destinoTransferencia = null,
  emitidoDesdeCaja = false,
}) {
  const tipo = String(tipoDerivacion || 'INTERNA').toUpperCase();
  if (!['INTERNA', 'EXTERNA', 'TRANSFERENCIA'].includes(tipo)) {
    throw new ApiError(400, 'tipo_derivacion_invalido', 'El tipo de derivación debe ser INTERNA, EXTERNA o TRANSFERENCIA.');
  }

  const destinoId = Number(especialidadDestinoId);
  if (!Number.isSafeInteger(destinoId) || destinoId <= 0) {
    throw new ApiError(400, 'especialidad_requerida', 'Debe seleccionar la especialidad de destino.');
  }

  const [origen, destino, consultorExterno] = await Promise.all([
    especialidadOrigenId ? prisma.especialidad.findUnique({ where: { id: Number(especialidadOrigenId) } }) : null,
    prisma.especialidad.findUnique({ where: { id: destinoId } }),
    consultorExternoId ? prisma.consultorExterno.findUnique({ where: { id: Number(consultorExternoId) } }) : null,
  ]);

  if (!destino) {
    throw new ApiError(404, 'especialidad_no_encontrada', 'La especialidad de destino no existe.');
  }

  if (tipo === 'EXTERNA' && !consultorExterno) {
    throw new ApiError(400, 'consultor_externo_requerido', 'Para derivación externa debe seleccionar un Consultor Externo Asociado.');
  }
  if (tipo === 'TRANSFERENCIA' && !consultorExterno && !String(destinoTransferencia || '').trim()) {
    throw new ApiError(400, 'destino_transferencia_requerido', 'Debe indicar el establecimiento o médico destino de la transferencia médica.');
  }
  if (consultorExterno && (!consultorExterno.activo || !consultorExterno.convenioVigente)) {
    throw new ApiError(409, 'consultor_no_disponible', 'El consultor externo seleccionado no se encuentra habilitado o vigente.');
  }

  if (!emitidoDesdeCaja && origen && esMedicinaGeneral(origen)) {
    if (tipo === 'EXTERNA' || tipo === 'TRANSFERENCIA' || consultorExterno) {
      throw new ApiError(
        422,
        'derivacion_no_autorizada_mg',
        'Medicina General no puede derivar directamente a Consultores Externos ni Transferencias externas sin valoración interna o autorización de Admisiones.'
      );
    }
    const codDestino = codigoNormalizado(destino);
    if (codDestino === 'NEU' || codDestino === 'NEU9' || !esEspecialidadInterna(destino)) {
      throw new ApiError(
        422,
        'derivacion_no_autorizada_mg',
        `Medicina General no puede derivar directamente a ${destino.nombre}. Derive primero a Medicina Interna, Medicina Familiar o una especialidad interna del Policlínico.`
      );
    }
  }

  return { origen, destino, consultorExterno, tipoDerivacion: tipo };
}

module.exports = {
  CODIGOS_INTERNOS_POLICLINICO,
  CODIGOS_NIVEL2_O_EXTERNOS,
  esMedicinaGeneral,
  esMedicinaInternaOFamiliar,
  esEspecialidadInterna,
  validarAfiliadoParaConsulta,
  validarReglaDerivacion,
};
