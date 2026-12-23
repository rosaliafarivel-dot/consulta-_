const crypto = require('node:crypto');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const reglas = require('./reglas');
const numeros = require('./comprobantes');
const orden = require('./correlatividad');

const { falla, dinero, fechaCivil, diaBolivia, requisitos, estadoDocumental } = reglas;
const selectRecibo = { id: true, numero: true, fecha: true, total: true, numeroComplementaria: true, datos: true };
const include = { periodos: { orderBy: { periodo: 'asc' } },
  comprobantes: { orderBy: [{ fecha: 'asc' }, { id: 'asc' }], include: { evidencias: { select: { id: true, nombre: true, mime: true, sha256: true } } } },
  recibo: { select: selectRecibo } };
const suma = (filas, valor) => filas.reduce((acc, f) => acc.plus(valor(f)), new Prisma.Decimal(0));
const actor = (usuario, escritura) => require('./gestion.service').actor(usuario, escritura);
const cargar = (db, id) => db.operacionGestion.findUnique({ where: { id }, include });
const abiertos = empresaId => ({ empresaId, estado: 'ABIERTA' });
const normalizar = n => numeros.normalizar(n);

async function planillas(db, ids) {
  const registros = await db.declaracionGestion.findMany({ where: { id: { in: ids } }, select: { id: true, empresaId: true } });
  if (!registros.length || registros.length !== new Set(ids).size) falla('Hay expedientes que ya no están disponibles.', 404);
  if (registros.some(d => d.empresaId !== registros[0].empresaId)) throw new ApiError(422, 'empresa_distinta', orden.textoEmpresa);
  return registros[0].empresaId;
}

async function seleccion(db, empresaId, ids) {
  const filas = await orden.obligaciones(db, empresaId);
  const periodos = ids.length ? orden.validarSecuencia(filas, ids) : [];
  return { filas, periodos, total: suma(periodos, p => p.importe).toFixed(2) };
}

async function consultarSeleccion(empresaId, ids, usuario) {
  await actor(usuario, true);
  if (ids.length && await planillas(prisma, ids) !== empresaId) throw new ApiError(422, 'empresa_distinta', orden.textoEmpresa);
  return prisma.$transaction(async tx => {
    const info = await seleccion(tx, empresaId, ids);
    const existente = await tx.operacionGestion.findFirst({ where: abiertos(empresaId), select: { id: true, periodos: { orderBy: { periodo: 'asc' }, select: { declaracionId: true } } } });
    if (ids.length) {
      await exigirImportesVigentes(tx, ids);
      await exigirSinPagoIndividual(tx, ids);
    }
    return { ...info, operacion: existente ? { id: existente.id, ids: existente.periodos.map(p => p.declaracionId) } : null };
  }, { isolationLevel: 'RepeatableRead' });
}

async function registrarEvento(tx, op, u, operacion, resultado = {}) {
  await tx.eventoGestion.createMany({ data: op.periodos.map(p => ({
    declaracionId: p.declaracionId, usuarioId: u.id, operacion, resultado: JSON.stringify(resultado),
  })) });
}

function idsDe(op) { return op.periodos.map(p => p.declaracionId); }
const versionDistinta = () => new ApiError(409, 'revision_cambio', 'Otro funcionario actualizó la revisión. Consulte los cambios antes de continuar.');

async function exigirImportesVigentes(db, ids) {
  const declaraciones = await db.declaracionGestion.findMany({ where: { id: { in: ids }, planillaId: { not: null } },
    select: { periodo: true, recibidoEn: true, datos: true, total: true, planilla: { select: {
      totalAporte: true, liquidaciones: { where: { estado: { not: 'ANULADA' } }, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], take: 1,
        select: { totalLiquidado: true, creadoEn: true } },
    } } } });
  for (const d of declaraciones) {
    const ultima = d.planilla.liquidaciones[0];
    if ((d.datos.aporte && !d.planilla.totalAporte.eq(d.datos.aporte)) ||
        (ultima && ultima.creadoEn > d.recibidoEn && !ultima.totalLiquidado.eq(d.total))) {
      throw new ApiError(409, 'importe_oficial_cambio', `El importe oficial de ${d.periodo} requiere aclaración. Actualice el expediente en origen antes de conciliar.`);
    }
  }
}

