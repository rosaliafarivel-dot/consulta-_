const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { registrarAuditoria } = require('./rrhh-auditoria.service');

const CATALOGOS = {
  regionales: { modelo: 'rrhhRegional', entidad: 'regional', nombre: 'regional' },
  tiposContrato: { modelo: 'rrhhTipoContrato', entidad: 'tipo_contrato', nombre: 'tipo de contrato' },
  tiposPermiso: { modelo: 'rrhhTipoPermiso', entidad: 'tipo_permiso', nombre: 'tipo de permiso' },
  tiposDocumento: { modelo: 'rrhhTipoDocumento', entidad: 'tipo_documento', nombre: 'tipo de documento' },
};

function texto(valor, nombre) {
  const resultado = String(valor ?? '').trim();
  if (!resultado) throw new ApiError(400, 'datos_invalidos', `El campo ${nombre} es obligatorio`);
  return resultado;
}

function enteroOpcional(valor, nombre) {
  if (valor === undefined || valor === null || valor === '') return null;
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1) throw new ApiError(400, 'datos_invalidos', `${nombre} no es válido`);
  return numero;
}

function fecha(valor, nombre) {
  const resultado = new Date(`${valor}T00:00:00.000Z`);
  if (!valor || Number.isNaN(resultado.getTime())) throw new ApiError(400, 'datos_invalidos', `La fecha ${nombre} no es válida`);
  return resultado;
}

function codigo(valor, nombre = 'código') {
  const base = texto(valor, nombre).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const resultado = base.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  if (!resultado) throw new ApiError(400, 'datos_invalidos', `El ${nombre} no es válido`);
  return resultado;
}

function catalogo(nombre) {
  const encontrado = CATALOGOS[nombre];
  if (!encontrado) throw new ApiError(404, 'catalogo_no_encontrado', 'El catálogo solicitado no existe');
  return encontrado;
}

function datosCatalogo(tipo, body) {
  const activo = body.activo === undefined ? true : Boolean(body.activo);
  if (tipo === 'regionales') return { codigo: codigo(body.codigo), nombre: texto(body.nombre, 'nombre'), activo };
  if (tipo === 'tiposContrato') {
    const duracion = body.duracionMeses === '' || body.duracionMeses === undefined || body.duracionMeses === null ? null : Number(body.duracionMeses);
    if (duracion !== null && (!Number.isInteger(duracion) || duracion < 1 || duracion > 120)) throw new ApiError(400, 'datos_invalidos', 'La duración debe estar entre 1 y 120 meses');
    return { codigo: codigo(body.codigo), nombre: texto(body.nombre, 'nombre'), duracionMeses: duracion, activo };
  }
  if (tipo === 'tiposPermiso') {
    const dias = body.diasMaximos === '' || body.diasMaximos === undefined || body.diasMaximos === null ? null : Number(body.diasMaximos);
    if (dias !== null && (!Number.isFinite(dias) || dias < 0 || dias > 365)) throw new ApiError(400, 'datos_invalidos', 'Los días máximos no son válidos');
    return { codigo: codigo(body.codigo), nombre: texto(body.nombre, 'nombre'), conGoceHaberes: body.conGoceHaberes !== false, descuentaVacacion: body.descuentaVacacion === true, diasMaximos: dias, activo };
  }
  return { codigo: codigo(body.codigo), nombre: texto(body.nombre, 'nombre'), obligatorio: body.obligatorio === true, activo };
}

async function listarCatalogos({ incluirInactivos = false } = {}) {
  const where = incluirInactivos ? {} : { activo: true };
  const [regionales, tiposContrato, tiposPermiso, tiposDocumento, configuracionAsistencia] = await Promise.all([
    prisma.rrhhRegional.findMany({ where, orderBy: { nombre: 'asc' } }),
    prisma.rrhhTipoContrato.findMany({ where, orderBy: { nombre: 'asc' } }),
    prisma.rrhhTipoPermiso.findMany({ where, orderBy: { nombre: 'asc' } }),
    prisma.rrhhTipoDocumento.findMany({ where, orderBy: { nombre: 'asc' } }),
    prisma.rrhhConfiguracionAsistencia.findUnique({ where: { id: 1 } }),
  ]);
  return { regionales, tiposContrato, tiposPermiso, tiposDocumento, configuracionAsistencia };
}

async function crearCatalogo(tipo, body, actor) {
  const definicion = catalogo(tipo);
  const data = datosCatalogo(tipo, body);
  const registro = await prisma[definicion.modelo].create({ data });
  await registrarAuditoria({ ...actor, accion: 'crear', entidad: definicion.entidad, entidadId: registro.id, detalle: `Creó ${definicion.nombre}: ${registro.nombre}`, despues: registro });
  return registro;
}

async function actualizarCatalogo(tipo, id, body, actor) {
  const definicion = catalogo(tipo);
  const registroId = enteroOpcional(id, 'identificador');
  const anterior = await prisma[definicion.modelo].findUnique({ where: { id: registroId } });
  if (!anterior) throw new ApiError(404, 'no_encontrado', `No se encontró el ${definicion.nombre}`);
  const data = datosCatalogo(tipo, { ...anterior, ...body, codigo: body.codigo ?? anterior.codigo, nombre: body.nombre ?? anterior.nombre });
  const actualizado = await prisma[definicion.modelo].update({ where: { id: registroId }, data });
  await registrarAuditoria({ ...actor, accion: 'actualizar', entidad: definicion.entidad, entidadId: actualizado.id, detalle: `Actualizó ${definicion.nombre}: ${actualizado.nombre}`, antes: anterior, despues: actualizado });
  return actualizado;
}

