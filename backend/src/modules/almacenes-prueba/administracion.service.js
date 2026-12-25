const c = require('./comun');
const { FUNCIONES, RUTA_MODULO } = require('./acceso');
const solicitudes = require('./solicitudes.service');
const { DISPOSICIONES } = require('./vencidos.service');
const { productosDeGestion, mapProducto, enMinimo } = require('./inventario.service');
const { prisma, num, dia } = c;

// ── Funciones de las personas ────────────────────────────────────

async function listarFunciones() {
  const [usuarios, asignadas] = await Promise.all([
    prisma.usuario.findMany({
      where: { estado: 'activo' }, orderBy: [{ nombre: 'asc' }, { apellido: 'asc' }],
      select: { id: true, nombre: true, apellido: true, usuario: true, cargo: true, rol: { select: { nombre: true, codigo: true } } },
    }),
    prisma.alpFuncion.findMany(),
  ]);
  const porUsuario = new Map(asignadas.map((f) => [f.usuarioId, f]));
  return {
    funciones: Object.entries(FUNCIONES).map(([codigo, nombre]) => ({ codigo, nombre })),
    personas: usuarios.map((u) => ({
      id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim(), usuario: u.usuario, cargo: u.cargo, rol: u.rol.nombre, admin: u.rol.codigo === 'admin',
      funcion: porUsuario.get(u.id)?.funcion ?? null, puede_importar: porUsuario.get(u.id)?.puedeImportar ?? false,
    })),
  };
}

/**
 * Dar una función también da acceso al módulo; quitarla retira ese acceso (salvo el que tenga por su rol).
 * El acceso al módulo es por persona, no por sucursal: quitarla aquí también lo retira si tenía función en otra sucursal.
 */
async function asignarFuncion(usuarioId, { funcion, puede_importar: puedeImportar } = {}, autor) {
  const id = c.leerId(usuarioId);
  const elegida = funcion || null;
  if (elegida && !Object.hasOwn(FUNCIONES, elegida)) throw c.invalido('Selecciona una función válida.');
  await prisma.$transaction(async (tx) => {
    const persona = await tx.usuario.findUnique({ where: { id }, select: { nombre: true, apellido: true, rol: { select: { codigo: true } } } });
    if (!persona) throw c.noExiste('La cuenta no existe.');
    const data = { funcion: elegida, puedeImportar: puedeImportar === true };
    const previa = await tx.alpFuncion.findFirst({ where: { usuarioId: id } });
    if (previa) await tx.alpFuncion.update({ where: { id: previa.id }, data });
    else await tx.alpFuncion.create({ data: { usuarioId: id, ...data } });
    const { id: moduloId } = await tx.modulo.findFirst({ where: { ruta: RUTA_MODULO }, select: { id: true } });
    // Los administradores ya ven el módulo por su rol.
    const esAdmin = persona.rol.codigo === 'admin';
    if (!esAdmin && (elegida || data.puedeImportar)) {
      await tx.usuarioModulo.upsert({ where: { usuarioId_moduloId: { usuarioId: id, moduloId } }, create: { usuarioId: id, moduloId, permitido: true }, update: { permitido: true } });
    } else if (!esAdmin) await tx.usuarioModulo.deleteMany({ where: { usuarioId: id, moduloId, permitido: true } });
    await c.auditar(tx, autor, 'funcion_actualizada',
      `Asignó a ${persona.nombre} ${persona.apellido} la función ${elegida ? FUNCIONES[elegida] : 'ninguna'}${data.puedeImportar ? ', con permiso para importar' : ''}.`);
  }, c.OPCIONES_TX);
}

// ── Auditoría ────────────────────────────────────────────────────

async function listarAuditoria({ usuario } = {}) {
  const nombre = c.texto(usuario);
  const [filas, personas] = await Promise.all([
    prisma.alpAuditoria.findMany({ where: nombre ? { usuario: nombre } : {}, orderBy: { id: 'desc' }, take: 500 }),
    prisma.alpAuditoria.findMany({ distinct: ['usuario'], select: { usuario: true }, orderBy: { usuario: 'asc' } }),
  ]);
  return {
    registros: filas.map((f) => ({ id: f.id, fecha: f.creadoEn, usuario: f.usuario, accion: f.accion, detalle: f.detalle })),
    usuarios: personas.map((p) => p.usuario),
  };
}

// ── Contexto y avisos ────────────────────────────────────────────

