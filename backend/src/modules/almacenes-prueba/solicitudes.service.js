const { createHash } = require('crypto');
const c = require('./comun');
const formato = require('./formato-solicitud');
const { tieneFuncion } = require('./acceso');
const { sqlDeRegistro } = require('../../middleware/sql-sede');
const { prisma, num, dia } = c;

const ESTADOS = {
  pendiente_jefe_medico: 'Pendiente del jefe médico',
  verificacion_almacen: 'Pendiente de verificación de almacén',
  pendiente_ajuste: 'Requiere ajuste del área solicitante',
  pendiente_correccion: 'Devuelta para corrección',
  pendiente_administrador: 'Pendiente del administrador aprobador',
  pendiente_jefe: 'Pendiente del jefe aprobador',
  autorizada_entrega: 'Autorizada · pendiente de entrega',
  entregada: 'Entregada',
  rechazada: 'Rechazada',
  cancelada: 'Cancelada por el área solicitante',
};
/** Función que atiende cada estado. */
const ATIENDE = {
  pendiente_jefe_medico: 'jefe_medico',
  verificacion_almacen: 'almacen',
  pendiente_administrador: 'administrador_solicitudes',
  pendiente_jefe: 'jefe',
  autorizada_entrega: 'almacen',
};
const TRAS_APROBAR = {
  pendiente_jefe_medico: 'verificacion_almacen',
  pendiente_administrador: 'pendiente_jefe',
  pendiente_jefe: 'autorizada_entrega',
};
const POR_CORREGIR = ['pendiente_ajuste', 'pendiente_correccion'];
const TERMINADAS = ['entregada', 'rechazada', 'cancelada'];
const DE_REVISION = ['aprobar', 'verificar', 'devolver', 'rechazar', 'entregar'];

const prohibido = (mensaje) => new c.ApiError(403, 'no_autorizado', mensaje);
const referencia = (s) => `SOL-${s.gestion}-${String(s.id).padStart(6, '0')}`;
const estadosDe = (funcion) => Object.keys(ATIENDE).filter((e) => ATIENDE[e] === funcion);

const puedeVer = (s, acceso) => acceso.admin || s.solicitanteId === acceso.usuario.id
  || tieneFuncion(acceso.funcion, ATIENDE[s.estado]);
/** Quien pidió no atiende su propio pedido, salvo con la función de prueba «todas». */
const leToca = (s, acceso) => Boolean(ATIENDE[s.estado]) && tieneFuncion(acceso.funcion, ATIENDE[s.estado])
  && (acceso.funcion === 'todas' || s.solicitanteId !== acceso.usuario.id);

function mapSolicitud(s, acceso) {
  return {
    id: s.id, referencia: referencia(s), area: s.area, solicitante: s.solicitante, gestion: s.gestion, fecha: dia(s.fechaSolicitud), estado: s.estado,
    estado_texto: ESTADOS[s.estado], justificacion: s.justificacion, creada_en: s.creadaEn, actualizada_en: s.actualizadaEn,
    atender: leToca(s, acceso),
  };
}

async function listar(acceso) {
  const where = acceso.admin ? {} : { OR: [{ solicitanteId: acceso.usuario.id }, { estado: { in: estadosDe(acceso.funcion) } }] };
  const filas = await prisma.alpSolicitud.findMany({ where, orderBy: { id: 'desc' }, take: 300 });
  return filas.map((s) => mapSolicitud(s, acceso));
}

