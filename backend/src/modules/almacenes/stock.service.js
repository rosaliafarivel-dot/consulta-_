const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const bitacora = require('./bitacora.service');

/**
 * Stock real de los almacenes: existencias por lote, kardex y ajustes.
 *
 * Reglas (heredadas del módulo PHP «nsiaf», con las correcciones que allí faltaban):
 *  - La salida consume por FIFO de vencimiento (el lote que vence antes sale primero).
 *  - Nunca se despachan lotes vencidos (salvo `incluirVencidos`, p. ej. para una baja).
 *  - Cada entrada/salida deja un renglón en el kardex (`MovimientoAlmacen`).
 *  - Todo ocurre dentro de la transacción del llamador: si algo falla, no queda
 *    ningún lote descontado a medias (en el PHP los lotes se descontaban antes de
 *    abrir la transacción y un error posterior dejaba el stock mal).
 */

const TIPOS_ENTRADA = ['ingreso', 'transferencia_entrada', 'transferencia_anulacion', 'ajuste_entrada'];
const TIPOS_SALIDA = ['remision', 'transferencia_salida', 'baja', 'ajuste_salida'];
const DIAS_POR_VENCER_DEFECTO = 90;
const ZONA_HORARIA = 'America/La_Paz';

/** Fecha de hoy (Bolivia) como Date a medianoche UTC, comparable con columnas @db.Date. */
function hoy() {
  const iso = new Date().toLocaleDateString('en-CA', { timeZone: ZONA_HORARIA });
  return new Date(`${iso}T00:00:00.000Z`);
}

function sumarDias(fecha, dias) {
  const d = new Date(fecha.getTime());
  d.setUTCDate(d.getUTCDate() + dias);
  return d;
}

function aFechaISO(fecha) {
  return fecha.toISOString().slice(0, 10);
}

function diasEntre(desde, hasta) {
  return Math.round((hasta.getTime() - desde.getTime()) / 86400000);
}

function entero(valor, campo) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un entero mayor a cero`);
  }
  return n;
}

async function nombreUsuario(usuarioId) {
  if (!usuarioId) return '';
  const u = await prisma.usuario.findUnique({ where: { id: Number(usuarioId) } });
  return u ? `${u.nombre} ${u.apellido}`.trim() : `usuario#${usuarioId}`;
}

// ── Helpers transaccionales (reciben `tx`) ────────────────────────────

async function registrarMovimiento(tx, { almacenId, medicamentoId, loteId, tipo, cantidad, saldoLote, documento, usuario, observaciones }) {
  return tx.movimientoAlmacen.create({
    data: {
      almacenId,
      medicamentoId,
      loteId: loteId ?? null,
      tipo,
      cantidad,
      saldoLote,
      documento: documento ?? '',
      usuario: usuario ?? '',
      observaciones: observaciones ?? '',
    },
  });
}

/**
 * Suma `cantidad` al lote (almacén, medicamento, lote), creándolo si no existe,
 * y deja el movimiento en el kardex. Devuelve el lote resultante.
 */
