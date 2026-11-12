const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { modalidadRrhh } = require('./rrhh-modalidad');

const fecha = (valor, nombre) => {
  const v = String(valor ?? '').slice(0, 10);
  const d = new Date(`${v}T00:00:00.000Z`);
  if (!v || Number.isNaN(d.getTime())) throw new ApiError(400, 'fecha_invalida', `La fecha de ${nombre} no es válida`);
  return d;
};
const id = (valor, nombre = 'identificador', opcional = false) => {
  if (opcional && (valor === '' || valor == null)) return null;
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, 'dato_invalido', `${nombre} no es válido`);
  return n;
};
const texto = (valor) => String(valor ?? '').trim() || null;
const diasEntre = (inicio, fin) => Math.max(0.5, Math.floor((fin - inicio) / 86400000) + 1);
const empleado = { select: { id: true, codigo: true, nombres: true, apellidos: true, ci: true, cargo: true, servicio: true, modalidad: true, fechaNacimiento: true } };
const periodo = (valor) => fecha(`${String(valor).slice(0, 7)}-01`, 'período');

async function resumen(gestion = new Date().getUTCFullYear()) {
  // El query string llega como texto. Normalizarlo evita que "2026" + 1
  // termine siendo "20261" y haga fallar el gráfico anual.
  const anio = Number(gestion);
  if (!Number.isInteger(anio) || anio < 2000 || anio > 2100) {
    throw new ApiError(400, 'gestion_invalida', 'La gestión solicitada no es válida');
  }
  const desde = new Date(`${anio}-01-01T00:00:00.000Z`);
  const hasta = new Date(`${anio + 1}-01-01T00:00:00.000Z`);
  const en30 = new Date(); en30.setUTCDate(en30.getUTCDate() + 30);
  const [personalActivo, contratosPorVencer, vacacionesPendientes, vacacionesAprobadas, contratos, contratosHistoricos, personal] = await Promise.all([
    prisma.personalEmpleado.count({ where: { estado: 'activo' } }),
    prisma.contratoPersonal.count({ where: { estado: 'vigente', fechaFin: { gte: new Date(), lte: en30 } } }),
    prisma.solicitudVacacionPersonal.count({ where: { estado: 'pendiente' } }),
    prisma.solicitudVacacionPersonal.count({ where: { estado: 'aprobada' } }),
    prisma.contratoPersonal.findMany({ where: { fechaInicio: { gte: desde, lt: hasta } }, select: { fechaInicio: true } }),
    prisma.contratoPersonal.findMany({ select: { fechaInicio: true } }),
    prisma.personalEmpleado.findMany({ where: { estado: 'activo' }, include: { tipoContrato: true, contratos: { orderBy: { fechaInicio: 'desc' }, take: 1 } } }),
  ]);
  const mensual = Array.from({ length: 12 }, (_, indice) => ({ mes: indice + 1, total: 0 }));
  contratos.forEach((c) => { mensual[c.fechaInicio.getUTCMonth()].total += 1; });
  const porModalidad = new Map();
  personal.forEach(e => { const m = modalidadRrhh(e, e.contratos[0]); porModalidad.set(m, (porModalidad.get(m) || 0) + 1); });
  const gestiones = [...new Set([anio, new Date().getUTCFullYear(), ...contratosHistoricos.map((c) => c.fechaInicio.getUTCFullYear())])]
    .filter((valor) => valor >= 2000 && valor <= 2100)
    .sort((a, b) => b - a);
  return {
    gestion: anio,
    gestiones,
    indicadores: { personalActivo, contratosPorVencer, vacacionesPendientes, vacacionesAprobadas },
    contratacionesPorMes: mensual,
    personalPorModalidad: [...porModalidad].map(([modalidad, total]) => ({ modalidad, total })),
  };
}

async function listarExpedientes() { return prisma.rrhhExpediente.findMany({ include: { empleado }, orderBy: { creadoEn: 'desc' } }); }
async function crearExpediente(d) {
  const cantidad = await prisma.rrhhExpediente.count();
  return prisma.rrhhExpediente.create({ data: { codigo: texto(d.codigo) || `EXP-${new Date().getUTCFullYear()}-${String(cantidad + 1).padStart(5, '0')}`, empleadoId: id(d.empleadoId, 'empleado', true), modalidad: texto(d.modalidad) || 'ITEM', etapa: texto(d.etapa) || 'RECEPCION', observacion: texto(d.observacion), requisitos: Array.isArray(d.requisitos) ? d.requisitos : [] }, include: { empleado } });
}
async function estadoExpediente(idRegistro, estado) { return prisma.rrhhExpediente.update({ where: { id: id(idRegistro, 'expediente') }, data: { estado: String(estado).toUpperCase() }, include: { empleado } }); }

async function listarPermisos() { return prisma.rrhhPermiso.findMany({ include: { empleado, tipoPermiso: true }, orderBy: { creadoEn: 'desc' } }); }
async function crearPermiso(d) {
  const inicio = fecha(d.fechaInicio, 'inicio'); const fin = fecha(d.fechaFin, 'fin');
  if (fin < inicio) throw new ApiError(400, 'rango_invalido', 'La fecha final no puede ser anterior a la inicial');
  return prisma.rrhhPermiso.create({ data: { empleadoId: id(d.empleadoId, 'empleado'), tipoPermisoId: id(d.tipoPermisoId, 'tipo de permiso', true), fechaInicio: inicio, fechaFin: fin, dias: d.dias === '' || d.dias == null ? diasEntre(inicio, fin) : Number(d.dias), motivo: texto(d.motivo) }, include: { empleado, tipoPermiso: true } });
}
async function estadoPermiso(idRegistro, estado, recibidoFisico) { return prisma.rrhhPermiso.update({ where: { id: id(idRegistro, 'permiso') }, data: { estado: String(estado).toUpperCase(), ...(recibidoFisico !== undefined ? { recibidoFisico: Boolean(recibidoFisico) } : {}) }, include: { empleado, tipoPermiso: true } }); }

