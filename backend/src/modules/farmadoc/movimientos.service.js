const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const {
  ESTADOS, ESTADOS_EDITABLES,
  aCentesimas, deCentesimas, aNumero, numeroNoNegativo,
  periodoAnterior, normalizarPeriodo, esDuplicado, textoObligatorio, fechaHora,
} = require('./farmadoc.util');

const ACCIONES_GUARDADO = ['guardar_borrador', 'enviar'];

const INCLUDE_CABECERA = {
  sucursal: { include: { departamento: true } },
  creadoPor: { select: { id: true, nombre: true, apellido: true } },
  validadoPor: { select: { id: true, nombre: true, apellido: true } },
};

const nombreCompleto = (u) => (u ? `${u.nombre} ${u.apellido}`.trim() : null);

function mapMovimiento(m) {
  return {
    fdm_id: m.id,
    fdm_sucursal_id: m.sucursalId,
    fdm_sucursal_nombre: m.sucursal?.nombre ?? null,
    fdm_departamento_nombre: m.sucursal?.departamento?.nombre ?? null,
    fdm_mes: m.mes,
    fdm_anio: m.anio,
    fdm_estado: m.estado,
    fdm_fecha_envio: fechaHora(m.fechaEnvio),
    fdm_comentario_rechazo: m.comentarioRechazo,
    fdm_creado_por_id: m.creadoPorId,
    fdm_creado_por_nombre: nombreCompleto(m.creadoPor),
    fdm_validado_por_id: m.validadoPorId,
    fdm_validado_por_nombre: nombreCompleto(m.validadoPor),
    fdm_validado_en: fechaHora(m.validadoEn),
    fdm_creado_en: fechaHora(m.creadoEn),
  };
}

function mapLinea(insumo, valores) {
  return {
    fdl_insumo_id: insumo.id,
    fdi_nombre: insumo.nombre,
    fdi_categoria_nombre: insumo.categoria?.nombre ?? null,
    fdi_unidad_medida: insumo.unidadMedida,
    fdi_stock_minimo: aNumero(insumo.stockMinimo),
    fdl_saldo_anterior: aNumero(valores.saldoAnterior),
    fdl_ingresos: aNumero(valores.ingresos),
    fdl_egresos: aNumero(valores.egresos),
    fdl_saldo_actual: aNumero(valores.saldoActual),
  };
}

/** Sucursal sobre la que opera el usuario: quien "ve todas" puede elegir; el resto usa la suya. */
function sucursalObjetivo(ctx, solicitada) {
  const s = Number(solicitada);
  if (ctx.verTodos && Number.isInteger(s) && s > 0) return s;
  return ctx.sucursalId;
}

const esBorradorAjeno = (ctx, mov) =>
  ESTADOS_EDITABLES.includes(mov.estado) && mov.creadoPorId !== ctx.usuarioId && !ctx.verTodos;

const listarSucursalesActivas = () =>
  prisma.farmadocSucursal.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });

const insumosActivos = () =>
  prisma.farmadocInsumo.findMany({
    where: { activo: true },
    include: { categoria: true },
    orderBy: [{ categoria: { nombre: 'asc' } }, { nombre: 'asc' }],
  });

/**
 * HU4.1: saldo anterior = saldo actual del MES PREVIO de esa misma sucursal e
 * insumo (no el último dato disponible en general). Devuelve Map insumoId -> saldo.
 */
async function saldosDelMesPrevio(db, sucursalId, mes, anio) {
  const prev = periodoAnterior(mes, anio);
  const lineas = await db.farmadocMovimientoLinea.findMany({
    where: { movimiento: { sucursalId, mes: prev.mes, anio: prev.anio } },
    select: { insumoId: true, saldoActual: true },
  });
  return new Map(lineas.map((l) => [l.insumoId, aNumero(l.saldoActual)]));
}

// ── Carga del movimiento mensual (HU4.1 – HU4.3) ─────────────────────