async function ingresarLote(tx, {
  almacenId, medicamentoId, lote, cantidad, fechaVencimiento, costoUnitario = 0,
  fechaFabricacion = null, ubicacionRack = '', proveedorId = null, ingresoDetalleId = null,
  tipo = 'ingreso', documento = '', usuario = '', observaciones = '',
}) {
  const cant = entero(cantidad, 'cantidad');
  if (!TIPOS_ENTRADA.includes(tipo)) {
    throw new ApiError(400, 'tipo_invalido', `tipo de entrada inválido: ${tipo}`);
  }
  if (!lote) {
    throw new ApiError(400, 'datos_invalidos', 'El lote es obligatorio');
  }
  const vence = fechaVencimiento instanceof Date ? fechaVencimiento : new Date(fechaVencimiento);
  if (Number.isNaN(vence.getTime())) {
    throw new ApiError(400, 'datos_invalidos', 'fechaVencimiento inválida');
  }

  const existente = await tx.loteAlmacen.findFirst({ where: { almacenId, medicamentoId, lote } });
  let resultado;
  if (existente) {
    if (aFechaISO(existente.fechaVencimiento) !== aFechaISO(vence)) {
      throw new ApiError(
        409, 'lote_conflicto',
        `El lote ${lote} ya existe en este almacén con otra fecha de vencimiento (${aFechaISO(existente.fechaVencimiento)})`,
      );
    }
    resultado = await tx.loteAlmacen.update({
      where: { id: existente.id },
      data: { existencia: { increment: cant }, cantidadInicial: { increment: cant } },
    });
  } else {
    resultado = await tx.loteAlmacen.create({
      data: {
        almacenId, medicamentoId, proveedorId, ingresoDetalleId, lote,
        cantidadInicial: cant, existencia: cant, costoUnitario,
        fechaFabricacion: fechaFabricacion ? new Date(fechaFabricacion) : null,
        fechaVencimiento: vence, ubicacionRack,
      },
    });
  }

  await registrarMovimiento(tx, {
    almacenId, medicamentoId, loteId: resultado.id, tipo, cantidad: cant,
    saldoLote: resultado.existencia, documento, usuario, observaciones,
  });
  return resultado;
}

/**
 * Descuenta `cantidad` del almacén por FIFO de vencimiento (o de un lote concreto
 * si se pasa `lote`). Devuelve los lotes consumidos: [{ lote, tomado, saldo }].
 * Lanza 409 `stock_insuficiente` si no alcanza, y la transacción del llamador se revierte.
 */
async function descontarFIFO(tx, {
  almacenId, medicamentoId, cantidad, lote = null, tipo = 'remision',
  documento = '', usuario = '', observaciones = '', incluirVencidos = false,
}) {
  const pedido = entero(cantidad, 'cantidad');
  if (!TIPOS_SALIDA.includes(tipo)) {
    throw new ApiError(400, 'tipo_invalido', `tipo de salida inválido: ${tipo}`);
  }

  const where = { almacenId, medicamentoId, existencia: { gt: 0 } };
  if (lote) where.lote = lote;
  if (!incluirVencidos) where.fechaVencimiento = { gte: hoy() };

  const lotes = await tx.loteAlmacen.findMany({ where, include: { proveedor: true }, orderBy: [{ fechaVencimiento: 'asc' }, { id: 'asc' }] });
  const disponible = lotes.reduce((s, l) => s + l.existencia, 0);
  if (disponible < pedido) {
    throw new ApiError(
      409, 'stock_insuficiente',
      `Stock insuficiente del medicamento #${medicamentoId}${lote ? ` (lote ${lote})` : ''} en el almacén #${almacenId}: `
      + `disponible ${disponible}, solicitado ${pedido}${incluirVencidos ? '' : ' (los lotes vencidos no cuentan)'}`,
    );
  }

  const consumidos = [];
  let restante = pedido;
  for (const l of lotes) {
    if (restante <= 0) break;
    const tomado = Math.min(l.existencia, restante);
    // Descuento condicional: si otro proceso vació el lote entre la lectura y aquí, no baja de cero.
    const r = await tx.loteAlmacen.updateMany({
      where: { id: l.id, existencia: { gte: tomado } },
      data: { existencia: { decrement: tomado } },
    });
    if (r.count === 0) {
      throw new ApiError(409, 'stock_concurrente', 'El stock cambió mientras se procesaba la operación; reintente');
    }
    const saldo = l.existencia - tomado;
    await registrarMovimiento(tx, {
      almacenId, medicamentoId, loteId: l.id, tipo, cantidad: tomado, saldoLote: saldo,
      documento, usuario, observaciones,
    });
    consumidos.push({ lote: l, tomado, saldo });
    restante -= tomado;
  }
  return consumidos;
}

// ── Consultas ─────────────────────────────────────────────────────

