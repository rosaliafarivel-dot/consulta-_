const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const { normalizarTipoDocumento } = require('../../utils/documento-identidad');
const { nombreCompleto } = require('../personas/paciente.mapper');

const PARENTESCOS = ['CONYUGE', 'HIJO', 'PADRE', 'MADRE', 'HERMANO', 'OTRO'];
const ESTADOS = ['PENDIENTE', 'VALIDADA', 'OBSERVADA', 'TERMINADA'];
const TIPOS_DOCUMENTO_RESPALDO = [
  'CI',
  'PAS',
  'CIE',
  'CERTIFICADO_NACIMIENTO',
  'CERTIFICADO_MATRIMONIO',
  'SENTENCIA_JUDICIAL',
  'OTRO',
];

/** Parentescos que, por normativa, solo admiten un vínculo vigente a la vez. */
const EXCLUSIVOS = ['CONYUGE'];

const soloFecha = (v) => new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`);

function mapRelacion(r) {
  return {
    id: r.id,
    titularPersonaId: r.titularPersonaId,
    titularNombre: r.titular ? nombreCompleto(r.titular) : null,
    beneficiarioPersonaId: r.beneficiarioPersonaId,
    beneficiarioNombre: r.beneficiario ? nombreCompleto(r.beneficiario) : null,
    beneficiarioTipoDocumento: r.beneficiario ? normalizarTipoDocumento(r.beneficiario.tipoDocumento) : null,
    beneficiarioNumeroDocumento: r.beneficiario?.numeroDocumento ?? null,
    parentesco: r.parentesco,
    discapacidad: r.discapacidad,
    numeroCertificadoDiscapacidad: r.numeroCertificadoDiscapacidad,
    resolucionProcedencia: r.resolucionProcedencia,
    fechaInicio: r.fechaInicio,
    fechaFin: r.fechaFin,
    estado: r.estado,
    documentoRespaldoId: r.documentoRespaldoId,
    documentoRespaldo: r.documentoRespaldo
      ? {
          id: r.documentoRespaldo.id,
          tipoDocumento: r.documentoRespaldo.tipoDocumento,
          numeroDocumento: r.documentoRespaldo.numeroDocumento,
          estadoValidacion: r.documentoRespaldo.estadoValidacion,
        }
      : null,
    observacion: r.observacion,
    vigente: r.fechaFin === null,
  };
}

const INCLUDE = {
  titular: true,
  beneficiario: true,
  documentoRespaldo: true,
};

async function listar({ titularPersonaId, beneficiarioPersonaId, estado, soloVigentes, pagina, porPagina } = {}) {
  const where = {};
  if (titularPersonaId) where.titularPersonaId = Number(titularPersonaId);
  if (beneficiarioPersonaId) where.beneficiarioPersonaId = Number(beneficiarioPersonaId);
  if (estado) where.estado = estado;
  if (soloVigentes === 'true' || soloVigentes === true) where.fechaFin = null;

  if (pagina === undefined && porPagina === undefined) {
    const filas = await prisma.relacionFamiliar.findMany({ where, include: INCLUDE, orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }] });
    return filas.map(mapRelacion);
  }

  const numeroPagina = Math.max(1, Number.parseInt(pagina, 10) || 1);
  const tamano = Math.min(100, Math.max(1, Number.parseInt(porPagina, 10) || 50));
  const [total, filas] = await Promise.all([
    prisma.relacionFamiliar.count({ where }),
    prisma.relacionFamiliar.findMany({
      where,
      include: INCLUDE,
      orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
      skip: (numeroPagina - 1) * tamano,
      take: tamano,
    }),
  ]);
  return { data: filas.map(mapRelacion), paginacion: { pagina: numeroPagina, porPagina: tamano, total, totalPaginas: Math.ceil(total / tamano) } };
}

/**
 * Regla 4: un beneficiario no puede quedar vinculado a la vez a titulares
 * incompatibles. Se aplica en dos niveles:
 *  - nunca dos veces al MISMO titular con el mismo parentesco vigente;
 *  - los parentescos exclusivos (cónyuge) admiten un solo vínculo vigente.
 */
async function verificarRegla4({ titularPersonaId, beneficiarioPersonaId, parentesco }, db) {
  const vigentes = await db.relacionFamiliar.findMany({
    where: { beneficiarioPersonaId: Number(beneficiarioPersonaId), fechaFin: null },
    include: { titular: true },
  });

  const duplicada = vigentes.find(
    (r) => r.titularPersonaId === Number(titularPersonaId) && r.parentesco === parentesco,
  );
  if (duplicada) {
    throw new ApiError(409, 'relacion_duplicada',
      'Ya existe una relación vigente con ese titular y ese parentesco');
  }

  if (EXCLUSIVOS.includes(parentesco)) {
    const conflicto = vigentes.find((r) => EXCLUSIVOS.includes(r.parentesco));
    if (conflicto) {
      throw new ApiError(409, 'relacion_incompatible',
        `La persona ya figura como ${conflicto.parentesco} vigente de ${nombreCompleto(conflicto.titular)}`);
    }
  }
}

async function crear(datos, req, db = prisma) {
  const { titularPersonaId, beneficiarioPersonaId, parentesco, fechaInicio } = datos;
  const { discapacidad = false } = datos;
  if (typeof discapacidad !== 'boolean') {
    throw new ApiError(400, 'discapacidad_invalida', 'Seleccione Sí o No en Discapacidad');
  }
  const numeroRespaldo = valor => {
    if (!discapacidad || valor == null) return null;
    if (typeof valor !== 'string' || valor.trim().length > 120) {
      throw new ApiError(400, 'respaldo_invalido', 'El número de certificado o resolución admite hasta 120 caracteres');
    }
    return valor.trim() || null;
  };
  if (!titularPersonaId || !beneficiarioPersonaId || !parentesco || !fechaInicio) {
    throw new ApiError(400, 'datos_invalidos',
      'titularPersonaId, beneficiarioPersonaId, parentesco y fechaInicio son requeridos');
  }
  if (Number(titularPersonaId) === Number(beneficiarioPersonaId)) {
    throw new ApiError(400, 'relacion_invalida', 'Una persona no puede ser beneficiaria de sí misma');
  }
  if (!PARENTESCOS.includes(parentesco)) {
    throw new ApiError(400, 'parentesco_invalido', `parentesco debe ser uno de: ${PARENTESCOS.join(', ')}`);
  }

  const inicio = soloFecha(fechaInicio);
  if (!Number.isFinite(inicio.getTime()) || inicio.toISOString().slice(0, 10) !== String(fechaInicio).slice(0, 10)) {
    throw new ApiError(400, 'fecha_invalida', 'Indique una fecha de inicio válida para el vínculo');
  }
  const [titular, beneficiario] = await Promise.all([
    db.persona.findUnique({
      where: { id: Number(titularPersonaId) },
      include: { afiliaciones: { where: { fechaFin: null, estado: 'ACTIVA' } } },
    }),
    db.persona.findUnique({ where: { id: Number(beneficiarioPersonaId) } }),
  ]);
  if (!titular) throw new ApiError(404, 'titular_no_encontrado', 'El titular no existe');
  if (!beneficiario) throw new ApiError(404, 'beneficiario_no_encontrado', 'El beneficiario no existe');
  if (!titular.afiliaciones.some(a => a.fechaFin === null && a.estado === 'ACTIVA')) {
    throw new ApiError(409, 'titular_sin_afiliacion',
      'El titular seleccionado no tiene una afiliación ACTIVA y abierta en esta sucursal. Revise su historial de afiliación antes de asociar beneficiarios.');
  }
  if (titular.afiliaciones.some(a => a.condicion === 'DERECHOHABIENTE')) {
    throw new ApiError(409, 'derechohabiente_sin_beneficiarios', 'La condición Derechohabiente no permite registrar beneficiarios');
  }

  await verificarRegla4({ titularPersonaId, beneficiarioPersonaId, parentesco }, db);

  // Sin documento de respaldo la relación nace PENDIENTE: la normativa exige
  // acreditar el vínculo para considerarla validada.
  const estado = datos.documentoRespaldoId ? (datos.estado ?? 'VALIDADA') : 'PENDIENTE';

  const guardar = async tx => {
    const relacion = await tx.relacionFamiliar.create({
      data: {
        titularPersonaId: Number(titularPersonaId), beneficiarioPersonaId: Number(beneficiarioPersonaId), parentesco,
        discapacidad,
        numeroCertificadoDiscapacidad: numeroRespaldo(datos.numeroCertificadoDiscapacidad),
        resolucionProcedencia: numeroRespaldo(datos.resolucionProcedencia),
        fechaInicio: inicio, estado,
        documentoRespaldoId: datos.documentoRespaldoId ? Number(datos.documentoRespaldoId) : null,
        observacion: datos.observacion ?? null,
      }, include: INCLUDE,
    });
    await auditoria.registrar(req, { operacion: 'ALTA', entidad: 'relacion_familiar', entidadId: relacion.id,
      documentoRespaldoId: relacion.documentoRespaldoId, motivo: datos.motivo }, tx);
    return relacion;
  };
  const creada = db === prisma ? await prisma.$transaction(guardar) : await guardar(db);
  return mapRelacion(creada);
}

/** Cambia el estado (saneamiento: PENDIENTE/OBSERVADA → VALIDADA). */
async function cambiarEstado(id, { estado, observacion, documentoRespaldoId, motivo }, req) {
  if (!ESTADOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS.join(', ')}`);
  }
  const antes = await prisma.relacionFamiliar.findUnique({ where: { id: Number(id) } });
  if (!antes) throw new ApiError(404, 'relacion_no_encontrada', 'La relación no existe');
  if (estado === 'TERMINADA') {
    throw new ApiError(400, 'use_terminar', 'Para terminar una relación use el endpoint de terminación');
  }
  if (estado === 'VALIDADA' && !(documentoRespaldoId ?? antes.documentoRespaldoId)) {
    throw new ApiError(409, 'documento_requerido',
      'No se puede validar una relación sin documento de respaldo');
  }

  const despues = await prisma.relacionFamiliar.update({
    where: { id: antes.id },
    data: {
      estado,
      observacion: observacion ?? antes.observacion,
      documentoRespaldoId: documentoRespaldoId ? Number(documentoRespaldoId) : antes.documentoRespaldoId,
    },
    include: INCLUDE,
  });

  await auditoria.registrar(req, {
    operacion: 'CAMBIO_ESTADO',
    entidad: 'relacion_familiar',
    entidadId: antes.id,
    campo: 'estado',
    valorAnterior: antes.estado,
    valorNuevo: estado,
    documentoRespaldoId: despues.documentoRespaldoId,
    motivo,
  });
  return mapRelacion(despues);
}