async function obtener(idPedido, acceso) {
  const s = await prisma.alpSolicitud.findUnique({
    where: { id: c.leerId(idPedido) },
    include: {
      items: { include: { producto: true } }, eventos: { orderBy: { id: 'asc' } },
      archivo: { select: { nombre: true, cargadoEn: true } },
    },
  });
  if (!s) throw c.noExiste('La solicitud no existe.');
  if (!puedeVer(s, acceso)) throw prohibido('Esta solicitud no está en su etapa.');
  const propia = s.solicitanteId === acceso.usuario.id;
  return {
    ...mapSolicitud(s, acceso), propia,
    puede_corregir: propia && POR_CORREGIR.includes(s.estado),
    puede_cancelar: propia && ![...TERMINADAS, 'autorizada_entrega'].includes(s.estado),
    archivo: s.archivo ? { nombre: s.archivo.nombre, cargado_en: s.archivo.cargadoEn } : null,
    items: s.items.map((i) => ({
      producto_id: i.productoId, codigo: i.producto.codigo, nombre: i.producto.nombre, unidad: i.producto.unidad, partida: i.producto.partida,
      cantidad: num(i.cantidadSolicitada), verificada: num(i.cantidadVerificada), entregada: num(i.cantidadEntregada), observacion: i.observacion ?? '',
    })).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    eventos: s.eventos.map((e) => ({ id: e.id, usuario: e.usuario, etapa: e.etapa, accion: e.accion, observacion: e.observacion, fecha: e.creadoEn })),
  };
}

const catalogo = () => prisma.alpProducto.findMany({
  select: { id: true, codigo: true, nombre: true, unidad: true, partida: true }, orderBy: { nombre: 'asc' },
});

async function archivo(idPedido, acceso) {
  const s = await prisma.alpSolicitud.findUnique({ where: { id: c.leerId(idPedido) }, include: { archivo: true } });
  if (!s?.archivo) throw c.noExiste('La solicitud no tiene archivo.');
  if (!puedeVer(s, acceso)) throw prohibido('Esta solicitud no está en su etapa.');
  return s.archivo;
}

/** Valida el pedido, venga del formulario o del Excel oficial. */
async function prepararPedido(db, datos, contenidoExcel, gestion) {
  const productos = await db.alpProducto.findMany({ select: { id: true, codigo: true, nombre: true, unidad: true, partida: true } });
  const pedido = contenidoExcel ? formato.leer(contenidoExcel, productos) : datos ?? {};
  const area = String(pedido.area ?? '').trim();
  if (!area || area.length > 191) throw c.invalido('Completa la unidad solicitante (máximo 191 caracteres).');
  const fecha = c.leerFecha(pedido.fecha, 'Indica una fecha válida para la solicitud.');
  if (fecha.getUTCFullYear() !== gestion) throw c.invalido(`La fecha de solicitud debe corresponder a la gestión ${gestion}.`);
  if (dia(fecha) > c.hoyTexto()) throw c.invalido('La fecha de solicitud no puede ser futura.');
  const lineas = Array.isArray(pedido.lineas) ? pedido.lineas : [];
  if (!lineas.length) throw c.invalido('Agrega al menos un producto con su cantidad.');
  if (lineas.length > formato.MAXIMO_ITEMS) throw c.invalido(`La solicitud permite hasta ${formato.MAXIMO_ITEMS} productos.`);
  const porId = new Map(productos.map((p) => [p.id, p]));
  const vistos = new Set();
  const items = lineas.map((linea) => {
    const producto = porId.get(Number(linea?.producto_id));
    if (!producto) throw c.invalido('Selecciona productos válidos del catálogo.');
    if (vistos.has(producto.id)) throw c.invalido('El mismo producto aparece más de una vez; combina las cantidades.');
    vistos.add(producto.id);
    const cantidad = c.leerNumero(linea.cantidad, 'La cantidad solicitada');
    if (cantidad.lte(0)) throw c.invalido('Las cantidades deben ser mayores que cero.');
    const observacion = String(linea.observacion ?? '').trim();
    if (observacion.length > 500) throw c.invalido('La observación de cada producto no puede superar los 500 caracteres.');
    return { ...producto, cantidad: cantidad.toNumber(), observacion };
  });
  return { area, fecha, items };
}

async function registrarEvento(tx, s, usuario, etapa, accion, observacion = '') {
  await tx.alpSolicitudEvento.create({ data: {
    solicitudId: s.id, usuarioId: usuario.id, usuario: usuario.nombre, etapa, accion, observacion: observacion.slice(0, 1000),
  } });
  await c.auditar(tx, usuario, `solicitud_${accion}`, `Solicitud ${referencia(s)}: ${observacion || accion}`);
}

