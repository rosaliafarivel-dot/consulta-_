// Gestión de turnos y rotación del personal de ENFERMERÍA.
// Padrón propio (tabla `enfermeras`): no depende del módulo de empleados (RRHH).
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const DIA_MS = 86400000;
const DESCANSO_DIAS_24H = 2; // tras un turno de 24 h: 48 h de descanso
const CATEGORIAS = ['Lic.', 'Aux.', 'Inst.'];
const PATRONES = ['grupo', 'lun_vie', 'interdiario', 'diario'];
const TIPOS_NOVEDAD = ['baja_medica', 'permiso', 'vacacion', 'licencia', 'otro'];
const ESTADOS_TURNO = ['cubierto', 'faltante', 'reemplazo', 'ausente'];

// ---------- utilidades ----------
const bad = (msg, code = 'datos_invalidos') => new ApiError(400, code, msg);
function fecha(valor, campo = 'Fecha') {
  const v = String(valor || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw bad(`${campo} no es válida (use AAAA-MM-DD)`);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw bad(`${campo} no es válida`);
  return d;
}
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dias = (a, b) => Math.round((a.getTime() - b.getTime()) / DIA_MS);
const mod = (n, m) => ((n % m) + m) % m;
function entero(v, campo) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw bad(`${campo} no es válido`);
  return n;
}
function texto(v, campo, max = 300) {
  const s = String(v ?? '').trim();
  if (!s) throw bad(`${campo} es obligatorio`);
  if (s.length > max) throw bad(`${campo} excede el límite permitido`);
  return s;
}
const opcional = (v, max = 500) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
function rangoMes(anio, mes) {
  const a = entero(anio, 'Año'); const m = Number(mes);
  if (!Number.isInteger(m) || m < 1 || m > 12) throw bad('Mes no válido');
  return { anio: a, mes: m, inicio: new Date(Date.UTC(a, m - 1, 1)), fin: new Date(Date.UTC(a, m, 0)) };
}
const nombreCompleto = (p) => (p ? [p.apellidoPaterno, p.apellidoMaterno, p.nombre].filter(Boolean).join(' ') : null);
function mapPersonal(p, puestos = []) {
  return {
    id: p.id, ci: p.ci, nombre: p.nombre, apellidoPaterno: p.apellidoPaterno, apellidoMaterno: p.apellidoMaterno || '',
    nombreCompleto: nombreCompleto(p), categoria: p.categoria, vinculo: p.vinculo || '', noSabados: p.noSabados,
    registroProfesional: p.registroProfesional || '', telefono: p.telefono || '', email: p.email || '', area: p.area,
    estado: p.estado, usuarioId: p.usuarioId, fechaIngreso: iso(p.fechaIngreso), fechaBaja: iso(p.fechaBaja),
    puestos: puestos.map((x) => ({ id: x.id, servicioId: x.servicioId, servicio: x.servicio?.nombre, grupoId: x.grupoId, grupo: x.grupo?.codigo || null, categoria: x.categoria }))
  };
}

// ---------- catálogos ----------
const listarServicios = () => prisma.servicioEnfermeria.findMany({ orderBy: [{ orden: 'asc' }, { nombre: 'asc' }] });
const listarGrupos = () => prisma.grupoEnfermeria.findMany({ orderBy: { codigo: 'asc' }, include: { supervisor: { select: { id: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true } } } })
  .then((rows) => rows.map((g) => ({ id: g.id, codigo: g.codigo, nombre: g.nombre, color: g.color, fechaAncla: iso(g.fechaAncla), supervisorId: g.supervisorId, supervisor: nombreCompleto(g.supervisor), activo: g.activo })));
const listarTiposTurno = () => prisma.tipoTurnoEnfermeria.findMany({ where: { activo: true }, orderBy: { id: 'asc' } });

async function guardarServicio(d, id) {
  const data = { nombre: texto(d.nombre, 'Nombre'), tipo: opcional(d.tipo, 40) || 'internacion', orden: Number(d.orden) || 0, activo: d.activo === undefined ? true : !!d.activo };
  if (id) return prisma.servicioEnfermeria.update({ where: { id: entero(id, 'Servicio') }, data });
  return prisma.servicioEnfermeria.create({ data: { ...data, codigo: texto(d.codigo, 'Código', 20).toUpperCase() } });
}
async function actualizarGrupo(id, d) {
  const data = {};
  if (d.nombre !== undefined) data.nombre = texto(d.nombre, 'Nombre');
  if (d.color !== undefined) data.color = texto(d.color, 'Color', 20);
  if (d.fechaAncla !== undefined) data.fechaAncla = d.fechaAncla ? fecha(d.fechaAncla, 'Fecha ancla') : null;
  if (d.supervisorId !== undefined) data.supervisorId = d.supervisorId ? entero(d.supervisorId, 'Supervisor') : null;
  if (d.activo !== undefined) data.activo = !!d.activo;
  return prisma.grupoEnfermeria.update({ where: { id: entero(id, 'Grupo') }, data });
}

// ---------- personal ----------
async function listarPersonal({ q, estado, servicioId, grupoId } = {}) {
  const where = {};
  if (estado) where.estado = String(estado);
  if (q) {
    const t = String(q).trim();
    where.OR = ['nombre', 'apellidoPaterno', 'apellidoMaterno', 'ci'].map((c) => ({ [c]: { contains: t, mode: 'insensitive' } }));
  }
  if (servicioId || grupoId) {
    where.puestos = { some: { hasta: null, ...(servicioId ? { servicioId: Number(servicioId) } : {}), ...(grupoId ? { grupoId: Number(grupoId) } : {}) } };
  }
  const rows = await prisma.enfermera.findMany({
    where, orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }],
    include: { puestos: { where: { hasta: null }, include: { servicio: true, grupo: true } } }
  });
  return rows.map((p) => mapPersonal(p, p.puestos));
}

