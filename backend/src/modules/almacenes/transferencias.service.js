const crypto = require('crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');
const bitacora = require('./bitacora.service');

/**
 * Transferencias entre almacenes con flujo (ampliación del transfer-add.php del PHP):
 *
 *   pendiente ──despachar──► en_transito ──recibir──► completada
 *       │                         │
 *       └────────anular───────────┘   (en tránsito, anular devuelve el stock al origen)
 *
 *  - Al DESPACHAR sale el stock del origen (FIFO por vencimiento, sin lotes vencidos) y cada línea
 *    se reparte por los lotes consumidos. La mercadería queda «en tránsito»: ya no está en el origen
 *    y todavía no está en el destino.
 *  - Al RECIBIR entra al destino conservando lote, vencimiento, costo y proveedor. Se puede recibir
 *    menos de lo despachado: la diferencia queda registrada como faltante en esa línea.
 *  - «Directa» despacha y recibe en el mismo acto (el comportamiento del PHP original).
 *  - Todo cambio de estado es una transición atómica (updateMany condicionado al estado anterior),
 *    de modo que dos usuarios no pueden despachar o recibir dos veces la misma transferencia.
 */

const ESTADOS = ['pendiente', 'en_transito', 'completada', 'anulada'];

function codigoDe(id) {
  return `TRF-${new Date().getFullYear()}-${String(id).padStart(5, '0')}`;
}

function normalizarItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La transferencia debe tener al menos una línea');
  }
  // Une líneas repetidas del mismo medicamento para descontar una sola vez.
  const porMedicamento = new Map();
  for (const it of items) {
    const medId = Number(it.medicamentoId);
    const cantidad = Number(it.cantidad);
    if (!Number.isInteger(medId) || medId <= 0 || !Number.isInteger(cantidad) || cantidad <= 0) {
      throw new ApiError(400, 'datos_invalidos', 'Cada línea requiere medicamentoId y una cantidad entera mayor a cero');
    }
    porMedicamento.set(medId, (porMedicamento.get(medId) ?? 0) + cantidad);
  }
  return porMedicamento;
}

async function cargarCabecera(tx, id) {
  const c = await tx.transferenciaCabecera.findUnique({
    where: { id: Number(id) },
    include: { origen: true, destino: true, detalles: { orderBy: { id: 'asc' } } },
  });
  if (!c) throw new ApiError(404, 'transferencia_no_encontrada', 'La transferencia no existe');
  return c;
}

/** pendiente → en_transito: saca el stock del origen y reparte cada línea por lotes. */
async function despacharTx(tx, cab, usuario, actor) {
  const t = await tx.transferenciaCabecera.updateMany({
    where: { id: cab.id, estado: 'pendiente' },
    data: { estado: 'en_transito', despachadaEn: new Date(), despachadaPor: usuario },
  });
  if (t.count === 0) {
    throw new ApiError(409, 'estado_invalido', 'Solo una transferencia pendiente puede despacharse');
  }
  const despachado = [];
  for (const linea of cab.detalles.filter((d) => d.loteOrigenId === null)) {
    const consumidos = await stock.descontarFIFO(tx, {
      almacenId: cab.almacenOrigenId, medicamentoId: linea.medicamentoId, cantidad: linea.cantidad,
      tipo: 'transferencia_salida', documento: cab.codigo, usuario, observaciones: `Hacia ${cab.destino.nombre}`,
    });
    for (let i = 0; i < consumidos.length; i += 1) {
      const { lote, tomado } = consumidos[i];
      despachado.push({ medicamentoId: linea.medicamentoId, lote: lote.lote, cantidad: tomado });
      const datos = { loteOrigenId: lote.id, cantidad: tomado, costoUnitario: lote.costoUnitario };
      if (i === 0) {
        await tx.transferenciaDetalle.update({ where: { id: linea.id }, data: datos });
      } else {
        await tx.transferenciaDetalle.create({ data: { ...datos, cabeceraId: cab.id, medicamentoId: linea.medicamentoId } });
      }
    }
  }
  await bitacora.registrar(tx, {
    actor, usuario, accion: 'transferencia.despachar', entidad: 'transferencia', entidadId: cab.id, documento: cab.codigo, almacenId: cab.almacenOrigenId,
    resumen: `Transferencia ${cab.codigo} despachada: salieron ${despachado.reduce((s, x) => s + x.cantidad, 0)} unidad(es) de ${cab.origen.nombre} hacia ${cab.destino.nombre}`,
    datos: { origen: cab.origen.nombre, destino: cab.destino.nombre, lotes: despachado },
  });
}