async function obtenerCarga(ctx, query = {}, hoy = new Date()) {
  const { mes, anio } = normalizarPeriodo(query, hoy);
  const sucursalId = sucursalObjetivo(ctx, query.sucursalId);
  const selector = ctx.verTodos ? await listarSucursalesActivas() : [];
  const base = {
    mes, anio,
    sucursales: selector.map((s) => ({ fds_id: s.id, fds_nombre: s.nombre })),
    sucursal: null, movimiento: null, lineas: [], editable: false, mensaje: null,
  };

  const sucursal = sucursalId
    ? await prisma.farmadocSucursal.findFirst({ where: { id: sucursalId, activo: true } })
    : null;
  if (!sucursal) {
    return { ...base, mensaje: 'Tu usuario no tiene una sucursal activa asignada. Pide a un administrador que te asigne una.' };
  }
  base.sucursal = { fds_id: sucursal.id, fds_nombre: sucursal.nombre };

  const existente = await prisma.farmadocMovimiento.findUnique({
    where: { sucursalId_mes_anio: { sucursalId: sucursal.id, mes, anio } },
    include: { ...INCLUDE_CABECERA, lineas: true },
  });

  // HU4.3: mientras está en borrador sólo lo ve/edita quien lo creó (o quien "ve todas").
  let visible = existente;
  let bloqueado = false;
  let mensaje = null;
  if (existente && esBorradorAjeno(ctx, existente)) {
    visible = null;
    bloqueado = true;
    mensaje = 'Este movimiento está en borrador y fue creado por otra persona. Solo esa persona o un administrador pueden verlo.';
  }

  const [insumos, previos] = await Promise.all([insumosActivos(), saldosDelMesPrevio(prisma, sucursal.id, mes, anio)]);
  const guardadas = new Map((visible?.lineas ?? []).map((l) => [l.insumoId, l]));

  const lineas = insumos.map((insumo) => {
    const guardada = guardadas.get(insumo.id);
    if (guardada) return mapLinea(insumo, guardada);
    const saldo = previos.get(insumo.id) ?? 0;
    return mapLinea(insumo, { saldoAnterior: saldo, ingresos: 0, egresos: 0, saldoActual: saldo });
  });

  const editable = ctx.permisos.movimientos.crear && !bloqueado
    && (!visible || ESTADOS_EDITABLES.includes(visible.estado));

  return { ...base, movimiento: visible ? mapMovimiento(visible) : null, lineas, editable, mensaje };
}

/**
 * HU4.2 / HU4.3: guarda como borrador o envía. Saldo anterior y saldo actual se
 * recalculan SIEMPRE en el servidor; nunca se confía en lo que manda el navegador.
 */