async function exigirSinPagoIndividual(db, ids) {
  const expedientes = await db.declaracionGestion.findMany({ where: { id: { in: ids } },
    select: { pagoVerificado: true, excepcional: true, verificaciones: { where: { tipo: 'PAGO' }, orderBy: [{ secuencia: 'desc' }, { fecha: 'desc' }, { id: 'desc' }] } } });
  if (expedientes.some(d => reglas.pagoConsolidado(d))) {
    falla('Una planilla ya tiene un pago registrado en la revisión individual. Complete esa revisión antes de incorporarla a otra operación.', 409);
  }
}

async function abrir(ids, usuario) {
  const u = await actor(usuario, true);
  const empresaId = await planillas(prisma, ids);
  return prisma.$transaction(async tx => {
    await orden.bloquearEmpresa(tx, empresaId);
    const { periodos, total } = await seleccion(tx, empresaId, ids);
    await exigirImportesVigentes(tx, ids);
    const previa = await tx.operacionGestion.findFirst({ where: abiertos(empresaId), include });
    if (previa) {
      if (previa.periodos.length !== periodos.length || previa.periodos.some((m, i) => m.declaracionId !== periodos[i].declaracionId)) {
        throw new ApiError(409, 'revision_abierta', 'Este empleador ya tiene una revisión abierta. Recupérela para continuar o ajustar los periodos.');
      }
      return presentar(tx, previa, u);
    }
    await exigirSinPagoIndividual(tx, ids);
    const op = await tx.operacionGestion.create({ data: { empresaId, total, periodos: { create: periodos.map(p => ({
      declaracionId: p.declaracionId, periodo: p.periodo, importe: p.importe,
    })) } }, include });
    await registrarEvento(tx, op, u, 'OPERACION_INICIADA', { periodos: periodos.map(p => p.periodo) });
    return presentar(tx, op, u);
  });
}

async function vigente(tx, op) {
  const ids = idsDe(op);
  const info = await seleccion(tx, op.empresaId, ids);
  if (!op.total.eq(info.total) || op.periodos.some((p, i) => !p.importe.eq(info.periodos[i].importe))) throw versionDistinta();
  await exigirImportesVigentes(tx, ids);
}

async function contextoExpediente(tx, d, operacionId, pagoIndividual = false) {
  if (d.estado !== 'PENDIENTE') return null;
  const op = await tx.operacionGestion.findFirst({ where: abiertos(d.empresaId), include });
  if (!operacionId) {
    await orden.validarIndividual(tx, d);
    if (op) throw new ApiError(409, 'revision_abierta', 'El empleador tiene una revisión abierta. Continúe desde el espacio de revisión.');
    return null;
  }
  if (!op || op.id !== operacionId || !idsDe(op).includes(d.id)) falla('Este expediente no corresponde a la revisión activa.', 409);
  if (pagoIndividual) falla('Registre los pagos de aportes en la sección financiera de la revisión.', 409);
  await vigente(tx, op);
  return conciliacion(op).pago;
}

function conciliacion(op) {
  const activos = op.comprobantes.filter(c => c.estado !== 'RETIRADO');
  const aceptados = activos.filter(c => c.estado === 'ACEPTADO');
  const monto = suma(aceptados, c => c.monto);
  const diferencia = op.total.minus(monto);
  const pagos = aceptados.map(c => ({ banco: c.banco, comprobante: c.numero, fechaPago: c.fechaPago,
    fechaPresencial: c.fechaPresencial, monto: c.monto.toFixed(2), evidencia: c.evidencia }));
  return { registrados: activos.length, aceptados: aceptados.length, pendientes: activos.filter(c => c.estado === 'EN_REVISION').length,
    monto: monto.toFixed(2), importePendiente: suma(activos.filter(c => c.estado === 'EN_REVISION' && c.monto), c => c.monto).toFixed(2),
    diferencia: diferencia.toFixed(2), pago: pagos.length ? { ...pagos[0], pagos, monto: monto.toFixed(2), fechaPago: pagos.map(p => p.fechaPago).sort().at(-1) } : null };
}

