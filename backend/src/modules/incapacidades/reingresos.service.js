const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { sedeDeSolicitud } = require('../../middleware/sede-afiliacion');
const { soloFecha } = require('../../utils/incapacidad');
const { nombreCompleto } = require('../personas/paciente.mapper');

const ROLES_REINGRESO = ['admin', 'medico', 'enfermeria', 'asuss', 'recepcionista'];
const MAX_PAGINA = 50;
const DATOS_REGISTRO = {
  id: true, fechaReingreso: true, observacion: true, usuario: true, registradoEn: true,
};

function enteroPositivo(valor, defecto, maximo) {
  const numero = Number(valor);
  return Number.isInteger(numero) && numero >= 1 ? Math.min(maximo, numero) : defecto;
}

async function listar({ q, page, limit, registrados, personaId } = {}) {
  const porPagina = enteroPositivo(limit, 20, MAX_PAGINA);
  const pagina = enteroPositivo(page, 1, Math.floor(2147483647 / porPagina));
  const termino = typeof q === 'string' ? q.trim() : '';
  const where = {};
  if (personaId !== undefined && personaId !== '') {
    const id = Number(personaId);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      throw new ApiError(400, 'persona_invalida', 'Indique una persona válida para consultar su historial');
    }
    where.personaId = id;
  }
  if (registrados === 'true') where.reingresoLaboral = { isNot: null };
  if (termino) {
    const texto = { contains: termino, mode: 'insensitive' };
    const palabras = termino.split(/[\s,]+/u).filter(Boolean);
    where.OR = [
      { numeroCertificado: texto },
      { persona: { is: { OR: [
        { numeroDocumento: texto },
        { matricula: texto },
        ...(palabras.length ? [{ AND: palabras.map(palabra => ({ OR: ['nombres', 'primerApellido', 'segundoApellido']
          .map(campo => ({ [campo]: { contains: palabra, mode: 'insensitive' } })) })) }] : []),
      ] } } },
    ];
  }

  const [total, filas] = await Promise.all([
    prisma.certificadoIncapacidad.count({ where }),
    prisma.certificadoIncapacidad.findMany({
      where,
      select: {
        id: true, personaId: true, numeroCertificado: true, fechaInicio: true, fechaFin: true, estado: true,
        tipoContingencia: { select: { nombre: true } },
        persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, matricula: true } },
        empresa: { select: { razonSocial: true } },
        reingresoLaboral: { select: DATOS_REGISTRO },
      },
      orderBy: [{ fechaFin: 'desc' }, { id: 'desc' }],
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    }),
  ]);

  const items = filas.map(fila => ({
    id: fila.id,
    personaId: fila.personaId,
    numeroCertificado: fila.numeroCertificado,
    fechaInicio: fila.fechaInicio,
    fechaFin: fila.fechaFin,
    estado: fila.estado,
    contingencia: fila.tipoContingencia.nombre,
    afiliado: nombreCompleto(fila.persona),
    documento: fila.persona.numeroDocumento,
    matricula: fila.persona.matricula,
    empresa: fila.empresa?.razonSocial ?? null,
    reingreso: fila.reingresoLaboral,
  }));
  return { items, total, page: pagina, limit: porPagina };
}

function respuestaRegistrada(registro, fechaReingreso, observacion) {
  if (registro.fechaReingreso.getTime() !== fechaReingreso.getTime() || registro.observacion !== observacion) {
    throw new ApiError(409, 'reingreso_ya_registrado', 'El certificado ya tiene un reingreso registrado');
  }
  return { registro, creado: false };
}

async function registrar(valorId, datos, req) {
  const certificadoId = Number(valorId);
  if (!Number.isInteger(certificadoId) || certificadoId < 1 || certificadoId > 2147483647) {
    throw new ApiError(400, 'certificado_invalido', 'Indique un certificado de incapacidad válido');
  }
  const fecha = datos.fechaReingreso;
  const fechaReingreso = typeof fecha === 'string' ? soloFecha(fecha) : null;
  if (!fechaReingreso || fechaReingreso.toISOString().slice(0, 10) !== fecha) {
    throw new ApiError(400, 'fecha_reingreso_invalida', 'Indique una fecha de reingreso válida');
  }
  if (datos.observacion != null && typeof datos.observacion !== 'string') {
    throw new ApiError(400, 'observacion_invalida', 'La nota de reingreso debe ser texto');
  }
  const observacion = datos.observacion?.trim() || null;
  const sedeId = sedeDeSolicitud(req);
  const certificado = await prisma.certificadoIncapacidad.findUnique({
    where: { id: certificadoId, sedeId },
    select: { fechaInicio: true, reingresoLaboral: { select: DATOS_REGISTRO } },
  });
  if (!certificado) {
    throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado de incapacidad en la sucursal');
  }
  if (fechaReingreso < certificado.fechaInicio) {
    throw new ApiError(400, 'fecha_reingreso_invalida', 'La fecha de reingreso no puede ser anterior al inicio de la incapacidad');
  }
  if (certificado.reingresoLaboral) {
    return respuestaRegistrada(certificado.reingresoLaboral, fechaReingreso, observacion);
  }

  const usuarioId = req.usuario.id;
  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { usuario: true } });
  if (!usuario) throw new ApiError(401, 'usuario_no_encontrado', 'Debe iniciar sesión nuevamente');
  try {
    const registro = await prisma.reingresoLaboral.create({
      data: { sedeId, certificadoId, fechaReingreso, observacion, usuarioId, usuario: usuario.usuario },
      select: DATOS_REGISTRO,
    });
    return { registro, creado: true };
  } catch (error) {
    if (error.code === 'P2003') {
      throw new ApiError(409, 'incapacidad_modificada', 'El certificado de incapacidad ya no está disponible');
    }
    if (error.code !== 'P2002') throw error;
    const registro = await prisma.reingresoLaboral.findUnique({ where: { certificadoId, sedeId }, select: DATOS_REGISTRO });
    if (!registro) throw error;
    return respuestaRegistrada(registro, fechaReingreso, observacion);
  }
}

module.exports = { listar, registrar, ROLES_REINGRESO };
