const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const reservasService = require('../reservas/reservas.service');
const { validarAfiliadoParaConsulta, validarReglaDerivacion } = require('../consulta-externa/afiliado-consulta.helper');

async function listar() {
  const registros = await prisma.interconsulta.findMany({
    include: {
      especialidad: { select: { id: true, nombre: true, codigo: true } },
      consultorExterno: true,
    },
    orderBy: { id: 'desc' },
  });
  return registros.map(mapInterconsulta);
}

/**
 * Registra una interconsulta interna o derivación a Consultor Externo Asociado:
 * 1) Exige paciente verificado en Afiliaciones con cobertura o cesantía vigente.
 * 2) Aplica regla institucional: Medicina General NO puede derivar directo a
 *    Neurología ni a Consultores Externos; solo a especialidades internas del
 *    Policlínico. Medicina Interna, Medicina Familiar y especialidades internas
 *    habilitadas sí pueden derivar a Neurología y Consultores Externos.
 */
async function crear({
  itc_paciente_id,
  itc_paciente_nombre,
  itc_medico_solicitante,
  itc_especialidad_id,
  itc_motivo,
  itc_urgente,
  itc_reserva_id,
  itc_tipo_derivacion,
  itc_especialidad_origen_id,
  itc_consultor_externo_id,
  itc_documentos_adjuntos,
  itc_tipo_atencion_dm11,
  itc_lugar_funciones,
  itc_carpeta_garantia_id,
  itc_destino_transferencia,
}, usuarioId) {
  const pacienteValidado = await validarAfiliadoParaConsulta(itc_paciente_id);

  let origenId = itc_especialidad_origen_id ? Number(itc_especialidad_origen_id) : null;
  if (!origenId && itc_reserva_id) {
    const resOrig = await prisma.reserva.findUnique({
      where: { id: Number(itc_reserva_id) },
      select: { especialidadId: true },
    });
    origenId = resOrig?.especialidadId ?? null;
  }

  const regla = await validarReglaDerivacion({
    especialidadOrigenId: origenId,
    especialidadDestinoId: itc_especialidad_id,
    tipoDerivacion: itc_tipo_derivacion || (itc_consultor_externo_id ? 'EXTERNA' : 'INTERNA'),
    consultorExternoId: itc_consultor_externo_id,
    destinoTransferencia: itc_destino_transferencia,
  });

  const medico = usuarioId ? await prisma.medico.findFirst({ where: { usuarioId: Number(usuarioId) } }) : null;
  const anio = new Date().getFullYear();

  const creada = await prisma.$transaction(async (tx) => {
    const nueva = await tx.interconsulta.create({
      data: {
        pacienteId: pacienteValidado.id,
        reservaId: itc_reserva_id ? Number(itc_reserva_id) : null,
        pacienteNombre: itc_paciente_nombre || pacienteValidado.nombreCompleto,
        medicoSolicitante: itc_medico_solicitante,
        medicoId: medico?.id ?? null,
        especialidadId: Number(itc_especialidad_id),
        motivo: itc_motivo,
        urgente: !!itc_urgente,
        estado: 'pendiente',
        fechaSolicitud: new Date(),
        tipoDerivacion: regla.tipoDerivacion,
        especialidadOrigenId: origenId,
        consultorExternoId: regla.consultorExterno?.id ?? null,
        documentosAdjuntos: itc_documentos_adjuntos ? String(itc_documentos_adjuntos).trim() : null,
        tipoAtencionDm11: itc_tipo_atencion_dm11 ? String(itc_tipo_atencion_dm11).toUpperCase() : 'VALORACION',
        lugarFunciones: itc_lugar_funciones ? String(itc_lugar_funciones).trim().toUpperCase() : 'LA PAZ',
        carpetaGarantiaId: itc_carpeta_garantia_id ? Number(itc_carpeta_garantia_id) : null,
        destinoTransferencia: itc_destino_transferencia ? String(itc_destino_transferencia).trim() : null,
      },
      include: {
        especialidad: { select: { id: true, nombre: true, codigo: true } },
        consultorExterno: true,
      },
    });

    const prefijo = regla.tipoDerivacion === 'TRANSFERENCIA'
      ? 'TRF'
      : regla.tipoDerivacion === 'EXTERNA'
        ? 'DM11'
        : 'IC';
    const codigoDerivacion = `${prefijo}-${anio}-${String(nueva.id).padStart(5, '0')}`;
    const actualizada = await tx.interconsulta.update({
      where: { id: nueva.id },
      data: {
        codigoDerivacion,
        ...(regla.tipoDerivacion === 'EXTERNA' ? { numeroDm11: codigoDerivacion } : {}),
      },
      include: {
        especialidad: { select: { id: true, nombre: true, codigo: true } },
        consultorExterno: true,
      },
    });

    if (itc_reserva_id) {
      await reservasService.actualizarEstado(itc_reserva_id, { estado: 'atendida' }, tx);
    }

    return actualizada;
  });

  return mapInterconsulta(creada);
}

