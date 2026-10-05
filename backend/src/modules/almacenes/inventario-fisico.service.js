const crypto = require('crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');

/**
 * Toma de inventario físico de un almacén (control básico en una bodega farmacéutica):
 *
 *   abierto ──cerrar──► cerrado         (abierto ──anular──► anulado, sin mover stock)
 *
 *  - ABRIR congela la existencia del sistema por lote (los lotes con saldo; se puede limitar a un
 *    medicamento). Con `ciego` el contador NO ve esa cifra mientras cuenta, así no se «acomoda» el conteo.
 *  - CONTAR guarda lo contado por lote (editable hasta cerrar).
 *  - CERRAR convierte cada diferencia (contado − existencia congelada) en un ajuste de kardex con el
 *    código del inventario como documento. Los lotes sin contar no se tocan y se informan.
 *    Los movimientos hechos DURANTE el conteo se respetan: el ajuste es la diferencia, no «pisar» el saldo.
 *  - Un almacén solo puede tener un inventario abierto a la vez (también lo garantiza un índice en la BD).
 */

const ESTADOS = ['abierto', 'cerrado', 'anulado'];
const redondear = (n) => Math.round(n * 100) / 100;

async function abrir({ almacenId, medicamentoId, ciego = false, observaciones, usuarioId }) {
  const almId = Number(almacenId);
  if (!almId) throw new ApiError(400, 'datos_invalidos', 'El almacén es obligatorio');
  const usuario = await stock.nombreUsuario(usuarioId);

  const id = await prisma.$transaction(async (tx) => {
    const almacen = await tx.almacen.findUnique({ where: { id: almId } });
    if (!almacen) throw new ApiError(404, 'almacen_no_encontrado', 'El almacén no existe');

    const abierto = await tx.inventarioFisicoCabecera.findFirst({ where: { almacenId: almId, estado: 'abierto' } });
    if (abierto) {
      throw new ApiError(409, 'inventario_abierto', `El almacén ya tiene el inventario ${abierto.codigo} abierto; ciérrelo o anúlelo primero`);
    }

    const where = { almacenId: almId, existencia: { gt: 0 } };
    if (medicamentoId) where.medicamentoId = Number(medicamentoId);
    const lotes = await tx.loteAlmacen.findMany({ where, orderBy: [{ medicamentoId: 'asc' }, { fechaVencimiento: 'asc' }, { id: 'asc' }] });
    if (lotes.length === 0) {
      throw new ApiError(409, 'sin_stock', 'No hay lotes con existencia para inventariar con ese criterio');
    }

    const cabecera = await tx.inventarioFisicoCabecera.create({
      data: { codigo: `TMP-${crypto.randomUUID()}`, almacenId: almId, ciego: ciego === true, observaciones: observaciones ?? '', usuario },
    });
    await tx.inventarioFisicoCabecera.update({
      where: { id: cabecera.id }, data: { codigo: `INV-${new Date().getFullYear()}-${String(cabecera.id).padStart(5, '0')}` },
    });
    await tx.inventarioFisicoDetalle.createMany({
      data: lotes.map((l) => ({
        cabeceraId: cabecera.id, loteId: l.id, medicamentoId: l.medicamentoId,
        existenciaSistema: l.existencia, costoUnitario: l.costoUnitario,
      })),
    });
    return cabecera.id;
  }, { timeout: 30000 });

  return obtener(id);
}

