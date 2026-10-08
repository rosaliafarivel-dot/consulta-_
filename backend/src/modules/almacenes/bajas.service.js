const crypto = require('crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');
const bitacora = require('./bitacora.service');

/**
 * Bajas de stock: documento formal (acta) que retira lotes del almacén por vencimiento,
 * deterioro, pérdida, etc. Descuenta los lotes indicados (incluso vencidos), deja kardex
 * con el motivo y conserva el costo para valorizar la pérdida.
 * `incluirVencidos` arma la baja con TODOS los lotes vencidos con saldo del almacén.
 */

const MOTIVOS = {
  vencido: 'Vencimiento',
  deterioro: 'Deterioro o daño',
  perdida: 'Pérdida o extravío',
  robo: 'Robo',
  devolucion_proveedor: 'Devolución al proveedor',
  otro: 'Otro',
};

const redondear = (n) => Math.round(n * 100) / 100;

async function crear({ almacenId, motivo, observaciones, items, incluirVencidos = false, usuarioId }) {
  const almId = Number(almacenId);
  if (!almId) throw new ApiError(400, 'datos_invalidos', 'El almacén es obligatorio');
  const motivoFinal = incluirVencidos && !motivo ? 'vencido' : motivo;
  if (!Object.keys(MOTIVOS).includes(motivoFinal)) {
    throw new ApiError(400, 'motivo_invalido', `motivo debe ser uno de: ${Object.keys(MOTIVOS).join(', ')}`);
  }
  if (motivoFinal === 'otro' && !String(observaciones ?? '').trim()) {
    throw new ApiError(400, 'datos_invalidos', 'Con motivo «otro» las observaciones son obligatorias');
  }
  const actor = bitacora.actor();
  const usuario = await stock.nombreUsuario(usuarioId);

  const id = await prisma.$transaction(async (tx) => {
    const almacen = await tx.almacen.findUnique({ where: { id: almId } });
    if (!almacen) throw new ApiError(404, 'almacen_no_encontrado', 'El almacén no existe');

    // lote → cantidad a retirar
    const retiros = new Map();
    if (incluirVencidos) {
      const vencidos = await tx.loteAlmacen.findMany({
        where: { almacenId: almId, existencia: { gt: 0 }, fechaVencimiento: { lt: stock.hoy() } },
      });
      for (const l of vencidos) retiros.set(l.id, l.existencia);
    }
    for (const it of Array.isArray(items) ? items : []) {
      const loteId = Number(it.loteId);
      const cantidad = Number(it.cantidad);
      if (!Number.isInteger(loteId) || loteId <= 0 || !Number.isInteger(cantidad) || cantidad <= 0) {
        throw new ApiError(400, 'datos_invalidos', 'Cada línea requiere loteId y una cantidad entera mayor a cero');
      }
      retiros.set(loteId, incluirVencidos && retiros.has(loteId) ? retiros.get(loteId) : (retiros.get(loteId) ?? 0) + cantidad);
    }
    if (retiros.size === 0) {
      throw new ApiError(400, 'datos_invalidos', incluirVencidos ? 'El almacén no tiene lotes vencidos con saldo' : 'La baja debe tener al menos una línea');
    }

    const cabecera = await tx.bajaCabecera.create({
      data: { codigo: `TMP-${crypto.randomUUID()}`, almacenId: almId, motivo: motivoFinal, observaciones: observaciones ?? '', usuario },
    });
    const codigo = `BAJ-${new Date().getFullYear()}-${String(cabecera.id).padStart(5, '0')}`;
    await tx.bajaCabecera.update({ where: { id: cabecera.id }, data: { codigo } });

    const retirado = [];
    for (const [loteId, cantidad] of retiros) {
      const lote = await tx.loteAlmacen.findUnique({ where: { id: loteId } });
      if (!lote || lote.almacenId !== almId) {
        throw new ApiError(404, 'lote_no_encontrado', `El lote #${loteId} no existe en este almacén`);
      }
      if (cantidad > lote.existencia) {
        throw new ApiError(409, 'stock_insuficiente', `El lote ${lote.lote} tiene ${lote.existencia} unidades y se pidió dar de baja ${cantidad}`);
      }
      await stock.descontarFIFO(tx, {
        almacenId: almId, medicamentoId: lote.medicamentoId, cantidad, lote: lote.lote, tipo: 'baja',
        documento: codigo, usuario, observaciones: MOTIVOS[motivoFinal], incluirVencidos: true,
      });
      await tx.bajaDetalle.create({
        data: { cabeceraId: cabecera.id, medicamentoId: lote.medicamentoId, loteId: lote.id, cantidad, costoUnitario: lote.costoUnitario },
      });
      retirado.push({ loteId: lote.id, lote: lote.lote, medicamentoId: lote.medicamentoId, cantidad, costoUnitario: Number(lote.costoUnitario) });
    }
    const unidades = retirado.reduce((s, x) => s + x.cantidad, 0);
    const valor = redondear(retirado.reduce((s, x) => s + x.cantidad * x.costoUnitario, 0));
    await bitacora.registrar(tx, {
      actor, usuario, accion: 'baja.crear', entidad: 'baja', entidadId: cabecera.id, documento: codigo, almacenId: almId,
      resumen: `Baja ${codigo} en ${almacen.nombre}: ${unidades} unidad(es), valor ${valor.toFixed(2)}, motivo ${MOTIVOS[motivoFinal]}`,
      datos: { motivo: motivoFinal, observaciones: observaciones ?? '', todosLosVencidos: incluirVencidos === true, valor, lotes: retirado },
    });
    return cabecera.id;
  }, { timeout: 30000 });

  return obtener(id);
}