function datosPersonal(d, parcial = false) {
  const data = {};
  const set = (k, v) => { if (!parcial || v !== undefined) data[k] = v; };
  if (!parcial || d.ci !== undefined) set('ci', texto(d.ci, 'CI', 30));
  if (!parcial || d.nombre !== undefined) set('nombre', texto(d.nombre, 'Nombres', 80));
  if (!parcial || d.apellidoPaterno !== undefined) set('apellidoPaterno', texto(d.apellidoPaterno, 'Apellido paterno', 80));
  if (d.apellidoMaterno !== undefined) set('apellidoMaterno', opcional(d.apellidoMaterno, 80));
  if (d.categoria !== undefined) {
    if (!CATEGORIAS.includes(d.categoria)) throw bad('Categoría no válida (Lic., Aux. o Inst.)');
    set('categoria', d.categoria);
  }
  if (d.vinculo !== undefined) set('vinculo', opcional(d.vinculo, 30));
  if (d.noSabados !== undefined) set('noSabados', !!d.noSabados);
  if (d.registroProfesional !== undefined) set('registroProfesional', opcional(d.registroProfesional, 40));
  if (d.telefono !== undefined) set('telefono', opcional(d.telefono, 30));
  if (d.email !== undefined) set('email', opcional(d.email, 120));
  if (d.usuarioId !== undefined) set('usuarioId', d.usuarioId ? entero(d.usuarioId, 'Usuario') : null);
  if (d.fechaIngreso !== undefined) set('fechaIngreso', d.fechaIngreso ? fecha(d.fechaIngreso, 'Fecha de ingreso') : null);
  return data;
}
async function crearPersonal(d, usuarioId) {
  const data = datosPersonal(d);
  const dup = await prisma.enfermera.findFirst({ where: { ci: data.ci } });
  if (dup) throw new ApiError(409, 'ci_duplicado', 'Ya existe personal de enfermería con ese CI');
  const creado = await prisma.enfermera.create({ data: { ...data, area: opcional(d.area, 80) || 'Enfermería', establecimientoId: 1, estado: 'activo', fechaIngreso: data.fechaIngreso || new Date() } });
  await prisma.rotacionEnfermeria.create({ data: { personalId: creado.id, tipo: 'ingreso', fecha: creado.fechaIngreso || new Date(), motivo: opcional(d.motivo), usuarioId } });
  return mapPersonal(creado);
}
async function actualizarPersonal(id, d) {
  const pid = entero(id, 'Personal');
  if (!await prisma.enfermera.findUnique({ where: { id: pid }, select: { id: true } })) throw new ApiError(404, 'no_encontrado', 'No se encontró al personal');
  return mapPersonal(await prisma.enfermera.update({ where: { id: pid }, data: datosPersonal(d, true) }));
}
async function darBaja(id, d, usuarioId) {
  const pid = entero(id, 'Personal');
  const f = d.fecha ? fecha(d.fecha) : new Date(`${iso(new Date())}T00:00:00Z`);
  const p = await prisma.enfermera.findUnique({ where: { id: pid }, include: { puestos: { where: { hasta: null } } } });
  if (!p) throw new ApiError(404, 'no_encontrado', 'No se encontró al personal');
  if (p.estado === 'baja') throw new ApiError(409, 'ya_en_baja', 'El personal ya está dado de baja');
  await prisma.$transaction(async (tx) => {
    const origen = p.puestos[0];
    await tx.puestoEnfermeria.updateMany({ where: { personalId: pid }, data: { personalId: null } });
    await tx.enfermera.update({ where: { id: pid }, data: { estado: 'baja', fechaBaja: f } });
    await tx.rotacionEnfermeria.create({ data: { personalId: pid, tipo: 'baja', fecha: f, origenServicioId: origen?.servicioId ?? null, origenGrupoId: origen?.grupoId ?? null, motivo: opcional(d.motivo), usuarioId } });
  });
  return { ok: true };
}

// ---------- puestos y rotaciones ----------
async function listarPuestos({ grupoId, servicioId, soloFaltantes } = {}) {
  const where = { hasta: null };
  if (grupoId) where.grupoId = Number(grupoId);
  if (servicioId) where.servicioId = Number(servicioId);
  if (soloFaltantes === 'true' || soloFaltantes === true) where.personalId = null;
  const rows = await prisma.puestoEnfermeria.findMany({
    where, orderBy: [{ grupoId: 'asc' }, { servicioId: 'asc' }, { id: 'asc' }],
    include: { servicio: true, grupo: true, tipoTurno: true, personal: true }
  });
  return rows.map((x) => ({
    id: x.id, servicioId: x.servicioId, servicio: x.servicio.nombre, grupoId: x.grupoId, grupo: x.grupo?.codigo || null,
    tipoTurnoId: x.tipoTurnoId, tipoTurno: x.tipoTurno.codigo, patron: x.patron, categoria: x.categoria,
    fase: x.fase, desde: iso(x.desde), personalId: x.personalId, personal: nombreCompleto(x.personal), faltante: !x.personalId,
    horaIngreso: x.horaIngreso || x.tipoTurno.horaIngreso, horaSalida: x.horaSalida || x.tipoTurno.horaSalida, observacion: x.observacion
  }));
}
async function crearPuesto(d) {
  const patron = d.patron || 'grupo';
  if (!PATRONES.includes(patron)) throw bad('Patrón de turno no válido');
  if (!CATEGORIAS.includes(d.categoria || 'Lic.')) throw bad('Categoría no válida');
  if (patron === 'grupo' && !d.grupoId) throw bad('Un puesto por grupo necesita un grupo');
  const creado = await prisma.puestoEnfermeria.create({
    data: {
      servicioId: entero(d.servicioId, 'Servicio'), grupoId: d.grupoId ? entero(d.grupoId, 'Grupo') : null,
      tipoTurnoId: entero(d.tipoTurnoId, 'Tipo de turno'), patron, categoria: d.categoria || 'Lic.',
      horaIngreso: opcional(d.horaIngreso, 5), horaSalida: opcional(d.horaSalida, 5), observacion: opcional(d.observacion),
      fase: Number(d.fase) === 1 ? 1 : 0
    }
  });
  if (d.personalId) return rotar({ personalId: d.personalId, puestoDestinoId: creado.id, motivo: 'Asignación inicial', tipo: 'asignacion' });
  return creado;
}
async function cerrarPuesto(id) {
  return prisma.puestoEnfermeria.update({ where: { id: entero(id, 'Puesto') }, data: { hasta: new Date(), personalId: null } });
}

