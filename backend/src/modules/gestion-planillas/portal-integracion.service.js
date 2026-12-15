const { sqlCotizaciones } = require('../../middleware/sql-sede');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const { falla, dinero, diaBolivia } = require('./reglas');
const portalPeriodos = require('../cotizaciones/portal-empleador-periodos.service');
const { obtenerBaseUltimaPlanillaPresentada } = require('../../services/liquidacion-portal.service');
const { jwtSecret } = require('../../config/env');
const pagadores = require('./representante-pagador');
const json = v => JSON.parse(JSON.stringify(v));
const claveValida = clave => typeof clave === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(clave);
const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v;
const huella = valor => crypto.createHash('sha256').update(JSON.stringify(ordenar(valor))).digest('hex');

function huellaSolicitud(payload, canonica = true) {
  const formulario = Object.fromEntries(['tipoTramiteCot01', 'formCot02Nro', 'formCot03Nro', 'formularioInspeccion', 'seccionC', 'seccionD', 'representanteLegal', 'regionalMora'].map(k => [k, payload[k]]));
  const valor = { gestion: Number(payload.gestion || payload.periodoGestion), mes: Number(payload.mes || payload.periodoMes),
    trabajadores: payload.trabajadores || payload.lineas || payload.detalles, fechaPago: payload.fechaPago, formulario,
    ...(payload.convalidacion && { convalidacion: payload.convalidacion }) };
  return crypto.createHash('sha256').update(JSON.stringify(canonica ? ordenar(valor) : valor)).digest('hex');
}
async function recuperarEnvio(empresaId, payload, db = prisma) {
  if (payload.presentar !== true) return null;
  if (!claveValida(payload.claveOperacion)) falla('Se requiere el identificador de confirmación de presentación.');
  const expediente = await db.declaracionGestion.findUnique({ where: { envioId: `PORTAL:${payload.claveOperacion}` } });
  const p = expediente?.datos?.original || await db.planillaSalarios.findUnique({ where: { clavePresentacion: payload.claveOperacion }, include: { detalles: true } });
  if (!p || p.portalDatos?.grupo) return null;
  if (p.empresaId !== empresaId || ![huellaSolicitud(payload), huellaSolicitud(payload, false)].includes(p.portalDatos?.huella)) falla('El identificador de presentación pertenece a otro contenido.', 409);
  return p;
}

async function presentar(tx, p, clave, fecha, conformidad) {
  const datos = p.portalDatos;
  if (!datos?.liquidacion?.resultado || !p.codigoTramite) falla('Este borrador histórico no conserva una liquidación digital completa. Revise y confirme la planilla desde el portal.', 422);
  const fechaPresentacion = new Date(diaBolivia(fecha));
  const fechaLimite = datos.liquidacion.fechaObligacionFormal;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaLimite || '')) falla('No se dispone del vencimiento confirmado por el motor de liquidación.', 422);
  const total = dinero(datos.liquidacion.resultado.totalLiquidacionMora);
  const aporte = dinero(p.totalAporte.toString());
  const recargos = new Prisma.Decimal(total).minus(aporte).toFixed(2);
  const d = await tx.declaracionGestion.create({ data: {
    envioId: `PORTAL:${clave}`, codigo: p.codigoTramite, planillaId: p.id, empresaId: p.empresaId,
    periodo: `${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`, recibidoEn: fecha, diaPresentacion: diaBolivia(fecha),
    fechaLimite, fueraPlazo: diaBolivia(fecha) > fechaLimite, total,
    datos: json({ razonSocial: datos.empresa.razonSocial, nit: datos.empresa.nit, codigoPatronal: datos.empresa.numeroPatronal,
      dependientes: p.numeroEmpleados, aporte, complementarios: '0.00', recargos, totalCalculado: total,
      creadoEn: p.creadoEn, presentadoEn: fecha, horaPresentacionDisponible: true, horaRecepcionDisponible: true,
      fuente: 'Portal del Empleador', detalles: p.detalles, portal: datos, inconsistencias: [],
      original: { ...p, estado: 'PRESENTADA', fechaPresentacion, presentadaEn: fecha, clavePresentacion: clave, versionPortal: p.versionPortal + 1 } }),
  } });
  await tx.planillaSalarios.update({ where: { id: p.id }, data: { estado: 'PRESENTADA', fechaPresentacion, presentadaEn: fecha, clavePresentacion: clave, versionPortal: { increment: 1 } } });
  await tx.eventoGestion.create({ data: { declaracionId: d.id, operacion: 'CONFORMIDAD_PORTAL', resultado: JSON.stringify(conformidad), fecha } });
  await tx.eventoGestion.create({ data: { declaracionId: d.id, operacion: 'PRESENTACION_PORTAL', resultado: 'Presentación y recepción confirmadas en una transacción', fecha } });
  return d;
}

