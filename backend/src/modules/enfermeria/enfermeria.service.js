const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

// Los signos vitales que toma enfermería se guardan en notas_consulta con esta marca,
// para distinguirlos de los que vienen de una consulta médica.
const MARCA_SIGNOS_ENFERMERIA = 'Registro de signos vitales de enfermería';

function idPersona(value) {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'datos_invalidos', 'Seleccione un paciente válido');
  return id;
}
function filtroPersona(value) { return value == null || value === '' ? {} : { personaId: idPersona(value) }; }
function texto(value, campo, max = 10000) {
  const v = String(value ?? '').trim();
  if (!v) throw new ApiError(400, 'datos_invalidos', `${campo} es obligatorio`);
  if (v.length > max) throw new ApiError(400, 'datos_invalidos', `${campo} excede el límite permitido`);
  return v;
}
async function existePersona(id) {
  if (!await prisma.persona.findUnique({ where: { id }, select: { id: true } })) throw new ApiError(404, 'paciente_no_encontrado', 'No se encontró el paciente');
}
async function pacientes(q = '') {
  const termino = String(q || '').trim();
  const where = termino ? { OR: [
    { nombres: { contains: termino, mode: 'insensitive' } }, { primerApellido: { contains: termino, mode: 'insensitive' } },
    { segundoApellido: { contains: termino, mode: 'insensitive' } }, { numeroDocumento: { contains: termino, mode: 'insensitive' } }
  ] } : {};
  const rows = await prisma.persona.findMany({ where, take: 50, orderBy: [{ primerApellido: 'asc' }, { nombres: 'asc' }], select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, fechaNacimiento: true, sexo: true } });
  return rows.map(p => ({ ...p, nombreCompleto: [p.nombres, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ') }));
}
async function signosVitales(personaId) {
  // NotaConsulta enlaza al padrón mediante `pacienteId`; los nuevos modelos
  // de enfermería usan `personaId`.
  const where = personaId == null || personaId === '' ? {} : { pacienteId: idPersona(personaId) };
  const [rows, persona, monitoreos] = await Promise.all([
    prisma.notaConsulta.findMany({ where, include: { paciente: personaClinica }, orderBy: { fecha: 'desc' }, take: 200 }),
    personaId ? prisma.persona.findUnique({ where: { id: idPersona(personaId) }, select: { id: true, numeroDocumento: true } }) : Promise.resolve(null),
    prisma.monitoreoUti.findMany({ orderBy: { id: 'desc' }, take: 200 })
  ]);
  const consulta = rows.filter(x => x.temperatura != null || x.presionArterial || x.saturacion != null || x.frecuenciaCardiaca != null || x.frecuenciaRespiratoria != null || x.peso != null || x.talla != null).map(x => ({
    id: `consulta-${x.id}`, origen: String(x.objetivo || '').startsWith(MARCA_SIGNOS_ENFERMERIA) ? 'Enfermería' : 'Consulta', pacienteId: x.pacienteId, paciente: x.paciente ? [x.paciente.nombres, x.paciente.primerApellido, x.paciente.segundoApellido].filter(Boolean).join(' ') : '', fecha: x.fecha,
    presionArterial: x.presionArterial, frecuenciaCardiaca: x.frecuenciaCardiaca, frecuenciaRespiratoria: x.frecuenciaRespiratoria, temperatura: x.temperatura, saturacion: x.saturacion, peso: x.peso, talla: x.talla, alertas: []
  }));
  const limpiarCi = value => String(value || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
  const uti = monitoreos.filter(m => !personaId || (persona?.numeroDocumento && limpiarCi(m.ci) === limpiarCi(persona.numeroDocumento))).map(m => ({
    id: `uti-${m.id}`, origen: 'UTI', pacienteId: personaId || null, numeroDocumento: m.ci || null, paciente: m.paciente, fecha: m.ultimaActualizacion,
    presionArterial: m.pa, frecuenciaCardiaca: m.fc, frecuenciaRespiratoria: m.fr, temperatura: m.temp, saturacion: m.spo2, peso: null, talla: null,
    alertas: m.alertas || [], observacion: `Cama ${m.cama} · Glasgow ${m.glasgow} · Diuresis ${m.diuresis}`
  }));
  const millis = value => { const parsed = Date.parse(value); return Number.isFinite(parsed) ? parsed : 0; };
  return [...consulta, ...uti].sort((a, b) => millis(b.fecha) - millis(a.fecha));
}
// Umbrales de alerta heredados de Moscow. Deben confirmarse con el responsable
// clínico antes de tratarlos como protocolo institucional.
const UMBRALES_MOSCOW = { saturacionO2Min: 90, frecuenciaCardiacaMax: 130, temperaturaMax: 39 };
function alertasPorUmbral(n) {
  const alertas = [];
  if (n.saturacion != null && n.saturacion < UMBRALES_MOSCOW.saturacionO2Min) alertas.push(`Saturación de oxígeno baja: ${n.saturacion}%`);
  if (n.frecuenciaCardiaca != null && n.frecuenciaCardiaca > UMBRALES_MOSCOW.frecuenciaCardiacaMax) alertas.push(`Frecuencia cardiaca elevada: ${n.frecuenciaCardiaca} lpm`);
  if (n.temperatura != null && n.temperatura > UMBRALES_MOSCOW.temperaturaMax) alertas.push(`Temperatura elevada: ${n.temperatura} °C`);
  return alertas;
}
async function alertasClinicas(personaId) {
  const rows = await signosVitales(personaId);
  return rows.map(n => {
    const alertas = [...(n.alertas || []), ...alertasPorUmbral(n)];
    return { id: n.id, origen: n.origen, personaId: n.pacienteId, paciente: n.paciente || 'Paciente', fecha: n.fecha, alertas };
  }).filter(x => x.alertas.length);
}
// Rangos amplios: sólo descartan errores de tipeo (p. ej. 370 en lugar de 37.0).
const RANGOS_SIGNOS = {
  temperatura: { min: 25, max: 45, etiqueta: 'Temperatura (°C)' },
  saturacion: { min: 0, max: 100, etiqueta: 'Saturación (%)' },
  frecuenciaCardiaca: { min: 20, max: 300, etiqueta: 'Frecuencia cardiaca (lpm)' },
  frecuenciaRespiratoria: { min: 4, max: 80, etiqueta: 'Frecuencia respiratoria (rpm)' },
  peso: { min: 0.2, max: 500, etiqueta: 'Peso (kg)' },
  talla: { min: 20, max: 260, etiqueta: 'Talla (cm)' }
};
function valorSigno(d, campo) {
  const bruto = d[campo];
  if (bruto === '' || bruto == null) return null;
  const n = Number(String(bruto).replace(',', '.'));
  const { min, max, etiqueta } = RANGOS_SIGNOS[campo];
  if (!Number.isFinite(n) || n < min || n > max) throw new ApiError(400, 'datos_invalidos', `${etiqueta} debe estar entre ${min} y ${max}`);
  return n;
}
async function crearSignosVitales(d, usuarioId) {
  const pacienteId = idPersona(d.personaId);
  await existePersona(pacienteId);
  const valores = {};
  for (const campo of Object.keys(RANGOS_SIGNOS)) valores[campo] = valorSigno(d, campo);
  const presionArterial = String(d.presionArterial ?? '').trim();
  if (presionArterial && !/^\d{2,3}\/\d{2,3}$/.test(presionArterial)) throw new ApiError(400, 'datos_invalidos', 'La presión arterial debe tener el formato 120/80');
  if (!presionArterial && Object.values(valores).every(v => v === null)) throw new ApiError(400, 'datos_invalidos', 'Registre al menos un signo vital');
  const n = await prisma.notaConsulta.create({ data: { pacienteId, ...valores, presionArterial: presionArterial || null, objetivo: `${MARCA_SIGNOS_ENFERMERIA} (usuario ${usuarioId})` } });
  return { ...n, registradoPor: usuarioId, alertas: alertasPorUmbral(n) };
}
async function prescripciones(personaId) {
  const rows = await prisma.prescripcion.findMany({ where: personaId ? { pacienteId: idPersona(personaId), estado: { not: 'anulada' } } : { estado: { not: 'anulada' } }, include: { items: true }, orderBy: { fecha: 'desc' }, take: 100 });
  return rows;
}
const personaClinica = { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true } };
async function listarNotas(personaId) { return prisma.notaEnfermeria.findMany({ where: filtroPersona(personaId), include: { persona: personaClinica }, orderBy: { creadoEn: 'desc' }, take: 200 }); }
async function crearNota(d, usuarioId) { const personaId = idPersona(d.personaId); await existePersona(personaId); return prisma.notaEnfermeria.create({ data: { personaId, usuarioId, tipo: texto(d.tipo || 'evolucion', 'Tipo'), turno: d.turno || null, contenido: texto(d.contenido, 'Nota') } }); }
async function listarPlanes(personaId) { return prisma.planCuidados.findMany({ where: filtroPersona(personaId), include: { persona: personaClinica }, orderBy: { actualizadoEn: 'desc' }, take: 200 }); }
async function crearPlan(d) { const personaId = idPersona(d.personaId); await existePersona(personaId); return prisma.planCuidados.create({ data: { personaId, diagnostico: texto(d.diagnostico, 'Diagnóstico'), factores: d.factores || null, resultadosNoc: Array.isArray(d.resultadosNoc) ? d.resultadosNoc : [], intervencionesNic: Array.isArray(d.intervencionesNic) ? d.intervencionesNic : [], evaluacion: d.evaluacion || null } }); }
async function actualizarPlan(id, d) { return prisma.planCuidados.update({ where: { id: Number(id) }, data: { ...(d.evaluacion !== undefined ? { evaluacion: d.evaluacion || null } : {}), ...(d.estado ? { estado: texto(d.estado, 'Estado', 30) } : {}), ...(d.resultadosNoc ? { resultadosNoc: d.resultadosNoc } : {}), ...(d.intervencionesNic ? { intervencionesNic: d.intervencionesNic } : {}) } }); }
async function listarBalances(personaId) { return prisma.balanceHidrico.findMany({ where: filtroPersona(personaId), include: { persona: personaClinica }, orderBy: { registradoEn: 'desc' }, take: 300 }); }
async function crearBalance(d, usuarioId) { const personaId = idPersona(d.personaId); await existePersona(personaId); const volumenMl = Number(d.volumenMl); if (!Number.isFinite(volumenMl) || volumenMl <= 0) throw new ApiError(400, 'datos_invalidos', 'El volumen debe ser mayor que cero'); return prisma.balanceHidrico.create({ data: { personaId, usuarioId, tipo: texto(d.tipo, 'Tipo', 30), via: d.via || null, volumenMl, observacion: d.observacion || null } }); }
async function listarValoraciones(personaId) { return prisma.valoracionEnfermeria.findMany({ where: filtroPersona(personaId), include: { persona: personaClinica }, orderBy: { creadoEn: 'desc' }, take: 200 }); }
async function crearValoracion(d, usuarioId) { const personaId = idPersona(d.personaId); await existePersona(personaId); return prisma.valoracionEnfermeria.create({ data: { personaId, usuarioId, escala: texto(d.escala, 'Escala', 100), respuestas: d.respuestas && typeof d.respuestas === 'object' ? d.respuestas : {}, puntaje: d.puntaje == null || d.puntaje === '' ? null : Number(d.puntaje), nivel: d.nivel || null, observacion: d.observacion || null } }); }
async function listarAdministraciones(personaId) { return prisma.administracionMedicamento.findMany({ where: filtroPersona(personaId), include: { persona: personaClinica, itemPrescripcion: { include: { prescripcion: { select: { id: true, codigo: true, fecha: true, estado: true } }, medicamento: true } }, usuario: { select: { id: true, nombre: true, apellido: true, usuario: true } } }, orderBy: [{ programadaPara: 'asc' }, { creadoEn: 'desc' }], take: 300 }); }
async function crearAdministracion(d, usuarioId) { const personaId = idPersona(d.personaId); const itemPrescripcionId = Number(d.itemPrescripcionId); if (!Number.isInteger(itemPrescripcionId) || itemPrescripcionId <= 0) throw new ApiError(400, 'datos_invalidos', 'Seleccione un medicamento prescrito'); await existePersona(personaId); const item = await prisma.itemPrescripcion.findUnique({ where: { id: itemPrescripcionId }, include: { prescripcion: true } }); if (!item || item.prescripcion.pacienteId !== personaId) throw new ApiError(404, 'prescripcion_no_encontrada', 'La prescripción no pertenece al paciente seleccionado'); const derechos = ['paciente', 'medicamento', 'dosis', 'via', 'hora']; const verificacion = d.verificacion && typeof d.verificacion === 'object' ? d.verificacion : {}; if (derechos.some(k => verificacion[k] !== true)) throw new ApiError(400, 'verificacion_incompleta', 'Confirme los cinco correctos antes de programar la administración'); return prisma.administracionMedicamento.create({ data: { personaId, itemPrescripcionId, usuarioId, programadaPara: d.programadaPara ? new Date(d.programadaPara) : null, lote: d.lote || null, observacion: d.observacion || null, verificacion } }); }
async function actualizarAdministracion(id, d, usuarioId) { const estados = ['administrado', 'omitido', 'rechazado']; if (!estados.includes(d.estado)) throw new ApiError(400, 'datos_invalidos', 'Estado de administración no válido'); const existente = await prisma.administracionMedicamento.findUnique({ where: { id: Number(id) } }); if (!existente) throw new ApiError(404, 'administracion_no_encontrada', 'No se encontró la administración'); if (d.estado === 'administrado' && ['paciente', 'medicamento', 'dosis', 'via', 'hora'].some(k => existente.verificacion?.[k] !== true)) throw new ApiError(409, 'verificacion_incompleta', 'No se puede confirmar: faltan los cinco correctos'); return prisma.administracionMedicamento.update({ where: { id: existente.id }, data: { estado: d.estado, usuarioId, administradaEn: d.estado === 'administrado' ? new Date() : null, ...(d.observacion !== undefined ? { observacion: d.observacion || null } : {}), ...(d.lote !== undefined ? { lote: d.lote || null } : {}) } }); }
async function listarTurnos(desde, hasta) { const where = {}; if (desde || hasta) where.fecha = { ...(desde ? { gte: new Date(`${desde}T00:00:00`) } : {}), ...(hasta ? { lte: new Date(`${hasta}T23:59:59`) } : {}) }; return prisma.asignacionTurnoEnfermeria.findMany({ where, include: { usuario: { select: { id: true, nombre: true, apellido: true, usuario: true } } }, orderBy: [{ fecha: 'asc' }, { turno: 'asc' }] }); }
async function crearTurno(d) { const usuarioId = Number(d.usuarioId); if (!Number.isInteger(usuarioId) || usuarioId <= 0) throw new ApiError(400, 'datos_invalidos', 'Seleccione un miembro del personal'); return prisma.asignacionTurnoEnfermeria.create({ data: { usuarioId, fecha: new Date(`${texto(d.fecha, 'Fecha', 20)}T00:00:00`), turno: texto(d.turno, 'Turno', 30), area: d.area || null, observacion: d.observacion || null } }); }
async function actualizarTurno(id, d) { return prisma.asignacionTurnoEnfermeria.update({ where: { id: Number(id) }, data: { ...(d.estado ? { estado: texto(d.estado, 'Estado', 30) } : {}), ...(d.area !== undefined ? { area: d.area || null } : {}), ...(d.observacion !== undefined ? { observacion: d.observacion || null } : {}) } }); }

async function listarProduccion(fecha) {
  const dia = fecha ? new Date(`${texto(fecha, 'Fecha', 10)}T00:00:00`) : new Date();
  const rows = await prisma.produccionEnfermeriaDiaria.findMany({ where: { fecha: dia }, orderBy: [{ servicio: 'asc' }, { tipoAtencion: 'asc' }] });
  return rows.map(row => ({ ...row, cantidad: Array.isArray(row.detalles) && row.detalles.length ? row.detalles.reduce((sum, detalle) => sum + Number(detalle.cantidad || 0), 0) : row.cantidad }));
}
async function guardarProduccion(d, usuarioId) {
  const fecha = new Date(`${texto(d.fecha, 'Fecha', 10)}T00:00:00`);
  if (!Number.isFinite(fecha.getTime())) throw new ApiError(400, 'datos_invalidos', 'Fecha no válida');
  const servicio = texto(d.servicio, 'Servicio', 120);
  const tipoAtencion = texto(d.tipoAtencion, 'Tipo de atención', 20);
  if (!['consulta', 'internacion'].includes(tipoAtencion)) throw new ApiError(400, 'datos_invalidos', 'Tipo de atención no válido');
  const cantidad = Number(d.cantidad);
  if (!Number.isInteger(cantidad) || cantidad < 0) throw new ApiError(400, 'datos_invalidos', 'La cantidad debe ser un entero igual o mayor que cero');
  const detalles = Array.isArray(d.detalles) ? d.detalles.filter(x => x && String(x.concepto || '').trim()).map(x => {
    const cantidadDetalle = Number(x.cantidad);
    if (!Number.isInteger(cantidadDetalle) || cantidadDetalle < 0) throw new ApiError(400, 'datos_invalidos', 'La cantidad de cada atención debe ser un entero igual o mayor que cero');
    return { concepto: texto(x.concepto, 'Atención', 120), cantidad: cantidadDetalle };
  }) : [];
  if (detalles.reduce((sum, item) => sum + item.cantidad, 0) !== cantidad) throw new ApiError(400, 'datos_invalidos', 'El total debe coincidir con la suma de las atenciones detalladas');
  return prisma.produccionEnfermeriaDiaria.upsert({
    where: { fecha_servicio_tipoAtencion: { fecha, servicio, tipoAtencion } },
    create: { fecha, servicio, tipoAtencion, cantidad, detalles, observacion: d.observacion || null, usuarioId },
    update: { cantidad, detalles, observacion: d.observacion || null, usuarioId }
  });
}
async function listarPedidos() {
  return prisma.pedidoEnfermeria.findMany({ include: { detalles: true }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: 200 });
}
async function crearPedido(d, usuarioId) {
  const departamento = texto(d.departamento, 'Departamento', 160);
  const fecha = new Date(`${texto(d.fecha, 'Fecha', 10)}T00:00:00`);
  if (!Number.isFinite(fecha.getTime())) throw new ApiError(400, 'datos_invalidos', 'Fecha no válida');
  const solicitante = texto(d.solicitante, 'Solicitante', 160);
  if (!Array.isArray(d.detalles) || !d.detalles.length) throw new ApiError(400, 'datos_invalidos', 'Agregue al menos un artículo al pedido');
  const detalles = d.detalles.filter(x => x && String(x.articulo || '').trim()).map(x => {
    const cantidadPedido = Number(x.cantidadPedido);
    const cantidadEntregada = Number(x.cantidadEntregada || 0);
    const valorUnitario = Number(x.valorUnitario || 0);
    if (![cantidadPedido, cantidadEntregada, valorUnitario].every(Number.isFinite) || cantidadPedido <= 0 || cantidadEntregada < 0 || cantidadEntregada > cantidadPedido || valorUnitario < 0) throw new ApiError(400, 'datos_invalidos', 'La cantidad solicitada debe ser mayor a cero y la cantidad entregada no puede superarla');
    return { cantidadPedido, cantidadEntregada, unidad: texto(x.unidad, 'Unidad', 60), articulo: texto(x.articulo, 'Artículo', 180), codigo: x.codigo || null, valorUnitario, total: cantidadPedido * valorUnitario };
  });
  if (!detalles.length) throw new ApiError(400, 'datos_invalidos', 'Agregue al menos un artículo válido al pedido');
  const totalBs = detalles.reduce((sum, row) => sum + row.total, 0);
  return prisma.pedidoEnfermeria.create({ data: { departamento, fecha, solicitante, totalBs, aprobadoPor: d.aprobadoPor || null, autorizadoPor: d.autorizadoPor || null, recibidoConforme: d.recibidoConforme || null, usuarioId, detalles: { create: detalles } }, include: { detalles: true } });
}
module.exports = { pacientes, signosVitales, alertasClinicas, crearSignosVitales, prescripciones, listarNotas, crearNota, listarPlanes, crearPlan, actualizarPlan, listarBalances, crearBalance, listarValoraciones, crearValoracion, listarAdministraciones, crearAdministracion, actualizarAdministracion, listarTurnos, crearTurno, actualizarTurno, listarProduccion, guardarProduccion, listarPedidos, crearPedido };