async function rotar(d, usuarioId) {
  const personalId = entero(d.personalId, 'Personal');
  const destinoId = entero(d.puestoDestinoId, 'Puesto de destino');
  const f = d.fecha ? fecha(d.fecha) : new Date(`${iso(new Date())}T00:00:00Z`);
  return prisma.$transaction(async (tx) => {
    const persona = await tx.enfermera.findUnique({ where: { id: personalId } });
    if (!persona || persona.estado === 'baja') throw new ApiError(404, 'no_encontrado', 'El personal no existe o está de baja');
    const destino = await tx.puestoEnfermeria.findUnique({ where: { id: destinoId } });
    if (!destino || destino.hasta) throw new ApiError(404, 'puesto_no_encontrado', 'El puesto de destino no existe');
    if (destino.personalId === personalId) throw new ApiError(409, 'sin_cambio', 'La persona ya ocupa ese puesto');
    const origen = await tx.puestoEnfermeria.findFirst({ where: { personalId, hasta: null } });
    const ocupante = destino.personalId;
    if (persona.categoria !== destino.categoria) throw new ApiError(409, 'categoria_incompatible', `La persona es categoría ${persona.categoria} y el puesto de destino es ${destino.categoria}`);
    if (ocupante && !d.intercambiar) throw new ApiError(409, 'puesto_ocupado', 'El puesto ya tiene titular. Marque "intercambiar" para permutar a ambos');
    if (ocupante && !origen) throw new ApiError(409, 'sin_origen', 'Para intercambiar, la persona debe tener un puesto actual');
    if (ocupante && origen) {
      const titularDestino = await tx.enfermera.findUnique({ where: { id: ocupante }, select: { categoria: true } });
      if (!titularDestino || titularDestino.categoria !== origen.categoria) throw new ApiError(409, 'categoria_incompatible', `El titular del puesto es categoría ${titularDestino?.categoria || 'desconocida'} y el puesto de origen es ${origen.categoria}`);
    }
    const tipo = d.tipo || (origen ? 'rotacion' : 'asignacion');
    const motivo = opcional(d.motivo);
    if (origen) await tx.puestoEnfermeria.update({ where: { id: origen.id }, data: { personalId: ocupante || null } });
    await tx.puestoEnfermeria.update({ where: { id: destino.id }, data: { personalId } });
    await tx.rotacionEnfermeria.create({ data: { personalId, tipo, fecha: f, origenServicioId: origen?.servicioId ?? null, origenGrupoId: origen?.grupoId ?? null, destinoServicioId: destino.servicioId, destinoGrupoId: destino.grupoId, motivo, usuarioId } });
    if (ocupante && origen) {
      await tx.rotacionEnfermeria.create({ data: { personalId: ocupante, tipo: 'rotacion', fecha: f, origenServicioId: destino.servicioId, origenGrupoId: destino.grupoId, destinoServicioId: origen.servicioId, destinoGrupoId: origen.grupoId, motivo: motivo || 'Intercambio de puestos', usuarioId } });
    } else if (ocupante) {
      await tx.rotacionEnfermeria.create({ data: { personalId: ocupante, tipo: 'rotacion', fecha: f, origenServicioId: destino.servicioId, origenGrupoId: destino.grupoId, motivo: motivo || 'Reemplazo de responsable del puesto', usuarioId } });
    }
    return { ok: true };
  });
}
async function listarRotaciones({ desde, hasta, personalId, servicioId, tipo } = {}) {
  const where = {};
  if (desde || hasta) where.fecha = { ...(desde ? { gte: fecha(desde, 'Desde') } : {}), ...(hasta ? { lte: fecha(hasta, 'Hasta') } : {}) };
  if (personalId) where.personalId = Number(personalId);
  if (tipo) where.tipo = String(tipo);
  if (servicioId) where.OR = [{ origenServicioId: Number(servicioId) }, { destinoServicioId: Number(servicioId) }];
  const rows = await prisma.rotacionEnfermeria.findMany({
    where, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: 500,
    include: { personal: true, origenServicio: true, destinoServicio: true, origenGrupo: true, destinoGrupo: true }
  });
  return rows.map((r) => ({
    id: r.id, fecha: iso(r.fecha), tipo: r.tipo, personalId: r.personalId, personal: nombreCompleto(r.personal),
    origen: r.origenServicio ? `${r.origenServicio.nombre}${r.origenGrupo ? ` (Grupo ${r.origenGrupo.codigo})` : ''}` : null,
    destino: r.destinoServicio ? `${r.destinoServicio.nombre}${r.destinoGrupo ? ` (Grupo ${r.destinoGrupo.codigo})` : ''}` : null,
    origenServicioId: r.origenServicioId, destinoServicioId: r.destinoServicioId, motivo: r.motivo
  }));
}