function estadoLote(fechaVencimiento, referencia, dias = DIAS_POR_VENCER_DEFECTO) {
  if (fechaVencimiento < referencia) return 'vencido';
  if (fechaVencimiento <= sumarDias(referencia, dias)) return 'por_vencer';
  return 'vigente';
}

function mapLote(l, referencia) {
  const costo = Number(l.costoUnitario);
  return {
    lta_id: l.id,
    lta_almacen_id: l.almacenId,
    almacen: l.almacen?.nombre ?? null,
    lta_medicamento_id: l.medicamentoId,
    medicamento: l.medicamento?.nombreComercial ?? null,
    medicamento_codigo: l.medicamento?.codigo ?? null,
    proveedor: l.proveedor?.nombre ?? null,
    lta_lote: l.lote,
    lta_cantidad_inicial: l.cantidadInicial,
    lta_existencia: l.existencia,
    lta_costo_unitario: costo,
    valor: Math.round(costo * l.existencia * 100) / 100,
    lta_fecha_fabricacion: l.fechaFabricacion ? aFechaISO(l.fechaFabricacion) : null,
    lta_fecha_vencimiento: aFechaISO(l.fechaVencimiento),
    dias_para_vencer: diasEntre(referencia, l.fechaVencimiento),
    estado: estadoLote(l.fechaVencimiento, referencia),
    lta_ubicacion_rack: l.ubicacionRack,
  };
}

const INCLUDE_LOTE = { almacen: true, medicamento: true, proveedor: true };

async function listarStock({ almacenId, medicamentoId, busqueda, incluirAgotados = false } = {}) {
  const where = {};
  if (almacenId) where.almacenId = Number(almacenId);
  if (medicamentoId) where.medicamentoId = Number(medicamentoId);
  if (!incluirAgotados) where.existencia = { gt: 0 };
  if (busqueda) {
    where.medicamento = {
      OR: [
        { nombreComercial: { contains: String(busqueda), mode: 'insensitive' } },
        { principioActivo: { contains: String(busqueda), mode: 'insensitive' } },
        { codigo: { contains: String(busqueda), mode: 'insensitive' } },
      ],
    };
  }
  const ref = hoy();
  const lotes = await prisma.loteAlmacen.findMany({
    where, include: INCLUDE_LOTE,
    orderBy: [{ almacenId: 'asc' }, { medicamentoId: 'asc' }, { fechaVencimiento: 'asc' }],
  });
  return lotes.map((l) => mapLote(l, ref));
}

async function resumen({ almacenId } = {}) {
  const where = { existencia: { gt: 0 } };
  if (almacenId) where.almacenId = Number(almacenId);
  const ref = hoy();
  const lotes = await prisma.loteAlmacen.findMany({ where });
  const r = {
    unidades: 0, valor_total: 0, lotes: lotes.length,
    medicamentos: new Set(lotes.map((l) => l.medicamentoId)).size,
    lotes_vencidos: 0, unidades_vencidas: 0, valor_vencido: 0,
    lotes_por_vencer: 0, unidades_por_vencer: 0, valor_por_vencer: 0,
  };
  for (const l of lotes) {
    const valor = Number(l.costoUnitario) * l.existencia;
    r.unidades += l.existencia;
    r.valor_total += valor;
    const est = estadoLote(l.fechaVencimiento, ref);
    if (est === 'vencido') { r.lotes_vencidos += 1; r.unidades_vencidas += l.existencia; r.valor_vencido += valor; }
    if (est === 'por_vencer') { r.lotes_por_vencer += 1; r.unidades_por_vencer += l.existencia; r.valor_por_vencer += valor; }
  }
  for (const k of ['valor_total', 'valor_vencido', 'valor_por_vencer']) r[k] = Math.round(r[k] * 100) / 100;
  r.bajo_minimo = (await reposicion({ almacenId })).length;
  r.transferencias_en_transito = await prisma.transferenciaCabecera.count({
    where: { estado: 'en_transito', ...(almacenId ? { almacenDestinoId: Number(almacenId) } : {}) },
  });
  return r;
}

