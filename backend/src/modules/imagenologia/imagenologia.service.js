const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');
const dicomUtil = require('../dicom/dicom-util');

async function listarEquipos() {
  const registros = await prisma.equipoImagen.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEquipo);
}

async function listarSolicitudes() {
  const registros = await prisma.solicitudImagen.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapSolicitud);
}

/**
 * Crea una solicitud de imagenología y, en el mismo paso, su punto de enganche
 * DICOM: un AccessionNumber correlativo y un StudyInstanceUID sintético — lo
 * que una modalidad/PACS real usaría para correlacionar la orden con el estudio.
 */
async function crear({ paciente, ci, estudio, tipo, medicoSolicitante, medicoId, urgente }) {
  const ahora = new Date();
  const creada = await prisma.$transaction(async (tx) => {
    const solicitud = await tx.solicitudImagen.create({
      data: { paciente, ci, estudio, tipo, medicoSolicitante, medicoId: medicoId ?? null, fecha: ahora, estado: 'pendiente', urgente: !!urgente },
    });
    const totalEstudios = await tx.estudioDicom.count();
    await tx.estudioDicom.create({
      data: {
        solicitudImagenId: solicitud.id,
        studyInstanceUid: dicomUtil.generarStudyInstanceUid(),
        accessionNumber: dicomUtil.generarAccessionNumber(totalEstudios + 1),
        modality: tipo,
        patientId: ci,
        studyDate: ahora,
        studyDescription: estudio,
      },
    });
    return solicitud;
  });
  return mapSolicitud(creada);
}

async function cancelarSolicitud(id) {
  const solicitud = await prisma.solicitudImagen.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de imagenología no existe');
  }
  if (solicitud.estado === 'realizada' || solicitud.estado === 'cancelada') {
    throw new ApiError(409, 'estado_invalido', 'La solicitud ya no puede cancelarse');
  }
  const actualizada = await prisma.solicitudImagen.update({ where: { id: solicitud.id }, data: { estado: 'cancelada' } });
  return mapSolicitud(actualizada);
}

async function listarProgramacion() {
  const registros = await prisma.programacionImagen.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapProgramacion);
}

/** Programa una solicitud pendiente en un equipo/fecha/hora; la solicitud pasa a 'programada'. */
async function programar(solicitudId, { equipo, fecha, hora }) {
  const solicitud = await prisma.solicitudImagen.findUnique({ where: { id: Number(solicitudId) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de imagenología no existe');
  }
  if (solicitud.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo una solicitud pendiente puede programarse');
  }

  const [, programacion] = await prisma.$transaction([
    prisma.solicitudImagen.update({ where: { id: solicitud.id }, data: { estado: 'programada' } }),
    prisma.programacionImagen.create({
      data: {
        solicitudId: solicitud.id, paciente: solicitud.paciente, ci: solicitud.ci,
        estudio: solicitud.estudio, equipo, fecha: new Date(fecha), hora, estado: 'programada',
      },
    }),
  ]);
  return mapProgramacion(programacion);
}

async function listarInformes(filtro = {}) {
  const registros = await prisma.informeImagen.findMany({
    where: porCi(filtro),
    orderBy: { id: 'asc' },
  });
  return registros.map(mapInforme);
}

/** Crea el informe (borrador) de una solicitud ya programada. */
async function crearInforme(solicitudId, { radiologo, hallazgos, conclusion }) {
  const solicitud = await prisma.solicitudImagen.findUnique({ where: { id: Number(solicitudId) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de imagenología no existe');
  }
  if (solicitud.estado !== 'programada') {
    throw new ApiError(409, 'estado_invalido', 'La solicitud debe estar programada antes de generar el informe');
  }
  const creado = await prisma.informeImagen.create({
    data: {
      solicitudId: solicitud.id, paciente: solicitud.paciente, ci: solicitud.ci,
      estudio: solicitud.estudio, fecha: new Date(), radiologo, hallazgos, conclusion, estado: 'borrador',
    },
  });
  return mapInforme(creado);
}

/** Firma el informe: cierra el informe, la programación y la solicitud original. */
async function firmarInforme(id) {
  const informe = await prisma.informeImagen.findUnique({ where: { id: Number(id) } });
  if (!informe) {
    throw new ApiError(404, 'informe_no_encontrado', 'El informe no existe');
  }
  if (informe.estado === 'firmado') {
    throw new ApiError(409, 'ya_firmado', 'El informe ya fue firmado');
  }

  const operaciones = [
    prisma.informeImagen.update({ where: { id: informe.id }, data: { estado: 'firmado' } }),
  ];
  if (informe.solicitudId) {
    operaciones.push(prisma.solicitudImagen.update({ where: { id: informe.solicitudId }, data: { estado: 'realizada' } }));
    operaciones.push(
      prisma.programacionImagen.updateMany({ where: { solicitudId: informe.solicitudId }, data: { estado: 'realizada' } })
    );
  }
  const [actualizado] = await prisma.$transaction(operaciones);
  return mapInforme(actualizado);
}

function mapEquipo(e) {
  return {
    eqp_id: e.id,
    eqp_nombre: e.nombre,
    eqp_tipo: e.tipo,
    eqp_marca: e.marca,
    eqp_modelo: e.modelo,
    eqp_sala: e.sala,
    eqp_estado: e.estado,
  };
}

function mapSolicitud(s) {
  return {
    id: s.id,
    paciente: s.paciente,
    ci: s.ci,
    estudio: s.estudio,
    tipo: s.tipo,
    medicoSolicitante: s.medicoSolicitante,
    medicoId: s.medicoId,
    fecha: s.fecha.toISOString().slice(0, 10),
    estado: s.estado,
    urgente: s.urgente,
  };
}

function mapProgramacion(p) {
  return {
    id: p.id,
    solicitudId: p.solicitudId,
    paciente: p.paciente,
    ci: p.ci,
    estudio: p.estudio,
    equipo: p.equipo,
    fecha: p.fecha.toISOString().slice(0, 10),
    hora: p.hora,
    estado: p.estado,
  };
}

function mapInforme(i) {
  return {
    id: i.id,
    solicitudId: i.solicitudId,
    paciente: i.paciente,
    ci: i.ci,
    estudio: i.estudio,
    fecha: i.fecha.toISOString().slice(0, 10),
    radiologo: i.radiologo,
    hallazgos: i.hallazgos,
    conclusion: i.conclusion,
    estado: i.estado,
  };
}

module.exports = {
  listarEquipos, listarSolicitudes, crear, cancelarSolicitud,
  listarProgramacion, programar,
  listarInformes, crearInforme, firmarInforme,
};