async function guardarContenido(tx, s, { area, fecha, items }, solicitante) {
  for (const i of items) {
    await tx.alpSolicitudItem.create({ data: { solicitudId: s.id, productoId: i.id, cantidadSolicitada: i.cantidad, observacion: i.observacion || null } });
  }
  await guardarArchivo(tx, s, { area, fecha, items, solicitante });
}

async function guardarArchivo(tx, s, datos) {
  const contenido = await formato.generar({ referencia: referencia(s), ...datos });
  const data = { nombre: `${referencia(s)}.xlsx`, sha256: createHash('sha256').update(contenido).digest('hex'), contenido, cargadoEn: new Date() };
  const previo = await tx.alpSolicitudArchivo.findFirst({ where: { solicitudId: s.id }, select: { id: true } });
  if (previo) await tx.alpSolicitudArchivo.update({ where: { id: previo.id }, data });
  else await tx.alpSolicitudArchivo.create({ data: { solicitudId: s.id, ...data } });
}

async function crear(anio, datos, contenidoExcel, acceso) {
  if (!acceso.solicitar) throw prohibido('Solo el Área Solicitante puede crear solicitudes.');
  const gestion = await c.resolverGestion(anio);
  return prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    const pedido = await prepararPedido(tx, datos, contenidoExcel, gestion);
    const s = await tx.alpSolicitud.create({ data: {
      solicitanteId: acceso.usuario.id, solicitante: acceso.usuario.nombre, area: pedido.area, gestion, fechaSolicitud: pedido.fecha,
      justificacion: 'Solicitud ingresada mediante el formulario oficial de pedido de materiales.', estado: 'pendiente_jefe_medico',
    } });
    await guardarContenido(tx, s, pedido, acceso.usuario.nombre);
    await registrarEvento(tx, s, acceso.usuario, 'solicitante', 'enviada', 'Solicitud enviada a revisión del jefe médico.');
    return { id: s.id, mensaje: 'Solicitud enviada al jefe médico para revisión.' };
  }, c.OPCIONES_TX);
}

// ── Acciones de cada etapa ───────────────────────────────────────

const cambiarEstado = (tx, s, estado) => tx.alpSolicitud.update({ where: { id: s.id }, data: { estado } });

async function aprobar(tx, s, acceso, nota) {
  const siguiente = TRAS_APROBAR[s.estado];
  if (!siguiente) throw c.conflicto('Esta etapa no se aprueba.');
  const reenvio = await tx.alpSolicitudEvento.findFirst({ where: { solicitudId: s.id, accion: 'reenviada' }, orderBy: { id: 'desc' } });
  const firmada = await tx.alpSolicitudEvento.findFirst({
    where: { solicitudId: s.id, accion: 'aprobada', usuarioId: acceso.usuario.id, id: { gt: reenvio?.id ?? 0 } },
  });
  if (firmada && acceso.funcion !== 'todas') throw c.conflicto('Una misma persona no puede firmar más de una aprobación de esta solicitud.');
  await cambiarEstado(tx, s, siguiente);
  await registrarEvento(tx, s, acceso.usuario, ATIENDE[s.estado], 'aprobada', nota || 'Aprobación registrada.');
  return `Solicitud aprobada. Estado: ${ESTADOS[siguiente]}.`;
}

async function verificar(tx, s, acceso, nota) {
  if (s.estado !== 'verificacion_almacen') throw c.conflicto('La solicitud no está en verificación.');
  const items = await tx.alpSolicitudItem.findMany({ where: { solicitudId: s.id } });
  let falta = false;
  for (const item of items) {
    const disponible = (await c.lotesVigentes(tx, item.productoId)).reduce((suma, l) => suma.plus(l.cantidad), c.CERO);
    await tx.alpSolicitudItem.update({ where: { id: item.id }, data: { cantidadVerificada: disponible } });
    if (disponible.lt(item.cantidadSolicitada)) falta = true;
  }
  await cambiarEstado(tx, s, falta ? 'pendiente_ajuste' : 'pendiente_administrador');
  await registrarEvento(tx, s, acceso.usuario, 'almacen', 'existencias_verificadas', nota || (falta
    ? 'Existencia vigente insuficiente; ajustar cantidades antes de reiniciar las aprobaciones.'
    : 'Existencia vigente suficiente al momento de la verificación.'));
  return falta ? 'La solicitud requiere ajustar cantidades según las existencias vigentes.' : 'Existencias suficientes. La solicitud pasó al administrador aprobador.';
}