async function expedientes(db, op) {
  const { include } = require('./gestion.service');
  return db.declaracionGestion.findMany({ where: { id: { in: idsDe(op) } }, include, orderBy: { periodo: 'asc' } });
}

function revisionDocumental(d, pago) {
  return requisitos(d, pago).filter(r => r.tipo !== 'PAGO');
}

function requisitosCierre(op, periodos, financiera, checklists) {
  const pendientes = [];
  const impedimentos = [];
  if (financiera.pendientes) pendientes.push('Revise todos los comprobantes bancarios antes de cerrar la revisión.');
  if (!financiera.pago) impedimentos.push('Registre y acepte un comprobante de pago.');
  else if (financiera.diferencia !== '0.00') impedimentos.push('La suma de los comprobantes aceptados debe coincidir exactamente con el importe total.');

  for (const [i, d] of periodos.entries()) {
    if (reglas.requiereExplicacionExcepcional(d)) pendientes.push(`${d.periodo} · ${reglas.mensajeExplicacionExcepcional}`);
    for (const r of checklists[i]) {
      const estados = [r.estadoRevision, ...r.adicionales.map(estadoDocumental)];
      const etiqueta = `${d.periodo} · ${r.nombre}`;
      if (estados.includes('EN_REVISION')) pendientes.push(`${etiqueta}: falta revisar.`);
      if (estados.includes('RECHAZADO')) impedimentos.push(`${etiqueta}: documento rechazado.`);
    }
    for (const aviso of d.datos.inconsistencias || []) impedimentos.push(`${d.periodo} · ${aviso}`);
  }
  if (periodos.length !== op.periodos.length || periodos.some(d => d.empresaId !== op.empresaId || d.estado !== 'PENDIENTE')) {
    pendientes.push('Hay expedientes que ya no corresponden al estado o a la empresa de esta revisión.');
  }
  return { pendientes, impedimentos };
}

async function presentar(db, op, u, bloqueo = null) {
  const financiera = conciliacion(op);
  const ds = await expedientes(db, op);
  const formatos = require('./recibos-institucionales');
  const representantes = await formatos.designaciones(db, ds);
  const recibosInstitucionales = representantes.length && op.estado === 'APROBADA' ? await db.documentoEmitido.findMany({
    where: { expediente: { origen: 'OPERACION_PAGO', referencia: op.id }, tipo: { in: Object.keys(formatos.tipos) } },
    select: { uuid: true, tipo: true, titulo: true },
  }) : [];
  const documentos = ds.map(d => ({ ...require('./gestion.service').presentar(d, u),
    requisitos: revisionDocumental(d, financiera.pago), situacion: reglas.situacion(d, financiera.pago) }));
  const evidencias = ds.flatMap(d => d.documentos.filter(a => a.tipo === 'PAGO').map(archivo => ({ declaracionId: d.id, archivo })));
  return { id: op.id, empresaId: op.empresaId, tipoEmpleador: ds[0]?.empresa?.tipoEmpleador,
    revision: op.revision, estado: op.estado, total: op.total.toFixed(2),
    periodos: documentos, evidencias, comprobantes: op.comprobantes.filter(c => c.estado !== 'RETIRADO').map(({ evidencias, ...c }) => ({
      ...c, adjunto: evidencias.find(a => a.id === c.evidencia) || null,
    })), financiera,
    recibo: op.recibo, bloqueo, representantes, recibosInstitucionales,
    revisionRecibos: representantes.length ? formatos.huellaVista(op, representantes) : null,
    cierre: op.estado === 'ABIERTA' ? requisitosCierre(op, ds, financiera, documentos.map(d => d.requisitos)) : null };
}

