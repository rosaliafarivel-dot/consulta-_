/**
 * Servicio de dominio para Almacén de Medicamentos.
 * Centraliza el acceso a Prisma y las reglas de negocio migradas desde Laravel:
 *  - Catálogos (productos, lotes FEFO, proveedores, unidades destino, solicitantes)
 *  - Inventario consolidado con semáforo de stock y vencimiento
 *  - Kardex cronológico unificado (normal + reembolsos con CPP)
 *  - Ingresos (correlativo anual, alta atómica, edición con candado de cierre y despachos)
 *  - Salidas (correlativo mensual, alta atómica, edición con reversión de stock)
 *  - Reembolsos mensuales (lotes virtuales + egreso consolidado CPP)
 *  - Resumen Mensual (Tablas A Cuenta 121 y B Físico-Valorado de 20 partidas) y Cierre Mensual
 */

const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const clasificador = require('./almacen-medicamentos.clasificador');
const { solicitudActual } = require('../../middleware/contexto-solicitud');

const TIPOS_INGRESO_VALIDOS = ['compra_local', 'transferencia', 'apertura', 'reembolso'];
const TIPOS_INGRESO_NO_EDITABLES = ['apertura', 'reembolso'];
const MESES_NOMBRES = [
  '', 'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
  'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE',
];

function redondear(valor, decimales = 2) {
  const factor = 10 ** decimales;
  return Math.round((Number(valor) + Number.EPSILON) * factor) / factor;
}