async function devolver(tx, s, acceso, nota) {
  if (!TRAS_APROBAR[s.estado]) throw c.conflicto('Esta etapa no permite devolver la solicitud.');
  await cambiarEstado(tx, s, 'pendiente_correccion');
  await registrarEvento(tx, s, acceso.usuario, ATIENDE[s.estado], 'devuelta', nota);
  return 'Solicitud devuelta al área solicitante para corrección.';
}

async function rechazar(tx, s, acceso, nota) {
  if (!TRAS_APROBAR[s.estado]) throw c.conflicto('Esta etapa no permite rechazar la solicitud.');
  await cambiarEstado(tx, s, 'rechazada');
  await registrarEvento(tx, s, acceso.usuario, ATIENDE[s.estado], 'rechazada', nota);
  return 'Solicitud rechazada. El motivo quedó en el historial.';
}

async function cancelar(tx, s, acceso, nota) {
  if ([...TERMINADAS, 'autorizada_entrega'].includes(s.estado)) throw c.conflicto('La solicitud ya no se puede cancelar.');
  await cambiarEstado(tx, s, 'cancelada');
  await registrarEvento(tx, s, acceso.usuario, 'solicitante', 'cancelada', nota);
  return 'Solicitud cancelada; quedó registrada en el historial.';
}

async function reenviar(tx, s, acceso, _nota, datos, contenidoExcel) {
  if (!POR_CORREGIR.includes(s.estado)) throw c.conflicto('La solicitud no está devuelta para corregir.');
  await c.exigirGestionAbierta(tx, s.gestion);
  const pedido = await prepararPedido(tx, datos, contenidoExcel, s.gestion);
  if (s.estado === 'pendiente_ajuste') {
    const verificados = await tx.alpSolicitudItem.findMany({ where: { solicitudId: s.id } });
    const limites = new Map(verificados.map((i) => [i.productoId, num(i.cantidadVerificada) ?? 0]));
    if (pedido.items.some((i) => !limites.has(i.id) || i.cantidad > limites.get(i.id))) {
      throw c.conflicto('Alguna cantidad supera la existencia que verificó almacén, o agregaste un producto que no se verificó. Ajusta antes de reenviar.');
    }
  }
  await tx.alpSolicitudItem.deleteMany({ where: { solicitudId: s.id } });
  await guardarContenido(tx, s, pedido, acceso.usuario.nombre);
  await tx.alpSolicitud.update({ where: { id: s.id }, data: {
    area: pedido.area, solicitante: acceso.usuario.nombre, fechaSolicitud: pedido.fecha, estado: 'pendiente_jefe_medico',
    justificacion: 'Solicitud corregida mediante el formulario oficial de pedido de materiales.',
  } });
  await registrarEvento(tx, s, acceso.usuario, 'solicitante', 'reenviada', 'Solicitud corregida y reenviada al jefe médico.');
  return 'Solicitud corregida y reenviada al inicio de las aprobaciones.';
}