async function guardarCarga(ctx, body = {}, ahora = new Date()) {
  const accion = body.accion;
  if (!ACCIONES_GUARDADO.includes(accion)) {
    throw new ApiError(400, 'accion_invalida', `accion debe ser una de: ${ACCIONES_GUARDADO.join(', ')}`);
  }
  const mes = Number(body.mes);
  const anio = Number(body.anio);
  if (!Number.isInteger(mes) || mes < 1 || mes > 12 || !Number.isInteger(anio) || anio < 2020 || anio > 2100) {
    throw new ApiError(400, 'datos_invalidos', 'Período inválido: mes 1-12 y año 2020-2100.');
  }

  const sucursalId = sucursalObjetivo(ctx, body.sucursalId);
  const pidioOtra = body.sucursalId !== undefined && body.sucursalId !== null && Number(body.sucursalId) !== sucursalId;
  if (!sucursalId || pidioOtra) {
    throw new ApiError(403, 'no_autorizado', 'No se pudo guardar: no tienes permiso sobre esa sucursal.');
  }
  const sucursal = await prisma.farmadocSucursal.findFirst({ where: { id: sucursalId, activo: true } });
  if (!sucursal) throw new ApiError(400, 'sucursal_invalida', 'La sucursal no existe o está inactiva.');

  const existente = await prisma.farmadocMovimiento.findUnique({
    where: { sucursalId_mes_anio: { sucursalId, mes, anio } },
  });
  if (existente) {
    if (!ESTADOS_EDITABLES.includes(existente.estado)) {
      throw new ApiError(409, 'movimiento_no_editable', 'No se pudo guardar: el movimiento ya no está editable.');
    }
    if (esBorradorAjeno(ctx, existente)) {
      throw new ApiError(403, 'no_autorizado', 'Este movimiento fue creado por otra persona. Solo esa persona o un administrador pueden editarlo.');
    }
  }

  const [insumos, previos] = await Promise.all([insumosActivos(), saldosDelMesPrevio(prisma, sucursalId, mes, anio)]);
  const entradas = new Map((Array.isArray(body.lineas) ? body.lineas : []).map((l) => [Number(l.insumoId), l]));

  const filas = insumos.map((insumo) => {
    const entrada = entradas.get(insumo.id);
    const ingresos = numeroNoNegativo(entrada?.ingresos);
    const egresos = numeroNoNegativo(entrada?.egresos);
    if (ingresos === null || egresos === null) {
      throw new ApiError(400, 'datos_invalidos',
        `Ingresos y egresos deben ser números mayores o iguales a 0 (revisa "${insumo.nombre}").`);
    }
    const anteriorC = aCentesimas(previos.get(insumo.id) ?? 0);
    const ingresosC = aCentesimas(ingresos);
    const egresosC = aCentesimas(egresos);
    if (egresosC > anteriorC + ingresosC) {
      throw new ApiError(400, 'egresos_superan_saldo',
        `Los egresos de "${insumo.nombre}" (${egresos}) superan el saldo disponible (${deCentesimas(anteriorC + ingresosC)}). Revisa los datos.`);
    }
    return {
      insumoId: insumo.id,
      saldoAnterior: deCentesimas(anteriorC),
      ingresos: deCentesimas(ingresosC),
      egresos: deCentesimas(egresosC),
      saldoActual: deCentesimas(anteriorC + ingresosC - egresosC),
    };
  });

  const enviar = accion === 'enviar';
  const estado = enviar ? ESTADOS.ENVIADO : ESTADOS.BORRADOR;
  const fechaEnvio = enviar ? ahora : null;

  let guardado;
  try {
    guardado = await prisma.$transaction(async (tx) => {
      let movimientoId;
      if (existente) {
        // Guardar como borrador conserva el comentario de rechazo (sigue visible mientras
        // corrigen); recién se limpia al reenviar. La condición de estado evita pisar un
        // movimiento que otro usuario acaba de enviar/validar.
        const actualizado = await tx.farmadocMovimiento.updateMany({
          where: { id: existente.id, estado: { in: ESTADOS_EDITABLES } },
          data: enviar ? { estado, fechaEnvio, comentarioRechazo: null } : { estado, fechaEnvio },
        });
        if (actualizado.count === 0) {
          throw new ApiError(409, 'movimiento_no_editable', 'No se pudo guardar: el movimiento ya no está editable.');
        }
        movimientoId = existente.id;
      } else {
        const creado = await tx.farmadocMovimiento.create({
          data: { sucursalId, creadoPorId: ctx.usuarioId, mes, anio, estado, fechaEnvio },
        });
        movimientoId = creado.id;
      }
      for (const fila of filas) {
        const { insumoId, ...valores } = fila;
        await tx.farmadocMovimientoLinea.upsert({
          where: { movimientoId_insumoId: { movimientoId, insumoId } },
          create: { movimientoId, insumoId, ...valores },
          update: valores,
        });
      }
      return tx.farmadocMovimiento.findUnique({ where: { id: movimientoId }, include: INCLUDE_CABECERA });
    });
  } catch (err) {
    if (esDuplicado(err)) {
      throw new ApiError(409, 'movimiento_duplicado', 'Ya existe un movimiento para esa sucursal y período.');
    }
    throw err;
  }

  return { resultado: estado, movimiento: mapMovimiento(guardado) };
}

// ── Validación (HU4.4 – HU4.5) ───────────────────────────────────────

async function listarPendientes() {
  const filas = await prisma.farmadocMovimiento.findMany({
    where: { estado: ESTADOS.ENVIADO },
    orderBy: { fechaEnvio: 'asc' },
    include: INCLUDE_CABECERA,
  });
  return filas.map(mapMovimiento);
}

async function existeOFalla(id) {
  const m = await prisma.farmadocMovimiento.findUnique({ where: { id }, select: { id: true } });
  if (!m) throw new ApiError(404, 'no_encontrado', 'El movimiento no existe.');
}

async function validar(ctx, idRaw, ahora = new Date()) {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'datos_invalidos', 'Movimiento inválido.');
  const r = await prisma.farmadocMovimiento.updateMany({
    where: { id, estado: ESTADOS.ENVIADO },
    data: { estado: ESTADOS.VALIDADO, validadoPorId: ctx.usuarioId, validadoEn: ahora },
  });
  if (r.count === 0) {
    await existeOFalla(id);
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden validar movimientos en estado enviado.');
  }
  return obtenerCabecera(id);
}

/**
 * Rechazar devuelve el movimiento a 'borrador' (editable de nuevo para quien lo creó) con el
 * motivo obligatorio, igual que Farmadoc. El estado 'rechazado' sólo existe en datos históricos
 * y se trata como editable.
 */