/**
 * Acredita un vínculo desde el mismo cuaderno de relaciones. Antes el sistema
 * exigía un documento para marcarlo como VALIDADA, pero no daba al operador
 * una forma de registrar ese documento; por eso quedaba bloqueado en PENDIENTE.
 */
async function acreditar(id, datos, req) {
  const entrada = String(datos.tipoDocumento ?? '').trim().toUpperCase();
  if (!entrada) throw new ApiError(400, 'documento_invalido', 'Seleccione un tipo de documento de respaldo válido');
  const tipoIdentidad = normalizarTipoDocumento(entrada);
  const tipoDocumento = tipoIdentidad === 'CERT_NAC' ? 'CERTIFICADO_NACIMIENTO' : tipoIdentidad;
  const numeroDocumento = String(datos.numeroDocumento ?? '').trim();

  if (!TIPOS_DOCUMENTO_RESPALDO.includes(tipoDocumento)) {
    throw new ApiError(400, 'documento_invalido', 'Seleccione un tipo de documento de respaldo válido');
  }
  if (!numeroDocumento) {
    throw new ApiError(400, 'numero_documento_requerido', 'Debe registrar el número del documento de respaldo');
  }

  const resultado = await prisma.$transaction(async (tx) => {
    const antes = await tx.relacionFamiliar.findUnique({ where: { id: Number(id) } });
    if (!antes) throw new ApiError(404, 'relacion_no_encontrada', 'La relación no existe');
    if (antes.fechaFin) throw new ApiError(409, 'relacion_terminada', 'No se puede acreditar una relación terminada');
    if (antes.estado === 'VALIDADA') {
      throw new ApiError(409, 'relacion_ya_validada', 'El vínculo ya se encuentra acreditado');
    }

    if (antes.parentesco === 'PADRE' && tipoDocumento !== 'CERTIFICADO_NACIMIENTO') {
      throw new ApiError(400, 'documento_invalido', 'Para acreditar el vínculo con el padre, registre el certificado de nacimiento del titular');
    }
    if (antes.parentesco === 'MADRE' && tipoDocumento !== 'CERTIFICADO_NACIMIENTO') {
      throw new ApiError(400, 'documento_invalido', 'Para acreditar el vínculo con la madre, registre el certificado de nacimiento del titular');
    }
    if (antes.parentesco === 'CONYUGE' && tipoDocumento !== 'CERTIFICADO_MATRIMONIO') {
      throw new ApiError(400, 'documento_invalido', 'Para acreditar al cónyuge, registre el certificado de matrimonio');
    }

    const documento = await tx.documentoRespaldo.create({
      data: {
        personaId: antes.beneficiarioPersonaId,
        tipoDocumento,
        numeroDocumento,
        fechaEmision: datos.fechaEmision ? soloFecha(datos.fechaEmision) : null,
        entidadEmisora: datos.entidadEmisora?.trim() || null,
        estadoValidacion: 'VALIDADO',
        observacion: datos.observacion?.trim() || null,
        usuarioRegistro: req?.usuario?.id ?? null,
      },
    });

    const despues = await tx.relacionFamiliar.update({
      where: { id: antes.id },
      data: {
        estado: 'VALIDADA',
        documentoRespaldoId: documento.id,
        observacion: datos.observacion?.trim() || antes.observacion,
      },
      include: INCLUDE,
    });
    return { antes, despues };
  });

  await auditoria.registrar(req, {
    operacion: 'ACREDITACION',
    entidad: 'relacion_familiar',
    entidadId: resultado.despues.id,
    campo: 'estado',
    valorAnterior: resultado.antes.estado,
    valorNuevo: 'VALIDADA',
    documentoRespaldoId: resultado.despues.documentoRespaldoId,
    motivo: datos.motivo,
  });
  return mapRelacion(resultado.despues);
}