async function planillaEditable(db, empresaId, gestion, mes, version) {
  const p = await db.planillaSalarios.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId, periodoGestion: gestion, periodoMes: mes } } });
  if (p && !['BORRADOR', 'RECHAZADA', 'OBSERVADA', 'EN_MORA'].includes(p.estado)) falla('La declaración presentada o resuelta no puede sobrescribirse.', 409);
  if ((p || version !== undefined) && version !== (p?.versionPortal ?? 0)) {
    falla(`El borrador de ${mes}/${gestion} cambió. Consulte su versión actual antes de continuar.`, 409);
  }
  return p;
}

async function guardarPeriodo(tx, { empresaId, gestion, mes, lineas, datos, observaciones, usuarioId, payload }, fecha, grupo = null) {
  const empresa = await tx.empresa.findUnique({ where: { id: empresaId } });
  if (!empresa) falla('Empresa no encontrada.', 404);
  await require('../validacion-planillas/convalidacion').exigir(tx, empresa, payload);
  await portalPeriodos.validarPeriodoDeclarablePortal(empresaId, gestion, mes, fecha, tx);
  let p = await planillaEditable(tx, empresaId, gestion, mes, payload.versionPortal);
  if (p?.estado === 'RECHAZADA' || p?.estado === 'OBSERVADA') {
    await require('../trazabilidad-documental/documentos.service').sustituirDocumentosPortal(tx, p.id);
    const declaracionPrevia = await tx.declaracionGestion.findFirst({ where: { planillaId: p.id }, orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }] });
    p = await tx.planillaSalarios.update({ where: { id: p.id }, data: { estado: 'BORRADOR', presentadaEn: null, clavePresentacion: null, codigoTramite: null, versionPortal: { increment: 1 } } });
    if (declaracionPrevia?.id) {
      await tx.eventoGestion.create({ data: { declaracionId: declaracionPrevia.id, operacion: 'RECTIFICACION_PORTAL', resultado: 'Nueva versión; el expediente rechazado conserva sus datos y documentos originales.' } });
    }
  }
  const regional = payload.regionalMora || datos.formulario?.regionalMora || datos.empresa?.regional || 'LP';
  const codigoTramite = (p?.codigoTramite && !p.codigoTramite.startsWith('MORA-'))
    ? p.codigoTramite
    : await portalPeriodos.generarSiguienteCodigoNtc(tx, { regional, gestion });
  const persistido = json({ ...datos, codigoTramite, huella: huellaSolicitud(payload), ...(grupo && { grupo }) });
  const valores = { numeroEmpleados: lineas.length, totalAporte: datos.totales.totalConsolidadoAporte,
    codigoTramite, portalDatos: persistido, observaciones: observaciones.replace('PENDIENTE_DE_CONFIRMACION', codigoTramite), usuarioRegistroId: Number.isSafeInteger(usuarioId) ? usuarioId : null,
    versionPortal: { increment: 1 }, estado: 'BORRADOR', detalles: { create: lineas } };
  let guardada;
  if (p) {
    await tx.detalleAporte.deleteMany({ where: { planillaId: p.id } });
    guardada = await tx.planillaSalarios.update({ where: { id: p.id }, data: valores, include: { detalles: true } });
  } else {
    guardada = await tx.planillaSalarios.create({ data: { ...valores, empresaId, periodoGestion: gestion, periodoMes: mes,
      fechaPresentacion: new Date(diaBolivia(fecha)), tipoPlanilla: 'ACTIVO_10', estado: 'BORRADOR', versionPortal: 1 }, include: { detalles: true } });
  }
  return guardada;
}