// ---------- novedades ----------
function mapNovedad(n) {
  return { id: n.id, personalId: n.personalId, personal: nombreCompleto(n.personal), tipo: n.tipo, desde: iso(n.desde), hasta: iso(n.hasta), observacion: n.observacion };
}
async function listarNovedades({ desde, hasta, personalId } = {}) {
  const where = {};
  if (personalId) where.personalId = Number(personalId);
  if (desde) where.hasta = { gte: fecha(desde, 'Desde') };
  if (hasta) where.desde = { lte: fecha(hasta, 'Hasta') };
  const rows = await prisma.novedadEnfermeria.findMany({ where, orderBy: { desde: 'desc' }, take: 500, include: { personal: true } });
  return rows.map(mapNovedad);
}
async function crearNovedad(d, usuarioId) {
  const personalId = entero(d.personalId, 'Personal');
  if (!TIPOS_NOVEDAD.includes(d.tipo)) throw bad('Tipo de novedad no válido');
  const desde = fecha(d.desde, 'Desde'); const hasta = fecha(d.hasta || d.desde, 'Hasta');
  if (hasta < desde) throw bad('La fecha final no puede ser anterior a la inicial');
  if (!await prisma.enfermera.findUnique({ where: { id: personalId }, select: { id: true } })) throw new ApiError(404, 'no_encontrado', 'No se encontró al personal');
  // Solo se guarda el tipo de novedad; no se registran diagnósticos.
  const n = await prisma.novedadEnfermeria.create({ data: { personalId, tipo: d.tipo, desde, hasta, observacion: opcional(d.observacion), usuarioId }, include: { personal: true } });
  const afectados = await prisma.rolTurnoEnfermeria.updateMany({
    where: { personalId, fecha: { gte: desde, lte: hasta }, rol: { estado: { not: 'firmado' } } }, data: { estado: 'ausente' }
  });
  return { ...mapNovedad(n), turnosAfectados: afectados.count };
}
async function eliminarNovedad(id) {
  const n = await prisma.novedadEnfermeria.findUnique({ where: { id: entero(id, 'Novedad') } });
  if (!n) throw new ApiError(404, 'no_encontrado', 'No se encontró la novedad');
  await prisma.$transaction(async (tx) => {
    await tx.novedadEnfermeria.delete({ where: { id: n.id } });
    const otras = await tx.novedadEnfermeria.findMany({ where: { personalId: n.personalId } });
    const turnos = await tx.rolTurnoEnfermeria.findMany({ where: { personalId: n.personalId, estado: 'ausente', fecha: { gte: n.desde, lte: n.hasta }, rol: { estado: { not: 'firmado' } } } });
    for (const t of turnos) {
      if (!otras.some((o) => t.fecha >= o.desde && t.fecha <= o.hasta)) await tx.rolTurnoEnfermeria.update({ where: { id: t.id }, data: { estado: t.reemplazaAId ? 'reemplazo' : 'cubierto' } });
    }
  });
  return { ok: true };
}