async function listarCit() { return prisma.rrhhCertificadoCit.findMany({ include: { empleado }, orderBy: { creadoEn: 'desc' } }); }
async function crearCit(d) {
  const inicio = fecha(d.fechaInicio, 'inicio'); const fin = fecha(d.fechaFin, 'fin');
  if (fin < inicio) throw new ApiError(400, 'rango_invalido', 'La fecha final no puede ser anterior a la inicial');
  const cuenta = await prisma.rrhhCertificadoCit.count();
  return prisma.rrhhCertificadoCit.create({ data: { empleadoId: id(d.empleadoId, 'empleado'), numero: texto(d.numero) || `CIT-${new Date().getUTCFullYear()}-${String(cuenta + 1).padStart(5, '0')}`, fechaInicio: inicio, fechaFin: fin, dias: d.dias === '' || d.dias == null ? diasEntre(inicio, fin) : Number(d.dias), diagnostico: texto(d.diagnostico), contingencia: texto(d.contingencia), centroMedico: texto(d.centroMedico), observacion: texto(d.observacion) }, include: { empleado } });
}
async function estadoCit(idRegistro, estado, recepcionFisica) { return prisma.rrhhCertificadoCit.update({ where: { id: id(idRegistro, 'CIT') }, data: { estado: String(estado).toUpperCase(), ...(recepcionFisica ? { recepcionFisica: String(recepcionFisica).toUpperCase() } : {}) }, include: { empleado } }); }

async function listarAdendas() { return prisma.rrhhAdendaConsultoria.findMany({ include: { empleado, contrato: true }, orderBy: { fechaFin: 'desc' } }); }
async function crearAdenda(d) {
  const inicio = fecha(d.fechaInicio, 'inicio'); const fin = fecha(d.fechaFin, 'fin');
  if (fin < inicio) throw new ApiError(400, 'rango_invalido', 'La fecha final no puede ser anterior a la inicial');
  const cuenta = await prisma.rrhhAdendaConsultoria.count();
  return prisma.rrhhAdendaConsultoria.create({ data: { empleadoId: id(d.empleadoId, 'consultor'), contratoId: id(d.contratoId, 'contrato', true), numero: texto(d.numero) || `AD-${new Date().getUTCFullYear()}-${String(cuenta + 1).padStart(4, '0')}`, fechaInicio: inicio, fechaFin: fin, montoAjustado: d.montoAjustado === '' || d.montoAjustado == null ? null : Number(d.montoAjustado), observacion: texto(d.observacion) }, include: { empleado, contrato: true } });
}
async function estadoAdenda(idRegistro, estado) { return prisma.rrhhAdendaConsultoria.update({ where: { id: id(idRegistro, 'adenda') }, data: { estado: String(estado).toUpperCase() }, include: { empleado, contrato: true } }); }

async function listarInformes() { return prisma.rrhhInformeConsultoria.findMany({ include: { empleado }, orderBy: { periodo: 'desc' } }); }
async function crearInforme(d) { return prisma.rrhhInformeConsultoria.create({ data: { empleadoId: id(d.empleadoId, 'consultor'), periodo: periodo(d.periodo), honorarios: d.honorarios === '' || d.honorarios == null ? null : Number(d.honorarios), documentos: Array.isArray(d.documentos) ? d.documentos : [], observacion: texto(d.observacion) }, include: { empleado } }); }
async function estadoInforme(idRegistro, estado) { return prisma.rrhhInformeConsultoria.update({ where: { id: id(idRegistro, 'informe') }, data: { estado: String(estado).toUpperCase() }, include: { empleado } }); }

async function listarDeclaraciones(gestion) { return prisma.rrhhDeclaracionJurada.findMany({ where: gestion ? { gestion: Number(gestion) } : {}, include: { empleado }, orderBy: [{ gestion: 'desc' }, { creadoEn: 'desc' }] }); }
async function crearDeclaracion(d) { return prisma.rrhhDeclaracionJurada.create({ data: { empleadoId: id(d.empleadoId, 'empleado'), gestion: Number(d.gestion || new Date().getUTCFullYear()), fechaLimite: d.fechaLimite ? fecha(d.fechaLimite, 'límite') : null, fechaEntrega: d.fechaEntrega ? fecha(d.fechaEntrega, 'entrega') : null, regimen: texto(d.regimen) || 'ADMINISTRATIVO', observacion: texto(d.observacion), estado: d.fechaEntrega ? 'PRESENTADO' : 'PENDIENTE' }, include: { empleado } }); }
async function estadoDeclaracion(idRegistro, estado) { return prisma.rrhhDeclaracionJurada.update({ where: { id: id(idRegistro, 'declaración') }, data: { estado: String(estado).toUpperCase(), ...(String(estado).toUpperCase() === 'PRESENTADO' ? { fechaEntrega: new Date() } : {}) }, include: { empleado } }); }

module.exports = { resumen, listarExpedientes, crearExpediente, estadoExpediente, listarPermisos, crearPermiso, estadoPermiso, listarCit, crearCit, estadoCit, listarAdendas, crearAdenda, estadoAdenda, listarInformes, crearInforme, estadoInforme, listarDeclaraciones, crearDeclaracion, estadoDeclaracion };