async function previsualizarRecibos(id, revision, usuario) {
  return mutar(id, usuario, revision, async (tx, op, u) => {
    exigirAbierta(op);
    const ds = await expedientes(tx, op);
    const financiera = conciliacion(op);
    const cierre = requisitosCierre(op, ds, financiera, ds.map(d => revisionDocumental(d, financiera.pago)));
    if (cierre.pendientes.length || cierre.impedimentos.length) falla(cierre.pendientes[0] || cierre.impedimentos[0], 422);
    const formatos = require('./recibos-institucionales');
    const representantes = await formatos.designaciones(tx, ds);
    if (!representantes.length) falla('Esta revisión usa el formato de recibo histórico.', 422);
    const datos = formatos.contexto(op, ds, financiera.pago, representantes, new Date());
    const archivos = await Promise.all(Object.entries(formatos.tipos).map(async ([tipo, titulo]) => ({
      tipo, titulo, pdf: (await formatos.renderizar(tipo, datos, true)).toString('base64'),
    })));
    const revisionVista = formatos.huellaVista(op, representantes);
    return { revision: revisionVista, confirmacion: formatos.confirmacionVista(revisionVista, u.id), archivos };
  });
}

async function archivoReciboInstitucional(id, uuid, usuario) {
  await actor(usuario, true);
  const formatos = require('./recibos-institucionales');
  return require('../trazabilidad-documental/documentos.service').consultar(uuid, {
    tipo: { in: Object.keys(formatos.tipos) },
    expediente: { origen: 'OPERACION_PAGO', referencia: id },
  }, true);
}

async function historialPagadores(id, usuario) {
  await actor(usuario, true);
  const op = await cargar(prisma, id);
  if (!op) falla('Revisión no encontrada.', 404);
  const grupos = await require('./recibos-institucionales').designaciones(prisma, await expedientes(prisma, op));
  return Promise.all(grupos.map(async ({ id: declaracionId, periodos }) => ({
    periodos, versiones: await prisma.representantePagadorGestion.findMany({
      where: { declaracionId }, orderBy: { version: 'desc' },
    }),
  })));
}

async function detalle(id, usuario) {
  const u = await actor(usuario, true);
  return prisma.$transaction(async tx => {
    const op = await cargar(tx, id);
    if (!op) falla('Revisión no encontrada.', 404);
    let bloqueo = null;
    if (op.estado === 'ABIERTA') {
      try { await vigente(tx, op); } catch (error) { if (error.status !== 409) throw error; bloqueo = error.message; }
    }
    return presentar(tx, op, u, bloqueo);
  }, { isolationLevel: 'RepeatableRead' });
}

async function mutar(id, usuario, revision, ejecutar, { comprobar = true } = {}) {
  const u = await actor(usuario, true);
  try {
    return await prisma.$transaction(async tx => {
      const encontrada = await tx.operacionGestion.findUnique({ where: { id }, select: { empresaId: true } });
      if (!encontrada) falla('Revisión no encontrada.', 404);
      await orden.bloquearEmpresa(tx, encontrada.empresaId);
      const op = await cargar(tx, id);
      if (op.estado === 'ABIERTA' && op.revision !== revision) throw versionDistinta();
      if (comprobar && op.estado === 'ABIERTA') await vigente(tx, op);
      const resultado = await ejecutar(tx, op, u);
      return resultado ?? presentar(tx, await cargar(tx, id), u);
    }, { timeout: 30000 });
  } catch (error) {
    const traducido = numeros.traducirError(error);
    if (traducido.code === 'comprobante_duplicado') {
      const op = await cargar(prisma, id);
      if (op) await registrarEvento(prisma, op, u, 'COMPROBANTE_DUPLICADO');
    }
    throw traducido;
  }
}

function exigirAbierta(op) {
  if (op.estado !== 'ABIERTA') falla('La revisión ya está cerrada.', 409);
}