// ---------- rol mensual ----------
function aplicaPuesto(p, dia, grupos, ciclo) {
  const dow = dia.getUTCDay();
  if (p.patron === 'lun_vie') return dow >= 1 && dow <= 5;
  if (p.patron === 'diario') return true;
  if (p.patron === 'interdiario') return mod(dias(dia, new Date(Date.UTC(2026, 0, 1))), 2) === (Number(p.fase) === 1 ? 1 : 0);
  const g = grupos.get(p.grupoId);
  if (!g || !g.fechaAncla) return false;
  return mod(dias(dia, g.fechaAncla), ciclo) === 0;
}
async function generarRol({ anio, mes, regenerar }, usuarioId) {
  const r = rangoMes(anio, mes);
  const existente = await prisma.rolMensualEnfermeria.findUnique({ where: { anio_mes: { anio: r.anio, mes: r.mes } }, include: { _count: { select: { turnos: true } } } });
  if (existente && existente.estado !== 'borrador') throw new ApiError(409, 'rol_bloqueado', 'El rol ya fue publicado o firmado. Reábralo antes de regenerarlo');
  if (existente?._count.turnos && !regenerar) throw new ApiError(409, 'rol_existente', 'Ya existe un borrador con turnos. Confirme la regeneración para reemplazarlo');
  const grupos = new Map((await prisma.grupoEnfermeria.findMany({ where: { activo: true } })).map((g) => [g.id, g]));
  const ciclo = grupos.size || 4;
  const sinAncla = [...grupos.values()].filter((g) => !g.fechaAncla).map((g) => g.codigo);
  if (sinAncla.length) throw bad(`Falta la fecha ancla del grupo ${sinAncla.join(', ')}. Configúrela en Rol mensual > Grupos`, 'grupo_sin_ancla');
  const puestos = await prisma.puestoEnfermeria.findMany({
    where: { desde: { lte: r.fin }, OR: [{ hasta: null }, { hasta: { gte: r.inicio } }] }, include: { personal: true }
  });
  if (!puestos.length) throw bad('No hay puestos de enfermería vigentes para este mes. Configúrelos en Personal de enfermería y vuelva a generar el rol', 'sin_puestos');
  const novedades = await prisma.novedadEnfermeria.findMany({ where: { desde: { lte: r.fin }, hasta: { gte: r.inicio } } });
  const filas = [];
  for (let d = new Date(r.inicio); d <= r.fin; d = new Date(d.getTime() + DIA_MS)) {
    for (const p of puestos) {
      if (d < p.desde || (p.hasta && d > p.hasta)) continue;
      if (!aplicaPuesto(p, d, grupos, ciclo)) continue;
      const persona = p.personal && p.personal.estado !== 'baja' ? p.personal : null;
      if (persona?.noSabados && d.getUTCDay() === 6) continue;
      let estado = 'faltante';
      if (persona) estado = novedades.some((n) => n.personalId === persona.id && d >= n.desde && d <= n.hasta) ? 'ausente' : 'cubierto';
      filas.push({ fecha: new Date(d), personalId: persona?.id ?? null, servicioId: p.servicioId, grupoId: p.grupoId, tipoTurnoId: p.tipoTurnoId, categoria: p.categoria, estado });
    }
  }
  return prisma.$transaction(async (tx) => {
    const rol = existente
      ? await tx.rolMensualEnfermeria.update({ where: { id: existente.id }, data: { elaboradoPor: usuarioId } })
      : await tx.rolMensualEnfermeria.create({ data: { anio: r.anio, mes: r.mes, elaboradoPor: usuarioId } });
    await tx.rolTurnoEnfermeria.deleteMany({ where: { rolId: rol.id } });
    await tx.rolTurnoEnfermeria.createMany({ data: filas.map((f) => ({ ...f, rolId: rol.id })) });
    return { id: rol.id, anio: rol.anio, mes: rol.mes, estado: rol.estado, turnos: filas.length };
  }, { timeout: 30000 });
}
function resumenTurnos(turnos) {
  const base = { total: turnos.length, cubierto: 0, faltante: 0, reemplazo: 0, ausente: 0 };
  for (const t of turnos) base[t.estado] = (base[t.estado] || 0) + 1;
  base.cobertura = base.total ? Math.round(((base.cubierto + base.reemplazo) / base.total) * 1000) / 10 : 100;
  return base;
}
async function obtenerRol(anio, mes) {
  const r = rangoMes(anio, mes);
  const rol = await prisma.rolMensualEnfermeria.findUnique({ where: { anio_mes: { anio: r.anio, mes: r.mes } } });
  if (!rol) return null;
  const turnos = await prisma.rolTurnoEnfermeria.findMany({
    where: { rolId: rol.id }, orderBy: [{ fecha: 'asc' }, { servicioId: 'asc' }, { id: 'asc' }],
    include: { personal: true, reemplazaA: true, servicio: true, grupo: true, tipoTurno: true }
  });
  const lista = turnos.map((t) => ({
    id: t.id, fecha: iso(t.fecha), personalId: t.personalId, personal: nombreCompleto(t.personal), reemplazaA: nombreCompleto(t.reemplazaA),
    servicioId: t.servicioId, servicio: t.servicio.nombre, grupoId: t.grupoId, grupo: t.grupo?.codigo || null, grupoColor: t.grupo?.color || null,
    tipoTurno: t.tipoTurno.codigo, horas: t.tipoTurno.horas, categoria: t.categoria, estado: t.estado, observacion: t.observacion
  }));
  return { id: rol.id, anio: rol.anio, mes: rol.mes, estado: rol.estado, aprobadoPor: rol.aprobadoPor, firmadoEn: rol.firmadoEn, resumen: resumenTurnos(lista), turnos: lista };
}
async function cambiarEstadoRol(id, d) {
  const rol = await prisma.rolMensualEnfermeria.findUnique({ where: { id: entero(id, 'Rol') } });
  if (!rol) throw new ApiError(404, 'no_encontrado', 'No se encontró el rol');
  const permitidas = { borrador: ['publicado'], publicado: ['borrador', 'firmado'], firmado: [] };
  if (!permitidas[rol.estado].includes(d.estado)) throw new ApiError(409, 'transicion_invalida', `No se puede pasar de ${rol.estado} a ${d.estado}`);
  const data = { estado: d.estado };
  if (d.estado === 'firmado') { data.aprobadoPor = texto(d.aprobadoPor, 'Nombre de quien aprueba', 120); data.firmadoEn = new Date(); }
  return prisma.rolMensualEnfermeria.update({ where: { id: rol.id }, data });
}
async function conflictosTurno(tx, { personalId, fecha: f, turnoId, excluirIds = [], tipoHoras }) {
  const excluir = [...excluirIds, ...(turnoId ? [turnoId] : [])];
  const cercanos = await tx.rolTurnoEnfermeria.findMany({
    where: { personalId, id: excluir.length ? { notIn: excluir } : undefined, fecha: { gte: new Date(f.getTime() - DESCANSO_DIAS_24H * DIA_MS), lte: new Date(f.getTime() + DESCANSO_DIAS_24H * DIA_MS) }, estado: { not: 'ausente' } },
    include: { tipoTurno: true }
  });
  const mismo = cercanos.find((t) => t.fecha.getTime() === f.getTime());
  if (mismo) return { duro: true, mensaje: 'Esa persona ya tiene un turno asignado ese día' };
  const descanso = cercanos.find((t) => (t.tipoTurno.horas === 24 || tipoHoras === 24) && Math.abs(dias(t.fecha, f)) <= DESCANSO_DIAS_24H);
  if (descanso) return { duro: false, mensaje: `No cumple el descanso de 48 h tras un turno de 24 h (turno el ${iso(descanso.fecha)})` };
  return null;
}
async function editarTurno(id, d) {
  return prisma.$transaction(async (tx) => {
    const t = await tx.rolTurnoEnfermeria.findUnique({ where: { id: entero(id, 'Turno') }, include: { rol: true, tipoTurno: true } });
    if (!t) throw new ApiError(404, 'no_encontrado', 'No se encontró el turno');
    if (t.rol.estado === 'firmado') throw new ApiError(409, 'rol_firmado', 'El rol está firmado y no admite cambios');
    const data = {};
    if (d.observacion !== undefined) data.observacion = opcional(d.observacion);
    if (d.personalId !== undefined) {
      if (d.personalId === null || d.personalId === '') { data.personalId = null; data.estado = 'faltante'; }
      else {
        const pid = entero(d.personalId, 'Personal');
        const p = await tx.enfermera.findUnique({ where: { id: pid } });
        if (!p || p.estado === 'baja') throw new ApiError(404, 'no_encontrado', 'El personal no existe o está de baja');
        if (p.noSabados && t.fecha.getUTCDay() === 6 && !d.forzar) throw new ApiError(409, 'restriccion', 'Esa persona no asiste los sábados');
        const c = await conflictosTurno(tx, { personalId: pid, fecha: t.fecha, turnoId: t.id, tipoHoras: t.tipoTurno.horas });
        if (c && (c.duro || !d.forzar)) throw new ApiError(409, c.duro ? 'conflicto_turno' : 'descanso_insuficiente', c.mensaje);
        const ausente = await tx.novedadEnfermeria.findFirst({ where: { personalId: pid, desde: { lte: t.fecha }, hasta: { gte: t.fecha } } });
        if (ausente) throw new ApiError(409, 'con_novedad', 'Esa persona tiene una novedad registrada ese día');
        data.personalId = pid;
        if (t.personalId && t.personalId !== pid) data.reemplazaAId = t.personalId;
        data.estado = t.personalId !== pid && (t.personalId || t.reemplazaAId) ? 'reemplazo' : 'cubierto';
      }
    }
    if (d.estado !== undefined && d.personalId === undefined) {
      if (!ESTADOS_TURNO.includes(d.estado)) throw bad('Estado no válido');
      data.estado = d.estado;
    }
    return prisma.rolTurnoEnfermeria.update({ where: { id: t.id }, data });
  });
}
async function sugerirReemplazos(turnoId) {
  const t = await prisma.rolTurnoEnfermeria.findUnique({ where: { id: entero(turnoId, 'Turno') }, include: { tipoTurno: true } });
  if (!t) throw new ApiError(404, 'no_encontrado', 'No se encontró el turno');
  const candidatos = await prisma.enfermera.findMany({
    where: { estado: 'activo', categoria: t.categoria, id: { not: t.personalId ?? undefined }, ...(t.fecha.getUTCDay() === 6 ? { noSabados: false } : {}) },
    include: { puestos: { where: { hasta: null } } }
  });
  const novedades = await prisma.novedadEnfermeria.findMany({ where: { desde: { lte: t.fecha }, hasta: { gte: t.fecha } }, select: { personalId: true } });
  const conNovedad = new Set(novedades.map((n) => n.personalId));
  const salida = [];
  for (const c of candidatos) {
    if (conNovedad.has(c.id)) continue;
    const conf = await conflictosTurno(prisma, { personalId: c.id, fecha: t.fecha, tipoHoras: t.tipoTurno.horas });
    if (conf) continue;
    salida.push({ id: c.id, nombreCompleto: nombreCompleto(c), categoria: c.categoria, mismoServicio: c.puestos.some((p) => p.servicioId === t.servicioId) });
  }
  return salida.sort((a, b) => Number(b.mismoServicio) - Number(a.mismoServicio) || a.nombreCompleto.localeCompare(b.nombreCompleto)).slice(0, 15);
}


