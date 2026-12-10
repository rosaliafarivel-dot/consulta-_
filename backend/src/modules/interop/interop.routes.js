const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { autenticarApiToken, requireScope } = require('../../middleware/api-token');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const planificaciones = require('../planificaciones/planificaciones.service');
const consultorios = require('../consultorios/consultorios.service');
const especialidades = require('../especialidades/especialidades.service');
const reservas = require('../reservas/reservas.service');
const router = Router();

const soloInstitucional = (req, res, next) => {
  if (req.apiToken?.tipo !== 'institucional') {
    return next(new ApiError(403, 'token_institucional_requerido', 'Reserva de Fichas requiere un token institucional'));
  }
  next();
};

function idQuery(valor, nombre) {
  if (valor === undefined || valor === '') return undefined;
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, 'parametro_invalido', `${nombre} debe ser un entero positivo`);
  return id;
}

function fechaQuery(valor, nombre, requerida = false) {
  if (valor === undefined || valor === '') {
    if (requerida) throw new ApiError(400, 'datos_invalidos', `${nombre} es obligatorio y debe usar formato YYYY-MM-DD`);
    return null;
  }
  const texto = String(valor);
  const fecha = new Date(`${texto}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
    throw new ApiError(400, 'fecha_invalida', `${nombre} debe ser una fecha válida con formato YYYY-MM-DD`);
  }
  return { texto, fecha };
}

function validarRango(desde, hasta, maxDias = 90) {
  if (desde && hasta && desde.fecha > hasta.fecha) throw new ApiError(400, 'rango_invalido', 'desde no puede ser posterior a hasta');
  if (desde && hasta && (hasta.fecha - desde.fecha) / 86400000 >= maxDias) {
    throw new ApiError(400, 'rango_demasiado_amplio', `El rango no puede superar ${maxDias} días`);
  }
}

function paginacion(query) {
  const pagina = query.pagina === undefined ? 1 : idQuery(query.pagina, 'pagina');
  const limite = query.limite === undefined ? 100 : idQuery(query.limite, 'limite');
  if (limite > 200) throw new ApiError(400, 'limite_invalido', 'limite no puede superar 200');
  const skip = (pagina - 1) * limite;
  if (!Number.isSafeInteger(skip)) throw new ApiError(400, 'pagina_invalida', 'pagina es demasiado grande');
  return { pagina, limite, skip };
}

router.get('/whoami', autenticarApiToken, (req, res) => res.json({
  data: { consumidor: req.apiToken.consumidor, tipo: req.apiToken.tipo, empresa: req.apiToken.empresa, scopes: req.apiToken.scopes },
}));

router.get('/catalogo', autenticarApiToken, (req, res) => res.json({
  data: { version: '1.0', recursos: ['empresas', 'derechos', 'catalogos', 'agenda', 'reservas'] },
}));

router.get('/empresas', autenticarApiToken, requireScope('empresas:lectura'), asyncHandler(async (req, res) => {
  const where = req.apiToken.tipo === 'empresa' ? { id: req.apiToken.empresaId } : {};
  const data = await prisma.empresa.findMany({
    where,
    select: { id: true, razonSocial: true, nit: true, estado: true, tipoEmpleador: true },
    take: 200,
  });
  res.json({ data });
}));

router.get('/derechos', autenticarApiToken, requireScope('afiliacion:lectura'), asyncHandler(async (req, res) => {
  const documento = String(req.query.documento ?? '').trim();
  if (!documento) throw new ApiError(400, 'datos_invalidos', 'El parámetro documento es obligatorio');
  if (req.apiToken.tipo === 'empresa' && !req.apiToken.empresaId) {
    throw new ApiError(403, 'empresa_token_sin_empresa', 'El token de empresa ya no está asociado a una empresa vigente');
  }
  const empresaId = req.apiToken.tipo === 'empresa' ? req.apiToken.empresaId : undefined;
  const persona = await prisma.persona.findFirst({
    where: { numeroDocumento: documento },
    include: {
      afiliaciones: {
        where: { estado: 'ACTIVA', ...(empresaId ? { empleadorId: empresaId } : {}) },
        include: { empleador: true },
      },
    },
  });
  res.json({ data: persona ? {
    personaId: persona.id,
    nombre: `${persona.primerApellido} ${persona.nombres}`.trim(),
    vigente: persona.afiliaciones.length > 0,
    empleador: persona.afiliaciones[0]?.empleador?.razonSocial ?? null,
  } : null });
}));

router.get('/catalogos/establecimientos', autenticarApiToken, requireScope('catalogos:lectura'), asyncHandler(async (req, res) => {
  const data = await prisma.establecimiento.findMany({ where: { estado: 'activo' } });
  res.json({ data });
}));

router.get('/agenda/especialidades', autenticarApiToken, requireScope('agenda:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const registros = await especialidades.listar();
  const data = registros.filter(e => e.spc_activa).map(e => ({
    id: e.spc_id,
    nombre: e.spc_nombre,
    codigo: e.spc_codigo,
    duracionConsultaMinutos: e.spc_duracion_consulta,
    cuposPresenciales: e.spc_fichas_presenciales,
    cuposVirtuales: e.spc_fichas_virtuales,
  }));
  res.json({ data });
}));

router.get('/agenda/consultorios', autenticarApiToken, requireScope('agenda:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const especialidadId = idQuery(req.query.especialidadId, 'especialidadId');
  const registros = await consultorios.listar({ especialidadId });
  const data = registros.filter(c => c.cns_activo).map(c => ({
    id: c.cns_id,
    nombre: c.cns_nombre,
    establecimientoId: c.cns_establecimiento_id,
    especialidadId: c.cns_especialidad_id,
    piso: c.cns_piso,
    numero: c.cns_numero,
  }));
  res.json({ data });
}));

router.get('/agenda/planificaciones', autenticarApiToken, requireScope('agenda:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const medicoId = idQuery(req.query.medicoId, 'medicoId');
  const especialidadId = idQuery(req.query.especialidadId, 'especialidadId');
  const establecimientoId = idQuery(req.query.establecimientoId, 'establecimientoId');
  const fecha = fechaQuery(req.query.fecha, 'fecha', true);
  const registros = await prisma.planificacionMedica.findMany({
    where: {
      estado: 'activo',
      medicoId,
      especialidadId,
      establecimientoId,
      fecha: fecha?.fecha,
    },
    orderBy: [{ fecha: 'asc' }, { horaInicio: 'asc' }],
    take: 200,
  });
  const data = registros.map(planificaciones.mapPlanificacion).map(p => ({
    id: p.pln_id,
    establecimientoId: p.pln_establecimiento_id,
    especialidadId: p.pln_especialidad_id,
    consultorioId: p.pln_consultorio_id,
    medicoId: p.pln_medico_id,
    fecha: p.pln_fecha,
    horaInicio: p.pln_hora_inicio,
    horaFin: p.pln_hora_fin,
    duracionCitaMinutos: p.pln_duracion_cita_minutos,
    cuposPresenciales: p.pln_cupos_presenciales,
    cuposPresencialesOcupados: p.pln_cupos_presenciales_ocupados,
    cuposVirtuales: p.pln_cupos_virtuales,
    cuposVirtualesOcupados: p.pln_cupos_virtuales_ocupados,
    estado: p.pln_estado,
  }));
  res.json({ data, limite: 200 });
}));

router.get('/agenda/disponibilidad', autenticarApiToken, requireScope('agenda:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const especialidadId = idQuery(req.query.especialidadId, 'especialidadId');
  const medicoId = idQuery(req.query.medicoId, 'medicoId');
  const establecimientoId = idQuery(req.query.establecimientoId, 'establecimientoId');
  const fecha = fechaQuery(req.query.fecha, 'fecha', true);
  const bloques = await planificaciones.obtenerDisponibilidad({
    especialidadId,
    medicoId,
    establecimientoId,
    fecha: fecha?.texto,
  });
  const data = bloques.slice(0, 200).map(b => ({
    id: b.pln_id,
    fecha: b.pln_fecha,
    medico: { id: b.pln_medico_id, nombre: b.pln_medico_nombre },
    consultorio: { id: b.pln_consultorio_id, nombre: b.pln_consultorio_nombre },
    especialidad: { id: b.pln_especialidad_id, nombre: b.pln_especialidad_nombre },
    duracionCitaMinutos: b.pln_duracion_cita_minutos,
    cuposPresencialesDisponibles: b.pln_cupos_presenciales_disponibles,
    cuposVirtualesDisponibles: b.pln_cupos_virtuales_disponibles,
    horas: b.pln_horas,
    horasOcupadas: b.pln_horas_ocupadas,
  }));
  res.json({ data, limite: 200 });
}));

router.get('/agenda/ausencias', autenticarApiToken, requireScope('agenda:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const medicoId = idQuery(req.query.medicoId, 'medicoId');
  const desde = fechaQuery(req.query.desde, 'desde', true);
  const hasta = fechaQuery(req.query.hasta, 'hasta', true);
  validarRango(desde, hasta);
  const registros = await prisma.ausencia.findMany({
    where: {
      medicoId,
      fechaDesde: hasta ? { lte: hasta.fecha } : undefined,
      fechaHasta: desde ? { gte: desde.fecha } : undefined,
    },
    select: { id: true, medicoId: true, fechaDesde: true, fechaHasta: true, tipo: true },
    orderBy: [{ fechaDesde: 'asc' }, { id: 'asc' }],
    take: 200,
  });
  const data = registros.map(a => ({
    id: a.id,
    medicoId: a.medicoId,
    desde: a.fechaDesde.toISOString().slice(0, 10),
    hasta: a.fechaHasta.toISOString().slice(0, 10),
    tipo: a.tipo,
  }));
  res.json({ data, limite: 200 });
}));

function respuestaReserva(r) {
  return {
    id: r.rsr_id,
    pacienteId: r.rsr_persona_id,
    medicoId: r.rsr_medico_id,
    consultorioId: r.rsr_consultorio_id,
    especialidadId: r.rsr_especialidad_id,
    establecimientoId: r.rsr_establecimiento_id,
    planificacionId: r.rsr_planificacion_id,
    modalidad: r.rsr_modalidad,
    fecha: r.rsr_fecha,
    hora: r.rsr_hora,
    turno: r.rsr_turno,
    estado: r.rsr_estado,
    canal: r.rsr_canal,
    creadoEn: r.rsr_creado_en,
  };
}

router.get('/reservas', autenticarApiToken, requireScope('reservas:lectura'), soloInstitucional, asyncHandler(async (req, res) => {
  const desde = fechaQuery(req.query.desde, 'desde', true);
  const hasta = fechaQuery(req.query.hasta, 'hasta', true);
  validarRango(desde, hasta);
  const { pagina, limite, skip } = paginacion(req.query);
  const where = { fecha: { gte: desde.fecha, lt: new Date(hasta.fecha.getTime() + 86400000) } };
  const [total, registros] = await Promise.all([
    prisma.reserva.count({ where }),
    prisma.reserva.findMany({
      where,
      select: {
        id: true,
        medicoId: true,
        consultorioId: true,
        especialidadId: true,
        establecimientoId: true,
        planificacionId: true,
        modalidad: true,
        fecha: true,
        hora: true,
        turno: true,
        estado: true,
        canal: true,
        creadoEn: true,
        persona: { select: { nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, complemento: true } },
      },
      orderBy: [{ fecha: 'asc' }, { hora: 'asc' }, { id: 'asc' }],
      take: limite,
      skip,
    }),
  ]);
  const data = registros.map(r => ({
    id: r.id,
    paciente: {
      nombre: [r.persona.nombres, r.persona.primerApellido, r.persona.segundoApellido].filter(Boolean).join(' '),
      documento: r.persona.numeroDocumento ? `${r.persona.numeroDocumento}${r.persona.complemento ? `-${r.persona.complemento}` : ''}` : null,
    },
    medicoId: r.medicoId,
    consultorioId: r.consultorioId,
    especialidadId: r.especialidadId,
    establecimientoId: r.establecimientoId,
    planificacionId: r.planificacionId,
    modalidad: r.modalidad,
    fecha: r.fecha.toISOString().slice(0, 10),
    hora: r.hora,
    turno: r.turno,
    estado: r.estado,
    canal: r.canal,
    creadoEn: r.creadoEn.toISOString(),
  }));
  res.json({ data, paginacion: { pagina, limite, total, totalPaginas: Math.ceil(total / limite) } });
}));

router.post('/reservas', autenticarApiToken, requireScope('reservas:escritura'), soloInstitucional, asyncHandler(async (req, res) => {
  const personaId = req.body?.personaId;
  const ci = String(req.body?.ci ?? '').trim();
  if (personaId === undefined && !ci) throw new ApiError(400, 'datos_invalidos', 'Se requiere personaId o ci');
  const creada = await reservas.crear({
    ...(personaId !== undefined ? { personaId: idQuery(personaId, 'personaId') } : { ci }),
    planificacionId: idQuery(req.body?.planificacionId, 'planificacionId'),
    hora: String(req.body?.hora ?? '').trim(),
    modalidad: String(req.body?.modalidad ?? '').trim(),
    observaciones: String(req.body?.observaciones ?? '').trim(),
    canal: 'interop',
  });
  res.status(201).json({ data: respuestaReserva(creada) });
}));

router.patch('/reservas/:id/estado', autenticarApiToken, requireScope('reservas:escritura'), soloInstitucional, asyncHandler(async (req, res) => {
  const id = idQuery(req.params.id, 'id');
  const actualizada = await reservas.actualizarEstado(id, {
    estado: String(req.body?.estado ?? '').trim(),
    motivoInasistencia: String(req.body?.motivoInasistencia ?? '').trim() || undefined,
    motivoNoAsignada: String(req.body?.motivoNoAsignada ?? '').trim() || undefined,
  });
  res.json({ data: respuestaReserva(actualizada) });
}));

router.patch('/reservas/:id/reprogramar', autenticarApiToken, requireScope('reservas:escritura'), soloInstitucional, asyncHandler(async (req, res) => {
  const id = idQuery(req.params.id, 'id');
  const actualizada = await reservas.reprogramar(id, {
    planificacionId: idQuery(req.body?.planificacionId, 'planificacionId'),
    hora: String(req.body?.hora ?? '').trim(),
  });
  res.json({ data: respuestaReserva(actualizada) });
}));

module.exports = router;