async function ajustar(id, body, usuario) {
  return mutar(id, usuario, body.revision, async (tx, op, u) => {
    exigirAbierta(op);
    if (body.ids.length && await planillas(tx, body.ids) !== op.empresaId) throw new ApiError(422, 'empresa_distinta', orden.textoEmpresa);
    const info = await seleccion(tx, op.empresaId, body.ids);
    if (body.ids.length) {
      await exigirImportesVigentes(tx, body.ids);
      await exigirSinPagoIndividual(tx, body.ids);
    }
    if (op.periodos.length === info.periodos.length && op.periodos.every((p, i) => p.declaracionId === info.periodos[i].declaracionId)) return;
    if (op.comprobantes.some(c => c.estado !== 'RETIRADO') && !body.confirmarArchivo) {
      falla('Confirme el archivo de los comprobantes antes de cambiar los periodos. Sus números conservarán la reserva histórica.', 409);
    }
    await tx.comprobanteOperacionGestion.updateMany({ where: { operacionId: id, estado: { not: 'RETIRADO' } }, data: { estado: 'RETIRADO' } });
    await registrarEvento(tx, op, u, 'OPERACION_AJUSTADA', { periodos: info.periodos.map(p => p.periodo) });
    if (!info.periodos.length) {
      await tx.operacionGestion.update({ where: { id }, data: { estado: 'CANCELADA', revision: { increment: 1 } } });
      return;
    }
    await tx.periodoOperacionGestion.deleteMany({ where: { operacionId: id } });
    await tx.operacionGestion.update({ where: { id }, data: { total: info.total, revision: { increment: 1 }, periodos: { create: info.periodos.map(p => ({
      declaracionId: p.declaracionId, periodo: p.periodo, importe: p.importe,
    })) } } });
  }, { comprobar: false });
}

async function verificarNumero(db, op, id, numero) {
  const clave = normalizar(numeros.numero(numero));
  const c = op.comprobantes.find(c => c.id === id && c.estado !== 'RETIRADO');
  if (!c) falla('Comprobante no disponible.', 404);
  const reserva = await db.reservaComprobante.findUnique({ where: { numero: clave } });
  if (!reserva || (reserva.propietario === `operacion:${op.id}:${id}` && c.numero && normalizar(c.numero) === clave)) return;
  const interno = reserva.propietario.startsWith(`operacion:${op.id}:`) &&
    op.comprobantes.some(otro => otro.id !== c.id && otro.estado !== 'RETIRADO' && otro.numero && normalizar(otro.numero) === clave);
  throw new ApiError(409, 'comprobante_duplicado', interno
    ? 'El número de transferencia bancaria ingresado ya está registrado dentro de esta revisión. No se puede contabilizar un mismo comprobante más de una vez.'
    : 'Este comprobante bancario ya fue registrado anteriormente en el sistema. No puede utilizarse nuevamente para cancelar otra obligación.');
}

async function disponibilidad(id, body, usuario) {
  await actor(usuario, true);
  const op = await cargar(prisma, id);
  if (!op) falla('Revisión no encontrada.', 404);
  exigirAbierta(op);
  await vigente(prisma, op);
  await verificarNumero(prisma, op, body.id, body.numero);
  return { disponible: true };
}