// ---------- permutas de turno ----------
async function buscarTurnoDe(tx, personalId, f, etiqueta) {
  const t = await tx.rolTurnoEnfermeria.findFirst({
    where: { personalId, fecha: f, estado: { not: 'ausente' } },
    include: { rol: true, tipoTurno: true, servicio: true, personal: true }
  });
  if (!t) throw new ApiError(404, 'turno_no_encontrado', `${etiqueta} no tiene un turno asignado el ${iso(f)}`);
  return t;
}
function mapPermuta(x) {
  return { id: x.id, estado: x.estado, motivo: x.motivo, respuesta: x.respuesta, creadoEn: x.creadoEn, resueltoEn: x.resueltoEn,
    personalA: x.personalA, fechaA: iso(x.fechaA), servicioA: x.servicioA, personalB: x.personalB, fechaB: iso(x.fechaB), servicioB: x.servicioB };
}
async function listarPermutas({ estado } = {}) {
  const rows = await prisma.permutaEnfermeria.findMany({ where: estado ? { estado: String(estado) } : {}, orderBy: [{ creadoEn: 'desc' }], take: 300 });
  return rows.map(mapPermuta);
}
async function solicitarPermuta(d, usuarioId) {
  const personalAId = entero(d.personalAId, 'Persona A'); const personalBId = entero(d.personalBId, 'Persona B');
  if (personalAId === personalBId) throw bad('Elija dos personas distintas');
  const fA = fecha(d.fechaA, 'Fecha del turno de A'); const fB = fecha(d.fechaB, 'Fecha del turno de B');
  return prisma.$transaction(async (tx) => {
    const a = await buscarTurnoDe(tx, personalAId, fA, 'La persona A');
    const b = await buscarTurnoDe(tx, personalBId, fB, 'La persona B');
    if (a.rol.estado === 'firmado' || b.rol.estado === 'firmado') throw new ApiError(409, 'rol_firmado', 'Uno de los roles está firmado y no admite permutas');
    if (a.categoria !== b.categoria) throw new ApiError(409, 'categoria_distinta', `Solo se puede permutar entre la misma categoría (${a.categoria} y ${b.categoria})`);
    const dup = await tx.permutaEnfermeria.findFirst({ where: { estado: 'pendiente', OR: [{ turnoAId: { in: [a.id, b.id] } }, { turnoBId: { in: [a.id, b.id] } }] } });
    if (dup) throw new ApiError(409, 'permuta_pendiente', 'Uno de esos turnos ya tiene una permuta pendiente');
    const creada = await tx.permutaEnfermeria.create({ data: {
      turnoAId: a.id, turnoBId: b.id, personalAId, personalBId, personalA: nombreCompleto(a.personal), personalB: nombreCompleto(b.personal),
      fechaA: fA, fechaB: fB, servicioA: a.servicio.nombre, servicioB: b.servicio.nombre, motivo: opcional(d.motivo), solicitadoPor: usuarioId
    } });
    return mapPermuta(creada);
  });
}
async function resolverPermuta(id, d, usuarioId) {
  const aprobar = d.decision === 'aprobar';
  if (!aprobar && d.decision !== 'rechazar') throw bad('La decisión debe ser aprobar o rechazar');
  return prisma.$transaction(async (tx) => {
    const p = await tx.permutaEnfermeria.findUnique({ where: { id: entero(id, 'Permuta') } });
    if (!p) throw new ApiError(404, 'no_encontrado', 'No se encontró la permuta');
    if (p.estado !== 'pendiente') throw new ApiError(409, 'ya_resuelta', 'La permuta ya fue resuelta');
    const cierre = { resueltoPor: usuarioId, resueltoEn: new Date(), respuesta: opcional(d.respuesta) };
    if (!aprobar) return mapPermuta(await tx.permutaEnfermeria.update({ where: { id: p.id }, data: { estado: 'rechazada', ...cierre } }));
    const a = await tx.rolTurnoEnfermeria.findUnique({ where: { id: p.turnoAId }, include: { rol: true, tipoTurno: true } });
    const b = await tx.rolTurnoEnfermeria.findUnique({ where: { id: p.turnoBId }, include: { rol: true, tipoTurno: true } });
    if (!a || !b || a.personalId !== p.personalAId || b.personalId !== p.personalBId) throw new ApiError(409, 'turno_cambiado', 'Los turnos cambiaron desde la solicitud. Rechace la permuta y regístrela de nuevo');
    if (a.rol.estado === 'firmado' || b.rol.estado === 'firmado') throw new ApiError(409, 'rol_firmado', 'Uno de los roles está firmado y no admite cambios');
    const verificar = async (personalId, turno, salienteId) => {
      const nombre = personalId === p.personalAId ? p.personalA : p.personalB;
      const persona = await tx.enfermera.findUnique({ where: { id: personalId } });
      if (persona?.noSabados && turno.fecha.getUTCDay() === 6 && !d.forzar) throw new ApiError(409, 'restriccion', `${nombre} no asiste los sábados`);
      const c = await conflictosTurno(tx, { personalId, fecha: turno.fecha, excluirIds: [salienteId], tipoHoras: turno.tipoTurno.horas });
      if (c && (c.duro || !d.forzar)) throw new ApiError(409, c.duro ? 'conflicto_turno' : 'descanso_insuficiente', `${nombre}: ${c.mensaje}`);
    };
    await verificar(p.personalAId, b, a.id);
    await verificar(p.personalBId, a, b.id);
    // Se libera A primero para no chocar con la restricción única (persona, fecha).
    await tx.rolTurnoEnfermeria.update({ where: { id: a.id }, data: { personalId: null } });
    await tx.rolTurnoEnfermeria.update({ where: { id: b.id }, data: { personalId: p.personalAId, reemplazaAId: p.personalBId, estado: 'reemplazo' } });
    await tx.rolTurnoEnfermeria.update({ where: { id: a.id }, data: { personalId: p.personalBId, reemplazaAId: p.personalAId, estado: 'reemplazo' } });
    return mapPermuta(await tx.permutaEnfermeria.update({ where: { id: p.id }, data: { estado: 'aprobada', ...cierre } }));
  });
}

