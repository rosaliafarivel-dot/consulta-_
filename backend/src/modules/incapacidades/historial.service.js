const ExcelJS = require('exceljs');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const POR_PAGINA = 50;
const MAXIMO_EXCEL = 5000;
const INFORME = 'informe_vigencia';
const RUTA_INFORME = 'POST /api/personas/informe-vigencia/correlativo';
const DIA = 86400000;
const ACCIONES = {
  crear: 'Creó el certificado', emitir: 'Emitió el certificado', imprimir: 'Imprimió el certificado',
  CORRECCION_JUSTIFICADA: 'Corrigió el certificado', presentar: 'Presentó el certificado',
  recibir: 'Recibió el certificado', validar: 'Inició la validación', observar: 'Observó el certificado',
  subsanar: 'Subsanó la observación', aprobar: 'Aprobó el certificado', registrar: 'Registró el certificado',
  comunicar: 'Comunicó al empleador', anular: 'Anuló el certificado', [INFORME]: 'Generó un informe de vigencia',
};

function fechaValida(valor, campo) {
  const fecha = new Date(`${valor}T00:00:00.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor ?? '')) || Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor) {
    throw new ApiError(400, 'fecha_invalida', `${campo} no es una fecha válida`);
  }
  return fecha;
}
const nombreCompleto = u => [u.nombre, u.apellido].map(v => String(v ?? '').trim()).filter(Boolean).join(' ');
const normal = v => String(v ?? '').trim().replace(/\s+/g, ' ');

/** El motivo de la acción. De una corrección solo sale la justificación: el resto guarda datos clínicos. */
function detalleDe(t) {
  if (t.accion !== 'CORRECCION_JUSTIFICADA') return t.observacion || null;
  try { return JSON.parse(t.observacion).justificacion || null; } catch { return null; }
}

/** La bitácora guarda la fecha en UTC y la hora en la de Bolivia (UTC-4). */
function instanteEvento(e) {
  const [hora, minuto] = e.hora.split(':').map(Number);
  return new Date(e.fecha.getTime() + (((hora + 4) % 24) * 60 + minuto) * 60000);
}

/** Valida los filtros y arma las condiciones que comparten el resumen y el detalle. */
async function preparar(filtro) {
  const desde = fechaValida(filtro.desde, 'Desde'), hasta = fechaValida(filtro.hasta, 'Hasta');
  if (hasta < desde) throw new ApiError(400, 'periodo_invalido', '«Hasta» debe ser igual o posterior a «Desde»');
  const accion = filtro.accion ? String(filtro.accion) : '';
  if (accion && !Object.hasOwn(ACCIONES, accion)) throw new ApiError(400, 'accion_invalida', 'Seleccione una acción válida');
  const usuario = normal(filtro.usuario);

  // Las acciones guardan el número del usuario; su nombre se toma de la cuenta.
  const [grupos, roles, autores] = await Promise.all([
    prisma.transicionIncapacidad.groupBy({ by: ['usuarioId'] }),
    prisma.rol.findMany({ select: { codigo: true, nombre: true } }),
    prisma.eventoTrazabilidad.groupBy({ by: ['usuario'], where: { accion: RUTA_INFORME } }),
  ]);
  const cuentas = await prisma.usuario.findMany({ where: { id: { in: grupos.map(g => g.usuarioId).filter(Boolean) } },
    select: { id: true, nombre: true, apellido: true, rol: { select: { nombre: true } } } });
  const repetidos = cuentas.map(u => normal(nombreCompleto(u))).filter((n, i, todos) => todos.indexOf(n) !== i);
  // Dos personas con el mismo nombre no se mezclan: se distinguen por su número.
  const nombres = new Map(cuentas.map(u => {
    const n = normal(nombreCompleto(u));
    return [u.id, repetidos.includes(n) ? `${n} (n.º ${u.id})` : n];
  }));
  const rolDe = new Map(cuentas.map(u => [nombres.get(u.id), u.rol?.nombre ?? null]));
  const nombreDe = t => nombres.get(t.usuarioId) || (t.usuarioId ? `Usuario n.º ${t.usuarioId}` : 'Usuario no identificado');
  const nombreRol = new Map(roles.map(r => [r.codigo, r.nombre]));

  const whereTransicion = {
    fechaHora: { gte: new Date(desde.getTime() + 4 * 3600000), lt: new Date(hasta.getTime() + DIA + 4 * 3600000) },
    ...(accion ? { accion } : {}),
    ...(usuario ? { OR: grupos.filter(g => nombreDe(g) === usuario).map(g => ({ usuarioId: g.usuarioId })) } : {}),
  };
  const variantes = autores.map(a => a.usuario).filter(u => normal(u) === usuario);
  const whereEvento = {
    accion: RUTA_INFORME,
    OR: [
      { fecha: { gte: desde, lte: hasta }, hora: { lt: '20:00' } },
      { fecha: { gte: new Date(desde.getTime() + DIA), lte: new Date(hasta.getTime() + DIA) }, hora: { gte: '20:00' } },
    ],
    ...(usuario ? { usuario: { in: variantes } } : {}),
  };
  const verTransiciones = accion !== INFORME, verInformes = !accion || accion === INFORME;
  return { whereTransicion, whereEvento, verTransiciones, verInformes, nombreDe, nombreRol, rolDe };
}

async function consultar(filtro, saltar, tomar) {
  const { whereTransicion, whereEvento, verTransiciones, verInformes, nombreDe, nombreRol } = await preparar(filtro);
  const limite = saltar + tomar;
  const [totalTransiciones, transiciones, totalInformes, informes] = await Promise.all([
    verTransiciones ? prisma.transicionIncapacidad.count({ where: whereTransicion }) : 0,
    verTransiciones ? prisma.transicionIncapacidad.findMany({
      where: whereTransicion, orderBy: [{ fechaHora: 'desc' }, { id: 'desc' }], take: limite,
      select: { id: true, accion: true, usuarioId: true, usuario: true, rol: true, observacion: true, fechaHora: true,
        certificado: { select: { numeroCertificado: true, persona: { select: { nombres: true, primerApellido: true, segundoApellido: true } } } } },
    }) : [],
    verInformes ? prisma.eventoTrazabilidad.count({ where: whereEvento }) : 0,
    verInformes ? prisma.eventoTrazabilidad.findMany({ where: whereEvento, orderBy: { id: 'desc' }, take: limite,
      select: { id: true, fecha: true, hora: true, usuario: true } }) : [],
  ]);

  const filas = [
    ...transiciones.map(t => ({
      id: `c${t.id}`, fechaHora: t.fechaHora, usuario: nombreDe(t), rol: nombreRol.get(t.rol) ?? t.rol ?? null,
      accion: ACCIONES[t.accion] ?? t.accion, certificado: t.certificado.numeroCertificado,
      asegurado: [t.certificado.persona.primerApellido, t.certificado.persona.segundoApellido, t.certificado.persona.nombres].filter(Boolean).join(' '),
      detalle: detalleDe(t),
    })),
    ...informes.map(e => ({ id: `i${e.id}`, fechaHora: instanteEvento(e), usuario: normal(e.usuario), rol: null,
      accion: ACCIONES[INFORME], certificado: null, asegurado: null, detalle: null })),
  ].sort((a, b) => b.fechaHora - a.fechaHora).slice(saltar, limite);

  return { filas, total: totalTransiciones + totalInformes, porPagina: POR_PAGINA };
}

/** Una fila por usuario: cuántas acciones hizo en el período y cuándo fue la última. */
async function listarUsuarios(filtro = {}) {
  const { whereTransicion, whereEvento, verTransiciones, verInformes, nombreDe, rolDe } = await preparar({ ...filtro, usuario: '' });
  const [transiciones, informes] = await Promise.all([
    verTransiciones ? prisma.transicionIncapacidad.groupBy({ by: ['usuarioId'], where: whereTransicion, _count: { _all: true }, _max: { fechaHora: true } }) : [],
    verInformes ? prisma.eventoTrazabilidad.groupBy({ by: ['usuario'], where: whereEvento, _count: { _all: true }, _max: { id: true } }) : [],
  ]);
  const ultimos = informes.length ? await prisma.eventoTrazabilidad.findMany({
    where: { id: { in: informes.map(i => i._max.id) } }, select: { id: true, fecha: true, hora: true },
  }) : [];
  const instantes = new Map(ultimos.map(e => [e.id, instanteEvento(e)]));
  const usuarios = new Map();
  const sumar = (usuario, total, ultima) => {
    const fila = usuarios.get(usuario) ?? { usuario, rol: rolDe.get(usuario) ?? null, total: 0, ultima };
    fila.total += total;
    if (ultima > fila.ultima) fila.ultima = ultima;
    usuarios.set(usuario, fila);
  };
  for (const t of transiciones) sumar(nombreDe(t), t._count._all, t._max.fechaHora);
  for (const i of informes) sumar(normal(i.usuario), i._count._all, instantes.get(i._max.id));
  return {
    usuarios: [...usuarios.values()].sort((a, b) => b.ultima - a.ultima),
    acciones: Object.entries(ACCIONES).map(([codigo, nombre]) => ({ codigo, nombre })),
  };
}

async function listar(filtro = {}) {
  const pagina = filtro.pagina === undefined ? 1 : Number(filtro.pagina);
  if (!Number.isInteger(pagina) || pagina < 1 || pagina > 1000) throw new ApiError(400, 'pagina_invalida', 'La página no es válida');
  return consultar(filtro, (pagina - 1) * POR_PAGINA, POR_PAGINA);
}

async function excel(filtro = {}) {
  const { filas, total } = await consultar(filtro, 0, MAXIMO_EXCEL);
  if (total > MAXIMO_EXCEL) throw new ApiError(400, 'historial_muy_grande', `Hay ${total} registros. Elija un período más corto (máximo ${MAXIMO_EXCEL}).`);
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Historial de actividad');
  hoja.columns = [['Fecha', 12], ['Hora', 8], ['Usuario', 30], ['Rol', 22], ['Qué hizo', 32], ['Certificado', 20], ['Asegurado', 36], ['Motivo', 50]]
    .map(([header, width]) => ({ header, width }));
  const zona = { timeZone: 'America/La_Paz' };
  for (const f of filas) {
    hoja.addRow([
      f.fechaHora.toLocaleDateString('es-BO', { ...zona, day: '2-digit', month: '2-digit', year: 'numeric' }),
      f.fechaHora.toLocaleTimeString('es-BO', { ...zona, hour: '2-digit', minute: '2-digit', hour12: false }),
      f.usuario, f.rol, f.accion, f.certificado, f.asegurado, f.detalle,
    ]);
  }
  hoja.getRow(1).font = { bold: true };
  hoja.views = [{ state: 'frozen', ySplit: 1 }];
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 8 } };
  return libro.xlsx.writeBuffer();
}

async function registrarImpresion(certificadoId, req) {
  const id = Number(certificadoId);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'datos_invalidos', 'El certificado no es válido');
  const certificado = await prisma.certificadoIncapacidad.findUnique({ where: { id }, select: { id: true, estado: true } });
  if (!certificado) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado de incapacidad');
  if (['BORRADOR', 'ANULADA'].includes(certificado.estado)) throw new ApiError(409, 'certificado_no_imprimible', 'Este certificado no se puede imprimir');
  await prisma.transicionIncapacidad.create({ data: {
    certificadoId: id, accion: 'imprimir', estadoAnterior: certificado.estado, estadoNuevo: certificado.estado,
    usuarioId: req.usuario.id, usuario: req.usuario.nombre ?? 'Usuario del sistema', rol: req.usuario.rolCodigo ?? null, ip: req.ip ?? null,
  } });
}

module.exports = { listar, listarUsuarios, excel, registrarImpresion };