async function avisosDe(acceso, ultima) {
  const { admin, funcion, usuario } = acceso;
  const avisos = [];
  const hoy = c.aFecha(c.hoyTexto());
  if (acceso.verInventario && ultima && !ultima.cerradaEn) {
    const bajos = (await productosDeGestion(ultima.anio, { stockMinimo: { not: null }, existencias: { some: { gestion: ultima.anio } } })).map(mapProducto).filter(enMinimo);
    bajos.forEach((p) => avisos.push({ tipo: 'reposicion', titulo: 'Existencia en mínimo o debajo', detalle: `${p.nombre} · quedan ${p.existencia} ${p.unidad} (mínimo ${p.stock_minimo}).`, ruta: 'productos' }));
  }
  if (admin || funcion === 'nacional') {
    const lotes = await prisma.alpLote.findMany({ where: { cantidad: { gt: 0 }, fechaVencimiento: { lt: hoy }, disposicion: { is: null } }, include: { producto: true }, orderBy: { fechaVencimiento: 'asc' } });
    lotes.forEach((l) => avisos.push({ tipo: 'vencido', titulo: 'Producto vencido · requiere disposición', detalle: `${l.producto.nombre} · lote ${l.codigoLote} · ${num(l.cantidad)} ${l.producto.unidad} · venció ${dia(l.fechaVencimiento)}.`, ruta: 'vencidos' }));
  }
  if (admin || funcion === 'almacen') {
    const pendientes = await prisma.alpDisposicion.findMany({ where: { estado: 'pendiente_accion' }, include: { lote: { include: { producto: true } } }, orderBy: { id: 'desc' } });
    pendientes.forEach((d) => avisos.push({ tipo: 'vencido', titulo: 'Oficina Nacional envió una disposición', detalle: `${d.lote.producto.nombre} · lote ${d.lote.codigoLote} · ${DISPOSICIONES[d.disposicion]}. ${d.observacionNacional}`, ruta: 'vencidos' }));
  }
  if (admin || funcion === 'nacional') {
    const informes = await prisma.alpDisposicion.findMany({ where: { estado: 'completada', ejecutadaEn: { gte: new Date(Date.now() - 30 * 86400000) } }, include: { lote: { include: { producto: true } } }, orderBy: { ejecutadaEn: 'desc' }, take: 20 });
    informes.forEach((d) => avisos.push({ tipo: 'informe', titulo: 'Almacenes devolvió informe de cumplimiento', detalle: `${d.lote.producto.nombre} · lote ${d.lote.codigoLote} · ${d.ejecutadaPor}: ${d.observacionAlmacen}`, ruta: 'vencidos' }));
  }
  if (acceso.verSolicitudes) {
    const where = admin ? { estado: { notIn: solicitudes.TERMINADAS } }
      : funcion === 'solicitante' ? { solicitanteId: usuario.id, estado: { in: solicitudes.POR_CORREGIR } }
        : { estado: { in: solicitudes.estadosDe(funcion) } };
    const filas = await prisma.alpSolicitud.findMany({ where, orderBy: { actualizadaEn: 'desc' }, take: 50 });
    filas.forEach((s) => avisos.push({ tipo: 'solicitud', titulo: `${solicitudes.referencia(s)} · ${solicitudes.ESTADOS[s.estado]}`, detalle: `${s.area} · ${s.solicitante}.`, ruta: `solicitudes/${s.id}` }));
  }
  return avisos;
}

async function contexto(anio, acceso) {
  const gestiones = await prisma.alpGestion.findMany({ orderBy: { anio: 'desc' } });
  const ultima = gestiones[0] ?? null;
  const activa = gestiones.find((g) => g.anio === Number(anio)) ?? ultima;
  const { usuario, ...permisos } = acceso;
  const avisos = await avisosDe(acceso, ultima);
  return {
    usuario: usuario.nombre, permisos: { ...permisos, funcion_texto: FUNCIONES[permisos.funcion] ?? null },
    gestiones: gestiones.map((g) => g.anio), gestion: activa?.anio ?? null,
    editable: Boolean(activa && activa === ultima && !activa.cerradaEn), avisos: avisos.slice(0, 40), total_avisos: avisos.length,
    pendientes: { solicitudes: avisos.filter((a) => a.tipo === 'solicitud').length, vencidos: avisos.filter((a) => a.tipo === 'vencido').length }, hoy: c.hoyTexto(),
  };
}

module.exports = { listarFunciones, asignarFuncion, listarAuditoria, contexto };