/**
 * Consulta rápida por código (equivale a qr-api.php del PHP). Acepta:
 *  - el contenido de la etiqueta QR de un lote:  LOTE:<id>
 *  - el código del lote (el impreso en el envase)
 *  - el código del medicamento
 * Devuelve los lotes con saldo en orden FIFO, el total y el próximo vencimiento.
 */
async function buscarPorCodigo({ codigo, almacenId } = {}) {
  const texto = String(codigo ?? '').trim();
  if (!texto) throw new ApiError(400, 'datos_invalidos', 'El código es obligatorio');
  const porQr = /^LOTE:(\d+)$/i.exec(texto);
  const filtroAlmacen = almacenId ? { almacenId: Number(almacenId) } : {};
  const ref = hoy();

  let where;
  let tipo;
  if (porQr) {
    where = { id: Number(porQr[1]), ...filtroAlmacen };
    tipo = 'lote';
  } else {
    where = {
      ...filtroAlmacen,
      OR: [
        { lote: { equals: texto, mode: 'insensitive' } },
        { medicamento: { codigo: { equals: texto, mode: 'insensitive' } } },
      ],
    };
  }
  const lotes = await prisma.loteAlmacen.findMany({
    where, include: INCLUDE_LOTE, orderBy: [{ fechaVencimiento: 'asc' }, { id: 'asc' }],
  });
  if (!porQr) tipo = lotes.length && lotes.every((l) => l.lote.toLowerCase() === texto.toLowerCase()) ? 'lote' : 'medicamento';
  if (lotes.length === 0) throw new ApiError(404, 'codigo_no_encontrado', `No se encontró ningún lote ni medicamento con el código «${texto}»`);

  const filas = lotes.map((l) => mapLote(l, ref));
  const vigentes = filas.filter((f) => f.lta_existencia > 0 && f.estado !== 'vencido');
  return {
    tipo,
    codigo: texto,
    medicamento: filas[0].medicamento,
    medicamento_codigo: filas[0].medicamento_codigo,
    total_existencia: filas.reduce((s, f) => s + f.lta_existencia, 0),
    existencia_utilizable: vigentes.reduce((s, f) => s + f.lta_existencia, 0),
    proximo_vencimiento: vigentes.length ? vigentes[0].lta_fecha_vencimiento : null,
    lotes: filas,
  };
}

// ── Stock mínimo y reposición ─────────────────────────────────────

const mapMinimo = (m) => ({
  smn_id: m.id, smn_almacen_id: m.almacenId, almacen: m.almacen?.nombre ?? null,
  smn_medicamento_id: m.medicamentoId, medicamento: m.medicamento?.nombreComercial ?? null,
  medicamento_codigo: m.medicamento?.codigo ?? null, smn_minimo: m.minimo, smn_maximo: m.maximo,
});

async function listarMinimos({ almacenId } = {}) {
  const where = almacenId ? { almacenId: Number(almacenId) } : {};
  const filas = await prisma.stockMinimoAlmacen.findMany({
    where, include: { almacen: true, medicamento: true }, orderBy: [{ almacenId: 'asc' }, { medicamentoId: 'asc' }],
  });
  return filas.map(mapMinimo);
}