/** Guarda los conteos de varias líneas. `cantidad: null` o '' deja la línea «sin contar». */
async function registrarConteos(id, items, usuarioId) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'No hay conteos para guardar');
  }
  const limpios = items.map((it) => {
    const sinContar = it.cantidad === null || it.cantidad === undefined || it.cantidad === '';
    const cantidad = sinContar ? null : Number(it.cantidad);
    if (!Number.isInteger(Number(it.ifd_id))) throw new ApiError(400, 'datos_invalidos', 'Cada conteo requiere ifd_id');
    if (!sinContar && (!Number.isInteger(cantidad) || cantidad < 0)) {
      throw new ApiError(400, 'datos_invalidos', 'Las cantidades contadas deben ser enteros mayores o iguales a cero');
    }
    return { id: Number(it.ifd_id), cantidad, observaciones: it.observaciones };
  });
  await stock.nombreUsuario(usuarioId); // valida que el usuario exista; el registro lo deja el cierre

  await prisma.$transaction(async (tx) => {
    const cab = await tx.inventarioFisicoCabecera.findUnique({ where: { id: Number(id) } });
    if (!cab) throw new ApiError(404, 'inventario_no_encontrado', 'El inventario no existe');
    if (cab.estado !== 'abierto') throw new ApiError(409, 'estado_invalido', 'Solo un inventario abierto admite conteos');
    for (const c of limpios) {
      const r = await tx.inventarioFisicoDetalle.updateMany({
        where: { id: c.id, cabeceraId: cab.id },
        data: { existenciaContada: c.cantidad, ...(c.observaciones !== undefined ? { observaciones: String(c.observaciones) } : {}) },
      });
      if (r.count === 0) throw new ApiError(404, 'linea_no_encontrada', `La línea ${c.id} no pertenece a este inventario`);
    }
  });
  return obtener(id);
}

/** Calcula diferencias y valor de un conjunto de líneas. */
function resumir(detalles) {
  const r = { lineas: detalles.length, contadas: 0, sin_contar: 0, con_diferencia: 0, faltante_unidades: 0, sobrante_unidades: 0, valor_faltante: 0, valor_sobrante: 0 };
  for (const d of detalles) {
    if (d.existenciaContada === null || d.existenciaContada === undefined) { r.sin_contar += 1; continue; }
    r.contadas += 1;
    const dif = d.existenciaContada - d.existenciaSistema;
    if (dif === 0) continue;
    r.con_diferencia += 1;
    if (dif < 0) { r.faltante_unidades += -dif; r.valor_faltante += -dif * Number(d.costoUnitario); }
    else { r.sobrante_unidades += dif; r.valor_sobrante += dif * Number(d.costoUnitario); }
  }
  r.valor_faltante = redondear(r.valor_faltante);
  r.valor_sobrante = redondear(r.valor_sobrante);
  return r;
}

async function cerrar(id, usuarioId) {
  const usuario = await stock.nombreUsuario(usuarioId);
  await prisma.$transaction(async (tx) => {
    const cab = await tx.inventarioFisicoCabecera.findUnique({ where: { id: Number(id) }, include: { detalles: { orderBy: { id: 'asc' } } } });
    if (!cab) throw new ApiError(404, 'inventario_no_encontrado', 'El inventario no existe');
    if (cab.estado !== 'abierto') throw new ApiError(409, 'estado_invalido', 'Solo un inventario abierto puede cerrarse');
    if (!cab.detalles.some((d) => d.existenciaContada !== null)) {
      throw new ApiError(409, 'sin_conteos', 'No se ha registrado ningún conteo');
    }

    const t = await tx.inventarioFisicoCabecera.updateMany({
      where: { id: cab.id, estado: 'abierto' }, data: { estado: 'cerrado', cerradoEn: new Date(), cerradoPor: usuario },
    });
    if (t.count === 0) throw new ApiError(409, 'estado_invalido', 'El inventario ya fue cerrado o anulado');

    for (const d of cab.detalles) {
      if (d.existenciaContada === null) continue;
      const dif = d.existenciaContada - d.existenciaSistema;
      if (dif === 0) continue;
      const lote = await tx.loteAlmacen.findUnique({ where: { id: d.loteId } });
      const observaciones = `Inventario físico: contado ${d.existenciaContada}, sistema ${d.existenciaSistema}${d.observaciones ? ` — ${d.observaciones}` : ''}`;
      if (dif > 0) {
        await stock.ingresarLote(tx, {
          almacenId: cab.almacenId, medicamentoId: d.medicamentoId, lote: lote.lote, cantidad: dif,
          fechaVencimiento: lote.fechaVencimiento, tipo: 'ajuste_entrada', documento: cab.codigo, usuario, observaciones,
        });
      } else {
        await stock.descontarFIFO(tx, {
          almacenId: cab.almacenId, medicamentoId: d.medicamentoId, cantidad: -dif, lote: lote.lote,
          tipo: 'ajuste_salida', documento: cab.codigo, usuario, observaciones, incluirVencidos: true,
        });
      }
    }
  }, { timeout: 60000 });
  return obtener(id);
}