async function comprobante(id, body, usuario) {
  return mutar(id, usuario, body.revision, async (tx, op, u) => {
    exigirAbierta(op);
    const previo = op.comprobantes.find(c => c.id === body.id && c.estado !== 'RETIRADO');
    if (body.accion !== 'AGREGAR' && !previo) falla('Comprobante no disponible.', 404);
    const rechazar = body.accion === 'RECHAZAR';
    const motivo = body.motivo?.trim();
    if (rechazar && !motivo) throw new ApiError(422, 'motivo_documental_requerido', 'Indique el motivo del rechazo del comprobante.');
    const responsable = { usuarioId: u.id };
    let datos = responsable;
    if (body.accion === 'ACEPTAR' || body.accion === 'BORRADOR' || rechazar) {
      const obligatorio = body.accion === 'ACEPTAR';
      const numero = body.numero?.trim() || (rechazar ? previo.numero : null);
      if (obligatorio || numero) {
        await verificarNumero(tx, op, previo.id, numero);
        await numeros.reservar(tx, numero, `operacion:${op.id}:${previo.id}`, previo.numero);
      }
      const monto = obligatorio || body.monto ? dinero(body.monto) : rechazar ? previo.monto : null;
      if (monto && !new Prisma.Decimal(monto).gt(0)) falla('El importe de cada comprobante debe ser mayor que cero.', 422);
      const fechaPresencial = previo.fechaPresencial || diaBolivia();
      const fechaPago = obligatorio || body.fechaPago ? fechaCivil(body.fechaPago) : rechazar ? previo.fechaPago : null;
      if (fechaPago && fechaPago > fechaPresencial && !rechazar) falla('La fecha del depósito no puede ser posterior a su presentación presencial.', 422);
      const evidencia = body.evidencia === undefined ? previo.evidencia : body.evidencia;
      if (evidencia && !rechazar) await validarVinculoEvidencia(tx, op, previo, evidencia);
      datos = { ...responsable, estado: obligatorio ? 'ACEPTADO' : 'EN_REVISION', monto, numero, fechaPago, fechaPresencial,
        banco: 'Banco Unión S.A.', evidencia: rechazar ? previo.evidencia : evidencia, motivo: null };
    }
    if (rechazar) datos = { ...datos, estado: 'RECHAZADO', motivo };
    if (body.accion === 'RETIRAR') datos = { ...responsable, estado: 'RETIRADO' };
    let comprobante;
    if (body.accion === 'AGREGAR') comprobante = await tx.comprobanteOperacionGestion.create({ data: { operacionId: id, ...responsable } });
    else comprobante = await tx.comprobanteOperacionGestion.update({ where: { id: previo.id }, data: datos })
      .catch(error => { throw numeros.traducirError(error, Boolean(datos.numero)); });
    await registrarEvento(tx, op, u, `PAGO_OPERACION_${body.accion}`, { anterior: previo, comprobante });
    await tx.operacionGestion.update({ where: { id }, data: { revision: { increment: 1 } } });
  });
}

async function archivoEvidencia(db, op, comprobante, id) {
  if (comprobante.evidencias.some(e => e.id === id)) {
    return db.evidenciaOperacionGestion.findFirst({ where: { id, comprobanteId: comprobante.id } });
  }
  return db.documentoGestion.findFirst({ where: { id, tipo: 'PAGO', declaracionId: { in: idsDe(op) }, declaracion: { empresaId: op.empresaId } } });
}

async function exigirEvidenciaUnica(db, op, comprobante, archivo) {
  const otros = op.comprobantes.filter(c => c.id !== comprobante.id && c.estado !== 'RETIRADO' && c.estado !== 'RECHAZADO' && c.evidencia);
  if (!otros.length) return;
  const ids = otros.filter(c => !c.evidencias.some(e => e.id === c.evidencia)).map(c => c.evidencia);
  const repetido = otros.some(c => c.evidencia === archivo.id ||
    c.evidencias.some(e => e.id === c.evidencia && e.sha256 === archivo.sha256)) ||
    (ids.length && await db.documentoGestion.findFirst({ where: { id: { in: ids }, tipo: 'PAGO', sha256: archivo.sha256 }, select: { id: true } }));
  if (repetido) throw new ApiError(409, 'evidencia_pago_duplicada', 'El mismo archivo ya respalda otro comprobante de esta revisión.');
}

async function validarVinculoEvidencia(db, op, comprobante, id) {
  const archivo = await archivoEvidencia(db, op, comprobante, id);
  if (!archivo) falla('La evidencia no corresponde a esta empresa, a sus periodos o al comprobante seleccionado.', 422);
  require('./gestion.service').verificarIntegridadArchivo(archivo);
  await exigirEvidenciaUnica(db, op, comprobante, archivo);
  return archivo;
}

