const prisma = require('../../config/prisma-client');
const { modalidadRrhh } = require('./rrhh-modalidad');
const ApiError = require('../../utils/api-error');

const fecha = (valor, campo) => {
  const d = new Date(`${valor}T00:00:00.000Z`);
  if (!valor || Number.isNaN(d.getTime())) throw new ApiError(400, 'datos_invalidos', `La fecha ${campo} no es válida`);
  return d;
};
const requerido = (v, nombre) => {
  const s = String(v ?? '').trim();
  if (!s) throw new ApiError(400, 'datos_invalidos', `El campo ${nombre} es obligatorio`);
  return s;
};
const entero = (v, nombre) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, 'datos_invalidos', `${nombre} debe ser un número válido`);
  return n;
};

async function listarEmpleados({ q, estado }) {
  return prisma.personalEmpleado.findMany({
    where: { ...(estado ? { estado } : {}), ...(q ? { OR: ['nombres', 'apellidos', 'ci', 'cargo', 'servicio'].map((k) => ({ [k]: { contains: String(q), mode: 'insensitive' } })) } : {}) },
    orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }], include: { contratos: { orderBy: { fechaInicio: 'desc' }, take: 1 } },
  });
}
async function crearEmpleado(d) {
  const creado = await prisma.personalEmpleado.create({ data: {
    codigo: requerido(d.codigo, 'código'), nombres: requerido(d.nombres, 'nombres'), apellidos: requerido(d.apellidos, 'apellidos'),
    ci: requerido(d.ci, 'CI'), cargo: requerido(d.cargo, 'cargo'), servicio: requerido(d.servicio, 'servicio'),
    telefono: d.telefono || null, correo: d.correo || null, fechaNacimiento: d.fechaNacimiento ? fecha(d.fechaNacimiento, 'de nacimiento') : null,
    fechaIngreso: fecha(d.fechaIngreso, 'de ingreso'), estado: d.estado === 'inactivo' ? 'inactivo' : 'activo',
  } });
  await prisma.saldoVacacionPersonal.create({ data: { empleadoId: creado.id, anio: new Date().getUTCFullYear(), diasAsignados: 15 } });
  return creado;
}
async function actualizarEmpleado(id, d) {
  const empleadoId = entero(id, 'identificador');
  if (!await prisma.personalEmpleado.findUnique({ where: { id: empleadoId } })) throw new ApiError(404, 'empleado_no_encontrado', 'No se encontró el empleado');
  const data = {};
  for (const k of ['codigo', 'nombres', 'apellidos', 'ci', 'cargo', 'servicio', 'telefono', 'correo', 'estado']) if (d[k] !== undefined) data[k] = d[k];
  if (d.fechaIngreso !== undefined) data.fechaIngreso = fecha(d.fechaIngreso, 'de ingreso');
  if (d.fechaNacimiento !== undefined) data.fechaNacimiento = d.fechaNacimiento ? fecha(d.fechaNacimiento, 'de nacimiento') : null;
  return prisma.personalEmpleado.update({ where: { id: empleadoId }, data });
}
async function listarContratos({ empleadoId }) {
  const contratos = await prisma.contratoPersonal.findMany({ where: empleadoId ? { empleadoId: entero(empleadoId, 'empleado') } : {}, include: { empleado: true }, orderBy: { fechaInicio: 'desc' } });
  return contratos.map(c => ({ ...c, modalidad: modalidadRrhh(c.empleado, c) }));
}
async function crearContrato(d) {
  return prisma.contratoPersonal.create({ data: {
    empleadoId: entero(d.empleadoId, 'empleado'), tipo: requerido(d.tipo, 'tipo de contrato'), numero: d.numero || null,
    fechaInicio: fecha(d.fechaInicio, 'de inicio'), fechaFin: d.fechaFin ? fecha(d.fechaFin, 'de finalización') : null,
    salario: d.salario === '' || d.salario == null ? null : Number(d.salario), estado: d.estado || 'vigente', observaciones: d.observaciones || null,
  }, include: { empleado: true } });
}
async function listarAsistencias({ desde, hasta, empleadoId }) {
  return prisma.asistenciaPersonal.findMany({ where: { ...(empleadoId ? { empleadoId: entero(empleadoId, 'empleado') } : {}), ...(desde || hasta ? { fecha: { ...(desde ? { gte: fecha(desde, 'desde') } : {}), ...(hasta ? { lte: fecha(hasta, 'hasta') } : {}) } } : {}) }, include: { empleado: true }, orderBy: [{ fecha: 'desc' }, { empleadoId: 'asc' }] });
}
async function registrarAsistencia(d) {
  const empleadoId = entero(d.empleadoId, 'empleado'); const dia = fecha(d.fecha, 'de asistencia');
  const hora = (v) => v ? new Date(`1970-01-01T${v}:00.000Z`) : null;
  return prisma.asistenciaPersonal.upsert({ where: { empleadoId_fecha: { empleadoId, fecha: dia } }, create: { empleadoId, fecha: dia, horaEntrada: hora(d.horaEntrada), horaSalida: hora(d.horaSalida), observaciones: d.observaciones || null }, update: { horaEntrada: hora(d.horaEntrada), horaSalida: hora(d.horaSalida), observaciones: d.observaciones || null } });
}
async function listarVacaciones({ empleadoId, estado }) {
  return prisma.solicitudVacacionPersonal.findMany({ where: { ...(empleadoId ? { empleadoId: entero(empleadoId, 'empleado') } : {}), ...(estado ? { estado } : {}) }, include: { empleado: { include: { saldosVacacion: { where: { anio: new Date().getUTCFullYear() } } } } }, orderBy: { solicitadoEn: 'desc' } });
}
async function solicitarVacacion(d) {
  const empleadoId = entero(d.empleadoId, 'empleado'); const inicio = fecha(d.fechaInicio, 'de inicio'); const fin = fecha(d.fechaFin, 'de finalización');
  const diasSolicitados = Math.floor((fin - inicio) / 86400000) + 1;
  if (diasSolicitados < 1) throw new ApiError(400, 'rango_invalido', 'La fecha final debe ser igual o posterior a la inicial');
  const solapada = await prisma.solicitudVacacionPersonal.findFirst({ where: { empleadoId, estado: { in: ['pendiente', 'aprobada'] }, fechaInicio: { lte: fin }, fechaFin: { gte: inicio } } });
  if (solapada) throw new ApiError(409, 'vacaciones_solapadas', 'El empleado ya tiene una solicitud pendiente o aprobada en esas fechas');
  return prisma.solicitudVacacionPersonal.create({ data: { empleadoId, fechaInicio: inicio, fechaFin: fin, diasSolicitados, motivo: d.motivo || null } });
}
async function resolverVacacion(id, d) {
  const solicitud = await prisma.solicitudVacacionPersonal.findUnique({ where: { id: entero(id, 'solicitud') } });
  if (!solicitud) throw new ApiError(404, 'solicitud_no_encontrada', 'No se encontró la solicitud');
  if (solicitud.estado !== 'pendiente') throw new ApiError(409, 'solicitud_resuelta', 'La solicitud ya fue resuelta');
  if (!['aprobada', 'rechazada'].includes(d.estado)) throw new ApiError(400, 'estado_invalido', 'Selecciona aprobar o rechazar');
  return prisma.$transaction(async (tx) => {
    const resuelta = await tx.solicitudVacacionPersonal.update({ where: { id: solicitud.id }, data: { estado: d.estado } });
    if (d.estado === 'aprobada') {
      const anio = solicitud.fechaInicio.getUTCFullYear();
      const saldo = await tx.saldoVacacionPersonal.findUnique({ where: { empleadoId_anio: { empleadoId: solicitud.empleadoId, anio } } });
      if (!saldo || saldo.diasAsignados - saldo.diasUsados < solicitud.diasSolicitados) throw new ApiError(409, 'saldo_insuficiente', 'No hay suficientes días disponibles para aprobar esta solicitud');
      await tx.saldoVacacionPersonal.update({ where: { id: saldo.id }, data: { diasUsados: { increment: solicitud.diasSolicitados } } });
    }
    return resuelta;
  });
}

module.exports = { listarEmpleados, crearEmpleado, actualizarEmpleado, listarContratos, crearContrato, listarAsistencias, registrarAsistencia, listarVacaciones, solicitarVacacion, resolverVacacion };