const opcionesTransaccion = { timeout: 30000, maxWait: 15000, isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
async function transaccionSegura(operacion) {
  for (let intento = 0; intento < 3; intento++) {
    try { return await prisma.$transaction(operacion, opcionesTransaccion); }
    catch (e) {
      if (e.code !== 'P2034') throw e;
      if (intento === 2) falla('La declaración cambió durante la presentación. Actualice su estado y vuelva a intentar.', 409);
    }
  }
}
async function guardar(preparada) {
  return transaccionSegura(async tx => {
    await sqlCotizaciones(tx)`SELECT mpr_id FROM empresas WHERE mpr_id = ${preparada.empresaId} FOR UPDATE`;
    return guardarPeriodo(tx, preparada, new Date());
  });
}

const claveMes = p => `${p.gestion}-${String(p.mes).padStart(2, '0')}`;
function ordenarPeriodos(periodos) {
  if (!Array.isArray(periodos) || !periodos.length) falla('Seleccione al menos un período.');
  const normalizados = periodos.map(p => {
    const gestion = Number(p?.gestion ?? p?.periodoGestion);
    const mes = Number(p?.mes ?? p?.periodoMes);
    if (!Number.isInteger(gestion) || gestion < 1900 || gestion > 2200 || !Number.isInteger(mes) || mes < 1 || mes > 12) falla('Período inválido.');
    return { ...p, gestion, mes };
  });
  if (new Set(normalizados.map(claveMes)).size !== normalizados.length) falla('La selección tiene períodos duplicados.');
  return normalizados.sort((a, b) => a.gestion - b.gestion || a.mes - b.mes);
}
const alcanceVerificacion = 'portal-cot01-verificado';
const huellaPeriodo = p => huella({ solicitud: huellaSolicitud(p), version: p.versionPortal ?? 0,
  empresaContacto: p.empresaContacto, observaciones: p.observaciones });
const huellaLiquidacion = l => huella({ resultado: l.resultado, parametros: l.parametrosInstitucionales,
  obligacion: l.fechaObligacionFormal, ufvObligacion: l.ufvObligacion?.valor, ufvPago: l.ufvPago?.valor });

function leerVerificacion(empresaId, p) {
  let v;
  try { v = jwt.verify(p.verificacion || '', jwtSecret, { audience: alcanceVerificacion, algorithms: ['HS256'], subject: String(empresaId) }); }
  catch { falla(`Vuelva a verificar el COT-01 de ${claveMes(p)} antes de continuar.`, 422); }
  if (v.periodo !== claveMes(p)) falla('La verificación pertenece a otro período.', 422);
  return v;
}

async function verificarPeriodo(empresaId, periodo, seleccion, anteriores, preparar) {
  const p = ordenarPeriodos([periodo])[0];
  const periodos = ordenarPeriodos(seleccion);
  const indice = periodos.findIndex(item => claveMes(item) === claveMes(p));
  if (indice < 0 || !Array.isArray(anteriores) || anteriores.length !== indice) falla('Complete primero la verificación de los períodos anteriores.');
  periodos.slice(0, indice).forEach((item, i) => leerVerificacion(empresaId, { ...item, verificacion: anteriores[i] }));
  await planillaEditable(prisma, empresaId, p.gestion, p.mes, p.versionPortal);
  portalPeriodos.validarSeleccionConjunta(await portalPeriodos.obtenerPeriodosSugeridos(empresaId), periodos);
  const preparado = await preparar(p);
  const verificacion = jwt.sign({ periodo: claveMes(p), huella: huellaPeriodo(p), liquidacion: huellaLiquidacion(preparado.datos.liquidacion) },
    jwtSecret, { subject: String(empresaId), audience: alcanceVerificacion, expiresIn: '8h' });
  return { verificacion, portal: preparado.datos };
}

const claveMesOperacion = (clave, periodo, i) => i === 0 ? clave : `${clave}:${claveMes(periodo)}`;
async function candidatosPagador(empresaId, payload) {
  const periodos = ordenarPeriodos(payload.periodos);
  const planillas = periodos.map(p => {
    if (leerVerificacion(empresaId, p).huella !== huellaPeriodo(p)) falla('Vuelva a verificar los períodos antes de elegir al pagador.', 422);
    return { periodo: claveMes(p), detalles: (p.trabajadores || p.lineas || p.detalles || []).map(t => ({ ciTrabajador: t.ci || t.ciTrabajador })) };
  });
  return pagadores.candidatos(prisma, empresaId, planillas);
}

async function guardarConjunto(empresaId, payload, preparar) {
  const { claveOperacion: clave, conformidad } = payload;
  if (conformidad !== true || !claveValida(clave)) falla('Registre su conformidad para confirmar la presentación.');
  const periodos = ordenarPeriodos(payload.periodos);
  const huellaGrupo = huella(periodos.map(huellaPeriodo));
  async function recuperar(db) {
    const expediente = await db.declaracionGestion.findUnique({ where: { envioId: `PORTAL:${clave}` } });
    if (!expediente) return null;
    const original = expediente.datos.original;
    if (expediente.empresaId !== empresaId || original?.portalDatos?.grupo?.huella !== huellaGrupo) {
      falla('El identificador de presentación pertenece a otro contenido.', 409);
    }
    const designacionOriginal = original?.portalDatos?.grupo?.huellaPagador;
    if (designacionOriginal && designacionOriginal !== huella(pagadores.validar(payload.representantePagador))) {
      falla('El identificador de presentación pertenece a otra designación de pagador.', 409);
    }
    if (periodos.length === 1) return [original];
    const restantes = await db.declaracionGestion.findMany({ where: { empresaId, envioId: { in: periodos.slice(1).map((p, i) => `PORTAL:${claveMesOperacion(clave, p, i + 1)}`) } }, orderBy: { periodo: 'asc' } });
    if (restantes.length !== periodos.length - 1) falla('La operación confirmada tiene expedientes faltantes.', 409);
    return [original, ...restantes.map(d => d.datos.original)];
  }
  const anterior = await recuperar(prisma);
  if (anterior) return anterior;
  const representante = pagadores.validar(payload.representantePagador);
  const preparadas = [];
  for (const p of periodos) {
    const verificacion = leerVerificacion(empresaId, p);
    if (verificacion.huella !== huellaPeriodo(p)) falla(`La información de ${claveMes(p)} cambió. Vuelva a verificar su COT-01.`, 422);
    const preparada = await preparar(p);
    if (verificacion.liquidacion !== huellaLiquidacion(preparada.datos.liquidacion)) {
      falla(`La liquidación de ${claveMes(p)} cambió. Vuelva a verificar su COT-01.`, 409);
    }
    preparadas.push(preparada);
  }
  return transaccionSegura(async tx => {
    await sqlCotizaciones(tx)`SELECT mpr_id FROM empresas WHERE mpr_id = ${empresaId} FOR UPDATE`;
    const repetido = await recuperar(tx);
    if (repetido) return repetido;
    const fecha = new Date();
    const diagnostico = await portalPeriodos.obtenerPeriodosSugeridos(empresaId, fecha, tx);
    portalPeriodos.validarSeleccionConjunta(diagnostico, periodos);
    for (const { gestion, mes, datos } of preparadas) {
      const base = await obtenerBaseUltimaPlanillaPresentada(empresaId, gestion, mes, tx);
      const parametros = datos.liquidacion.parametrosInstitucionales;
      if (base.cotizacionUltimaPlanilla !== parametros.cotizacionUltimaPlanilla || base.salarioCotizableUltimaPlanilla !== parametros.salarioCotizableUltimaPlanilla) {
        falla(`La liquidación de ${claveMes({ gestion, mes })} cambió. Vuelva a verificar su COT-01.`, 409);
      }
    }
    const conformidadPortal = { usuario: `empleador-${empresaId}`, fecha, grupoId: clave, periodos: periodos.map(claveMes) };
    const grupo = { id: clave, huella: huellaGrupo, huellaPagador: huella(representante), conformidad: conformidadPortal,
      periodos: preparadas.map(({ gestion, mes, datos }) => ({ gestion, mes, regional: datos.formulario.regionalMora,
        salarioCotizable: new Prisma.Decimal(datos.totales.totalGanadoGlobal).plus(datos.tabla2_diferenciaSmn.totalDiferenciaSmn).toNumber(),
        liquidacion: { ...datos.liquidacion, puntos: [] } })) };
    let ancla;
    for (const [i, preparada] of preparadas.entries()) {
      const p = await guardarPeriodo(tx, preparada, fecha, grupo);
      const declaracion = await presentar(tx, p, claveMesOperacion(clave, preparada, i), fecha, conformidadPortal);
      ancla ||= declaracion.id;
      await portalPeriodos.sincronizarMatrizPortalTx(tx, {
        empresaId, periodoGestion: preparada.gestion, periodoMes: preparada.mes, planillaSalariosId: p.id,
        montoAdeudado: preparada.datos.liquidacion.resultado.totalLiquidacionMora, observacion: `Declarada en Portal (${p.codigoTramite})`,
      });
    }
    await pagadores.guardar(tx, empresaId, ancla, 1, representante, preparadas.map(p => ({ periodo: claveMes(p), detalles: p.lineas })));
    return recuperar(tx);
  });
}
async function historial(empresaId) {
  const filas = await prisma.planillaSalarios.findMany({ where: { empresaId }, orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }], take: 120,
    include: { detalles: true, declaracionesGestion: { take: 1, orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }], include: {
      designacionesPagador: { take: 1, orderBy: { version: 'desc' }, select: { tipo: true, personaId: true, nombre: true, documento: true, complemento: true, version: true, fecha: true } },
      decision: { select: { tipo: true, fecha: true, motivo: true, checklist: true,
        recibo: { select: require('./operaciones').selectRecibo }, operacion: { select: { recibo: { select: require('./operaciones').selectRecibo } } } } } } } } });
  return filas.flatMap(actual => {
    const versiones = actual.estado === 'BORRADOR' ? [null] : [actual.declaracionesGestion[0] || null];
    return versiones.map(d => {
    const p = d?.datos?.original || actual;
    const estado = d ? (d.estado === 'PENDIENTE' ? 'PRESENTADA' : d.estado) : p.estado;
    const motivoRechazo = d?.decision?.motivo || portalPeriodos.extraerMotivoRechazo(p) || null;
    const documentosAfectados = ['RECHAZADA', 'OBSERVADA'].includes(estado) && Array.isArray(d?.decision?.checklist)
      ? d.decision.checklist.filter(r => r?.estadoRevision === 'RECHAZADO' || (Array.isArray(r?.adicionales) && r.adicionales.some(a => a?.inconsistencia || a?.faltante)))
          .map(r => ({
            tipo: r.tipo,
            nombre: r.nombre,
            motivo: r.verificacion?.observaciones?.trim() || r.adicionales?.find(a => a?.observaciones?.trim())?.observaciones?.trim() || null,
          }))
      : [];
    return { estado, periodoGestion: p.periodoGestion, periodoMes: p.periodoMes, numeroEmpleados: p.numeroEmpleados,
      subtotalAporteGeneral: p.portalDatos?.totales?.subtotalPlanillaGeneral ?? null, subtotalAporteDiferenciaSmn: p.portalDatos?.totales?.subtotalPlanillaDiferencia ?? null,
      totalAporteConsolidado: p.totalAporte.toString(), pls_id: p.id, pls_periodo_gestion: p.periodoGestion, pls_periodo_mes: p.periodoMes, pls_numero_empleados: p.numeroEmpleados,
      pls_total_aporte: p.totalAporte.toString(), importeTotalACancelar: d?.total.toString() || p.portalDatos?.liquidacion?.resultado?.totalLiquidacionMora,
      pls_estado: d ? (d.estado === 'PENDIENTE' ? 'PRESENTADA' : d.estado) : p.estado,
      codigoTramite: d?.codigo || p.codigoTramite || /(?:Trámite:|COT-01:|NTC:|CUT:)\s*([A-Z0-9-]+)/i.exec(p.observaciones || '')?.[1] || null,
      creadoEn: p.creadoEn, presentadaEn: p.presentadaEn, decision: d?.decision ? {
        tipo: d.decision.tipo, fecha: d.decision.fecha, motivo: d.decision.motivo,
        recibo: d.decision.recibo || d.decision.operacion?.recibo || null,
      } : null, versionPortal: actual.versionPortal,
      motivoRechazo,
      documentosAfectados,
      representantePagador: d?.designacionesPagador?.[0] || null,
      editableEnPortal: ['BORRADOR', 'RECHAZADA', 'OBSERVADA', 'EN_MORA'].includes(estado) && (!d || d.id === actual.declaracionesGestion[0]?.id) && ['BORRADOR', 'RECHAZADA', 'OBSERVADA', 'EN_MORA'].includes(actual.estado),
      detalles: p.detalles || [],
      portalDatos: p.portalDatos || null,
      estadoDescripcion: d?.estado === 'APROBADA' ? 'Aprobado' : d?.estado === 'RECHAZADA' ? 'Rechazado' : d?.estado === 'OBSERVADA' ? 'Observado' : p.estado === 'EN_MORA' ? 'En mora · Pendiente de declaración' : p.estado === 'BORRADOR' ? 'En preparación · No presentada' : 'Presentada · Pendiente de revisión' };
    });
  });
}
async function consultaPropia(codigo, empresaId) {
  const fila = (await historial(empresaId)).find(p => p.codigoTramite === codigo);
  if (!fila) falla('Declaración no encontrada en su empresa.', 404);
  return fila;
}
module.exports = { guardar, guardarConjunto, verificarPeriodo, historial, consultaPropia, recuperarEnvio, huellaSolicitud, candidatosPagador };