/** en_transito → completada: mete al destino lo recibido (por defecto, todo lo despachado). */
async function recibirTx(tx, cab, usuario, recibidas = new Map(), actor) {
  const t = await tx.transferenciaCabecera.updateMany({
    where: { id: cab.id, estado: 'en_transito' },
    data: { estado: 'completada', recibidaEn: new Date(), recibidaPor: usuario },
  });
  if (t.count === 0) {
    throw new ApiError(409, 'estado_invalido', 'Solo una transferencia en tránsito puede recibirse');
  }
  const lineas = await tx.transferenciaDetalle.findMany({ where: { cabeceraId: cab.id }, orderBy: { id: 'asc' } });
  const recepcion = [];
  for (const d of lineas) {
    const recibida = recibidas.has(d.id) ? recibidas.get(d.id) : d.cantidad;
    if (!Number.isInteger(recibida) || recibida < 0 || recibida > d.cantidad) {
      throw new ApiError(400, 'datos_invalidos', `La cantidad recibida de la línea ${d.id} debe estar entre 0 y ${d.cantidad}`);
    }
    let loteDestinoId = null;
    if (recibida > 0) {
      const origen = await tx.loteAlmacen.findUnique({ where: { id: d.loteOrigenId } });
      const destino = await stock.ingresarLote(tx, {
        almacenId: cab.almacenDestinoId, medicamentoId: d.medicamentoId, lote: origen.lote, cantidad: recibida,
        fechaVencimiento: origen.fechaVencimiento, fechaFabricacion: origen.fechaFabricacion,
        costoUnitario: origen.costoUnitario, proveedorId: origen.proveedorId,
        tipo: 'transferencia_entrada', documento: cab.codigo, usuario,
        observaciones: `Desde ${cab.origen.nombre}${recibida < d.cantidad ? ` (faltan ${d.cantidad - recibida})` : ''}`,
      });
      loteDestinoId = destino.id;
    }
    await tx.transferenciaDetalle.update({ where: { id: d.id }, data: { cantidadRecibida: recibida, loteDestinoId } });
    recepcion.push({ medicamentoId: d.medicamentoId, despachado: d.cantidad, recibido: recibida, faltante: d.cantidad - recibida });
  }
  const faltante = recepcion.reduce((s, x) => s + x.faltante, 0);
  await bitacora.registrar(tx, {
    actor, usuario, accion: 'transferencia.recibir', entidad: 'transferencia', entidadId: cab.id, documento: cab.codigo, almacenId: cab.almacenDestinoId,
    resumen: `Transferencia ${cab.codigo} recibida en ${cab.destino.nombre}${faltante ? ` con ${faltante} unidad(es) faltante(s)` : ' completa'}`,
    datos: { origen: cab.origen.nombre, destino: cab.destino.nombre, lineas: recepcion },
  });
}