/** Crea o actualiza el mínimo/máximo de un medicamento en un almacén. */
async function guardarMinimo({ almacenId, medicamentoId, minimo, maximo }) {
  const min = Number(minimo);
  const max = maximo === undefined || maximo === null || maximo === '' ? null : Number(maximo);
  if (!Number(almacenId) || !Number(medicamentoId)) {
    throw new ApiError(400, 'datos_invalidos', 'almacenId y medicamentoId son requeridos');
  }
  if (!Number.isInteger(min) || min < 0) {
    throw new ApiError(400, 'datos_invalidos', 'smn_minimo debe ser un entero mayor o igual a cero');
  }
  if (max !== null && (!Number.isInteger(max) || max < min)) {
    throw new ApiError(400, 'datos_invalidos', 'smn_maximo debe ser un entero mayor o igual al mínimo');
  }
  const [almacen, medicamento] = await Promise.all([
    prisma.almacen.findUnique({ where: { id: Number(almacenId) } }),
    prisma.medicamento.findUnique({ where: { id: Number(medicamentoId) } }),
  ]);
  if (!almacen) throw new ApiError(404, 'almacen_no_encontrado', 'El almacén no existe');
  if (!medicamento) throw new ApiError(404, 'medicamento_no_encontrado', 'El medicamento no existe');
  const actor = bitacora.actor();
  const previo = await prisma.stockMinimoAlmacen.findUnique({
    where: { almacenId_medicamentoId: { almacenId: almacen.id, medicamentoId: medicamento.id } },
  });
  const registro = await prisma.stockMinimoAlmacen.upsert({
    where: { almacenId_medicamentoId: { almacenId: almacen.id, medicamentoId: medicamento.id } },
    create: { almacenId: almacen.id, medicamentoId: medicamento.id, minimo: min, maximo: max },
    update: { minimo: min, maximo: max },
    include: { almacen: true, medicamento: true },
  });
  await bitacora.registrar(prisma, {
    actor, accion: 'stock.minimo_guardar', entidad: 'minimo', entidadId: registro.id, documento: medicamento.codigo, almacenId: almacen.id,
    resumen: `Mínimo de ${medicamento.nombreComercial} en ${almacen.nombre}: ${previo ? `${previo.minimo} → ${min}` : `definido en ${min}`}${max !== null ? ` (máximo ${max})` : ''}`,
    datos: { medicamentoId: medicamento.id, antes: previo ? { minimo: previo.minimo, maximo: previo.maximo } : null, despues: { minimo: min, maximo: max } },
  });
  return mapMinimo(registro);
}

async function eliminarMinimo(id) {
  const existe = await prisma.stockMinimoAlmacen.findUnique({ where: { id: Number(id) } });
  if (!existe) throw new ApiError(404, 'minimo_no_encontrado', 'El registro no existe');
  const actor = bitacora.actor();
  await prisma.stockMinimoAlmacen.delete({ where: { id: existe.id } });
  await bitacora.registrar(prisma, {
    actor, accion: 'stock.minimo_eliminar', entidad: 'minimo', entidadId: existe.id, almacenId: existe.almacenId,
    resumen: `Mínimo eliminado (medicamento #${existe.medicamentoId}, era ${existe.minimo})`,
    datos: { medicamentoId: existe.medicamentoId, minimo: existe.minimo, maximo: existe.maximo },
  });
}

/**
 * Medicamentos cuyo stock UTILIZABLE (sin lotes vencidos) está por debajo del mínimo del almacén.
 * Sugiere reponer hasta el máximo (o el doble del mínimo si no hay máximo) y, para ayudar a decidir,
 * indica cuánto hay disponible en los almacenes centrales y cuál tiene más.
 */
async function reposicion({ almacenId } = {}) {
  const where = almacenId ? { almacenId: Number(almacenId) } : {};
  const minimos = await prisma.stockMinimoAlmacen.findMany({ where, include: { almacen: true, medicamento: true } });
  if (minimos.length === 0) return [];

  const ref = hoy();
  const medIds = [...new Set(minimos.map((m) => m.medicamentoId))];
  const lotes = await prisma.loteAlmacen.findMany({
    where: { medicamentoId: { in: medIds }, existencia: { gt: 0 }, fechaVencimiento: { gte: ref } },
    include: { almacen: true },
  });
  const utilizable = (almId, medId) => lotes
    .filter((l) => l.almacenId === almId && l.medicamentoId === medId)
    .reduce((s, l) => s + l.existencia, 0);

  const filas = [];
  for (const m of minimos) {
    const actual = utilizable(m.almacenId, m.medicamentoId);
    if (actual >= m.minimo) continue;
    const objetivo = m.maximo ?? m.minimo * 2;
    const sugerida = Math.max(objetivo - actual, 1);
    const centrales = {};
    for (const l of lotes) {
      if (l.medicamentoId !== m.medicamentoId || l.almacenId === m.almacenId) continue;
      if (l.almacen.tipo !== 'central' || !l.almacen.activo) continue;
      centrales[l.almacenId] = centrales[l.almacenId] ?? { id: l.almacenId, nombre: l.almacen.nombre, disponible: 0 };
      centrales[l.almacenId].disponible += l.existencia;
    }
    const mejor = Object.values(centrales).sort((a, b) => b.disponible - a.disponible)[0] ?? null;
    filas.push({
      ...mapMinimo(m),
      existencia_utilizable: actual,
      faltante: m.minimo - actual,
      cantidad_sugerida: sugerida,
      sin_stock: actual === 0,
      origen_sugerido: mejor,
      cantidad_transferible: mejor ? Math.min(sugerida, mejor.disponible) : 0,
    });
  }
  return filas.sort((a, b) => (b.sin_stock - a.sin_stock) || (b.faltante - a.faltante));
}