function mapCabecera(c, detalles) {
  const unidades = detalles.reduce((s, d) => s + d.cantidad, 0);
  const valor = redondear(detalles.reduce((s, d) => s + Number(d.costoUnitario) * d.cantidad, 0));
  return {
    baj_id: c.id,
    baj_codigo: c.codigo,
    baj_fecha: c.fecha.toISOString(),
    baj_almacen_id: c.almacenId,
    almacen: c.almacen?.nombre ?? null,
    baj_motivo: c.motivo,
    motivo_label: MOTIVOS[c.motivo] ?? c.motivo,
    baj_observaciones: c.observaciones,
    baj_usuario: c.usuario,
    lineas: detalles.length,
    unidades,
    valor,
  };
}

async function listar({ almacenId, motivo, desde, hasta } = {}) {
  const where = {};
  if (almacenId) where.almacenId = Number(almacenId);
  if (motivo) where.motivo = motivo;
  if (desde || hasta) {
    where.fecha = {};
    if (desde) where.fecha.gte = new Date(`${desde}T00:00:00.000Z`);
    if (hasta) where.fecha.lte = new Date(`${hasta}T23:59:59.999Z`);
  }
  const bajas = await prisma.bajaCabecera.findMany({ where, include: { almacen: true, detalles: true }, orderBy: { id: 'desc' } });
  return bajas.map((b) => mapCabecera(b, b.detalles));
}

async function obtener(id) {
  const b = await prisma.bajaCabecera.findUnique({
    where: { id: Number(id) },
    include: { almacen: true, detalles: { include: { medicamento: true, lote: true }, orderBy: { id: 'asc' } } },
  });
  if (!b) throw new ApiError(404, 'baja_no_encontrada', 'La baja no existe');
  return {
    ...mapCabecera(b, b.detalles),
    detalles: b.detalles.map((d) => ({
      bjd_id: d.id,
      bjd_medicamento_id: d.medicamentoId,
      medicamento: d.medicamento.nombreComercial,
      lote: d.lote.lote,
      vencimiento: d.lote.fechaVencimiento.toISOString().slice(0, 10),
      bjd_cantidad: d.cantidad,
      bjd_costo_unitario: Number(d.costoUnitario),
      subtotal: redondear(Number(d.costoUnitario) * d.cantidad),
    })),
  };
}

module.exports = { crear, listar, obtener, MOTIVOS };