async function crear({ almacenOrigenId, almacenDestinoId, observaciones, items, directa = false, usuarioId }) {
  const origenId = Number(almacenOrigenId);
  const destinoId = Number(almacenDestinoId);
  if (!origenId || !destinoId) {
    throw new ApiError(400, 'datos_invalidos', 'Almacén origen y destino son obligatorios');
  }
  if (origenId === destinoId) {
    throw new ApiError(400, 'datos_invalidos', 'El almacén origen y destino no pueden ser iguales');
  }
  const porMedicamento = normalizarItems(items);
  const actor = bitacora.actor();
  const usuario = await stock.nombreUsuario(usuarioId);

  const id = await prisma.$transaction(async (tx) => {
    const almacenes = await tx.almacen.findMany({ where: { id: { in: [origenId, destinoId] } } });
    const origen = almacenes.find((a) => a.id === origenId);
    const destino = almacenes.find((a) => a.id === destinoId);
    if (!origen || !destino) throw new ApiError(404, 'almacen_no_encontrado', 'El almacén origen o destino no existe');
    if (!origen.activo || !destino.activo) throw new ApiError(409, 'almacen_inactivo', 'El almacén origen y destino deben estar activos');

    // Una solicitud imposible no debería nacer: se valida el stock utilizable actual del origen.
    // (Para una pendiente no se reserva: se vuelve a comprobar al despachar.)
    for (const [medicamentoId, cantidad] of porMedicamento) {
      const lotes = await tx.loteAlmacen.findMany({
        where: { almacenId: origenId, medicamentoId, existencia: { gt: 0 }, fechaVencimiento: { gte: stock.hoy() } },
      });
      const disponible = lotes.reduce((s, l) => s + l.existencia, 0);
      if (disponible < cantidad) {
        throw new ApiError(
          409, 'stock_insuficiente',
          `Stock insuficiente del medicamento #${medicamentoId} en ${origen.nombre}: disponible ${disponible}, solicitado ${cantidad} (los lotes vencidos no cuentan)`,
        );
      }
    }

    const cabecera = await tx.transferenciaCabecera.create({
      data: {
        codigo: `TMP-${crypto.randomUUID()}`, almacenOrigenId: origenId, almacenDestinoId: destinoId,
        usuario, observaciones: observaciones ?? '', estado: 'pendiente',
      },
    });
    const codigo = codigoDe(cabecera.id);
    await tx.transferenciaCabecera.update({ where: { id: cabecera.id }, data: { codigo } });
    for (const [medicamentoId, cantidad] of porMedicamento) {
      await tx.transferenciaDetalle.create({ data: { cabeceraId: cabecera.id, medicamentoId, cantidad } });
    }
    await bitacora.registrar(tx, {
      actor, usuario, accion: 'transferencia.crear', entidad: 'transferencia', entidadId: cabecera.id, documento: codigo, almacenId: origenId,
      resumen: `Transferencia ${codigo} creada de ${origen.nombre} a ${destino.nombre} (${porMedicamento.size} medicamento(s))${directa ? ', directa' : ''}`,
      datos: { origen: origen.nombre, destino: destino.nombre, directa: Boolean(directa), observaciones: observaciones ?? '', items: [...porMedicamento].map(([medicamentoId, cantidad]) => ({ medicamentoId, cantidad })) },
    });

    if (directa) {
      const completa = await cargarCabecera(tx, cabecera.id);
      await despacharTx(tx, completa, usuario, actor);
      await recibirTx(tx, await cargarCabecera(tx, cabecera.id), usuario, new Map(), actor);
    }
    return cabecera.id;
  }, { timeout: 30000 });

  return obtener(id);
}

async function despachar(id, usuarioId) {
  const actor = bitacora.actor();
  const usuario = await stock.nombreUsuario(usuarioId);
  await prisma.$transaction(async (tx) => {
    await despacharTx(tx, await cargarCabecera(tx, id), usuario, actor);
  }, { timeout: 30000 });
  return obtener(id);
}

/** @param recibidas lista opcional [{ trt_id, cantidad }]; las líneas no listadas se reciben completas. */
async function recibir(id, recibidas, usuarioId) {
  const actor = bitacora.actor();
  const usuario = await stock.nombreUsuario(usuarioId);
  const mapa = new Map();
  for (const r of Array.isArray(recibidas) ? recibidas : []) {
    mapa.set(Number(r.trt_id), Number(r.cantidad));
  }
  await prisma.$transaction(async (tx) => {
    await recibirTx(tx, await cargarCabecera(tx, id), usuario, mapa, actor);
  }, { timeout: 30000 });
  return obtener(id);
}

/** Anula una transferencia pendiente o en tránsito. En tránsito, el stock vuelve al lote de origen. */
async function anular(id, motivo, usuarioId) {
  if (!motivo || !String(motivo).trim()) {
    throw new ApiError(400, 'datos_invalidos', 'El motivo de la anulación es obligatorio');
  }
  const actor = bitacora.actor();
  const usuario = await stock.nombreUsuario(usuarioId);
  await prisma.$transaction(async (tx) => {
    const cab = await cargarCabecera(tx, id);
    if (!['pendiente', 'en_transito'].includes(cab.estado)) {
      throw new ApiError(409, 'estado_invalido', 'Solo se puede anular una transferencia pendiente o en tránsito');
    }
    const t = await tx.transferenciaCabecera.updateMany({
      where: { id: cab.id, estado: cab.estado },
      data: { estado: 'anulada', anuladaEn: new Date(), anuladaPor: usuario, motivoAnulacion: String(motivo).trim() },
    });
    if (t.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'El estado de la transferencia cambió; actualice e intente de nuevo');
    }
    if (cab.estado === 'en_transito') {
      for (const d of cab.detalles.filter((x) => x.loteOrigenId !== null)) {
        const lote = await tx.loteAlmacen.findUnique({ where: { id: d.loteOrigenId } });
        await stock.ingresarLote(tx, {
          almacenId: cab.almacenOrigenId, medicamentoId: d.medicamentoId, lote: lote.lote, cantidad: d.cantidad,
          fechaVencimiento: lote.fechaVencimiento, tipo: 'transferencia_anulacion', documento: cab.codigo, usuario,
          observaciones: `Anulada: ${String(motivo).trim()}`,
        });
      }
    }
    await bitacora.registrar(tx, {
      actor, usuario, accion: 'transferencia.anular', entidad: 'transferencia', entidadId: cab.id, documento: cab.codigo, almacenId: cab.almacenOrigenId,
      resumen: `Transferencia ${cab.codigo} anulada (estaba ${cab.estado === 'en_transito' ? 'en tránsito; el stock volvió al origen' : 'pendiente'}): ${String(motivo).trim()}`,
      datos: { estadoAnterior: cab.estado, motivo: String(motivo).trim() },
    });
  }, { timeout: 30000 });
  return obtener(id);
}