async function actualizarGestion(id, { estado, respuesta }) {
  const existente = await prisma.interconsulta.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'interconsulta_no_encontrada', 'La interconsulta no existe');
  }

  const data = { estado };
  if (estado !== 'pendiente') {
    data.fechaRespuesta = new Date();
    data.respuesta = respuesta ?? null;
  }

  const actualizada = await prisma.interconsulta.update({
    where: { id: Number(id) },
    data,
    include: {
      especialidad: { select: { id: true, nombre: true, codigo: true } },
      consultorExterno: true,
    },
  });
  return mapInterconsulta(actualizada);
}

function mapInterconsulta(i) {
  return {
    itc_id: i.id,
    itc_paciente_id: i.pacienteId,
    itc_reserva_id: i.reservaId,
    itc_paciente_nombre: i.pacienteNombre,
    itc_medico_solicitante: i.medicoSolicitante,
    itc_medico_id: i.medicoId,
    itc_especialidad_id: i.especialidadId,
    itc_especialidad_nombre: i.especialidad?.nombre ?? undefined,
    itc_motivo: i.motivo,
    itc_urgente: i.urgente,
    itc_estado: i.estado,
    itc_fecha_solicitud: i.fechaSolicitud.toISOString().slice(0, 10),
    itc_fecha_respuesta: i.fechaRespuesta ? i.fechaRespuesta.toISOString().slice(0, 10) : undefined,
    itc_respuesta: i.respuesta ?? undefined,
    itc_tipo_derivacion: i.tipoDerivacion || 'INTERNA',
    itc_especialidad_origen_id: i.especialidadOrigenId ?? null,
    itc_consultor_externo_id: i.consultorExternoId ?? null,
    itc_consultor_externo: i.consultorExterno ? {
      cst_id: i.consultorExterno.id,
      cst_nombre_completo: i.consultorExterno.nombreCompleto,
      cst_especialidad_nombre: i.consultorExterno.especialidadNombre,
      cst_direccion: i.consultorExterno.direccion,
      cst_edificio: i.consultorExterno.edificio,
      cst_piso_oficina: i.consultorExterno.pisoOficina,
      cst_telefono: i.consultorExterno.telefono,
      cst_horarios: i.consultorExterno.horarios,
      cst_atencion_policlinico: i.consultorExterno.atencionEnPoliclinico,
    } : null,
    itc_documentos_adjuntos: i.documentosAdjuntos ?? undefined,
    itc_codigo_derivacion: i.codigoDerivacion ?? undefined,
    itc_tipo_atencion_dm11: i.tipoAtencionDm11 ?? 'VALORACION',
    itc_numero_dm11: i.numeroDm11 ?? undefined,
    itc_lugar_funciones: i.lugarFunciones ?? 'LA PAZ',
    itc_carpeta_garantia_id: i.carpetaGarantiaId ?? null,
    itc_destino_transferencia: i.destinoTransferencia ?? undefined,
  };
}

module.exports = { listar, crear, actualizarGestion, mapInterconsulta };