async function anular(id, motivo, usuarioId) {
  if (!motivo || !String(motivo).trim()) throw new ApiError(400, 'datos_invalidos', 'El motivo de la anulación es obligatorio');
  const usuario = await stock.nombreUsuario(usuarioId);
  const r = await prisma.inventarioFisicoCabecera.updateMany({
    where: { id: Number(id), estado: 'abierto' },
    data: { estado: 'anulado', cerradoEn: new Date(), cerradoPor: usuario, observaciones: `ANULADO: ${String(motivo).trim()}` },
  });
  if (r.count === 0) {
    const existe = await prisma.inventarioFisicoCabecera.findUnique({ where: { id: Number(id) } });
    if (!existe) throw new ApiError(404, 'inventario_no_encontrado', 'El inventario no existe');
    throw new ApiError(409, 'estado_invalido', 'Solo un inventario abierto puede anularse');
  }
  return obtener(id);
}

// ── Consultas ─────────────────────────────────────────────────────

function mapCabecera(c, detalles) {
  return {
    ifc_id: c.id, ifc_codigo: c.codigo, ifc_fecha: c.fecha.toISOString(), ifc_almacen_id: c.almacenId,
    almacen: c.almacen?.nombre ?? null, ifc_estado: c.estado, ifc_ciego: c.ciego,
    ifc_observaciones: c.observaciones, ifc_usuario: c.usuario,
    ifc_cerrado_en: c.cerradoEn ? c.cerradoEn.toISOString() : null, ifc_cerrado_por: c.cerradoPor,
    resumen: resumir(detalles),
  };
}

async function listar({ almacenId, estado } = {}) {
  if (estado && !ESTADOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS.join(', ')}`);
  }
  const where = {};
  if (almacenId) where.almacenId = Number(almacenId);
  if (estado) where.estado = estado;
  const registros = await prisma.inventarioFisicoCabecera.findMany({ where, include: { almacen: true, detalles: true }, orderBy: { id: 'desc' } });
  return registros.map((c) => {
    const m = mapCabecera(c, c.detalles);
    // En un conteo ciego abierto no se adelantan diferencias en el listado.
    if (c.ciego && c.estado === 'abierto') m.resumen = { ...m.resumen, con_diferencia: null, faltante_unidades: null, sobrante_unidades: null, valor_faltante: null, valor_sobrante: null };
    return m;
  });
}

async function obtener(id) {
  const c = await prisma.inventarioFisicoCabecera.findUnique({
    where: { id: Number(id) },
    include: { almacen: true, detalles: { include: { medicamento: true, lote: true }, orderBy: [{ medicamentoId: 'asc' }, { id: 'asc' }] } },
  });
  if (!c) throw new ApiError(404, 'inventario_no_encontrado', 'El inventario no existe');
  const oculto = c.ciego && c.estado === 'abierto';
  const cab = mapCabecera(c, c.detalles);
  if (oculto) cab.resumen = { ...cab.resumen, con_diferencia: null, faltante_unidades: null, sobrante_unidades: null, valor_faltante: null, valor_sobrante: null };
  return {
    ...cab,
    detalles: c.detalles.map((d) => {
      const contada = d.existenciaContada;
      const dif = contada === null ? null : contada - d.existenciaSistema;
      return {
        ifd_id: d.id, ifd_lote_id: d.loteId, ifd_medicamento_id: d.medicamentoId,
        medicamento: d.medicamento.nombreComercial, medicamento_codigo: d.medicamento.codigo,
        lote: d.lote.lote, vencimiento: d.lote.fechaVencimiento.toISOString().slice(0, 10), rack: d.lote.ubicacionRack,
        ifd_existencia_sistema: oculto ? null : d.existenciaSistema,
        ifd_existencia_contada: contada,
        diferencia: oculto ? null : dif,
        valor_diferencia: oculto || dif === null ? null : redondear(dif * Number(d.costoUnitario)),
        ifd_observaciones: d.observaciones,
      };
    }),
  };
}

module.exports = { abrir, registrarConteos, cerrar, anular, listar, obtener, ESTADOS };