// ── Consultas ─────────────────────────────────────────────────────

function mapCabecera(c) {
  return {
    trc_id: c.id,
    trc_codigo: c.codigo,
    trc_fecha: c.fecha.toISOString(),
    trc_almacen_origen_id: c.almacenOrigenId,
    origen: c.origen?.nombre ?? null,
    trc_almacen_destino_id: c.almacenDestinoId,
    destino: c.destino?.nombre ?? null,
    trc_usuario: c.usuario,
    trc_observaciones: c.observaciones,
    trc_estado: c.estado,
    trc_despachada_en: c.despachadaEn ? c.despachadaEn.toISOString() : null,
    trc_despachada_por: c.despachadaPor,
    trc_recibida_en: c.recibidaEn ? c.recibidaEn.toISOString() : null,
    trc_recibida_por: c.recibidaPor,
    trc_anulada_en: c.anuladaEn ? c.anuladaEn.toISOString() : null,
    trc_anulada_por: c.anuladaPor,
    trc_motivo_anulacion: c.motivoAnulacion,
  };
}

async function listar({ almacenId, desde, hasta, estado } = {}) {
  if (estado && !ESTADOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS.join(', ')}`);
  }
  const where = {};
  if (estado) where.estado = estado;
  if (almacenId) {
    where.OR = [{ almacenOrigenId: Number(almacenId) }, { almacenDestinoId: Number(almacenId) }];
  }
  if (desde || hasta) {
    where.fecha = {};
    if (desde) where.fecha.gte = new Date(`${desde}T00:00:00.000Z`);
    if (hasta) where.fecha.lte = new Date(`${hasta}T23:59:59.999Z`);
  }
  const registros = await prisma.transferenciaCabecera.findMany({
    where, include: { origen: true, destino: true, detalles: true }, orderBy: { id: 'desc' },
  });
  return registros.map((c) => ({
    ...mapCabecera(c),
    lineas: new Set(c.detalles.map((d) => d.medicamentoId)).size,
    unidades: c.detalles.reduce((s, d) => s + d.cantidad, 0),
    faltantes: c.estado === 'completada' ? c.detalles.reduce((s, d) => s + (d.cantidad - d.cantidadRecibida), 0) : 0,
  }));
}

async function obtener(id) {
  const c = await prisma.transferenciaCabecera.findUnique({
    where: { id: Number(id) },
    include: { origen: true, destino: true, detalles: { include: { medicamento: true }, orderBy: { id: 'asc' } } },
  });
  if (!c) throw new ApiError(404, 'transferencia_no_encontrada', 'La transferencia no existe');

  const loteIds = c.detalles.map((d) => d.loteOrigenId).filter((x) => x !== null);
  const lotes = loteIds.length ? await prisma.loteAlmacen.findMany({ where: { id: { in: loteIds } } }) : [];
  const lotePorId = new Map(lotes.map((l) => [l.id, l]));

  return {
    ...mapCabecera(c),
    detalles: c.detalles.map((d) => {
      const lote = d.loteOrigenId !== null ? lotePorId.get(d.loteOrigenId) : undefined;
      const costo = Number(d.costoUnitario);
      return {
        trt_id: d.id,
        trt_medicamento_id: d.medicamentoId,
        medicamento: d.medicamento.nombreComercial,
        lote: lote?.lote ?? null,
        vencimiento: lote ? lote.fechaVencimiento.toISOString().slice(0, 10) : null,
        trt_cantidad: d.cantidad,
        trt_cantidad_recibida: d.cantidadRecibida,
        faltante: c.estado === 'completada' ? d.cantidad - d.cantidadRecibida : 0,
        trt_costo_unitario: costo,
        subtotal: Math.round(costo * d.cantidad * 100) / 100,
      };
    }),
  };
}

module.exports = { crear, despachar, recibir, anular, listar, obtener, ESTADOS };