/** Lotes vencidos o que vencen dentro de `dias` (equivale a expiryreport.php). */
async function reporteVencimientos({ dias = DIAS_POR_VENCER_DEFECTO, almacenId } = {}) {
  const d = Number(dias);
  if (!Number.isInteger(d) || d < 0 || d > 3650) {
    throw new ApiError(400, 'datos_invalidos', 'dias debe ser un entero entre 0 y 3650');
  }
  const ref = hoy();
  const where = { existencia: { gt: 0 }, fechaVencimiento: { lte: sumarDias(ref, d) } };
  if (almacenId) where.almacenId = Number(almacenId);
  const lotes = await prisma.loteAlmacen.findMany({ where, include: INCLUDE_LOTE, orderBy: { fechaVencimiento: 'asc' } });
  const filas = lotes.map((l) => ({ ...mapLote(l, ref), estado: estadoLote(l.fechaVencimiento, ref, d) }));
  return {
    dias: d,
    vencidos: filas.filter((f) => f.estado === 'vencido'),
    por_vencer: filas.filter((f) => f.estado === 'por_vencer'),
    valor_en_riesgo: Math.round(filas.reduce((s, f) => s + f.valor, 0) * 100) / 100,
  };
}

const ETIQUETA_TIPO = {
  ingreso: 'Ingreso',
  remision: 'Remisión',
  transferencia_entrada: 'Transferencia (entrada)',
  transferencia_salida: 'Transferencia (salida)',
  transferencia_anulacion: 'Transferencia anulada (devolución)',
  baja: 'Baja de stock',
  ajuste_entrada: 'Ajuste (entrada)',
  ajuste_salida: 'Ajuste (salida)',
};

/**
 * Kardex de un medicamento: movimientos en orden cronológico con saldo acumulado.
 * Si se filtra por almacén, el saldo es el de ese almacén; si no, el consolidado.
 */
async function kardex({ medicamentoId, almacenId, desde, hasta }) {
  if (!medicamentoId) throw new ApiError(400, 'datos_invalidos', 'medicamentoId es requerido');
  const medicamento = await prisma.medicamento.findUnique({ where: { id: Number(medicamentoId) } });
  if (!medicamento) throw new ApiError(404, 'medicamento_no_encontrado', 'El medicamento no existe');

  const where = { medicamentoId: Number(medicamentoId) };
  if (almacenId) where.almacenId = Number(almacenId);
  const movs = await prisma.movimientoAlmacen.findMany({
    where, include: { almacen: true, lote: true }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
  });

  const desdeD = desde ? new Date(`${desde}T00:00:00.000Z`) : null;
  const hastaD = hasta ? new Date(`${hasta}T23:59:59.999Z`) : null;
  let saldo = 0;
  let saldoInicial = 0;
  const filas = [];
  for (const m of movs) {
    const entrada = TIPOS_ENTRADA.includes(m.tipo);
    saldo += entrada ? m.cantidad : -m.cantidad;
    if (desdeD && m.fecha < desdeD) { saldoInicial = saldo; continue; }
    if (hastaD && m.fecha > hastaD) continue;
    filas.push({
      mva_id: m.id,
      mva_fecha: m.fecha.toISOString(),
      tipo: m.tipo,
      tipo_label: ETIQUETA_TIPO[m.tipo] ?? m.tipo,
      documento: m.documento,
      almacen: m.almacen.nombre,
      lote: m.lote?.lote ?? null,
      vencimiento: m.lote ? aFechaISO(m.lote.fechaVencimiento) : null,
      ingreso: entrada ? m.cantidad : 0,
      salida: entrada ? 0 : m.cantidad,
      saldo,
      usuario: m.usuario,
      observaciones: m.observaciones,
    });
  }
  return {
    medicamento: { mdm_id: medicamento.id, mdm_codigo: medicamento.codigo, mdm_nombre_comercial: medicamento.nombreComercial },
    saldo_inicial: saldoInicial,
    saldo_final: saldo,
    total_ingresos: filas.reduce((s, f) => s + f.ingreso, 0),
    total_salidas: filas.reduce((s, f) => s + f.salida, 0),
    movimientos: filas,
  };
}