async function listarFeriados({ gestion, regionalId, incluirInactivos = false } = {}) {
  const where = {
    ...(incluirInactivos ? {} : { activo: true }),
    ...(regionalId ? { regionalId: enteroOpcional(regionalId, 'regional') } : {}),
  };
  if (gestion) {
    const anio = Number(gestion);
    if (!Number.isInteger(anio) || anio < 2000 || anio > 2200) throw new ApiError(400, 'datos_invalidos', 'La gestión no es válida');
    where.fecha = { gte: new Date(`${anio}-01-01T00:00:00.000Z`), lt: new Date(`${anio + 1}-01-01T00:00:00.000Z`) };
  }
  return prisma.rrhhFeriado.findMany({ where, include: { regional: true }, orderBy: { fecha: 'asc' } });
}

async function crearFeriado(body, actor) {
  const regionalId = enteroOpcional(body.regionalId, 'regional');
  if (regionalId && !await prisma.rrhhRegional.findUnique({ where: { id: regionalId } })) throw new ApiError(404, 'regional_no_encontrada', 'No se encontró la regional seleccionada');
  const data = { fecha: fecha(body.fecha, 'del feriado'), descripcion: texto(body.descripcion, 'descripción'), tipo: ['nacional', 'regional', 'institucional'].includes(body.tipo) ? body.tipo : 'nacional', regionalId, activo: body.activo !== false };
  const existe = await prisma.rrhhFeriado.findFirst({ where: { fecha: data.fecha, regionalId: data.regionalId } });
  if (existe) throw new ApiError(409, 'feriado_duplicado', 'Ya existe un feriado para esa fecha y regional');
  const registro = await prisma.rrhhFeriado.create({ data, include: { regional: true } });
  await registrarAuditoria({ ...actor, accion: 'crear', entidad: 'feriado', entidadId: registro.id, detalle: `Registró feriado: ${registro.descripcion}`, despues: registro });
  return registro;
}

async function actualizarFeriado(id, body, actor) {
  const registroId = enteroOpcional(id, 'identificador');
  const anterior = await prisma.rrhhFeriado.findUnique({ where: { id: registroId } });
  if (!anterior) throw new ApiError(404, 'no_encontrado', 'No se encontró el feriado');
  const regionalId = body.regionalId === undefined ? anterior.regionalId : enteroOpcional(body.regionalId, 'regional');
  if (regionalId && !await prisma.rrhhRegional.findUnique({ where: { id: regionalId } })) throw new ApiError(404, 'regional_no_encontrada', 'No se encontró la regional seleccionada');
  const data = { fecha: body.fecha === undefined ? anterior.fecha : fecha(body.fecha, 'del feriado'), descripcion: body.descripcion === undefined ? anterior.descripcion : texto(body.descripcion, 'descripción'), tipo: body.tipo === undefined ? anterior.tipo : (['nacional', 'regional', 'institucional'].includes(body.tipo) ? body.tipo : anterior.tipo), regionalId, activo: body.activo === undefined ? anterior.activo : Boolean(body.activo) };
  const duplicado = await prisma.rrhhFeriado.findFirst({ where: { fecha: data.fecha, regionalId: data.regionalId, NOT: { id: registroId } } });
  if (duplicado) throw new ApiError(409, 'feriado_duplicado', 'Ya existe un feriado para esa fecha y regional');
  const actualizado = await prisma.rrhhFeriado.update({ where: { id: registroId }, data, include: { regional: true } });
  await registrarAuditoria({ ...actor, accion: 'actualizar', entidad: 'feriado', entidadId: actualizado.id, detalle: `Actualizó feriado: ${actualizado.descripcion}`, antes: anterior, despues: actualizado });
  return actualizado;
}

async function actualizarConfiguracionAsistencia(body, actor) {
  const hora = (valor, nombre) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(valor ?? ''))) throw new ApiError(400, 'datos_invalidos', `La ${nombre} no es válida`);
    return new Date(`1970-01-01T${valor}:00.000Z`);
  };
  const tolerancia = Number(body.minutosTolerancia);
  if (!Number.isInteger(tolerancia) || tolerancia < 0 || tolerancia > 180) throw new ApiError(400, 'datos_invalidos', 'Los minutos de tolerancia deben estar entre 0 y 180');
  const anterior = await prisma.rrhhConfiguracionAsistencia.findUnique({ where: { id: 1 } });
  const actualizado = await prisma.rrhhConfiguracionAsistencia.upsert({ where: { id: 1 }, create: { id: 1, horaEntrada: hora(body.horaEntrada, 'hora de entrada'), horaSalida: hora(body.horaSalida, 'hora de salida'), minutosTolerancia: tolerancia }, update: { horaEntrada: hora(body.horaEntrada, 'hora de entrada'), horaSalida: hora(body.horaSalida, 'hora de salida'), minutosTolerancia: tolerancia } });
  await registrarAuditoria({ ...actor, accion: anterior ? 'actualizar' : 'crear', entidad: 'configuracion_asistencia', entidadId: actualizado.id, detalle: 'Actualizó la configuración de asistencia', antes: anterior, despues: actualizado });
  return actualizado;
}

async function listarAuditoria({ limite = 100 } = {}) {
  const take = Math.min(Math.max(Number(limite) || 100, 1), 300);
  return prisma.rrhhAuditoria.findMany({ include: { usuario: { select: { nombre: true, apellido: true, usuario: true } } }, orderBy: { creadoEn: 'desc' }, take });
}

module.exports = { listarCatalogos, crearCatalogo, actualizarCatalogo, listarFeriados, crearFeriado, actualizarFeriado, actualizarConfiguracionAsistencia, listarAuditoria };