async function adjuntarEvidencia(id, comprobanteId, revision, file, usuario) {
  await actor(usuario, true);
  const archivo = await require('./gestion.service').validarArchivo(file);
  return mutar(id, usuario, revision, async (tx, op, u) => {
    exigirAbierta(op);
    const c = op.comprobantes.find(c => c.id === comprobanteId && c.estado !== 'RETIRADO');
    if (!c) falla('Comprobante no disponible.', 404);
    await exigirEvidenciaUnica(tx, op, c, archivo);
    const misma = c.evidencias.find(e => e.id === c.evidencia && e.sha256 === archivo.sha256);
    if (misma) {
      const existente = await archivoEvidencia(tx, op, c, misma.id);
      if (existente?.contenido && archivo.contenido.equals(existente.contenido)) return;
    }
    const adjunto = await tx.evidenciaOperacionGestion.create({ data: { comprobanteId, usuarioId: u.id, ...archivo } });
    await tx.comprobanteOperacionGestion.update({ where: { id: c.id }, data: { evidencia: adjunto.id, estado: 'EN_REVISION', motivo: null, usuarioId: u.id } });
    await registrarEvento(tx, op, u, 'PAGO_OPERACION_ADJUNTAR', { comprobanteId, evidenciaId: adjunto.id, anterior: c.evidencia });
    await tx.operacionGestion.update({ where: { id }, data: { revision: { increment: 1 } } });
  });
}

async function evidencia(id, comprobanteId, usuario) {
  await actor(usuario);
  const op = await cargar(prisma, id);
  if (!op) falla('Revisión no encontrada.', 404);
  if (op.estado === 'ABIERTA') await vigente(prisma, op);
  const c = op.comprobantes.find(c => c.id === comprobanteId && c.estado !== 'RETIRADO');
  const archivo = c?.evidencia && await archivoEvidencia(prisma, op, c, c.evidencia);
  if (!archivo) falla('Evidencia no disponible.', 404);
  require('./gestion.service').verificarIntegridadArchivo(archivo);
  return archivo;
}