async function rechazar(ctx, idRaw, comentarioRaw) {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'datos_invalidos', 'Movimiento inválido.');
  const comentario = textoObligatorio(comentarioRaw);
  if (!comentario) throw new ApiError(400, 'comentario_obligatorio', 'El comentario de rechazo es obligatorio.');
  const r = await prisma.farmadocMovimiento.updateMany({
    where: { id, estado: ESTADOS.ENVIADO },
    data: { estado: ESTADOS.BORRADOR, comentarioRechazo: comentario, validadoPorId: null, validadoEn: null },
  });
  if (r.count === 0) {
    await existeOFalla(id);
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden rechazar movimientos en estado enviado.');
  }
  return obtenerCabecera(id);
}

async function obtenerCabecera(id) {
  const m = await prisma.farmadocMovimiento.findUnique({ where: { id }, include: INCLUDE_CABECERA });
  return mapMovimiento(m);
}

// ── Historial y detalle (HU4.6) ──────────────────────────────────────

const esVisible = (ctx, mov) => !esBorradorAjeno(ctx, mov);

async function historial(ctx, query = {}, hoy = new Date()) {
  const anio = Number.isInteger(Number(query.anio)) && Number(query.anio) > 0 ? Number(query.anio) : hoy.getFullYear();
  const mesNum = Number(query.mes);
  const mes = Number.isInteger(mesNum) && mesNum >= 1 && mesNum <= 12 ? mesNum : null;

  // Quien tiene sucursal asignada queda acotado a la suya, salvo que "vea todas".
  const acotado = !ctx.verTodos && ctx.sucursalId;
  const activas = acotado ? [] : await listarSucursalesActivas();
  const pedida = Number(query.sucursalId);
  const sucursalId = acotado ? ctx.sucursalId : (Number.isInteger(pedida) && pedida > 0 ? pedida : activas[0]?.id ?? null);

  const vacio = { anio, mes, sucursal: null, sucursales: activas.map((s) => ({ fds_id: s.id, fds_nombre: s.nombre })), movimientos: [] };
  if (!sucursalId) return vacio;

  const sucursal = await prisma.farmadocSucursal.findUnique({ where: { id: sucursalId } });
  if (!sucursal) return vacio;

  const filas = await prisma.farmadocMovimiento.findMany({
    where: { sucursalId, anio, ...(mes ? { mes } : {}) },
    orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
    include: { ...INCLUDE_CABECERA, lineas: { select: { ingresos: true, egresos: true } } },
  });

  const movimientos = filas.filter((m) => esVisible(ctx, m)).map((m) => ({
    ...mapMovimiento(m),
    fdm_total_lineas: m.lineas.length,
    fdm_total_ingresos: deCentesimas(m.lineas.reduce((a, l) => a + aCentesimas(aNumero(l.ingresos)), 0)),
    fdm_total_egresos: deCentesimas(m.lineas.reduce((a, l) => a + aCentesimas(aNumero(l.egresos)), 0)),
  }));

  return { ...vacio, sucursal: { fds_id: sucursal.id, fds_nombre: sucursal.nombre }, movimientos };
}

async function obtenerDetalle(ctx, idRaw) {
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) throw new ApiError(400, 'datos_invalidos', 'Movimiento inválido.');
  const m = await prisma.farmadocMovimiento.findUnique({
    where: { id },
    include: { ...INCLUDE_CABECERA, lineas: { include: { insumo: { include: { categoria: true } } } } },
  });
  if (!m) throw new ApiError(404, 'no_encontrado', 'El movimiento no existe.');

  const puedeVerSucursal = ctx.verTodos || ctx.permisos.movimientos.editar || !ctx.sucursalId || ctx.sucursalId === m.sucursalId;
  if (!puedeVerSucursal || !esVisible(ctx, m)) {
    throw new ApiError(403, 'no_autorizado', 'No tienes permiso para ver este movimiento.');
  }

  const lineas = m.lineas
    .map((l) => mapLinea(l.insumo, l))
    .sort((a, b) => a.fdi_nombre.localeCompare(b.fdi_nombre, 'es'));
  return { movimiento: mapMovimiento(m), lineas };
}

module.exports = {
  obtenerCarga, guardarCarga, listarPendientes, validar, rechazar, historial, obtenerDetalle,
  mapMovimiento, mapLinea, sucursalObjetivo, saldosDelMesPrevio,
};