function parsearFechaIso(valor, campo = 'fecha') {
  if (!valor) throw new ApiError(400, 'datos_invalidos', `${campo} es requerida`);
  const d = valor instanceof Date ? valor : new Date(`${String(valor).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || (!(valor instanceof Date) && fmtFechaIso(d) !== String(valor).slice(0, 10))) {
    throw new ApiError(400, 'datos_invalidos', `${campo} no tiene un formato de fecha válido (YYYY-MM-DD)`);
  }
  return d;
}

function hoyBolivia() {
  return parsearFechaIso(new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }));
}

// Numeración, stock y cierre deben observar la misma versión de los movimientos.
// PostgreSQL revierte la transacción completa en caso de conflicto.
async function transaccion(operacion) {
  for (let intento = 1; ; intento++) {
    try {
      return await prisma.$transaction(operacion, { isolationLevel: 'Serializable', timeout: 60000 });
    } catch (error) {
      if (error.code !== 'P2034' && error.code !== 'P2002') throw error;
      if (intento >= 3) throw new ApiError(409, 'movimiento_en_conflicto', 'El almacén cambió durante la operación. Actualice los datos y vuelva a intentarlo.');
    }
  }
}

function validarImporte(cantidad, precioUnitario) {
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0 || !Number.isFinite(precioUnitario) || precioUnitario < 0) {
    throw new ApiError(400, 'datos_invalidos', 'Cantidad o precio unitario inválidos');
  }
}

function rangoMes(periodoStr) {
  const match = String(periodoStr || '').trim().match(/^(\d{4})-(\d{2})/);
  if (!match) {
    throw new ApiError(400, 'periodo_invalido', 'El periodo debe tener formato YYYY-MM');
  }
  const anio = Number(match[1]);
  const mes = Number(match[2]);
  if (mes < 1 || mes > 12) {
    throw new ApiError(400, 'periodo_invalido', 'Mes fuera de rango (01–12)');
  }
  const desde = new Date(Date.UTC(anio, mes - 1, 1));
  const hasta = new Date(Date.UTC(anio, mes, 0, 23, 59, 59, 999));
  return {
    anio,
    mes,
    periodoKey: `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`,
    mesNombre: MESES_NOMBRES[mes],
    desde,
    hasta,
  };
}

function fmtFechaIso(fecha) {
  if (!fecha) return null;
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function fmtFechaHoraLocal(fecha = new Date()) {
  const dd = String(fecha.getDate()).padStart(2, '0');
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const yyyy = fecha.getFullYear();
  const hh = String(fecha.getHours()).padStart(2, '0');
  const mi = String(fecha.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

async function verificarPeriodoAbierto(fecha, client = prisma) {
  const inicioMes = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), 1));
  const finMes = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  const cerrado = await client.almMedCierreMensual.findFirst({
    where: {
      periodo: { gte: inicioMes, lte: finMes },
      estado: 'CERRADO',
    },
    select: { id: true },
  });

  return !cerrado;
}

// ── Catálogos ────────────────────────────────────────────────────────────────

async function listarProductos(filtros = {}) {
  const buscar = String(filtros.buscar || '').trim();
  const limite = Math.trunc(Math.min(Math.max(Number(filtros.limite || 100) || 100, 1), 500));
  const where = { estado: 'activo' };

  if (buscar) {
    where.OR = [
      { codigo: { contains: buscar, mode: 'insensitive' } },
      { nombre: { contains: buscar, mode: 'insensitive' } },
      { concentracion: { contains: buscar, mode: 'insensitive' } },
    ];
    return prisma.almMedProducto.findMany({
      where,
      include: { partida: { select: { id: true, codigo: true, nombre: true } } },
      orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
      take: limite,
    });
  }

  // Sin búsqueda: priorizar los medicamentos con lotes/stock activo (más usados) y completar hasta `limite`
  const solicitud = solicitudActual();
  const sedeId = solicitud?.sedeOperacionId ?? solicitud?.usuario?.establecimientoId;
  const conStock = await prisma.almMedProducto.findMany({
    where: {
      estado: 'activo',
      lotes: { some: { ...(sedeId > 0 ? { sedeId } : {}), esReembolso: false, cantidadActual: { gt: 0 } } },
    },
    include: { partida: { select: { id: true, codigo: true, nombre: true } } },
    orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
    take: limite,
  });

  if (conStock.length >= limite) return conStock;

  const idsExistentes = conStock.map((p) => p.id);
  const complemento = await prisma.almMedProducto.findMany({
    where: {
      estado: 'activo',
      ...(idsExistentes.length > 0 ? { id: { notIn: idsExistentes } } : {}),
    },
    include: { partida: { select: { id: true, codigo: true, nombre: true } } },
    orderBy: [{ nombre: 'asc' }, { codigo: 'asc' }],
    take: limite - conStock.length,
  });

  return [...conStock, ...complemento];
}

async function listarLotesPorProducto(productoId) {
  return prisma.almMedLote.findMany({
    where: {
      productoId: Number(productoId),
      esReembolso: false,
      cantidadActual: { gt: 0 },
    },
    include: {
      proveedor: { select: { id: true, nombre: true } },
      ingreso: { select: { id: true, fechaIngreso: true, numeroNota: true } },
    },
    orderBy: [
      { fechaVencimiento: { sort: 'asc', nulls: 'last' } },
      { id: 'asc' },
    ],
  });
}

async function listarProveedores() {
  return prisma.almMedProveedor.findMany({
    where: { estado: 'activo' },
    orderBy: { nombre: 'asc' },
  });
}

async function crearProveedor(datos) {
  const nombre = String(datos.nombre || '').trim();
  if (!nombre) throw new ApiError(400, 'datos_invalidos', 'El nombre del proveedor es requerido');

  return prisma.almMedProveedor.upsert({
    where: { nombre },
    update: {
      nit: datos.nit ?? undefined,
      contacto: datos.contacto ?? undefined,
      telefono: datos.telefono ?? undefined,
      direccion: datos.direccion ?? undefined,
      estado: 'activo',
    },
    create: {
      nombre,
      nit: datos.nit || null,
      contacto: datos.contacto || null,
      telefono: datos.telefono || null,
      direccion: datos.direccion || null,
      estado: 'activo',
    },
  });
}

async function listarUnidadesDestino() {
  return prisma.almMedUnidadDestino.findMany({
    where: { estado: 'activo' },
    orderBy: { nombre: 'asc' },
  });
}

async function listarSolicitantes() {
  return prisma.almMedSolicitante.findMany({
    where: { estado: 'activo' },
    orderBy: { nombre: 'asc' },
  });
}

async function crearSolicitante(datos, sedeId = null) {
  const nombre = String(datos.nombre || '').trim();
  if (!nombre) throw new ApiError(400, 'datos_invalidos', 'El nombre del solicitante es requerido');

  const existente = await prisma.almMedSolicitante.findFirst({
    where: { nombre: { equals: nombre, mode: 'insensitive' } },
  });
  if (existente) return existente;

  return prisma.almMedSolicitante.create({
    data: {
      sedeId,
      nombre,
      cargo: datos.cargo ? String(datos.cargo).trim() : null,
      estado: 'activo',
    },
  });
}

// ── Inventario Consolidado ───────────────────────────────────────────────────

async function listarInventario(filtros = {}) {
  const buscar = String(filtros.buscar || '').trim();
  const partida = String(filtros.partida || '').trim();
  const grupo = String(filtros.grupo || '').trim();
  const estadoStockFiltro = String(filtros.estado_stock || filtros.estadoStock || '').trim().toUpperCase();
  const vencimientoFiltro = String(filtros.vencimiento || '').trim().toUpperCase();

  const terminos = [];
  if (buscar) {
    terminos.push(buscar);
    if (buscar.includes(' - ')) {
      const [cod, nom] = buscar.split(' - ', 2);
      if (cod.trim()) terminos.push(cod.trim());
      if (nom && nom.trim()) terminos.push(nom.trim());
    }
  }

  const where = { estado: 'activo' };
  if (terminos.length > 0) {
    where.OR = [...new Set(terminos)].flatMap((t) => [
      { codigo: { contains: t, mode: 'insensitive' } },
      { nombre: { contains: t, mode: 'insensitive' } },
      { concentracion: { contains: t, mode: 'insensitive' } },
      { grupoProducto: { contains: t, mode: 'insensitive' } },
    ]);
  }
  if (partida) {
    where.partida = { codigo: partida };
  }
  if (grupo) {
    where.grupoProducto = grupo;
  }

  const productos = await prisma.almMedProducto.findMany({
    where,
    include: {
      partida: { select: { id: true, codigo: true, nombre: true } },
      lotes: {
        where: { esReembolso: false, cantidadActual: { gt: 0 } },
        include: {
          proveedor: { select: { id: true, nombre: true } },
          ingreso: { select: { id: true, fechaIngreso: true } },
        },
        orderBy: [
          { fechaVencimiento: { sort: 'asc', nulls: 'last' } },
          { id: 'asc' },
        ],
      },
    },
    orderBy: { nombre: 'asc' },
  });

  const hoy = hoyBolivia();
  const limite90 = new Date(hoy.getTime() + 90 * 24 * 60 * 60 * 1000);

  let resultado = productos.map((prod) => {
    const stockTotal = prod.lotes.reduce((acc, l) => acc + Number(l.cantidadActual), 0);
    const proximo = prod.lotes[0]?.fechaVencimiento || null;

    let estadoStock = 'NORMAL';
    if (stockTotal <= 0) {
      estadoStock = 'SIN_STOCK';
    } else if (prod.stockMinimo > 0 && stockTotal <= prod.stockMinimo) {
      estadoStock = 'STOCK_BAJO';
    }

    let estadoVencimiento = 'SIN_VENCIMIENTO';
    if (proximo) {
      const f = new Date(proximo);
      f.setUTCHours(0, 0, 0, 0);
      if (f < hoy) estadoVencimiento = 'VENCIDO';
      else if (f <= limite90) estadoVencimiento = 'PROXIMO';
      else estadoVencimiento = 'VIGENTE';
    }

    return {
      id: prod.id,
      codigo: prod.codigo,
      nombre: prod.nombre,
      concentracion: prod.concentracion,
      formaFarmaceutica: prod.formaFarmaceutica,
      unidadPresentacion: prod.unidadPresentacion,
      grupoProducto: prod.grupoProducto,
      stockMinimo: prod.stockMinimo,
      stockTotal,
      proximoVencimiento: fmtFechaIso(proximo),
      estadoStock,
      estadoVencimiento,
      partida: prod.partida ? { codigo: prod.partida.codigo, nombre: prod.partida.nombre } : null,
      lotes: prod.lotes.map((l) => ({
        id: l.id,
        codigoLote: l.codigoLote,
        fechaIngreso: fmtFechaIso(l.ingreso?.fechaIngreso),
        fechaVencimiento: fmtFechaIso(l.fechaVencimiento),
        cantidadActual: l.cantidadActual,
        precioUnitario: Number(l.precioUnitario),
        valorActual: redondear(l.cantidadActual * Number(l.precioUnitario), 2),
        proveedor: l.proveedor?.nombre || null,
      })),
    };
  });

  if (estadoStockFiltro) {
    resultado = resultado.filter((p) => p.estadoStock === estadoStockFiltro);
  }
  if (vencimientoFiltro) {
    resultado = resultado.filter((p) => p.estadoVencimiento === vencimientoFiltro);
  }
  if (filtros.kpi === 'OPTIMO') resultado = resultado.filter(p => p.estadoStock === 'NORMAL');
  if (filtros.kpi === 'CRITICO') {
    resultado = resultado.filter(p => p.estadoStock !== 'NORMAL' || ['PROXIMO', 'VENCIDO'].includes(p.estadoVencimiento));
  }

  return resultado;
}

// ── Kardex Cronológico ───────────────────────────────────────────────────────

async function listarKardex(filtros = {}, { completo = false } = {}) {
  const buscar = String(filtros.buscar || '').trim();
  const procedencia = String(filtros.procedencia || '').trim();
  const tipoRaw = String(filtros.tipo || '').trim().toUpperCase();
  const tipo = ['INGRESO', 'SALIDA', 'REEMBOLSO_INGRESO', 'EGRESO_REEMBOLSO'].includes(tipoRaw) ? tipoRaw : '';
  const fechaDesde = filtros.fecha_desde || filtros.fechaDesde ? parsearFechaIso(filtros.fecha_desde || filtros.fechaDesde, 'fecha_desde') : null;
  const fechaHasta = filtros.fecha_hasta || filtros.fechaHasta ? parsearFechaIso(filtros.fecha_hasta || filtros.fechaHasta, 'fecha_hasta') : null;

  const tieneFiltros = Boolean(buscar || procedencia || tipo || fechaDesde || fechaHasta);
  const limite = completo ? undefined : (tieneFiltros ? 300 : 10);

  let ingresos = [];
  if (!['SALIDA', 'EGRESO_REEMBOLSO'].includes(tipo)) {
    const whereIngreso = { ingresoId: { not: null } };
    const ingresoFiltro = {};
    if (fechaDesde) ingresoFiltro.fechaIngreso = { ...(ingresoFiltro.fechaIngreso || {}), gte: fechaDesde };
    if (fechaHasta) ingresoFiltro.fechaIngreso = { ...(ingresoFiltro.fechaIngreso || {}), lte: fechaHasta };
    if (tipo === 'INGRESO') ingresoFiltro.tipoIngreso = { not: 'reembolso' };
    if (tipo === 'REEMBOLSO_INGRESO') ingresoFiltro.tipoIngreso = 'reembolso';
    if (Object.keys(ingresoFiltro).length > 0) whereIngreso.ingreso = ingresoFiltro;

    if (buscar) {
      whereIngreso.producto = {
        OR: [
          { codigo: { contains: buscar, mode: 'insensitive' } },
          { nombre: { contains: buscar, mode: 'insensitive' } },
          { grupoProducto: { contains: buscar, mode: 'insensitive' } },
        ],
      };
    }
    if (procedencia) {
      whereIngreso.proveedor = { nombre: { contains: procedencia, mode: 'insensitive' } };
    }

    const lotes = await prisma.almMedLote.findMany({
      where: whereIngreso,
      include: {
        producto: { include: { partida: true } },
        proveedor: true,
        ingreso: { include: { usuario: { select: { nombre: true, apellido: true, usuario: true } } } },
      },
      orderBy: [{ ingreso: { fechaIngreso: 'desc' } }, { id: 'desc' }],
      take: limite,
    });

    ingresos = lotes.map((l) => {
      const esReembolso = l.ingreso?.tipoIngreso === 'reembolso';
      const u = l.ingreso?.usuario;
      return {
        id: `I-${l.id}`,
        tipo: esReembolso ? 'REEMBOLSO_INGRESO' : 'INGRESO',
        esReembolso,
        fecha: fmtFechaIso(l.ingreso?.fechaIngreso),
        registradoEn: l.ingreso?.creadoEn || null,
        usuario: u ? `${u.nombre} ${u.apellido}`.trim() : null,
        usuarioUsername: u?.usuario || null,
        referencia: l.ingreso?.numeroNota || '—',
        documento: l.ingreso?.numeroRemision || null,
        partida: l.producto?.partida?.codigo || null,
        codigo: l.producto?.codigo || null,
        producto: l.producto?.nombre || null,
        forma: l.producto?.formaFarmaceutica || null,
        procedencia: l.proveedor?.nombre || null,
        lote: l.codigoLote,
        vencimiento: fmtFechaIso(l.fechaVencimiento),
        cantidad: l.cantidadInicial,
        precioUnitario: Number(l.precioUnitario),
        total: Number(l.importeTotal),
      };
    });
  }

  let salidas = [];
  if (!['INGRESO', 'REEMBOLSO_INGRESO'].includes(tipo)) {
    const salidaFiltro = { estado: 'ACTIVA' };
    if (fechaDesde) salidaFiltro.fechaSalida = { ...(salidaFiltro.fechaSalida || {}), gte: fechaDesde };
    if (fechaHasta) salidaFiltro.fechaSalida = { ...(salidaFiltro.fechaSalida || {}), lte: fechaHasta };
    if (procedencia) salidaFiltro.unidadDestino = { nombre: { contains: procedencia, mode: 'insensitive' } };
    if (tipo === 'SALIDA') salidaFiltro.tipoSalida = 'normal';
    if (tipo === 'EGRESO_REEMBOLSO') salidaFiltro.tipoSalida = 'EGRESO_REEMBOLSO';

    const whereSalida = { salida: salidaFiltro };
    if (buscar) {
      whereSalida.lote = {
        producto: {
          OR: [
            { codigo: { contains: buscar, mode: 'insensitive' } },
            { nombre: { contains: buscar, mode: 'insensitive' } },
            { grupoProducto: { contains: buscar, mode: 'insensitive' } },
          ],
        },
      };
    }

    const detalles = await prisma.almMedDetalleSalida.findMany({
      where: whereSalida,
      include: {
        salida: {
          include: {
            unidadDestino: true,
            usuario: { select: { nombre: true, apellido: true, usuario: true } },
          },
        },
        lote: { include: { producto: { include: { partida: true } } } },
      },
      orderBy: [{ salida: { fechaSalida: 'desc' } }, { id: 'desc' }],
      take: limite,
    });

    salidas = detalles.map((d) => {
      const esReembolso = d.salida?.tipoSalida === 'EGRESO_REEMBOLSO';
      const u = d.salida?.usuario;
      const precioUnit = esReembolso
        ? Number(d.precioUnitarioReembolso || 0)
        : Number(d.lote?.precioUnitario || 0);

      return {
        id: `S-${d.id}`,
        tipo: esReembolso ? 'EGRESO_REEMBOLSO' : 'SALIDA',
        esReembolso,
        fecha: fmtFechaIso(d.salida?.fechaSalida),
        registradoEn: d.salida?.creadoEn || null,
        usuario: u ? `${u.nombre} ${u.apellido}`.trim() : null,
        usuarioUsername: u?.usuario || null,
        referencia: d.salida?.numeroSalida
          ? `${esReembolso ? 'RMB-Egr N.º ' : 'N.º '}${d.salida.numeroSalida}`
          : '—',
        documento: d.salida?.numeroPedido || null,
        partida: d.lote?.producto?.partida?.codigo || null,
        codigo: d.lote?.producto?.codigo || null,
        producto: d.lote?.producto?.nombre || null,
        forma: d.lote?.producto?.formaFarmaceutica || null,
        procedencia: d.salida?.unidadDestino?.nombre || null,
        lote: d.lote?.codigoLote || null,
        vencimiento: fmtFechaIso(d.lote?.fechaVencimiento),
        cantidad: d.cantidad,
        precioUnitario: precioUnit,
        total: redondear(d.cantidad * precioUnit, 2),
      };
    });
  }

  return [...ingresos, ...salidas]
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') ||
      Number(b.registradoEn) - Number(a.registradoEn) || b.id.localeCompare(a.id, 'es', { numeric: true }))
    .slice(0, limite);
}

// ── Ingresos ─────────────────────────────────────────────────────────────────

async function calcularSiguienteNumeroNota(anio, client = prisma) {
  const inicioAnio = new Date(Date.UTC(anio, 0, 1));
  const finAnio = new Date(Date.UTC(anio, 11, 31, 23, 59, 59, 999));

  const agg = await client.almMedIngreso.aggregate({
    where: {
      fechaIngreso: { gte: inicioAnio, lte: finAnio },
      tipoIngreso: { not: 'apertura' },
    },
    _max: { correlativoAnual: true },
  });

  const max = Number(agg._max?.correlativoAnual || 0);
  if (anio === 2026) {
    return Math.max(512, max) + 1;
  }
  return max + 1;
}

async function siguienteNumeroIngreso(fechaStr, tipo = '', client = prisma) {
  const fecha = fechaStr ? parsearFechaIso(fechaStr, 'fecha') : hoyBolivia();
  const anio = fecha.getUTCFullYear();
  if (tipo === 'apertura') {
    const n = 1 + await client.almMedIngreso.count({ where: { tipoIngreso: 'apertura', fechaIngreso: fecha } });
    const dia = fmtFechaIso(fecha).replace(/-/g, '');
    return { numeroNota: `APT-${dia}-${String(n).padStart(3, '0')}`, correlativo: null, gestion: anio };
  }
  const correlativo = await calcularSiguienteNumeroNota(anio, client);
  const esReembolso = String(tipo || '').trim().toLowerCase() === 'reembolso';

  return {
    numeroNota: `N.º ${correlativo}${esReembolso ? '-RMB' : ''}`,
    correlativo,
    gestion: anio,
  };
}

async function obtenerIngreso(id) {
  const ingreso = await prisma.almMedIngreso.findUnique({
    where: { id: Number(id) },
    include: {
      proveedor: true,
      usuario: { select: { id: true, nombre: true, apellido: true, usuario: true } },
      lotes: {
        include: {
          producto: { include: { partida: true } },
          detalleSalidas: { select: { id: true, cantidad: true } },
        },
        orderBy: { id: 'asc' },
      },
    },
  });

  if (!ingreso) throw new ApiError(404, 'ingreso_no_encontrado', 'Nota de ingreso no encontrada');

  const periodoAbierto = await verificarPeriodoAbierto(ingreso.fechaIngreso);
  const esRestringido = TIPOS_INGRESO_NO_EDITABLES.includes(ingreso.tipoIngreso);

  return {
    ...ingreso,
    fechaIngreso: fmtFechaIso(ingreso.fechaIngreso),
    periodoCerrado: !periodoAbierto,
    puedeEditar: periodoAbierto && !esRestringido,
  };
}

async function crearIngreso(datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const cab = datos.ingreso || datos;
    const items = Array.isArray(datos.items) ? datos.items : [];
    if (items.length === 0) {
      throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un ítem en la nota de ingreso');
    }

    const tipoIngreso = String(cab.tipoIngreso || cab.tipo_ingreso || 'compra_local').trim().toLowerCase();
    if (!TIPOS_INGRESO_VALIDOS.includes(tipoIngreso) || tipoIngreso === 'reembolso') {
      throw new ApiError(400, 'tipo_invalido', 'Tipo de ingreso no válido para registro regular');
    }

    const fechaIngreso = parsearFechaIso(cab.fechaIngreso || cab.fecha_ingreso, 'fechaIngreso');
    const periodoAbierto = await verificarPeriodoAbierto(fechaIngreso, tx);
    if (!periodoAbierto) {
      throw new ApiError(409, 'periodo_cerrado', 'No se puede registrar un ingreso en un periodo mensual cerrado');
    }

    const nombreProveedor = String(datos.proveedor?.nombre || cab.proveedorNombre || '').trim();
    if (!nombreProveedor && !cab.proveedorId) {
      throw new ApiError(400, 'datos_invalidos', 'El proveedor es requerido');
    }

    const proveedor = cab.proveedorId
      ? await tx.almMedProveedor.findUnique({ where: { id: Number(cab.proveedorId) } })
      : await tx.almMedProveedor.upsert({
          where: { nombre: nombreProveedor },
          update: { telefono: datos.proveedor?.telefono ?? undefined },
          create: { nombre: nombreProveedor, telefono: datos.proveedor?.telefono || null, estado: 'activo' },
        });

    if (!proveedor) throw new ApiError(404, 'proveedor_no_encontrado', 'Proveedor no encontrado');

    const { numeroNota, correlativo } = await siguienteNumeroIngreso(fechaIngreso, tipoIngreso, tx);

    const ingreso = await tx.almMedIngreso.create({
      data: {
        sedeId: usuarioCtx?.establecimientoId || null,
        proveedorId: proveedor.id,
        usuarioId: usuarioCtx?.id || null,
        almacen: String(cab.almacen || 'REGIONAL LA PAZ').trim(),
        fechaIngreso,
        numeroNota,
        correlativoAnual: correlativo,
        numeroRemision: cab.numeroRemision || cab.numero_remision || null,
        numeroFactura: cab.numeroFactura || cab.numero_factura || null,
        numeroOrdenCompra: cab.numeroOrdenCompra || cab.numero_orden_compra || null,
        tipoIngreso,
        observacion: cab.observacion || null,
        recibidoPor: String(cab.recibidoPor || cab.recibido_por || usuarioCtx?.nombre || 'Almacén').trim(),
      },
    });

    for (const item of items) {
      const productoId = Number(item.productoId || item.producto_id || item.medicamentoId);
      const producto = await tx.almMedProducto.findFirst({
        where: { id: productoId, estado: 'activo' },
      });
      if (!producto) {
        throw new ApiError(404, 'producto_no_encontrado', `Producto ID ${productoId} no existe o está inactivo`);
      }

      const cantidad = Number(item.cantidad);
      const precioUnitario = Number(item.precioUnitario ?? item.precio_unitario);
      validarImporte(cantidad, precioUnitario);

      const codigoLote = String(item.codigoLote || item.lote?.codigoLote || item.lote?.codigo_lote || 'S/L').trim();
      const fechaVencRaw = item.fechaVencimiento || item.lote?.fechaVencimiento || item.lote?.fecha_vencimiento || null;

      await tx.almMedLote.create({
        data: {
          sedeId: usuarioCtx?.establecimientoId || null,
          ingresoId: ingreso.id,
          productoId: producto.id,
          proveedorId: proveedor.id,
          codigoLote,
          fechaVencimiento: fechaVencRaw ? parsearFechaIso(fechaVencRaw, 'fechaVencimiento') : null,
          cantidadInicial: cantidad,
          cantidadActual: cantidad,
          precioUnitario: redondear(precioUnitario, 6),
          importeTotal: redondear(cantidad * precioUnitario, 2),
          esReembolso: false,
        },
      });
    }

    return tx.almMedIngreso.findUnique({
      where: { id: ingreso.id },
      include: { proveedor: true, lotes: { include: { producto: true } } },
    });
  });
}

async function actualizarIngreso(id, datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const ingreso = await tx.almMedIngreso.findUnique({
      where: { id: Number(id) },
      include: { lotes: { include: { detalleSalidas: { include: { salida: { select: { fechaSalida: true } } } } } } },
    });
    if (!ingreso) throw new ApiError(404, 'ingreso_no_encontrado', 'Nota de ingreso no encontrada');

    if (TIPOS_INGRESO_NO_EDITABLES.includes(ingreso.tipoIngreso)) {
      throw new ApiError(409, 'tipo_no_editable', `No se permite editar notas de ingreso de tipo '${ingreso.tipoIngreso}'`);
    }

    if (!(await verificarPeriodoAbierto(ingreso.fechaIngreso, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'No se puede editar un ingreso perteneciente a un periodo mensual cerrado');
    }

    const cab = datos.ingreso || datos;
    const nuevaFechaRaw = cab.fechaIngreso || cab.fecha_ingreso;
    const nuevaFecha = nuevaFechaRaw ? parsearFechaIso(nuevaFechaRaw, 'fechaIngreso') : ingreso.fechaIngreso;
    if (nuevaFecha.getUTCFullYear() !== ingreso.fechaIngreso.getUTCFullYear()) {
      throw new ApiError(409, 'gestion_distinta', 'El número de ingreso pertenece al año de la nota original.');
    }
    const tipoIngreso = cab.tipoIngreso || cab.tipo_ingreso || ingreso.tipoIngreso;
    if (!TIPOS_INGRESO_VALIDOS.includes(tipoIngreso) || TIPOS_INGRESO_NO_EDITABLES.includes(tipoIngreso)) {
      throw new ApiError(400, 'tipo_invalido', 'El tipo de ingreso no es válido para esta edición.');
    }
    if (!(await verificarPeriodoAbierto(nuevaFecha, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'El nuevo periodo seleccionado ya ha sido cerrado');
    }

    let proveedorId = ingreso.proveedorId;
    if (datos.proveedor?.nombre) {
      const prov = await tx.almMedProveedor.upsert({
        where: { nombre: String(datos.proveedor.nombre).trim() },
        update: { telefono: datos.proveedor?.telefono ?? undefined },
        create: { nombre: String(datos.proveedor.nombre).trim(), telefono: datos.proveedor?.telefono || null, estado: 'activo' },
      });
      proveedorId = prov.id;
    } else if (cab.proveedorId) {
      proveedorId = Number(cab.proveedorId);
    }

    const lotesActuales = new Map(ingreso.lotes.map((l) => [l.id, l]));
    const itemsEnviados = Array.isArray(datos.items) ? datos.items : [];
    const idsEnviados = new Set(itemsEnviados.map((it) => Number(it.id || it.loteId)).filter(Boolean));
    if (!itemsEnviados.length || idsEnviados.size !== itemsEnviados.filter(it => it.id || it.loteId).length ||
        [...idsEnviados].some(id => !lotesActuales.has(id))) {
      throw new ApiError(400, 'datos_invalidos', 'Revise los lotes incluidos en la nota.');
    }

    // a) Eliminar lotes removidos solo si no tienen despachos
    for (const [loteId, lote] of lotesActuales.entries()) {
      if (!idsEnviados.has(loteId)) {
        const despachadas = lote.cantidadInicial - lote.cantidadActual;
        if (lote.detalleSalidas.length > 0 || despachadas > 0) {
          throw new ApiError(409, 'lote_con_despachos', `No se puede eliminar el lote ${lote.codigoLote} porque ya cuenta con despachos registrados`);
        }
        await tx.almMedLote.delete({ where: { id: loteId } });
      }
    }

    // b) Actualizar existentes o crear nuevos
    for (const item of itemsEnviados) {
      const loteId = Number(item.id || item.loteId || 0);
      const productoId = Number(item.productoId || item.producto_id || item.medicamentoId);
      const cantidadNueva = Number(item.cantidad);
      const precioUnitario = Number(item.precioUnitario ?? item.precio_unitario);
      validarImporte(cantidadNueva, precioUnitario);
      if (!loteId || productoId !== lotesActuales.get(loteId).productoId) {
        if (!productoId || !await tx.almMedProducto.findFirst({ where: { id: productoId, estado: 'activo' } })) {
          throw new ApiError(400, 'producto_invalido', 'Seleccione un producto activo.');
        }
      }
      const importeTotal = redondear(cantidadNueva * precioUnitario, 2);
      const codigoLote = String(item.codigoLote || item.lote?.codigoLote || 'S/L').trim();
      const fechaVencRaw = item.fechaVencimiento ?? item.lote?.fechaVencimiento ?? null;
      const fechaVenc = fechaVencRaw ? parsearFechaIso(fechaVencRaw, 'fechaVencimiento') : null;

      if (loteId && lotesActuales.has(loteId)) {
        const lote = lotesActuales.get(loteId);
        const despachadas = lote.cantidadInicial - lote.cantidadActual;
        const tieneSalidas = lote.detalleSalidas.length > 0 || despachadas > 0;
        if (tieneSalidas && (productoId !== lote.productoId || codigoLote !== lote.codigoLote ||
            precioUnitario !== Number(lote.precioUnitario) || fmtFechaIso(fechaVenc) !== fmtFechaIso(lote.fechaVencimiento) ||
            lote.detalleSalidas.some(d => d.salida.fechaSalida < nuevaFecha))) {
          throw new ApiError(409, 'lote_con_despachos', `El cambio alteraría los despachos del lote ${lote.codigoLote}.`);
        }
        if (tieneSalidas && cantidadNueva < despachadas) {
          throw new ApiError(409, 'cantidad_menor_despachada', `No se puede reducir el lote ${lote.codigoLote} por debajo de las ${despachadas} unidades ya despachadas`);
        }
        await tx.almMedLote.update({
          where: { id: loteId },
          data: {
            productoId: productoId || lote.productoId,
            proveedorId,
            codigoLote: codigoLote || lote.codigoLote,
            fechaVencimiento: fechaVenc,
            cantidadInicial: cantidadNueva,
            cantidadActual: tieneSalidas ? cantidadNueva - despachadas : cantidadNueva,
            precioUnitario: redondear(precioUnitario, 6),
            importeTotal,
          },
        });
      } else {
        await tx.almMedLote.create({
          data: {
            sedeId: ingreso.sedeId,
            ingresoId: ingreso.id,
            productoId,
            proveedorId,
            codigoLote,
            fechaVencimiento: fechaVenc,
            cantidadInicial: cantidadNueva,
            cantidadActual: cantidadNueva,
            precioUnitario: redondear(precioUnitario, 6),
            importeTotal,
            esReembolso: false,
          },
        });
      }
    }

    await tx.almMedLote.updateMany({
      where: { ingresoId: ingreso.id },
      data: { proveedorId },
    });

    const notaMod = `Modificado el ${fmtFechaHoraLocal()} por ${usuarioCtx?.nombre || usuarioCtx?.usuario || 'Usuario'}`;
    const obsBase = cab.observacion !== undefined ? String(cab.observacion || '').trim() : String(ingreso.observacion || '').trim();
    const observacionFinal = obsBase ? `${obsBase} | ${notaMod}` : notaMod;

    return tx.almMedIngreso.update({
      where: { id: ingreso.id },
      data: {
        proveedorId,
        fechaIngreso: nuevaFecha,
        tipoIngreso,
        almacen: cab.almacen ? String(cab.almacen).trim() : ingreso.almacen,
        numeroRemision: cab.numeroRemision !== undefined ? cab.numeroRemision : ingreso.numeroRemision,
        numeroFactura: cab.numeroFactura !== undefined ? cab.numeroFactura : ingreso.numeroFactura,
        numeroOrdenCompra: cab.numeroOrdenCompra !== undefined ? cab.numeroOrdenCompra : ingreso.numeroOrdenCompra,
        recibidoPor: cab.recibidoPor ? String(cab.recibidoPor).trim() : ingreso.recibidoPor,
        observacion: observacionFinal,
        editado: true,
      },
      include: { proveedor: true, lotes: { include: { producto: { include: { partida: true } } } } },
    });
  });
}

// ── Salidas ──────────────────────────────────────────────────────────────────

async function calcularSiguienteNumeroSalida(fechaSalida, client = prisma) {
  const inicioMes = new Date(Date.UTC(fechaSalida.getUTCFullYear(), fechaSalida.getUTCMonth(), 1));
  const finMes = new Date(Date.UTC(fechaSalida.getUTCFullYear(), fechaSalida.getUTCMonth() + 1, 0, 23, 59, 59, 999));

  const agg = await client.almMedSalida.aggregate({
    where: { fechaSalida: { gte: inicioMes, lte: finMes } },
    _max: { numeroSalida: true },
  });
  return Number(agg._max?.numeroSalida || 0) + 1;
}

async function siguienteNumeroSalida(fechaStr) {
  const fecha = fechaStr ? parsearFechaIso(fechaStr, 'fecha') : hoyBolivia();
  const numeroSalida = await calcularSiguienteNumeroSalida(fecha);
  return { numeroSalida, periodo: fmtFechaIso(fecha).slice(0, 7) };
}

async function obtenerSalida(id) {
  const salida = await prisma.almMedSalida.findUnique({
    where: { id: Number(id) },
    include: {
      unidadDestino: true,
      usuario: { select: { id: true, nombre: true, apellido: true, usuario: true } },
      detalles: { include: { lote: { include: { producto: { include: { partida: true } } } } } },
    },
  });
  if (!salida) throw new ApiError(404, 'salida_no_encontrada', 'Nota de salida no encontrada');

  const periodoAbierto = await verificarPeriodoAbierto(salida.fechaSalida);
  return {
    ...salida,
    fechaSalida: fmtFechaIso(salida.fechaSalida),
    periodoCerrado: !periodoAbierto,
    puedeEditar: periodoAbierto && salida.tipoSalida !== 'EGRESO_REEMBOLSO',
  };
}

async function despacharLotes(tx, salida, fechaSalida, detalle) {
  for (const item of detalle) {
    const loteId = Number(item.loteId || item.lote_id);
    const cantidad = Number(item.cantidad);
    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
      throw new ApiError(400, 'datos_invalidos', 'La cantidad a despachar debe ser un entero positivo');
    }

    const lote = await tx.almMedLote.findUnique({
      where: { id: loteId }, include: { ingreso: { select: { fechaIngreso: true } } },
    });
    if (!lote || lote.esReembolso) {
      throw new ApiError(404, 'lote_no_encontrado', `Lote ID ${loteId} no disponible para despacho`);
    }
    if (lote.ingreso?.fechaIngreso > fechaSalida) {
      throw new ApiError(409, 'fecha_invalida', `La salida es anterior al ingreso del lote ${lote.codigoLote}.`);
    }
    if (lote.fechaVencimiento && lote.fechaVencimiento < fechaSalida) {
      throw new ApiError(409, 'lote_vencido', `El lote ${lote.codigoLote} está vencido a la fecha de salida.`);
    }
    if (lote.cantidadActual < cantidad) {
      throw new ApiError(409, 'stock_insuficiente', `Stock insuficiente para el lote ${lote.codigoLote}. Disponible: ${lote.cantidadActual}. Solicitado: ${cantidad}.`);
    }

    await tx.almMedLote.update({
      where: { id: lote.id },
      data: { cantidadActual: { decrement: cantidad } },
    });

    await tx.almMedDetalleSalida.create({
      data: {
        sedeId: salida.sedeId,
        salidaId: salida.id,
        loteId: lote.id,
        cantidad,
      },
    });
  }
}

async function crearSalida(datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const detalle = Array.isArray(datos.detalle) ? datos.detalle : [];
    if (detalle.length === 0) {
      throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un ítem en la nota de salida');
    }

    const fechaSalida = parsearFechaIso(datos.fechaSalida || datos.fecha_salida, 'fechaSalida');
    if (!(await verificarPeriodoAbierto(fechaSalida, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'No se puede registrar una salida en un periodo mensual cerrado');
    }

    const unidadDestinoId = Number(datos.unidadDestinoId || datos.establecimiento_id);
    if (!unidadDestinoId) {
      throw new ApiError(400, 'datos_invalidos', 'unidadDestinoId es requerido');
    }

    const numeroSalida = await calcularSiguienteNumeroSalida(fechaSalida, tx);

    const salida = await tx.almMedSalida.create({
      data: {
        sedeId: usuarioCtx?.establecimientoId || null,
        fechaSalida,
        almacenOrigen: String(datos.almacenOrigen || datos.almacen_origen || 'REGIONAL LA PAZ').trim(),
        numeroSalida,
        numeroPedido: datos.numeroPedido || datos.numero_pedido || null,
        unidadDestinoId,
        solicitadoPor: String(datos.solicitadoPor || datos.solicitado_por || '').trim(),
        entregadoA: datos.entregadoA || datos.entregado_a || null,
        observaciones: datos.observaciones || null,
        estado: 'ACTIVA',
        tipoSalida: 'normal',
        usuarioId: usuarioCtx?.id || null,
      },
    });

    await despacharLotes(tx, salida, fechaSalida, detalle);

    return tx.almMedSalida.findUnique({
      where: { id: salida.id },
      include: {
        unidadDestino: true,
        detalles: { include: { lote: { include: { producto: true } } } },
      },
    });
  });
}

async function actualizarSalida(id, datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const salida = await tx.almMedSalida.findUnique({
      where: { id: Number(id) },
      include: { detalles: true },
    });
    if (!salida) throw new ApiError(404, 'salida_no_encontrada', 'Nota de salida no encontrada');

    if (salida.tipoSalida === 'EGRESO_REEMBOLSO') {
      throw new ApiError(409, 'tipo_no_editable', 'No se permite editar salidas de tipo EGRESO_REEMBOLSO');
    }
    if (!(await verificarPeriodoAbierto(salida.fechaSalida, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'No se puede editar una salida perteneciente a un periodo mensual cerrado');
    }

    const nuevaFechaRaw = datos.fechaSalida || datos.fecha_salida;
    const nuevaFecha = nuevaFechaRaw ? parsearFechaIso(nuevaFechaRaw, 'fechaSalida') : salida.fechaSalida;
    if (fmtFechaIso(nuevaFecha).slice(0, 7) !== fmtFechaIso(salida.fechaSalida).slice(0, 7)) {
      throw new ApiError(409, 'periodo_distinto', 'El número de salida pertenece al mes de la nota original.');
    }
    if (!(await verificarPeriodoAbierto(nuevaFecha, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'El nuevo periodo seleccionado ya ha sido cerrado');
    }

    const detalle = Array.isArray(datos.detalle) ? datos.detalle : [];
    if (detalle.length === 0) {
      throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un ítem en la nota de salida');
    }

    // a) Revertir stock previo
    for (const det of salida.detalles) {
      await tx.almMedLote.update({
        where: { id: det.loteId },
        data: { cantidadActual: { increment: det.cantidad } },
      });
    }

    // b) Borrar detalles anteriores
    await tx.almMedDetalleSalida.deleteMany({ where: { salidaId: salida.id } });

    // c) Descontar nuevo detalle
    await despacharLotes(tx, salida, nuevaFecha, detalle);

    const notaMod = `Modificado el ${fmtFechaHoraLocal()} por ${usuarioCtx?.nombre || usuarioCtx?.usuario || 'Usuario'}`;
    const obsBase = datos.observaciones !== undefined ? String(datos.observaciones || '').trim() : String(salida.observaciones || '').trim();
    const observacionesFinal = obsBase ? `${obsBase} | ${notaMod}` : notaMod;

    return tx.almMedSalida.update({
      where: { id: salida.id },
      data: {
        fechaSalida: nuevaFecha,
        almacenOrigen: datos.almacenOrigen || salida.almacenOrigen,
        unidadDestinoId: Number(datos.unidadDestinoId || datos.establecimiento_id || salida.unidadDestinoId),
        numeroPedido: datos.numeroPedido !== undefined ? datos.numeroPedido : salida.numeroPedido,
        solicitadoPor: datos.solicitadoPor || salida.solicitadoPor,
        entregadoA: datos.entregadoA !== undefined ? datos.entregadoA : salida.entregadoA,
        observaciones: observacionesFinal,
        editado: true,
      },
      include: {
        unidadDestino: true,
        detalles: { include: { lote: { include: { producto: true } } } },
      },
    });
  });
}

// ── Reembolsos Mensuales (Paso A + Paso B con CPP) ───────────────────────────

async function procesarReembolso(datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const cab = datos.ingreso || {};
    const items = Array.isArray(datos.items) ? datos.items : [];
    if (items.length === 0) {
      throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un ítem de reembolso');
    }

    const fechaIngreso = parsearFechaIso(cab.fechaIngreso || cab.fecha_ingreso, 'fechaIngreso');
    if (!(await verificarPeriodoAbierto(fechaIngreso, tx))) {
      throw new ApiError(409, 'periodo_cerrado', 'No se puede registrar un reembolso en un periodo mensual cerrado');
    }

    const nombreProv = String(datos.proveedor?.nombre || 'VARIOS PACIENTES').trim();

    const proveedor = await tx.almMedProveedor.upsert({
      where: { nombre: nombreProv },
      update: { telefono: datos.proveedor?.telefono ?? undefined },
      create: { nombre: nombreProv, telefono: datos.proveedor?.telefono || null, estado: 'activo' },
    });

    const correlativo = await calcularSiguienteNumeroNota(fechaIngreso.getUTCFullYear(), tx);
    const ingreso = await tx.almMedIngreso.create({
      data: {
        sedeId: usuarioCtx?.establecimientoId || null,
        proveedorId: proveedor.id,
        usuarioId: usuarioCtx?.id || null,
        almacen: String(cab.almacen || 'REGIONAL LA PAZ').trim(),
        fechaIngreso,
        numeroNota: `N.º ${correlativo}-RMB`,
        correlativoAnual: correlativo,
        numeroRemision: cab.numeroRemision || cab.numero_remision || null,
        numeroFactura: cab.numeroFactura || cab.numero_factura || null,
        tipoIngreso: 'reembolso',
        observacion: cab.observacion || null,
        recibidoPor: String(cab.recibidoPor || cab.recibido_por || usuarioCtx?.nombre || 'Almacén').trim(),
      },
    });

    // Paso A: Lotes virtuales (esReembolso = true)
    const consolidado = new Map();
    for (const item of items) {
      const productoId = Number(item.productoId || item.producto_id);
      const producto = await tx.almMedProducto.findFirst({ where: { id: productoId, estado: 'activo' } });
      if (!producto) {
        throw new ApiError(404, 'producto_no_encontrado', `El medicamento ID ${productoId} no existe o está inactivo`);
      }

      const cantidad = Number(item.cantidad);
      const precioUnitario = Number(item.precioUnitario ?? item.precio_unitario);
      validarImporte(cantidad, precioUnitario);
      const importe = redondear(cantidad * precioUnitario, 2);
      const codigoLote = String(item.codigoLoteReferencia || item.codigo_lote_referencia || `RMB-${ingreso.id}-${producto.id}`).trim();

      const lote = await tx.almMedLote.create({
        data: {
          sedeId: usuarioCtx?.establecimientoId || null,
          ingresoId: ingreso.id,
          productoId: producto.id,
          proveedorId: proveedor.id,
          codigoLote,
          fechaVencimiento: item.fechaVencimiento ? parsearFechaIso(item.fechaVencimiento, 'fechaVencimiento') : null,
          cantidadInicial: cantidad,
          cantidadActual: 0, // consumido inmediatamente en Paso B
          precioUnitario: redondear(precioUnitario, 6),
          importeTotal: importe,
          esReembolso: true,
        },
      });

      if (!consolidado.has(producto.id)) {
        consolidado.set(producto.id, {
          loteReferenciaId: lote.id,
          cantidadTotal: 0,
          importeTotal: 0,
        });
      }
      const grupo = consolidado.get(producto.id);
      grupo.cantidadTotal += cantidad;
      grupo.importeTotal += importe;
    }

    // Paso B: Unidad destino de reembolso + Egreso consolidado con CPP
    let unidadReembolso = await tx.almMedUnidadDestino.findFirst({
      where: {
        estado: 'activo',
        OR: [
          { nombre: { contains: 'REEMBOLSO', mode: 'insensitive' } },
          { tipo: 'REEMBOLSO' },
        ],
      },
    });
    if (!unidadReembolso) {
      unidadReembolso = await tx.almMedUnidadDestino.create({
        data: { sedeId: usuarioCtx?.establecimientoId || null, nombre: 'REEMBOLSO INTERNO', tipo: 'REEMBOLSO', estado: 'activo' },
      });
    }

    const numeroSalida = await calcularSiguienteNumeroSalida(fechaIngreso, tx);
    const salida = await tx.almMedSalida.create({
      data: {
        sedeId: usuarioCtx?.establecimientoId || null,
        fechaSalida: fechaIngreso,
        almacenOrigen: ingreso.almacen,
        numeroSalida,
        unidadDestinoId: unidadReembolso.id,
        solicitadoPor: ingreso.recibidoPor,
        entregadoA: `REEMBOLSO — ${ingreso.observacion || ''}`.trim(),
        observaciones: `Egreso consolidado automático del ingreso ${ingreso.numeroNota}`,
        estado: 'ACTIVA',
        tipoSalida: 'EGRESO_REEMBOLSO',
        movimientoOrigenId: ingreso.id,
        usuarioId: usuarioCtx?.id || null,
      },
    });

    for (const grupo of consolidado.values()) {
      const cpp = grupo.cantidadTotal > 0 ? redondear(grupo.importeTotal / grupo.cantidadTotal, 6) : 0;
      await tx.almMedDetalleSalida.create({
        data: {
          sedeId: usuarioCtx?.establecimientoId || null,
          salidaId: salida.id,
          loteId: grupo.loteReferenciaId,
          cantidad: grupo.cantidadTotal,
          precioUnitarioReembolso: cpp,
        },
      });
    }

    const [ingresoFull, salidaFull] = await Promise.all([
      tx.almMedIngreso.findUnique({ where: { id: ingreso.id }, include: { proveedor: true, lotes: { include: { producto: true } } } }),
      tx.almMedSalida.findUnique({ where: { id: salida.id }, include: { unidadDestino: true, detalles: { include: { lote: { include: { producto: true } } } } } }),
    ]);

    return { ingreso: ingresoFull, salida: salidaFull };
  });
}

async function obtenerReembolso(ingresoId) {
  const ingreso = await prisma.almMedIngreso.findFirst({
    where: { id: Number(ingresoId), tipoIngreso: 'reembolso' },
    include: {
      proveedor: true,
      lotes: { include: { producto: true } },
      egresosReembolso: {
        include: { unidadDestino: true, detalles: { include: { lote: { include: { producto: true } } } } },
      },
    },
  });
  if (!ingreso) throw new ApiError(404, 'reembolso_no_encontrado', 'Reembolso no encontrado');
  return { ingreso, salida: ingreso.egresosReembolso[0] || null };
}

// ── Reportes Históricos (Listados) ───────────────────────────────────────────

async function listarReporteIngresos(buscar = '') {
  const cierres = await prisma.almMedCierreMensual.findMany({
    where: { estado: 'CERRADO' },
    select: { periodo: true },
  });
  const periodosCerrados = new Set(cierres.map((c) => fmtFechaIso(c.periodo).slice(0, 7)));

  const q = String(buscar || '').trim();
  const where = q
    ? {
        OR: [
          { numeroNota: { contains: q, mode: 'insensitive' } },
          { numeroRemision: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};

  const ingresos = await prisma.almMedIngreso.findMany({
    where,
    include: { proveedor: { select: { nombre: true } } },
    orderBy: [{ fechaIngreso: 'desc' }, { id: 'desc' }],
    take: 100,
  });

  return ingresos.map((i) => {
    const fecha = fmtFechaIso(i.fechaIngreso);
    const periodoCerrado = fecha ? periodosCerrados.has(fecha.slice(0, 7)) : false;
    const esRestringido = TIPOS_INGRESO_NO_EDITABLES.includes(i.tipoIngreso);
    return {
      id: i.id,
      numeroNota: i.numeroNota,
      numeroRemision: i.numeroRemision,
      fecha,
      proveedor: i.proveedor?.nombre || '—',
      tipoIngreso: i.tipoIngreso,
      periodoCerrado,
      puedeEditar: !periodoCerrado && !esRestringido,
      editado: Boolean(i.editado),
    };
  });
}

async function listarReporteSalidas(buscar = '') {
  const cierres = await prisma.almMedCierreMensual.findMany({
    where: { estado: 'CERRADO' },
    select: { periodo: true },
  });
  const periodosCerrados = new Set(cierres.map((c) => fmtFechaIso(c.periodo).slice(0, 7)));

  const q = String(buscar || '').trim();
  const qNum = Number(q);
  const where = q
    ? {
        OR: [
          ...(Number.isInteger(qNum) && qNum > 0 ? [{ numeroSalida: qNum }] : []),
          { numeroPedido: { contains: q, mode: 'insensitive' } },
        ],
      }
    : {};

  const salidas = await prisma.almMedSalida.findMany({
    where,
    include: { unidadDestino: { select: { nombre: true } } },
    orderBy: [{ fechaSalida: 'desc' }, { id: 'desc' }],
    take: 100,
  });

  return salidas.map((s) => {
    const fecha = fmtFechaIso(s.fechaSalida);
    const periodoCerrado = fecha ? periodosCerrados.has(fecha.slice(0, 7)) : false;
    const esReembolso = s.tipoSalida === 'EGRESO_REEMBOLSO';
    return {
      id: s.id,
      numeroSalida: s.numeroSalida,
      numeroPedido: s.numeroPedido,
      fecha,
      destino: s.unidadDestino?.nombre || '—',
      tipoSalida: s.tipoSalida,
      periodoCerrado,
      puedeEditar: !periodoCerrado && !esReembolso,
      editado: Boolean(s.editado),
    };
  });
}

// ── Cálculo de Cierre Mensual y Resumen Institucional (Tablas A y B) ─────────

async function calcularMes(periodoStr, almacen = 'REGIONAL LA PAZ', client = prisma) {
  const { desde, hasta, periodoKey, anio, mes, mesNombre } = rangoMes(periodoStr);

  const [productos, lotesPrevios, lotesMes, salidasPrevias, salidasMes] = await Promise.all([
    client.almMedProducto.findMany({
      where: { estado: 'activo' },
      include: { partida: { select: { codigo: true } } },
      orderBy: [{ codigo: 'asc' }, { nombre: 'asc' }],
    }),
    client.almMedLote.findMany({
      where: { ingreso: { fechaIngreso: { lt: desde } } },
      select: { productoId: true, cantidadInicial: true, importeTotal: true },
    }),
    client.almMedLote.findMany({
      where: { ingreso: { fechaIngreso: { gte: desde, lte: hasta } } },
      include: { ingreso: { select: { tipoIngreso: true } } },
    }),
    client.almMedDetalleSalida.findMany({
      where: { salida: { estado: 'ACTIVA', fechaSalida: { lt: desde } } },
      include: { lote: { select: { productoId: true, precioUnitario: true } } },
    }),
    client.almMedDetalleSalida.findMany({
      where: { salida: { estado: 'ACTIVA', fechaSalida: { gte: desde, lte: hasta } } },
      include: { lote: { select: { productoId: true, precioUnitario: true } } },
    }),
  ]);

  const acumulador = new Map();
  for (const p of productos) {
    acumulador.set(p.id, {
      productoId: p.id,
      partidaCodigo: p.partida?.codigo || null,
      codigo: p.codigo,
      descripcion: `${p.nombre} ${p.concentracion || ''}`.trim(),
      formaFarmaceutica: p.formaFarmaceutica || null,
      grupoProducto: p.grupoProducto || null,
      saCant: 0,
      saImp: 0,
      trCant: 0,
      trImp: 0,
      clCant: 0,
      clImp: 0,
      egCant: 0,
      egImp: 0,
    });
  }

  for (const l of lotesPrevios) {
    const a = acumulador.get(l.productoId);
    if (!a) continue;
    a.saCant += Number(l.cantidadInicial);
    a.saImp += Number(l.importeTotal);
  }
  for (const s of salidasPrevias) {
    const a = acumulador.get(s.lote?.productoId);
    if (!a) continue;
    const pu = s.precioUnitarioReembolso != null ? Number(s.precioUnitarioReembolso) : Number(s.lote?.precioUnitario || 0);
    a.saCant -= Number(s.cantidad);
    a.saImp -= Number(s.cantidad) * pu;
  }

  for (const l of lotesMes) {
    const a = acumulador.get(l.productoId);
    if (!a) continue;
    const tipo = l.ingreso?.tipoIngreso || 'compra_local';
    if (tipo === 'transferencia') {
      a.trCant += Number(l.cantidadInicial);
      a.trImp += Number(l.importeTotal);
    } else if (tipo === 'apertura') {
      a.saCant += Number(l.cantidadInicial);
      a.saImp += Number(l.importeTotal);
    } else {
      // compra_local y reembolso
      a.clCant += Number(l.cantidadInicial);
      a.clImp += Number(l.importeTotal);
    }
  }

  for (const s of salidasMes) {
    const a = acumulador.get(s.lote?.productoId);
    if (!a) continue;
    const pu = s.precioUnitarioReembolso != null ? Number(s.precioUnitarioReembolso) : Number(s.lote?.precioUnitario || 0);
    a.egCant += Number(s.cantidad);
    a.egImp += Number(s.cantidad) * pu;
  }

  const detalles = [];
  const totales = {
    saldoAnteriorImporte: 0,
    transferenciaImporte: 0,
    compraLocalImporte: 0,
    totalIngresosImporte: 0,
    egresoImporte: 0,
    saldoMesImporte: 0,
  };

  for (const a of acumulador.values()) {
    const totIngCant = a.trCant + a.clCant;
    const totIngImp = redondear(a.trImp + a.clImp, 2);
    const smCant = a.saCant + totIngCant - a.egCant;
    const smImp = redondear(a.saImp + totIngImp - a.egImp, 2);

    const fila = {
      productoId: a.productoId,
      partidaCodigo: a.partidaCodigo,
      codigo: a.codigo,
      descripcion: a.descripcion,
      formaFarmaceutica: a.formaFarmaceutica,
      grupoProducto: a.grupoProducto,
      saldoAnteriorCantidad: redondear(a.saCant, 3),
      saldoAnteriorPrecio: a.saCant > 0 ? redondear(a.saImp / a.saCant, 6) : 0,
      saldoAnteriorImporte: redondear(a.saImp, 2),
      transferenciaCantidad: redondear(a.trCant, 3),
      transferenciaPrecio: a.trCant > 0 ? redondear(a.trImp / a.trCant, 6) : 0,
      transferenciaImporte: redondear(a.trImp, 2),
      compraLocalCantidad: redondear(a.clCant, 3),
      compraLocalPrecio: a.clCant > 0 ? redondear(a.clImp / a.clCant, 6) : 0,
      compraLocalImporte: redondear(a.clImp, 2),
      totalIngresosCantidad: redondear(totIngCant, 3),
      totalIngresosPrecio: totIngCant > 0 ? redondear(totIngImp / totIngCant, 6) : 0,
      totalIngresosImporte: totIngImp,
      egresoCantidad: redondear(a.egCant, 3),
      egresoImporte: redondear(a.egImp, 2),
      saldoMesCantidad: redondear(smCant, 3),
      saldoMesPrecio: smCant > 0 ? redondear(smImp / smCant, 6) : 0,
      saldoMesImporte: smImp,
    };

    detalles.push(fila);
    totales.saldoAnteriorImporte = redondear(totales.saldoAnteriorImporte + fila.saldoAnteriorImporte, 2);
    totales.transferenciaImporte = redondear(totales.transferenciaImporte + fila.transferenciaImporte, 2);
    totales.compraLocalImporte = redondear(totales.compraLocalImporte + fila.compraLocalImporte, 2);
    totales.totalIngresosImporte = redondear(totales.totalIngresosImporte + fila.totalIngresosImporte, 2);
    totales.egresoImporte = redondear(totales.egresoImporte + fila.egresoImporte, 2);
    totales.saldoMesImporte = redondear(totales.saldoMesImporte + fila.saldoMesImporte, 2);
  }

  return { periodo: desde, desde, hasta, periodoKey, anio, mes, mesNombre, almacen, detalles, totales };
}

function construirTablasResumen(detalles, meta) {
  const gruposOficiales = clasificador.grupos();
  const mapa = new Map();

  gruposOficiales.forEach((grupoNombre, idx) => {
    mapa.set(grupoNombre, {
      numero: idx + 1,
      grupo: grupoNombre,
      saCant: 0,
      saImp: 0,
      trCant: 0,
      trImp: 0,
      clCant: 0,
      clImp: 0,
      tiCant: 0,
      tiImp: 0,
      egCant: 0,
      egImp: 0,
      smCant: 0,
      smImp: 0,
      itemsConStock: 0,
    });
  });

  for (const d of detalles) {
    const c = clasificador.clasificar(d.codigo, d.grupoProducto);
    const destino = mapa.has(c.grupo) ? c.grupo : 'OTROS MATERIALES Y SUMINISTROS';
    const g = mapa.get(destino);

    const saCant = Number(d.saldoAnteriorCantidad || 0);
    const saImp = Number(d.saldoAnteriorImporte || 0);
    const trCant = Number(d.transferenciaCantidad || 0);
    const trImp = Number(d.transferenciaImporte || 0);
    const clCant = Number(d.compraLocalCantidad || 0);
    const clImp = Number(d.compraLocalImporte || 0);
    const tiCant = Number(d.totalIngresosCantidad ?? trCant + clCant);
    const tiImp = Number(d.totalIngresosImporte ?? trImp + clImp);
    const egCant = Number(d.egresoCantidad || 0);
    const egImp = Number(d.egresoImporte || 0);
    const smCant = Number(d.saldoMesCantidad ?? saCant + tiCant - egCant);
    const smImp = Number(d.saldoMesImporte ?? saImp + tiImp - egImp);

    g.saCant += saCant;
    g.saImp += saImp;
    g.trCant += trCant;
    g.trImp += trImp;
    g.clCant += clCant;
    g.clImp += clImp;
    g.tiCant += tiCant;
    g.tiImp += tiImp;
    g.egCant += egCant;
    g.egImp += egImp;
    g.smCant += smCant;
    g.smImp += smImp;
    if (smCant > 0) g.itemsConStock += 1;
  }

  const tablaA = [];
  const totalesA = { saldoAnterior: 0, transferencias: 0, comprasLocales: 0, totalIngresos: 0, egresos: 0, saldoMes: 0 };
  const tablaB = [];
  const totalesB = {
    cantidades: { saldoInicial: 0, entradas: 0, salidas: 0, saldoFinal: 0 },
    valores: { saldoInicial: 0, entradas: 0, salidas: 0, saldoFinal: 0 },
  };

  for (const g of mapa.values()) {
    const rowA = {
      numero: g.numero,
      grupo: g.grupo,
      saldoAnterior: redondear(g.saImp, 2),
      transferencias: redondear(g.trImp, 2),
      comprasLocales: redondear(g.clImp, 2),
      totalIngresos: redondear(g.tiImp, 2),
      egresos: redondear(g.egImp, 2),
      saldoMes: redondear(g.smImp, 2),
    };
    tablaA.push(rowA);
    totalesA.saldoAnterior = redondear(totalesA.saldoAnterior + rowA.saldoAnterior, 2);
    totalesA.transferencias = redondear(totalesA.transferencias + rowA.transferencias, 2);
    totalesA.comprasLocales = redondear(totalesA.comprasLocales + rowA.comprasLocales, 2);
    totalesA.totalIngresos = redondear(totalesA.totalIngresos + rowA.totalIngresos, 2);
    totalesA.egresos = redondear(totalesA.egresos + rowA.egresos, 2);
    totalesA.saldoMes = redondear(totalesA.saldoMes + rowA.saldoMes, 2);

    const rowB = {
      numero: g.numero,
      grupo: g.grupo,
      itemsConStock: g.itemsConStock,
      cantidades: {
        saldoInicial: redondear(g.saCant, 3),
        entradas: redondear(g.tiCant, 3),
        salidas: redondear(g.egCant, 3),
        saldoFinal: redondear(g.smCant, 3),
      },
      valores: {
        saldoInicial: rowA.saldoAnterior,
        entradas: rowA.totalIngresos,
        salidas: rowA.egresos,
        saldoFinal: rowA.saldoMes,
      },
    };
    tablaB.push(rowB);
    totalesB.cantidades.saldoInicial = redondear(totalesB.cantidades.saldoInicial + rowB.cantidades.saldoInicial, 3);
    totalesB.cantidades.entradas = redondear(totalesB.cantidades.entradas + rowB.cantidades.entradas, 3);
    totalesB.cantidades.salidas = redondear(totalesB.cantidades.salidas + rowB.cantidades.salidas, 3);
    totalesB.cantidades.saldoFinal = redondear(totalesB.cantidades.saldoFinal + rowB.cantidades.saldoFinal, 3);
    totalesB.valores.saldoInicial = totalesA.saldoAnterior;
    totalesB.valores.entradas = totalesA.totalIngresos;
    totalesB.valores.salidas = totalesA.egresos;
    totalesB.valores.saldoFinal = totalesA.saldoMes;
  }

  return { meta, tablaA, totalesA, tablaB, totalesB };
}

function advertenciaCierre(cierre) {
  if (!cierre) return;
  const filas = cierre.detalles?.length ?? cierre._count?.detalles;
  const avisos = [];
  if (filas !== undefined && cierre.totalItems !== filas) {
    avisos.push(`El cierre declara ${cierre.totalItems} ítems y conserva ${filas} detalles.`);
  }
  if (cierre.detalles) {
    const saldo = cierre.detalles.reduce((suma, d) => suma + Number(d.saldoMesImporte), 0);
    const diferencia = redondear(Number(cierre.importeSaldoMes) - saldo, 2);
    if (diferencia) {
      const monto = Math.abs(diferencia).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      avisos.push(`El saldo de cabecera es Bs ${monto} ${diferencia > 0 ? 'mayor' : 'menor'} que la suma del detalle.`);
    }
  }
  return avisos.length ? avisos.join(' ') : undefined;
}

async function obtenerResumenMensual(periodoStr, almacen = 'REGIONAL LA PAZ') {
  const { desde, hasta, periodoKey, anio, mes, mesNombre } = rangoMes(periodoStr);

  const cierre = await prisma.almMedCierreMensual.findFirst({
    where: { periodo: { gte: desde, lte: hasta } },
    include: {
      usuario: { select: { nombre: true, apellido: true } },
      detalles: true,
    },
  });

  const detalles = cierre ? cierre.detalles : (await calcularMes(periodoKey, almacen)).detalles;

  return construirTablasResumen(detalles, {
    periodo: periodoKey,
    periodoFecha: fmtFechaIso(desde),
    mes,
    mesNombre,
    anio,
    fechaDesde: fmtFechaIso(desde),
    fechaHasta: fmtFechaIso(hasta),
    almacen: cierre ? cierre.almacen : almacen,
    estado: cierre ? 'CERRADO' : 'PRELIMINAR',
    cierreId: cierre?.id || null,
    cerradoEn: cierre?.cerradoEn || null,
    usuarioCierre: cierre?.usuario ? `${cierre.usuario.nombre} ${cierre.usuario.apellido}`.trim() : null,
    observacion: cierre?.observacion || null,
    totalItemsCatalogo: detalles.length,
    advertencia: advertenciaCierre(cierre),
  });
}

async function listarCierresMensuales() {
  const cierres = await prisma.almMedCierreMensual.findMany({
    include: { usuario: { select: { nombre: true, apellido: true } }, _count: { select: { detalles: true } } },
    orderBy: { periodo: 'desc' },
  });
  return cierres.map((c) => ({
    id: c.id,
    periodo: fmtFechaIso(c.periodo),
    fechaDesde: fmtFechaIso(c.fechaDesde),
    fechaHasta: fmtFechaIso(c.fechaHasta),
    almacen: c.almacen,
    estado: c.estado,
    totalItems: c.totalItems,
    advertencia: advertenciaCierre(c),
    importeSaldoMes: Number(c.importeSaldoMes),
    cerradoEn: c.cerradoEn,
    usuario: c.usuario ? `${c.usuario.nombre} ${c.usuario.apellido}`.trim() : null,
  }));
}

async function previewCierreMensual(periodoStr, almacen = 'REGIONAL LA PAZ') {
  const { desde, periodoKey } = rangoMes(periodoStr);
  const cierre = await prisma.almMedCierreMensual.findFirst({
    where: { periodo: desde, estado: 'CERRADO' },
    include: { detalles: { orderBy: [{ codigo: 'asc' }, { id: 'asc' }] } },
  });
  if (cierre) {
    return {
      periodo: fmtFechaIso(cierre.periodo),
      fechaDesde: fmtFechaIso(cierre.fechaDesde),
      fechaHasta: fmtFechaIso(cierre.fechaHasta),
      totalItems: cierre.totalItems,
      advertencia: advertenciaCierre(cierre),
      totales: {
        saldoAnteriorImporte: Number(cierre.importeSaldoAnterior),
        transferenciaImporte: Number(cierre.importeIngresosTransferencia),
        compraLocalImporte: Number(cierre.importeIngresosCompraLocal),
        totalIngresosImporte: Number(cierre.importeTotalIngresos),
        egresoImporte: Number(cierre.importeEgresos),
        saldoMesImporte: Number(cierre.importeSaldoMes),
      },
      resumenGrupos: construirTablasResumen(cierre.detalles, { periodo: periodoKey, almacen: cierre.almacen }).tablaA,
      detalles: cierre.detalles,
    };
  }
  const calc = await calcularMes(periodoStr, almacen);
  const resumen = construirTablasResumen(calc.detalles, { periodo: calc.periodoKey, almacen });
  return {
    periodo: fmtFechaIso(calc.periodo),
    fechaDesde: fmtFechaIso(calc.desde),
    fechaHasta: fmtFechaIso(calc.hasta),
    totalItems: calc.detalles.length,
    totales: calc.totales,
    resumenGrupos: resumen.tablaA,
    detalles: calc.detalles,
  };
}

async function previewProductoCierre(productoId, periodoStr) {
  const calc = await previewCierreMensual(periodoStr);
  const item = calc.detalles.find((d) => d.productoId === Number(productoId));
  if (!item) throw new ApiError(404, 'producto_no_encontrado', 'Producto no encontrado en el periodo');
  return { periodo: calc.periodo.slice(0, 7), detalle: item };
}

async function congelarCierreMensual(datos, usuarioCtx) {
  return transaccion(async (tx) => {
    const { desde, periodoKey } = rangoMes(datos.periodo);
    const almacen = String(datos.almacen || 'REGIONAL LA PAZ').trim();

    const existente = await tx.almMedCierreMensual.findFirst({
      where: { periodo: desde },
      select: { id: true },
    });
    if (existente) {
      throw new ApiError(409, 'periodo_ya_cerrado', 'Este mes ya fue cerrado y se conserva como documento histórico');
    }

    const calc = await calcularMes(periodoKey, almacen, tx);

    const cierre = await tx.almMedCierreMensual.create({
      data: {
        sedeId: usuarioCtx?.establecimientoId || null,
        almacen,
        periodo: calc.periodo,
        fechaDesde: calc.desde,
        fechaHasta: calc.hasta,
        usuarioId: usuarioCtx?.id || null,
        estado: 'CERRADO',
        totalItems: calc.detalles.length,
        importeSaldoAnterior: calc.totales.saldoAnteriorImporte,
        importeIngresosTransferencia: calc.totales.transferenciaImporte,
        importeIngresosCompraLocal: calc.totales.compraLocalImporte,
        importeTotalIngresos: calc.totales.totalIngresosImporte,
        importeEgresos: calc.totales.egresoImporte,
        importeSaldoMes: calc.totales.saldoMesImporte,
        observacion: datos.observacion || null,
        cerradoEn: new Date(),
      },
    });

    if (calc.detalles.length > 0) {
      await tx.almMedCierreMensualDetalle.createMany({
        data: calc.detalles.map((d) => ({
          ...d,
          sedeId: usuarioCtx?.establecimientoId || null,
          cierreMensualId: cierre.id,
        })),
      });
    }

    return cierre;
  });
}

async function obtenerCierreMensual(id) {
  const cierre = await prisma.almMedCierreMensual.findUnique({
    where: { id: Number(id) },
    include: {
      usuario: { select: { nombre: true, apellido: true } },
      detalles: { orderBy: [{ codigo: 'asc' }, { id: 'asc' }] },
    },
  });
  if (!cierre) throw new ApiError(404, 'cierre_no_encontrado', 'Cierre mensual no encontrado');
  return { ...cierre, advertencia: advertenciaCierre(cierre) };
}

module.exports = {
  listarProductos,
  listarLotesPorProducto,
  listarProveedores,
  crearProveedor,
  listarUnidadesDestino,
  listarSolicitantes,
  crearSolicitante,
  listarInventario,
  listarKardex,
  siguienteNumeroIngreso,
  obtenerIngreso,
  crearIngreso,
  actualizarIngreso,
  siguienteNumeroSalida,
  obtenerSalida,
  crearSalida,
  actualizarSalida,
  procesarReembolso,
  obtenerReembolso,
  listarReporteIngresos,
  listarReporteSalidas,
  obtenerResumenMensual,
  listarCierresMensuales,
  previewCierreMensual,
  previewProductoCierre,
  congelarCierreMensual,
  obtenerCierreMensual,
};