async function entregar(tx, s, acceso, nota) {
  if (s.estado !== 'autorizada_entrega') throw c.conflicto('La solicitud todavía no está autorizada para entrega.');
  await c.exigirGestionAbierta(tx, s.gestion);
  const hoy = c.hoyTexto();
  if (Number(hoy.slice(0, 4)) !== s.gestion) throw c.conflicto('La fecha de entrega debe corresponder a la gestión de la solicitud.');
  // Siempre en el mismo orden, para que dos entregas simultáneas no se bloqueen entre sí.
  const items = await tx.alpSolicitudItem.findMany({ where: { solicitudId: s.id }, orderBy: { productoId: 'asc' }, include: { producto: true } });
  const repartos = [];
  for (const item of items) {
    await c.bloquearProducto(tx, item.productoId);
    const reparto = c.repartirLotes(await c.lotesVigentes(tx, item.productoId), item.cantidadSolicitada);
    if (reparto.falta.gt(0)) {
      await cambiarEstado(tx, s, 'verificacion_almacen');
      await registrarEvento(tx, s, acceso.usuario, 'almacen', 'revalidacion_necesaria', 'El stock vigente cambió después de la aprobación; se requiere una nueva verificación.');
      return 'La existencia cambió desde la verificación. La solicitud volvió a almacén y no se descontó stock.';
    }
    repartos.push({ item, partes: reparto.partes });
  }
  for (const { item, partes } of repartos) {
    await c.registrarSalida(tx, {
      productoId: item.productoId, gestion: s.gestion, partes, referencia: referencia(s), destino: s.area,
      observacion: `Entrega aprobada por solicitud ${referencia(s)}.`, fecha: c.aFecha(hoy), usuario: acceso.usuario,
    });
    await tx.alpSolicitudItem.update({ where: { id: item.id }, data: { cantidadEntregada: item.cantidadSolicitada } });
  }
  await guardarArchivo(tx, s, {
    area: s.area, solicitante: s.solicitante, fecha: s.fechaSolicitud,
    items: [...items].sort((a, b) => a.id - b.id).map((i) => ({
      codigo: i.producto.codigo, nombre: i.producto.nombre, unidad: i.producto.unidad, partida: i.producto.partida,
      cantidad: num(i.cantidadSolicitada), cantidad_entregada: num(i.cantidadSolicitada), observacion: i.observacion ?? '',
    })),
  });
  await cambiarEstado(tx, s, 'entregada');
  await registrarEvento(tx, s, acceso.usuario, 'almacen', 'entregada', nota || 'Entrega confirmada; salidas registradas en inventario y Kardex.');
  return 'Entrega registrada. Se actualizaron las existencias, los lotes y el Kardex.';
}

const ACCIONES = { aprobar, verificar, devolver, rechazar, entregar, cancelar, reenviar };

async function ejecutar(idPedido, accion, { observacion, pedido } = {}, contenidoExcel, acceso) {
  const id = c.leerId(idPedido);
  const operacion = Object.hasOwn(ACCIONES, accion) ? ACCIONES[accion] : null;
  if (!operacion) throw c.invalido('Acción no reconocida.');
  const nota = String(observacion ?? '').trim();
  if (nota.length > 1000) throw c.invalido('La observación no puede superar los 1000 caracteres.');
  if (['devolver', 'rechazar', 'cancelar'].includes(accion) && nota.length < 4) throw c.invalido('Explica el motivo (al menos 4 letras).');
  const mensaje = await prisma.$transaction(async (tx) => {
    await sqlDeRegistro(tx, 'alpSolicitud', { id }, () => tx.$queryRaw`SELECT 1 FROM "alp_solicitudes" WHERE "als_id" = ${id} FOR UPDATE`);
    const s = await tx.alpSolicitud.findUnique({ where: { id } });
    if (!s) throw c.noExiste('La solicitud no existe.');
    if (DE_REVISION.includes(accion)) {
      if (!ATIENDE[s.estado] || !tieneFuncion(acceso.funcion, ATIENDE[s.estado])) throw prohibido('Esta solicitud no está en su etapa.');
      if (!leToca(s, acceso)) throw c.conflicto('Quien solicitó el producto no puede revisar, aprobar ni entregar su propia solicitud.');
    } else if (s.solicitanteId !== acceso.usuario.id) throw prohibido('Solo quien hizo la solicitud puede corregirla o cancelarla.');
    return operacion(tx, s, acceso, nota, pedido, contenidoExcel);
  }, c.OPCIONES_TX);
  return { mensaje };
}

module.exports = { ESTADOS, ATIENDE, POR_CORREGIR, TERMINADAS, estadosDe, referencia, listar, obtener, catalogo, archivo, crear, ejecutar };