// ---------- importación de plantilla (personal + puestos) ----------
const clave = (v) => String(v ?? '').trim().toLowerCase();
async function importarPlantilla(filas, usuarioId = null) {
  if (!Array.isArray(filas) || !filas.length) throw bad('No hay filas para importar');
  if (filas.length > 1000) throw bad('Máximo 1000 filas por importación');
  const [servicios, grupos, tipos] = await Promise.all([prisma.servicioEnfermeria.findMany(), prisma.grupoEnfermeria.findMany(), prisma.tipoTurnoEnfermeria.findMany()]);
  const errores = [];
  const hoy = new Date(`${iso(new Date())}T00:00:00Z`);
  const planes = filas.map((f, i) => {
    const n = i + 1;
    const srv = servicios.find((x) => clave(x.codigo) === clave(f.servicio) || clave(x.nombre) === clave(f.servicio));
    const tipo = tipos.find((x) => clave(x.codigo) === clave(f.tipoTurno || '24H'));
    const patron = f.patron || 'grupo';
    const grupo = f.grupo ? grupos.find((x) => clave(x.codigo) === clave(f.grupo)) : null;
    const categoria = f.categoria || 'Lic.';
    if (!srv) errores.push(`Fila ${n}: servicio "${f.servicio}" no existe`);
    if (!tipo) errores.push(`Fila ${n}: tipo de turno "${f.tipoTurno}" no existe`);
    if (!PATRONES.includes(patron)) errores.push(`Fila ${n}: patrón "${patron}" no válido`);
    if (!CATEGORIAS.includes(categoria)) errores.push(`Fila ${n}: categoría "${categoria}" no válida`);
    if (patron === 'grupo' && !grupo) errores.push(`Fila ${n}: grupo "${f.grupo}" no existe`);
    const faltante = f.faltante === true || clave(f.faltante) === 'si' || clave(f.faltante) === 'true';
    if (!faltante && (!String(f.nombre || '').trim() || !String(f.apellidoPaterno || '').trim())) errores.push(`Fila ${n}: falta nombre o apellido (o márquela como faltante)`);
    return { f, srv, tipo, grupo, patron, categoria, faltante };
  });
  if (errores.length) throw new ApiError(400, 'importacion_invalida', `${errores.length} errores. ${errores.slice(0, 6).join(' | ')}`);
  return prisma.$transaction(async (tx) => {
    const resultado = { personalCreado: 0, puestosCreados: 0, omitidos: 0 };
    const sinCi = await tx.enfermera.findMany({ where: { ci: { startsWith: 'SIN-CI-' } }, select: { ci: true } });
    let seq = sinCi.reduce((m, x) => Math.max(m, Number(x.ci.slice(7)) || 0), 0);
    for (const pl of planes) {
      const { f } = pl;
      let persona = null;
      if (!pl.faltante) {
        const ci = opcional(f.ci, 30);
        persona = ci ? await tx.enfermera.findFirst({ where: { ci } }) : await tx.enfermera.findFirst({
          where: { nombre: { equals: String(f.nombre).trim(), mode: 'insensitive' }, apellidoPaterno: { equals: String(f.apellidoPaterno).trim(), mode: 'insensitive' }, estado: { not: 'baja' } }
        });
        if (!persona) {
          seq += 1;
          persona = await tx.enfermera.create({ data: {
            ci: ci || `SIN-CI-${String(seq).padStart(4, '0')}`, nombre: String(f.nombre).trim(), apellidoPaterno: String(f.apellidoPaterno).trim(),
            apellidoMaterno: opcional(f.apellidoMaterno, 80), categoria: pl.categoria, vinculo: opcional(f.vinculo, 30), noSabados: f.noSabados === true || clave(f.noSabados) === 'si',
            area: pl.srv.nombre, establecimientoId: 1, estado: 'activo', fechaIngreso: hoy
          } });
          await tx.rotacionEnfermeria.create({ data: { personalId: persona.id, tipo: 'ingreso', fecha: hoy, motivo: 'Carga inicial', usuarioId } });
          resultado.personalCreado += 1;
        }
      }
      const existe = await tx.puestoEnfermeria.findFirst({ where: { servicioId: pl.srv.id, grupoId: pl.grupo?.id ?? null, categoria: pl.categoria, personalId: persona?.id ?? null, patron: pl.patron, fase: Number(f.fase) === 1 ? 1 : 0, hasta: null } });
      if (existe) { resultado.omitidos += 1; continue; }
      const puesto = await tx.puestoEnfermeria.create({ data: {
        servicioId: pl.srv.id, grupoId: pl.grupo?.id ?? null, tipoTurnoId: pl.tipo.id, patron: pl.patron, categoria: pl.categoria, personalId: persona?.id ?? null,
        horaIngreso: opcional(f.horaIngreso, 5), horaSalida: opcional(f.horaSalida, 5), observacion: opcional(f.observacion), fase: Number(f.fase) === 1 ? 1 : 0
      } });
      if (persona) await tx.rotacionEnfermeria.create({ data: { personalId: persona.id, tipo: 'asignacion', fecha: hoy, destinoServicioId: puesto.servicioId, destinoGrupoId: puesto.grupoId, motivo: 'Carga inicial', usuarioId } });
      resultado.puestosCreados += 1;
    }
    return resultado;
  }, { timeout: 60000 });
}