/**
 * Ajuste manual de un lote (equivale a inventory-update.php, pero dejando rastro):
 * exige motivo y queda en el kardex. `delta` positivo suma, negativo resta.
 */
async function ajustarLote({ loteId, delta, motivo, usuarioId }) {
  const d = Number(delta);
  if (!Number.isInteger(d) || d === 0) {
    throw new ApiError(400, 'datos_invalidos', 'delta debe ser un entero distinto de cero');
  }
  if (!motivo || !String(motivo).trim()) {
    throw new ApiError(400, 'datos_invalidos', 'El motivo del ajuste es obligatorio');
  }
  const actor = bitacora.actor();
  const usuario = await nombreUsuario(usuarioId);
  return prisma.$transaction(async (tx) => {
    const lote = await tx.loteAlmacen.findUnique({ where: { id: Number(loteId) } });
    if (!lote) throw new ApiError(404, 'lote_no_encontrado', 'El lote no existe');
    const documento = `AJUSTE lote ${lote.lote}`;
    let resultado;
    if (d > 0) {
      resultado = mapLote(await ingresarLote(tx, {
        almacenId: lote.almacenId, medicamentoId: lote.medicamentoId, lote: lote.lote,
        cantidad: d, fechaVencimiento: lote.fechaVencimiento, tipo: 'ajuste_entrada',
        documento, usuario, observaciones: String(motivo).trim(),
      }), hoy());
    } else {
      await descontarFIFO(tx, {
        almacenId: lote.almacenId, medicamentoId: lote.medicamentoId, cantidad: -d, lote: lote.lote,
        tipo: 'ajuste_salida', documento, usuario, observaciones: String(motivo).trim(), incluirVencidos: true,
      });
      resultado = mapLote(await tx.loteAlmacen.findUnique({ where: { id: lote.id }, include: INCLUDE_LOTE }), hoy());
    }
    await bitacora.registrar(tx, {
      actor, usuario, accion: 'stock.ajuste', entidad: 'lote', entidadId: lote.id, documento, almacenId: lote.almacenId,
      resumen: `Ajuste del lote ${lote.lote}: ${d > 0 ? '+' : ''}${d} unidad(es) (de ${lote.existencia} a ${lote.existencia + d}). Motivo: ${String(motivo).trim()}`,
      datos: { medicamentoId: lote.medicamentoId, lote: lote.lote, antes: lote.existencia, delta: d, despues: lote.existencia + d, motivo: String(motivo).trim() },
    });
    return resultado;
  });
}

module.exports = {
  TIPOS_ENTRADA, TIPOS_SALIDA, hoy, nombreUsuario,
  registrarMovimiento, ingresarLote, descontarFIFO,
  listarStock, resumen, reporteVencimientos, kardex, ajustarLote, mapLote,
  listarMinimos, guardarMinimo, eliminarMinimo, reposicion, buscarPorCodigo,
};