async function decidir(id, body, usuario) {
  const motivo = body.motivo.trim();
  if (body.tipo === 'OBSERVADA' && !motivo) throw new ApiError(422, 'motivo_observacion_requerido', 'Indique el motivo de la observación.');
  if (body.tipo === 'RECHAZADA' && !motivo) throw new ApiError(422, 'motivo_rechazo_requerido', 'Indique el motivo del rechazo de la revisión.');
  return mutar(id, usuario, body.revision, async (tx, op, u) => {
    if (op.estado === body.tipo && op.claveCierre === body.claveOperacion && op.cerradoPor === u.id && op.motivo === motivo) return;
    exigirAbierta(op);
    const ds = await expedientes(tx, op);
    const financiera = conciliacion(op);
    const aprobar = body.tipo === 'APROBADA';
    const checklists = ds.map(d => revisionDocumental(d, financiera.pago));
    const cierre = requisitosCierre(op, ds, financiera, checklists);
    if (financiera.pendientes) falla(cierre.pendientes[0], 422);
    if (aprobar && (!financiera.pago || financiera.diferencia !== '0.00')) throw new ApiError(422, 'pago_no_conciliado', cierre.impedimentos[0]);
    if (ds.some(reglas.requiereExplicacionExcepcional)) reglas.exigirExplicacionExcepcional();
    if (cierre.pendientes.length) throw new ApiError(422, 'documentos_pendientes', cierre.pendientes[0]);
    if (aprobar && cierre.impedimentos.length) falla(cierre.impedimentos[0], 422);
    let datosInstitucionales = null;
    const formatos = require('./recibos-institucionales');
    if (aprobar) {
      const representantes = await formatos.designaciones(tx, ds);
      if (representantes.length) {
        if (body.revisionRecibos && body.revisionRecibos !== formatos.confirmacionVista(formatos.huellaVista(op, representantes), u.id)) {
          throw new ApiError(409, 'recibos_desactualizados', 'Revise la vista previa con la designación y los importes actuales antes de emitir.');
        }
        datosInstitucionales = formatos.contexto(op, ds, financiera.pago, representantes, new Date());
      }
      for (const c of op.comprobantes.filter(c => c.estado === 'ACEPTADO' && c.evidencia)) {
        await validarVinculoEvidencia(tx, op, c, c.evidencia);
      }
    }
    const decisiones = [];
    const observacionPago = aprobar
      ? (() => {
        const refs = (financiera.pago.pagos || [])
          .map(p => [p.banco, p.comprobante ? `Comp. ${p.comprobante}` : null, p.monto ? `Bs ${p.monto}` : null].filter(Boolean).join(' · '))
          .filter(Boolean)
          .join('; ');
        return refs
          ? `Conciliado y acreditado en revisión de operación (${refs}).`
          : 'Conciliado y acreditado en revisión de operación.';
      })()
      : null;
    for (const [i, d] of ds.entries()) {
      const dec = await tx.decisionGestion.create({ data: { operacionId: id, declaracionId: d.id, claveOperacion: crypto.randomUUID(),
        tipo: body.tipo, motivo, usuarioId: u.id, funcionario: u.nombre, checklist: JSON.parse(JSON.stringify(checklists[i])) } });
      decisiones.push(dec);
      if (aprobar) {
        const prevPago = await tx.verificacionGestion.findFirst({
          where: { declaracionId: d.id, tipo: 'PAGO', instancia: 'principal' },
          orderBy: [{ secuencia: 'desc' }, { fecha: 'desc' }],
          select: { secuencia: true },
        });
        await tx.verificacionGestion.create({
          data: {
            declaracionId: d.id,
            tipo: 'PAGO',
            instancia: 'principal',
            secuencia: (prevPago?.secuencia ?? -1) + 1,
            presentado: true,
            retirado: false,
            verificado: true,
            inconsistencia: false,
            faltante: false,
            pago: financiera.pago,
            observaciones: observacionPago,
            usuarioId: u.id,
            funcionario: u.nombre,
            fecha: dec.fecha,
          },
        });
      }
      await tx.declaracionGestion.update({ where: { id: d.id }, data: { estado: body.tipo, revision: { increment: 1 },
        ...(aprobar && { pagoVerificado: financiera.pago, fueraPlazo: reglas.situacion(d, financiera.pago).fueraPlazo }) } });
      if (d.planillaId) await tx.planillaSalarios.update({ where: { id: d.planillaId }, data: { estado: body.tipo } });
      if (d.planillaId && !aprobar) await require('../trazabilidad-documental/documentos.service').sustituirDocumentosPortal(tx, d.planillaId, motivo);
    }
    if (aprobar) {
      const recibo = await require('./recibos').emitirOperacion(tx, op, ds, decisiones[0], u.nombre, financiera.pago, datosInstitucionales?.representantes);
      if (datosInstitucionales) await formatos.emitir(tx, op, decisiones[0], datosInstitucionales);
      for (const d of ds) {
        const [gestion, mes] = d.periodo.split('-').map(Number);
        await require('./gestion.service').regularizarMatriz(tx, d, financiera.pago.fechaPago, recibo.numero, gestion, mes);
      }
    }
    await registrarEvento(tx, op, u, aprobar ? 'OPERACION_APROBADA' : body.tipo === 'OBSERVADA' ? 'CIERRE_OPERACION_OBSERVADA' : 'CIERRE_OPERACION_RECHAZADA', { total: op.total, periodos: op.periodos.length });
    await tx.operacionGestion.update({ where: { id }, data: { estado: body.tipo, claveCierre: body.claveOperacion,
      cerradoPor: u.id, motivo, revision: { increment: 1 } } });
  });
}

module.exports = { consultarSeleccion, abrir, contextoExpediente, detalle, ajustar, comprobante, disponibilidad, adjuntarEvidencia, evidencia, decidir, selectRecibo, previsualizarRecibos, archivoReciboInstitucional, historialPagadores };