// ---------- informes ----------
async function turnosFiltrados({ desde, hasta, servicioId, grupoId, personalId }) {
  const where = { fecha: { gte: fecha(desde, 'Desde'), lte: fecha(hasta, 'Hasta') } };
  if (servicioId) where.servicioId = Number(servicioId);
  if (grupoId) where.grupoId = Number(grupoId);
  if (personalId) where.personalId = Number(personalId);
  return prisma.rolTurnoEnfermeria.findMany({ where, orderBy: [{ fecha: 'asc' }, { servicioId: 'asc' }], include: { personal: true, servicio: true, grupo: true, tipoTurno: true } });
}
async function informeTurnos(q) {
  const rows = await turnosFiltrados(q);
  return rows.map((t) => ({ id: t.id, fecha: iso(t.fecha), servicio: t.servicio.nombre, grupo: t.grupo?.codigo || '', personal: nombreCompleto(t.personal) || 'FALTANTE', categoria: t.categoria, turno: t.tipoTurno.codigo, horas: t.tipoTurno.horas, estado: t.estado }));
}
async function informeCobertura(q) {
  const r = rangoMes(q.anio, q.mes);
  const rows = await turnosFiltrados({ desde: iso(r.inicio), hasta: iso(r.fin), servicioId: q.servicioId, grupoId: q.grupoId });
  const mapa = new Map();
  for (const t of rows) {
    const k = `${t.servicioId}|${t.grupoId || 0}`;
    if (!mapa.has(k)) mapa.set(k, { servicio: t.servicio.nombre, grupo: t.grupo?.codigo || '—', turnos: [] });
    mapa.get(k).turnos.push(t);
  }
  const filas = [...mapa.values()].map((x) => ({ servicio: x.servicio, grupo: x.grupo, ...resumenTurnos(x.turnos) }))
    .sort((a, b) => a.servicio.localeCompare(b.servicio) || a.grupo.localeCompare(b.grupo));
  return { anio: r.anio, mes: r.mes, filas, total: resumenTurnos(rows) };
}
async function informeHoras(q) {
  const r = rangoMes(q.anio, q.mes);
  const rows = await turnosFiltrados({ desde: iso(r.inicio), hasta: iso(r.fin), servicioId: q.servicioId, grupoId: q.grupoId });
  const mapa = new Map();
  for (const t of rows) {
    if (!t.personalId) continue;
    const x = mapa.get(t.personalId) || { personalId: t.personalId, personal: nombreCompleto(t.personal), categoria: t.categoria, turnos: 0, horas: 0, ausencias: 0, reemplazos: 0 };
    if (t.estado === 'ausente') x.ausencias += 1; else { x.turnos += 1; x.horas += t.tipoTurno.horas; if (t.estado === 'reemplazo') x.reemplazos += 1; }
    mapa.set(t.personalId, x);
  }
  return { anio: r.anio, mes: r.mes, filas: [...mapa.values()].sort((a, b) => a.personal.localeCompare(b.personal)) };
}
async function informeRotacion({ desde, hasta, limiteMeses } = {}) {
  const hoy = new Date(`${iso(new Date())}T00:00:00Z`);
  const d = desde ? fecha(desde, 'Desde') : new Date(Date.UTC(hoy.getUTCFullYear(), 0, 1));
  const h = hasta ? fecha(hasta, 'Hasta') : hoy;
  const movimientos = await listarRotaciones({ desde: iso(d), hasta: iso(h) });
  const matriz = new Map();
  const resumen = { ingresos: 0, bajas: 0, rotaciones: 0, asignaciones: 0 };
  for (const m of movimientos) {
    if (m.tipo === 'ingreso') resumen.ingresos += 1;
    else if (m.tipo === 'baja') resumen.bajas += 1;
    else if (m.tipo === 'asignacion') resumen.asignaciones += 1;
    else {
      resumen.rotaciones += 1;
      const k = `${m.origen || '—'} → ${m.destino || '—'}`;
      matriz.set(k, (matriz.get(k) || 0) + 1);
    }
  }
  const limite = Number(limiteMeses) > 0 ? Number(limiteMeses) : 24;
  const activos = await prisma.enfermera.findMany({ where: { estado: 'activo' }, include: { puestos: { where: { hasta: null }, include: { servicio: true, grupo: true } } } });
  const ultimos = await prisma.rotacionEnfermeria.groupBy({ by: ['personalId'], where: { destinoServicioId: { not: null } }, _max: { fecha: true } });
  const ult = new Map(ultimos.map((u) => [u.personalId, u._max.fecha]));
  const permanencia = activos.filter((p) => p.puestos.length).map((p) => {
    const desdeSrv = ult.get(p.id) || p.fechaIngreso;
    const meses = desdeSrv ? Math.floor(dias(hoy, desdeSrv) / 30.44) : null;
    return { personalId: p.id, personal: nombreCompleto(p), categoria: p.categoria, servicio: p.puestos[0].servicio.nombre, grupo: p.puestos[0].grupo?.codigo || '', desde: iso(desdeSrv), meses, excedeLimite: meses != null && meses >= limite };
  }).sort((a, b) => (b.meses ?? -1) - (a.meses ?? -1));
  return { desde: iso(d), hasta: iso(h), limiteMeses: limite, resumen, matriz: [...matriz.entries()].map(([ruta, cantidad]) => ({ ruta, cantidad })).sort((a, b) => b.cantidad - a.cantidad), movimientos, permanencia };
}

module.exports = {
  listarServicios, listarGrupos, listarTiposTurno, guardarServicio, actualizarGrupo,
  listarPersonal, crearPersonal, actualizarPersonal, darBaja,
  listarPuestos, crearPuesto, cerrarPuesto, rotar, listarRotaciones,
  listarNovedades, crearNovedad, eliminarNovedad,
  listarPermutas, solicitarPermuta, resolverPermuta, importarPlantilla,
  generarRol, obtenerRol, cambiarEstadoRol, editarTurno, sugerirReemplazos,
  informeTurnos, informeCobertura, informeHoras, informeRotacion,
  _internos: { aplicaPuesto, resumenTurnos, mod, dias }
};
