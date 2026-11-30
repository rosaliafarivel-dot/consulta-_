// Cuaderno de internación, cuaderno de emergencia e informe diario de producción por servicios de enfermería.
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const CONDUCTAS = ['ambulatorio', 'observacion', 'internacion', 'referencia', 'otro'];
const TIPOS_EGRESO = ['alta', 'transferencia', 'fallecido', 'abandono'];
const UNIDADES_EDAD = ['años', 'meses', 'días'];

const bad = (msg, code = 'datos_invalidos') => new ApiError(400, code, msg);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
function texto(v, campo, max = 300) {
  const s = String(v ?? '').trim();
  if (!s) throw bad(`${campo} es obligatorio`);
  if (s.length > max) throw bad(`${campo} excede el límite permitido`);
  return s;
}
const opcional = (v, max = 500) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
function fechaDia(v, campo = 'Fecha') {
  const s = String(v || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw bad(`${campo} no es válida (use AAAA-MM-DD)`);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw bad(`${campo} no es válida`);
  return d;
}
const hoy = () => new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
function fechaHora(v, campo) {
  const d = new Date(v);
  if (!v || Number.isNaN(d.getTime())) throw bad(`${campo} no es válida`);
  return d;
}
function entero(v, campo, { min = 0, max = 1000000, requerido = false } = {}) {
  if (v === null || v === undefined || v === '') { if (requerido) throw bad(`${campo} es obligatorio`); return null; }
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${campo} no es válido`);
  return n;
}
function id(v, campo) { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw bad(`${campo} no es válido`); return n; }
const hora = (v) => { const s = String(v || '').trim(); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) throw bad('La hora debe tener el formato HH:MM'); return s; };

// ================= Cuaderno de internación =================
const mapInternacion = (x) => ({
  id: x.id, servicioId: x.servicioId, servicio: x.servicio?.nombre, pieza: x.pieza, asegurado: x.asegurado, beneficiario: x.beneficiario || '',
  matricula: x.matricula || '', edad: x.edad, telefono: x.telefono || '', fechaIngreso: x.fechaIngreso, diagnosticoIngreso: x.diagnosticoIngreso,
  distrito: x.distrito || '', medicoTratante: x.medicoTratante || '', diagnosticoEgreso: x.diagnosticoEgreso || '', fechaEgreso: x.fechaEgreso,
  tipoEgreso: x.tipoEgreso, observaciones: x.observaciones || '', estado: x.estado
});
async function servicioInternacion(servicioId) {
  const s = await prisma.servicioInforme.findUnique({ where: { id: id(servicioId, 'Servicio') } });
  if (!s || !s.activo || s.tipo !== 'internacion') throw bad('El servicio no existe o no es de internación');
  return s;
}
async function registrarInternacion(d, usuarioId) {
  const srv = await servicioInternacion(d.servicioId);
  const creado = await prisma.cuadernoInternacion.create({
    data: {
      servicioId: srv.id, pieza: texto(d.pieza, 'Pieza', 20), asegurado: texto(d.asegurado, 'Asegurado', 160), beneficiario: opcional(d.beneficiario, 160),
      matricula: opcional(d.matricula, 40), edad: entero(d.edad, 'Edad', { max: 130 }), telefono: opcional(d.telefono, 40),
      fechaIngreso: fechaHora(d.fechaIngreso, 'La fecha y hora de ingreso'), diagnosticoIngreso: texto(d.diagnosticoIngreso, 'Diagnóstico de ingreso', 400),
      distrito: opcional(d.distrito, 120), medicoTratante: opcional(d.medicoTratante, 120), usuarioId
    }, include: { servicio: true }
  });
  return mapInternacion(creado);
}
async function actualizarInternacion(idv, d) {
  const x = await prisma.cuadernoInternacion.findUnique({ where: { id: id(idv, 'Registro') } });
  if (!x) throw new ApiError(404, 'no_encontrado', 'No se encontró el registro');
  const data = {};
  if (d.servicioId !== undefined) data.servicioId = (await servicioInternacion(d.servicioId)).id;
  if (d.pieza !== undefined) data.pieza = texto(d.pieza, 'Pieza', 20);
  if (d.asegurado !== undefined) data.asegurado = texto(d.asegurado, 'Asegurado', 160);
  if (d.beneficiario !== undefined) data.beneficiario = opcional(d.beneficiario, 160);
  if (d.matricula !== undefined) data.matricula = opcional(d.matricula, 40);
  if (d.edad !== undefined) data.edad = entero(d.edad, 'Edad', { max: 130 });
  if (d.telefono !== undefined) data.telefono = opcional(d.telefono, 40);
  if (d.fechaIngreso !== undefined) data.fechaIngreso = fechaHora(d.fechaIngreso, 'La fecha y hora de ingreso');
  if (d.diagnosticoIngreso !== undefined) data.diagnosticoIngreso = texto(d.diagnosticoIngreso, 'Diagnóstico de ingreso', 400);
  if (d.distrito !== undefined) data.distrito = opcional(d.distrito, 120);
  if (d.medicoTratante !== undefined) data.medicoTratante = opcional(d.medicoTratante, 120);
  if (d.observaciones !== undefined) data.observaciones = opcional(d.observaciones, 600);
  return mapInternacion(await prisma.cuadernoInternacion.update({ where: { id: x.id }, data, include: { servicio: true } }));
}
async function registrarEgreso(idv, d) {
  const x = await prisma.cuadernoInternacion.findUnique({ where: { id: id(idv, 'Registro') } });
  if (!x) throw new ApiError(404, 'no_encontrado', 'No se encontró el registro');
  if (x.estado !== 'internado') throw new ApiError(409, 'ya_egresado', 'El paciente ya tiene egreso registrado');
  const tipo = d.tipoEgreso || 'alta';
  if (!TIPOS_EGRESO.includes(tipo)) throw bad('Tipo de egreso no válido');
  const fechaEgreso = fechaHora(d.fechaEgreso, 'La fecha y hora de egreso');
  if (fechaEgreso < x.fechaIngreso) throw bad('El egreso no puede ser anterior al ingreso');
  const actualizado = await prisma.cuadernoInternacion.update({
    where: { id: x.id }, include: { servicio: true },
    data: { diagnosticoEgreso: texto(d.diagnosticoEgreso, 'Diagnóstico de egreso', 400), fechaEgreso, tipoEgreso: tipo, observaciones: opcional(d.observaciones, 600), estado: tipo === 'alta' ? 'alta' : tipo }
  });
  return mapInternacion(actualizado);
}
async function listarInternacion({ desde, hasta, servicioId, estado, q } = {}) {
  const where = {};
  if (servicioId) where.servicioId = id(servicioId, 'Servicio');
  if (estado === 'internado') where.estado = 'internado';
  else if (estado === 'egresado') where.estado = { not: 'internado' };
  if (q) { const t = String(q).trim(); where.OR = [{ asegurado: { contains: t, mode: 'insensitive' } }, { beneficiario: { contains: t, mode: 'insensitive' } }, { matricula: { contains: t, mode: 'insensitive' } }]; }
  if (desde || hasta) {
    const ini = desde ? fechaDia(desde, 'Desde') : null;
    const fin = hasta ? new Date(fechaDia(hasta, 'Hasta').getTime() + 86400000) : null;
    where.fechaIngreso = { ...(ini ? { gte: ini } : {}), ...(fin ? { lt: fin } : {}) };
  }
  const rows = await prisma.cuadernoInternacion.findMany({ where, include: { servicio: true }, orderBy: [{ fechaIngreso: 'desc' }, { id: 'desc' }], take: 500 });
  return rows.map(mapInternacion);
}
async function resumenInternacion(dia) {
  const d = dia ? fechaDia(dia) : hoy();
  const sig = new Date(d.getTime() + 86400000);
  const [internados, ingresos, egresos, servicios] = await Promise.all([
    prisma.cuadernoInternacion.groupBy({ by: ['servicioId'], where: { estado: 'internado' }, _count: { _all: true } }),
    prisma.cuadernoInternacion.groupBy({ by: ['servicioId'], where: { fechaIngreso: { gte: d, lt: sig } }, _count: { _all: true } }),
    prisma.cuadernoInternacion.groupBy({ by: ['servicioId'], where: { fechaEgreso: { gte: d, lt: sig } }, _count: { _all: true } }),
    prisma.servicioInforme.findMany({ where: { tipo: 'internacion', activo: true }, orderBy: { orden: 'asc' } })
  ]);
  const cuenta = (arr, sid) => arr.find((x) => x.servicioId === sid)?._count._all || 0;
  return { fecha: iso(d), servicios: servicios.map((s) => ({ servicioId: s.id, servicio: s.nombre, internados: cuenta(internados, s.id), ingresosDia: cuenta(ingresos, s.id), egresosDia: cuenta(egresos, s.id) })) };
}

// ================= Cuaderno de emergencia =================
const mapEmergencia = (x) => ({
  id: x.id, fecha: iso(x.fecha), hora: x.hora, paciente: x.paciente, edad: x.edad, edadUnidad: x.edadUnidad, matricula: x.matricula || '',
  matriculaBeneficiario: x.matriculaBeneficiario || '', empresa: x.empresa || '', diagnostico: x.diagnostico, tratamiento: x.tratamiento || '',
  conducta: x.conducta, medico: x.medico || ''
});
function datosEmergencia(d, parcial = false) {
  const data = {}; const quiere = (k) => !parcial || d[k] !== undefined;
  if (quiere('fecha')) data.fecha = d.fecha ? fechaDia(d.fecha) : hoy();
  if (quiere('hora')) data.hora = hora(d.hora);
  if (quiere('paciente')) data.paciente = texto(d.paciente, 'Apellidos y nombres', 160);
  if (quiere('edad')) data.edad = entero(d.edad, 'Edad', { max: 130 });
  if (d.edadUnidad !== undefined) { if (!UNIDADES_EDAD.includes(d.edadUnidad)) throw bad('Unidad de edad no válida'); data.edadUnidad = d.edadUnidad; }
  if (quiere('matricula')) data.matricula = opcional(d.matricula, 40);
  if (quiere('matriculaBeneficiario')) data.matriculaBeneficiario = opcional(d.matriculaBeneficiario, 40);
  if (quiere('empresa')) data.empresa = opcional(d.empresa, 120);
  if (quiere('diagnostico')) data.diagnostico = texto(d.diagnostico, 'Diagnóstico', 500);
  if (quiere('tratamiento')) data.tratamiento = opcional(d.tratamiento, 600);
  if (d.conducta !== undefined) { if (!CONDUCTAS.includes(d.conducta)) throw bad('Conducta no válida'); data.conducta = d.conducta; }
  if (quiere('medico')) data.medico = opcional(d.medico, 120);
  return data;
}
async function registrarEmergencia(d, usuarioId) {
  return mapEmergencia(await prisma.cuadernoEmergencia.create({ data: { ...datosEmergencia(d), usuarioId } }));
}
async function actualizarEmergencia(idv, d) {
  const x = await prisma.cuadernoEmergencia.findUnique({ where: { id: id(idv, 'Registro') } });
  if (!x) throw new ApiError(404, 'no_encontrado', 'No se encontró el registro');
  return mapEmergencia(await prisma.cuadernoEmergencia.update({ where: { id: x.id }, data: datosEmergencia(d, true) }));
}
async function listarEmergencia({ fecha, desde, hasta, conducta, q } = {}) {
  const where = {};
  if (fecha) where.fecha = fechaDia(fecha);
  else if (desde || hasta) where.fecha = { ...(desde ? { gte: fechaDia(desde, 'Desde') } : {}), ...(hasta ? { lte: fechaDia(hasta, 'Hasta') } : {}) };
  if (conducta) where.conducta = String(conducta);
  if (q) { const t = String(q).trim(); where.OR = [{ paciente: { contains: t, mode: 'insensitive' } }, { matricula: { contains: t, mode: 'insensitive' } }, { diagnostico: { contains: t, mode: 'insensitive' } }]; }
  const rows = await prisma.cuadernoEmergencia.findMany({ where, orderBy: [{ fecha: 'asc' }, { hora: 'asc' }, { id: 'asc' }], take: 1000 });
  return rows.map(mapEmergencia);
}
async function resumenEmergencia(dia) {
  const d = dia ? fechaDia(dia) : hoy();
  const rows = await prisma.cuadernoEmergencia.findMany({ where: { fecha: d }, select: { conducta: true, medico: true } });
  const porConducta = {}; const porMedico = {};
  rows.forEach((r) => { porConducta[r.conducta] = (porConducta[r.conducta] || 0) + 1; const m = r.medico || 'Sin médico'; porMedico[m] = (porMedico[m] || 0) + 1; });
  return { fecha: iso(d), total: rows.length, porConducta, porMedico };
}

// ================= Informe diario de producción por servicios =================
const listarServiciosInforme = () => prisma.servicioInforme.findMany({ where: { activo: true }, orderBy: { orden: 'asc' } });
const listarColumnasInforme = (todas = false) => prisma.columnaInforme.findMany({ where: todas ? {} : { activo: true }, orderBy: [{ orden: 'asc' }, { id: 'asc' }] });

async function guardarColumna(d, idv) {
  const data = {};
  if (!idv || d.nombre !== undefined) data.nombre = texto(d.nombre, 'Nombre de la columna', 80);
  if (d.orden !== undefined) data.orden = entero(d.orden, 'Orden', { max: 999 }) ?? 0;
  if (d.activo !== undefined) data.activo = !!d.activo;
  if (idv) return prisma.columnaInforme.update({ where: { id: id(idv, 'Columna') }, data: { ...data, validada: true } });
  const codigo = texto(d.codigo || data.nombre, 'Código', 40).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  if (await prisma.columnaInforme.findUnique({ where: { codigo } })) throw new ApiError(409, 'columna_duplicada', 'Ya existe una columna con ese nombre');
  return prisma.columnaInforme.create({ data: { ...data, codigo, validada: true } });
}
const validarColumnas = async () => ({ actualizadas: (await prisma.columnaInforme.updateMany({ data: { validada: true } })).count });

async function obtenerInformeDiario(dia) {
  const fecha = dia ? fechaDia(dia) : hoy();
  const [servicios, columnas, informe] = await Promise.all([
    listarServiciosInforme(), listarColumnasInforme(),
    prisma.informeDiario.findUnique({ where: { fecha }, include: { reportes: true, valores: true } })
  ]);
  const filas = servicios.map((s) => {
    const rep = informe?.reportes.find((r) => r.servicioId === s.id);
    const valores = {};
    columnas.forEach((c) => { const v = informe?.valores.find((x) => x.servicioId === s.id && x.columnaId === c.id); valores[c.id] = v ? v.valor : null; });
    return { servicioId: s.id, servicio: s.nombre, tipo: s.tipo, etiquetaFirma: s.etiquetaFirma, reportado: !!rep, responsable: rep?.responsable || '', observacion: rep?.observacion || '', valores };
  });
  const totales = {};
  columnas.forEach((c) => { totales[c.id] = filas.reduce((a, f) => a + (f.valores[c.id] || 0), 0); });
  return {
    fecha: iso(fecha), estado: informe?.estado || 'abierto', supervisora: informe?.supervisora || '', cerradoEn: informe?.cerradoEn || null,
    columnas, filas, totales, pendientes: filas.filter((f) => !f.reportado).map((f) => f.servicio),
    columnasSinValidar: columnas.filter((c) => !c.validada).length
  };
}
async function guardarFilaInforme(d, usuarioId) {
  const fecha = d.fecha ? fechaDia(d.fecha) : hoy();
  const servicio = await prisma.servicioInforme.findUnique({ where: { id: id(d.servicioId, 'Servicio') } });
  if (!servicio || !servicio.activo) throw new ApiError(404, 'no_encontrado', 'El servicio no existe');
  const columnas = await listarColumnasInforme();
  const idsValidos = new Set(columnas.map((c) => c.id));
  const entradas = Object.entries(d.valores || {}).map(([k, v]) => {
    const columnaId = Number(k);
    if (!idsValidos.has(columnaId)) throw bad('Una de las columnas no existe');
    const valor = v === '' || v === null ? null : entero(v, 'Cada valor', { max: 100000 });
    return { columnaId, valor };
  });
  return prisma.$transaction(async (tx) => {
    const informe = await tx.informeDiario.upsert({ where: { fecha }, create: { fecha }, update: {} });
    if (informe.estado === 'cerrado') throw new ApiError(409, 'informe_cerrado', 'El informe del día ya fue cerrado. La jefatura debe reabrirlo');
    for (const e of entradas) {
      const clave = { informeId_servicioId_columnaId: { informeId: informe.id, servicioId: servicio.id, columnaId: e.columnaId } };
      if (e.valor === null) await tx.valorInforme.deleteMany({ where: { informeId: informe.id, servicioId: servicio.id, columnaId: e.columnaId } });
      else await tx.valorInforme.upsert({ where: clave, create: { informeId: informe.id, servicioId: servicio.id, columnaId: e.columnaId, valor: e.valor }, update: { valor: e.valor } });
    }
    await tx.reporteInforme.upsert({
      where: { informeId_servicioId: { informeId: informe.id, servicioId: servicio.id } },
      create: { informeId: informe.id, servicioId: servicio.id, responsable: opcional(d.responsable, 120), observacion: opcional(d.observacion), usuarioId },
      update: { responsable: opcional(d.responsable, 120), observacion: opcional(d.observacion), usuarioId, reportadoEn: new Date() }
    });
    return { ok: true };
  });
}
async function cerrarInformeDiario(d, usuarioId) {
  const fecha = fechaDia(d.fecha);
  const informe = await prisma.informeDiario.findUnique({ where: { fecha }, include: { reportes: true } });
  if (!informe) throw new ApiError(404, 'sin_informe', 'Todavía no hay datos cargados para esa fecha');
  if (informe.estado === 'cerrado') throw new ApiError(409, 'ya_cerrado', 'El informe ya está cerrado');
  const servicios = await listarServiciosInforme();
  const faltan = servicios.filter((s) => !informe.reportes.some((r) => r.servicioId === s.id)).map((s) => s.nombre);
  if (faltan.length && !d.forzar) throw new ApiError(409, 'servicios_pendientes', `Faltan por reportar: ${faltan.join(', ')}`);
  await prisma.informeDiario.update({ where: { id: informe.id }, data: { estado: 'cerrado', supervisora: texto(d.supervisora, 'Nombre de la supervisora', 120), cerradoEn: new Date(), cerradoPor: usuarioId } });
  return { ok: true, pendientes: faltan };
}
async function reabrirInformeDiario(d) {
  const informe = await prisma.informeDiario.findUnique({ where: { fecha: fechaDia(d.fecha) } });
  if (!informe) throw new ApiError(404, 'sin_informe', 'No existe un informe para esa fecha');
  await prisma.informeDiario.update({ where: { id: informe.id }, data: { estado: 'abierto', cerradoEn: null, cerradoPor: null } });
  return { ok: true };
}

module.exports = {
  registrarInternacion, actualizarInternacion, registrarEgreso, listarInternacion, resumenInternacion,
  registrarEmergencia, actualizarEmergencia, listarEmergencia, resumenEmergencia,
  listarServiciosInforme, listarColumnasInforme, guardarColumna, validarColumnas,
  obtenerInformeDiario, guardarFilaInforme, cerrarInformeDiario, reabrirInformeDiario
};