/** Termina la relación cerrándola con fecha de fin. Nunca borra la fila. */
async function terminar(id, { fechaFin, motivo }, req) {
  if (!motivo) throw new ApiError(400, 'motivo_requerido', 'Terminar una relación requiere un motivo');
  const antes = await prisma.relacionFamiliar.findUnique({ where: { id: Number(id) } });
  if (!antes) throw new ApiError(404, 'relacion_no_encontrada', 'La relación no existe');
  if (antes.fechaFin) throw new ApiError(409, 'relacion_ya_terminada', 'La relación ya está terminada');

  const cerrada = await prisma.relacionFamiliar.update({
    where: { id: antes.id },
    data: {
      fechaFin: soloFecha(fechaFin ?? new Date().toISOString()),
      estado: 'TERMINADA',
      observacion: motivo,
    },
    include: INCLUDE,
  });

  await auditoria.registrar(req, {
    operacion: 'TERMINACION',
    entidad: 'relacion_familiar',
    entidadId: antes.id,
    campo: 'estado',
    valorAnterior: antes.estado,
    valorNuevo: 'TERMINADA',
    motivo,
  });
  return mapRelacion(cerrada);
}

module.exports = {
  listar, crear, cambiarEstado, acreditar, terminar,
  PARENTESCOS, ESTADOS, TIPOS_DOCUMENTO_RESPALDO,
};
