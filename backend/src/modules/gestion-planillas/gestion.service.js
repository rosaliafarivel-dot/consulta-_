const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const { PDFDocument } = require('pdf-lib');
const ApiError = require('../../utils/api-error');
const prisma = require('../../config/prisma-client');
const { TIPOS, falla, diaBolivia, fechaCivil, dinero, validarPagoTotal, coincidePagoTotal, situacion, requisitos, impedimentos,
  impedimentosCierre, documentosPendientes, mensajeDocumentosPendientes, verificacionesVigentes, pagoConsolidado,
  documentoConDatos, requiereExplicacionExcepcional, exigirExplicacionExcepcional } = require('./reglas');
const comprobantes = require('./comprobantes');

const documentosSelect = { id: true, tipo: true, origen: true, nombre: true, mime: true, sha256: true, creadoEn: true };
const include = { documentos: { select: documentosSelect }, verificaciones: { orderBy: [{ secuencia: 'desc' }, { fecha: 'desc' }, { id: 'desc' }] },
  decision: { include: { recibo: { select: { id: true, numero: true, fecha: true, total: true, numeroComplementaria: true, datos: true } } } } };
const json = valor => JSON.parse(JSON.stringify(valor));
const BANCO_HABILITADO = 'Banco Unión S.A.';

async function actor(usuario, escritura = false) {
  const id = Number(usuario?.id);
  if (!Number.isSafeInteger(id) || id <= 0 || usuario?.rolCodigo === 'PORTAL_EMPLEADOR') falla('Se requiere una sesión institucional de INTEGRA.', 401);
  const u = await prisma.usuario.findUnique({ where: { id }, include: { rol: true } });
  if (!u || u.estado !== 'activo' || u.rol.estado !== 'activo') falla('La sesión ya no está autorizada.', 401);
  const permiso = u.rol.codigo === 'admin' || await prisma.moduloRol.findFirst({ where: { rolId: u.rolId, modulo: { ruta: '/cotizaciones', activo: true } } });
  const revisor = ['admin', 'recepcionista'].includes(u.rol.codigo);
  if (!permiso || (escritura && !revisor)) {
    await prisma.eventoGestion.create({ data: { usuarioId: u.id, operacion: escritura ? 'ESCRITURA_DENEGADA' : 'CONSULTA_DENEGADA', resultado: 'Sin permisos' } });
    falla('No tiene permisos para esta operación de Gestión de Planillas.', 403);
  }
  return { id: u.id, nombre: `${u.nombre} ${u.apellido}`, puedeRevisar: revisor, administra: u.rol.codigo === 'admin' };
}
async function evento(tx, id, u, operacion, resultado = 'OK') {
  await tx.eventoGestion.create({ data: { declaracionId: id, usuarioId: u.id, operacion, resultado } });
}
async function detalle(id, usuario) {
  const u = await actor(usuario);
  if (id.startsWith('fuente:')) return require('./historial-fuentes').detalleFuente(id, u);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, include });
  if (!d) falla('Declaración no encontrada.', 404);
  return presentar(d, u);
}
function presentar(d, u) {
  const pago = pagoConsolidado(d);
  return { ...json(d), total: d.total.toFixed(2), montoAcreditado: pago?.monto || null, situacion: situacion(d, pago),
    requisitos: requisitos(d), impedimentos: impedimentos(d), impedimentosCierre: impedimentosCierre(d),
    permisos: { revisar: u.puedeRevisar }, funcionarioActual: u.nombre,
    parametrosPago: { banco: BANCO_HABILITADO, fechaServidor: new Date().toISOString() } };
}
async function buscar(codigo, usuario) {
  await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({ where: { codigo: String(codigo).trim().toUpperCase() }, select: { id: true } });
  if (!d) falla('No se encontró una declaración con ese código COT-01 exacto.', 404);
  return detalle(d.id, usuario);
}
function filtros(q, historial = false) {
  const where = historial ? { empresaId: Number(q.empresaId) } : { estado: 'PENDIENTE' };
  if (historial && (!Number.isSafeInteger(where.empresaId) || where.empresaId <= 0)) falla('Seleccione una empresa.');
  if (historial && ['PENDIENTE', 'APROBADA', 'RECHAZADA'].includes(q.estado)) where.estado = q.estado;
  if (q.q?.trim()) where.OR = [
    { codigo: { contains: q.q.trim().slice(0, 160), mode: 'insensitive' } },
    { empresa: { razonSocial: { contains: q.q.trim().slice(0, 160), mode: 'insensitive' } } },
    { empresa: { nit: { contains: q.q.trim().slice(0, 160) } } },
    { datos: { path: ['codigoPatronal'], string_contains: q.q.trim().slice(0, 160) } },
  ];
  if (q.periodo) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.periodo)) falla('Periodo inválido.');
    where.periodo = q.periodo;
  }
  let desde = q.desde, hasta = q.hasta;
  const hoy = diaBolivia();
  if (q.fechas === 'hoy') desde = hasta = hoy;
  if (q.fechas === 'mes') { desde = `${hoy.slice(0, 7)}-01`; hasta = hoy; }
  if (q.fechas === 'semana') {
    const f = new Date(`${hoy}T12:00:00Z`); f.setUTCDate(f.getUTCDate() - ((f.getUTCDay() + 6) % 7));
    desde = f.toISOString().slice(0, 10); hasta = hoy;
  }
  if (desde || hasta) {
    if (desde) fechaCivil(desde); if (hasta) fechaCivil(hasta);
    if (desde && hasta && desde > hasta) falla('La fecha inicial debe ser anterior a la final.');
    where.recibidoEn = { ...(desde ? { gte: new Date(`${desde}T00:00:00-04:00`) } : {}),
      ...(hasta ? { lte: new Date(`${hasta}T23:59:59.999-04:00`) } : {}) };
  }
  return where;
}
async function listar(q, usuario) {
  const u = await actor(usuario);
  const historial = Boolean(q.empresaId);
  const base = filtros(q, historial);
  if (historial) return require('./historial-fuentes').listarHistorial(q, base, u, presentar);
  const where = { ...base, ...(!historial && ['dentro', 'mora'].includes(q.categoria) ? { fueraPlazo: q.categoria === 'mora' } : {}) };
  const orden = q.orden === 'asc' ? 'asc' : 'desc';
  const paginaSolicitada = Math.max(1, Math.min(1000000, Math.floor(Number(q.pagina) || 1)));
  return prisma.$transaction(async tx => {
    const [total, pendientes, mora, aprobadas, rechazadas] = await Promise.all([
      tx.declaracionGestion.count({ where }),
      tx.declaracionGestion.count({ where: historial ? { empresaId: base.empresaId, estado: 'PENDIENTE' } : base }),
      tx.declaracionGestion.count({ where: historial ? { empresaId: base.empresaId, estado: 'PENDIENTE', fueraPlazo: true } : { ...base, fueraPlazo: true } }),
      historial ? tx.declaracionGestion.count({ where: { empresaId: base.empresaId, estado: 'APROBADA' } }) : 0,
      historial ? tx.declaracionGestion.count({ where: { empresaId: base.empresaId, estado: 'RECHAZADA' } }) : 0,
    ]);
    const paginas = Math.max(1, Math.ceil(total / 25)), pagina = Math.min(paginaSolicitada, paginas);
    const registros = await tx.declaracionGestion.findMany({ where, take: 25, skip: (pagina - 1) * 25,
      orderBy: [...(historial ? [{ periodo: orden }] : []), { recibidoEn: orden }, { id: orden }],
      select: { id: true, codigo: true, empresaId: true, periodo: true, recibidoEn: true, diaPresentacion: true, fechaLimite: true,
        fueraPlazo: true, estado: true, total: true, datos: true, pagoVerificado: true, excepcional: true,
        verificaciones: { where: { tipo: 'PAGO', instancia: { not: 'principal' } }, orderBy: { secuencia: 'desc' },
          select: { tipo: true, instancia: true, pago: true, verificado: true, retirado: true } },
        decision: { select: { funcionario: true, fecha: true, tipo: true } } } });
    // No enviar nóminas ni todos los documentos en un listado nacional.
    return { registros: registros.map(({ verificaciones, ...d }) => ({ ...json(d), datos: { razonSocial: d.datos.razonSocial, codigoPatronal: d.datos.codigoPatronal,
      dependientes: d.datos.dependientes, horaRecepcionDisponible: d.datos.horaRecepcionDisponible, aporte: d.datos.aporte, complementarios: d.datos.complementarios, recargos: d.datos.recargos }, situacion: situacion(d, pagoConsolidado({ ...d, verificaciones })) })),
      total, pagina, paginas, resumen: { pendientes, dentro: pendientes - mora, mora, aprobadas, rechazadas },
      consultadoEn: new Date().toISOString(), puedeRevisar: u.puedeRevisar };
  }, { isolationLevel: 'RepeatableRead' });
}
async function empresas(q, usuario) {
  await actor(usuario);
  const texto = String(q || '').trim().slice(0, 120);
  if (texto.length < 2) return [];
  return prisma.empresa.findMany({ where: texto ? { OR: [{ razonSocial: { contains: texto, mode: 'insensitive' } }, { nit: { contains: texto } }, { accesoPortal: { numeroPatronal: { contains: texto, mode: 'insensitive' } } }] } : {},
    select: { id: true, razonSocial: true, nit: true, accesoPortal: { select: { numeroPatronal: true } } }, orderBy: { razonSocial: 'asc' }, take: 30 });
}
async function transaccion(id, revision, usuario, accion) {
  const u = await actor(usuario, true);
  if (!Number.isInteger(revision) || revision < 0) falla('Falta la versión del expediente. Actualice la consulta.');
  try { return await prisma.$transaction(async tx => {
    // La escritura condicional toma el bloqueo de fila antes de leer checklist y decidir.
    const cambio = await tx.declaracionGestion.updateMany({ where: { id, revision, estado: 'PENDIENTE' }, data: { revision: { increment: 1 } } });
    if (cambio.count !== 1) falla('Otro funcionario modificó o resolvió esta declaración. Actualice el expediente.', 409);
    const d = await tx.declaracionGestion.findUnique({ where: { id }, include });
    return accion(tx, d, u);
  }); } catch (e) {
    const error = comprobantes.traducirError(e);
    const existe = await prisma.declaracionGestion.count({ where: { id } });
    await evento(prisma, existe ? id : null, u, error.code === 'comprobante_duplicado' ? 'COMPROBANTE_DUPLICADO' : 'OPERACION_RECHAZADA', String(error.code || error.status || 'ERROR'));
    throw error;
  }
}
const esPago = tipo => tipo === 'PAGO' || tipo === 'PAGO_GESTORA';
function pagoActual(d, tipo, instancia) {
  return tipo === 'PAGO' && instancia === 'principal' ? d.pagoVerificado : verificacionesVigentes(d, tipo).get(instancia)?.pago;
}
function ultimoComprobante(d, tipo, instancia) {
  return pagoActual(d, tipo, instancia) || d.verificaciones.find(v => v.tipo === tipo && v.instancia === instancia && v.pago)?.pago;
}
async function guardarVerificacion(tx, d, u, datos) {
  const verificacion = await tx.verificacionGestion.create({ data: { declaracionId: d.id, secuencia: d.revision,
    usuarioId: u.id, funcionario: u.nombre, ...datos } }).catch(error => { throw comprobantes.traducirError(error, Boolean(datos.pago)); });
  d.verificaciones.unshift(verificacion);
}
async function cambiarExcepcional(id, body, usuario) {
  const justificacion = body.justificacion.trim();
  await transaccion(id, body.revision, usuario, async (tx, d, u) => {
    const adicionales = requisitos(d).flatMap(r => r.adicionales);
    if (body.excepcional) {
      // Sólo la activación inicial admite el borrador vacío. Guardar una explicación exige texto.
      if (!justificacion && (d.excepcional || body.justificacion !== '')) exigirExplicacionExcepcional();
    } else {
      if (adicionales.some(documentoConDatos)) falla('Retire individualmente los documentos adicionales con datos antes de volver al flujo ordinario.', 422);
      if (d.excepcional && d.pagoVerificado && !coincidePagoTotal(d.pagoVerificado.monto, d.total)) {
        falla('Regularice la verificación del pago principal antes de volver al flujo ordinario.', 422);
      }
      if (requiereExplicacionExcepcional(d) && d.verificaciones.some(v => v.instancia !== 'principal' ? documentoConDatos(v) :
        v.tipo === 'PAGO' && v.pago && !coincidePagoTotal(v.pago.monto, d.total))) {
        exigirExplicacionExcepcional();
      }
      if ((adicionales.length || d.justificacionExcepcional) && !body.confirmarArchivo) {
        falla('Confirme el archivo de la explicación y de los registros vacíos antes de desactivar el caso excepcional.', 409);
      }
      for (const { tipo, instancia } of adicionales) {
        await guardarVerificacion(tx, d, u, { tipo, instancia, retirado: true, verificado: false, observaciones: '' });
      }
    }
    await tx.declaracionGestion.update({ where: { id }, data: { excepcional: body.excepcional,
      justificacionExcepcional: body.excepcional ? justificacion || null : null,
      fueraPlazo: situacion(d, body.excepcional ? pagoConsolidado(d) : d.pagoVerificado).fueraPlazo } });
    await evento(tx, id, u, body.excepcional ? 'CASO_EXCEPCIONAL' : 'CASO_EXCEPCIONAL_DESACTIVADO',
      body.excepcional ? justificacion || 'Activado sin explicación registrada' : JSON.stringify({ justificacion: d.justificacionExcepcional, documentosArchivados: adicionales.map(v => v.instancia) }));
  });
  return detalle(id, usuario);
}
async function consultarComprobante(id, body, usuario) {
  const u = await actor(usuario, true);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, include });
  if (!d || d.estado !== 'PENDIENTE') falla('Declaración pendiente no encontrada.', 404);
  const { tipo, instancia, comprobante } = body;
  if (instancia !== 'principal' && (!d.excepcional || verificacionesVigentes(d, tipo).get(instancia)?.retirado !== false)) falla('Documento no disponible.', 404);
  try {
    await comprobantes.disponibilidad(prisma, id, tipo, instancia, comprobante, ultimoComprobante(d, tipo, instancia)?.comprobante);
    return { disponible: true };
  } catch (error) {
    if (error.code !== 'comprobante_duplicado') throw error;
    await evento(prisma, id, u, 'COMPROBANTE_DUPLICADO_DETECTADO', `${tipo}: ${instancia}`);
    let referencia;
    if (u.administra) {
      const reserva = await prisma.reservaComprobante.findUnique({ where: { numero: comprobantes.normalizar(comprobante) } });
      const [dueño, tipoOPlanilla] = reserva.propietario.split(':');
      const previo = dueño === 'ventanilla' ? null : await prisma.declaracionGestion.findUnique({ where: { id: dueño }, select: { codigo: true } });
      referencia = dueño === 'ventanilla' ? `Planilla #${tipoOPlanilla}` : previo?.codigo || dueño;
    }
    return { disponible: false, mensaje: error.message, referencia };
  }
}
async function verificar(id, body, usuario) {
  const { tipo, verificado, inconsistencia = false, faltante = false, instancia = 'principal', accion = 'REVISAR' } = body;
  if (!TIPOS.includes(tipo) || typeof verificado !== 'boolean' || typeof inconsistencia !== 'boolean' || typeof faltante !== 'boolean') falla('Verificación inválida.');
  const observaciones = String(body.observaciones || '').trim();
  if (observaciones.length > 2000) falla('La observación no debe superar 2000 caracteres.');
  if (accion === 'REVISAR' && (inconsistencia || faltante) && !observaciones) {
    throw new ApiError(422, 'motivo_documental_requerido', 'Indique el motivo del rechazo del documento.');
  }
  await transaccion(id, body.revision, usuario, async (tx, d, u) => {
    const r = requisitos(d).find(item => item.tipo === tipo);
    const adicional = instancia !== 'principal';
    const anterior = verificacionesVigentes(d, tipo).get(instancia);
    if (adicional && !d.excepcional) falla('Active el caso excepcional para registrar documentos adicionales.');
    if (accion !== 'REVISAR') {
      if (!adicional || (accion === 'AGREGAR' ? !r.aplica || anterior : !anterior || anterior.retirado)) falla('El documento adicional no admite esta operación.', 409);
      if (accion === 'RETIRAR' && documentoConDatos(anterior) && body.confirmarRetiro !== true) {
        falla('Confirme la eliminación del registro adicional con datos. Su historial se conservará.', 409);
      }
      await guardarVerificacion(tx, d, u, { tipo, instancia, verificado: false, retirado: accion === 'RETIRAR', observaciones: '' });
      await evento(tx, id, u, `${accion}_DOCUMENTO`, `${tipo}: ${instancia}`);
    } else {
      if ((!r.aplica && !adicional) || (adicional && (!anterior || anterior.retirado)) || (verificado && (inconsistencia || faltante)) || (inconsistencia && faltante)) {
        falla('Revise el estado y la aplicabilidad del documento.');
      }
      const archivoId = body.archivoId || null;
      if (archivoId && (!r.archivos.some(a => a.id === archivoId) || [...verificacionesVigentes(d, tipo)].some(([clave, v]) => clave !== instancia && !v.retirado && v.archivoId === archivoId))) {
        falla('El archivo no corresponde al requisito o ya está vinculado a otro documento.', 409);
      }
      const previo = esPago(tipo) ? ultimoComprobante(d, tipo, instancia) : null;
      const pago = esPago(tipo) && verificado ? await verificarPago(tx, d, u, tipo, instancia, body.pago || {}, previo) : null;
      const actualizarPago = async () => {
        await tx.declaracionGestion.update({ where: { id }, data: { pagoVerificado: pago || Prisma.DbNull } })
          .catch(error => { throw comprobantes.traducirError(error, Boolean(pago)); });
        d.pagoVerificado = pago;
      };
      const principal = tipo === 'PAGO' && !adicional;
      if (principal && pago) await actualizarPago();
      // Conserva el comprobante que se está corrigiendo en el historial de la misma instancia.
      const respaldo = pago || (esPago(tipo) ? pagoActual(d, tipo, instancia) : null);
      await guardarVerificacion(tx, d, u, { tipo, instancia, verificado, inconsistencia, faltante, observaciones, archivoId,
        presentado: verificado || (!faltante && (body.presentado === true || inconsistencia)), ...(respaldo ? { pago: respaldo } : {}) });
      if (principal && !pago && d.pagoVerificado) await actualizarPago();
      await evento(tx, id, u, `VERIFICAR_${tipo}`, JSON.stringify({ instancia, verificado, inconsistencia, faltante, archivoId,
        ...((inconsistencia || faltante) ? { motivo: observaciones } : {}),
        ...(previo?.comprobante !== pago?.comprobante ? { anterior: previo?.comprobante, actual: pago?.comprobante } : {}) }));
    }
    if (tipo === 'PAGO') await tx.declaracionGestion.update({ where: { id }, data: { fueraPlazo: situacion(d, pagoConsolidado(d)).fueraPlazo } });
  });
  return detalle(id, usuario);
}
async function verificarPago(tx, d, u, tipo, instancia, p, previo) {
  const comprobante = comprobantes.numero(p.comprobante);
  await comprobantes.disponibilidad(tx, d.id, tipo, instancia, comprobante, previo?.comprobante);
  if (tipo === 'PAGO_GESTORA') return { comprobante };
  const ahora = new Date(), hoy = diaBolivia(ahora);
  const fechaPresencial = previo?.fechaPresencial || hoy;
  fechaCivil(p.fechaPago);
  if (p.fechaPago > hoy || p.fechaPago > fechaPresencial) falla('La fecha del depósito no puede ser posterior a hoy ni a su presentación presencial.');
  const monto = d.excepcional ? dinero(p.monto) : validarPagoTotal(p.monto, d.total);
  if (Number(monto) <= 0 || new Prisma.Decimal(monto).gt(d.total)) falla('El importe de cada comprobante debe ser mayor que cero y hasta el total liquidado.', 422);
  return { banco: previo?.banco || BANCO_HABILITADO, comprobante, fechaPago: p.fechaPago, fechaPresencial, monto,
    usuarioId: u.id, funcionario: u.nombre, verificadoEn: ahora.toISOString() };
}
async function validarArchivo(file) {
  if (!file?.buffer?.length || file.buffer.length > 15 * 1024 * 1024) falla('Seleccione un PDF o imagen de hasta 15 MB.');
  let mime;
  try {
    if (file.buffer.subarray(0, 5).toString() === '%PDF-') {
      const pdf = await PDFDocument.load(file.buffer, { ignoreEncryption: false, throwOnInvalidObject: true });
      if (pdf.getPageCount() === 0) throw new Error('PDF sin páginas');
      // No admitir acciones ni archivos incrustados en documentos de consulta.
      for (const [, objeto] of pdf.context.enumerateIndirectObjects()) {
        const texto = objeto.toString().replace(/#([a-f0-9]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        if (/\/(JavaScript|JS|Launch|EmbeddedFiles|OpenAction|AA|RichMedia)\b/.test(texto)) throw new Error('Contenido activo');
      }
      mime = 'application/pdf';
    } else {
      const pdf = await PDFDocument.create();
      if (file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) { await pdf.embedPng(file.buffer); mime = 'image/png'; }
      else if (file.buffer[0] === 255 && file.buffer[1] === 216 && file.buffer[file.buffer.length - 2] === 255 && file.buffer[file.buffer.length - 1] === 217) { await pdf.embedJpg(file.buffer); mime = 'image/jpeg'; }
      else throw new Error('Formato inválido');
    }
  } catch { falla('El archivo está corrupto, cifrado, contiene contenido activo o no es un PDF/PNG/JPEG compatible.'); }
  return { mime, nombre: String(file.originalname || 'documento').replace(/[\x00-\x1f\\/]/g, '_').slice(0, 160),
    contenido: file.buffer, sha256: crypto.createHash('sha256').update(file.buffer).digest('hex') };
}
async function archivo(id, archivoId, usuario) {
  const u = await actor(usuario);
  const a = await prisma.documentoGestion.findFirst({ where: { id: archivoId, declaracionId: id } });
  if (!a) falla('Documento no disponible en esta declaración.', 404);
  await evento(prisma, id, u, 'CONSULTAR_DOCUMENTO');
  return a;
}
async function documentosPortal(id, usuario) {
  const u = await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, select: { codigo: true, empresaId: true, periodo: true, planillaId: true, datos: true } });
  const original = d?.datos?.original;
  const portal = original?.portalDatos;
  if (!portal?.liquidacion?.resultado || !portal.liquidacion.parametrosInstitucionales || !portal.totales || !portal.trabajadores?.length || !original.presentadaEn) {
    falla('Esta versión de la declaración no conserva los datos necesarios para generar el documento del Portal.', 404);
  }
  if (original.id !== d.planillaId || original.codigoTramite !== d.codigo || original.empresaId !== d.empresaId || portal.empresa?.id !== d.empresaId ||
      `${original.periodoGestion}-${String(original.periodoMes).padStart(2, '0')}` !== d.periodo) {
    falla('La versión del documento no coincide con la empresa, el trámite o el periodo de este expediente.', 409);
  }
  const referencia = /(?:^|\n)LIQUIDACION_PORTAL:(\{[^\n]+\})\s*$/.exec(original.observaciones || '')?.[1];
  let formulario = portal.formulario;
  if (referencia) {
    try { formulario = { ...JSON.parse(referencia).cot01, ...formulario }; }
    catch { falla('No se puede leer la referencia documental guardada en esta versión.', 422); }
  }
  await evento(prisma, id, u, 'CONSULTAR_DOCUMENTOS_PORTAL');
  return { codigo: d.codigo, gestion: original.periodoGestion, mes: original.periodoMes, presentadaEn: original.presentadaEn, portal: { ...portal, formulario } };
}
async function decidir(id, body, usuario) {
  const u = await actor(usuario, true);
  if (!['APROBADA', 'RECHAZADA'].includes(body.tipo) || body.confirmado !== true || !/^[\w-]{16,80}$/.test(body.claveOperacion || '')) falla('Confirme la decisión y su identificador de operación.');
  const motivo = String(body.motivo || '').trim();
  if (body.tipo === 'RECHAZADA' && !motivo) throw new ApiError(422, 'motivo_rechazo_requerido', 'Indique el motivo del rechazo de la declaración.');
  if (motivo.length > 3000) falla('El motivo no debe superar 3000 caracteres.');
  const previa = await prisma.decisionGestion.findUnique({ where: { declaracionId: id } });
  const mismoIntento = decision => decision && decision.claveOperacion === body.claveOperacion && decision.usuarioId === u.id && decision.tipo === body.tipo && decision.motivo === motivo;
  if (previa) {
    if (!mismoIntento(previa)) falla('La declaración ya fue resuelta por otro intento. Actualice el expediente.', 409);
  } else {
    try {
    await transaccion(id, body.revision, usuario, async (tx, d, responsable) => {
      if (requiereExplicacionExcepcional(d)) exigirExplicacionExcepcional();
      const revision = requisitos(d);
      if (documentosPendientes(revision)) throw new ApiError(422, 'documentos_pendientes', mensajeDocumentosPendientes);
      const faltantes = impedimentos(d);
      if (body.tipo === 'APROBADA' && faltantes.length) falla(`No se puede aprobar: ${faltantes.join('; ')}.`, 422);
      const decision = await tx.decisionGestion.create({ data: { declaracionId: id, claveOperacion: body.claveOperacion, tipo: body.tipo,
        usuarioId: responsable.id, funcionario: responsable.nombre, motivo, checklist: json(revision) } });
      await tx.declaracionGestion.update({ where: { id }, data: { estado: body.tipo } });
      if (d.planillaId) await tx.planillaSalarios.update({ where: { id: d.planillaId }, data: { estado: body.tipo } });
      if (body.tipo === 'APROBADA') {
        const pago = pagoConsolidado(d);
        const recibo = await require('./recibos').emitir(tx, { ...d, pagoVerificado: pago }, decision, responsable.nombre);
        const [gestion, mes] = d.periodo.split('-').map(Number);
        const valores = { estadoAporte: 'VIGENTE', fechaPago: new Date(pago.fechaPago), montoAdeudado: '0.00',
          observaciones: 'Recibo ' + recibo.numero };
        await tx.matrizControlAportes.upsert({ where: { empresaId_periodoGestion_periodoMes: { empresaId: d.empresaId, periodoGestion: gestion, periodoMes: mes } },
          create: { ...valores, empresaId: d.empresaId, periodoGestion: gestion, periodoMes: mes, planillaSalariosId: d.planillaId, fechaVencimiento: new Date(d.fechaLimite) },
          update: valores });
      }
      await evento(tx, id, responsable, body.tipo);
    });
    } catch (error) {
      // Un doble envío puede haber esperado el bloqueo y encontrar la decisión ya confirmada.
      // Sólo se recupera el mismo contenido, usuario y clave; otros intentos siguen en conflicto.
      if (error.status !== 409 || !mismoIntento(await prisma.decisionGestion.findUnique({ where: { declaracionId: id } }))) throw error;
    }
  }
  return { ...await detalle(id, usuario), avisoRecibo: null };
}
async function recuperarRecibo(id, usuario, complementaria = false, formato = 'pdf') {
  await actor(usuario);
  const recibo = await prisma.reciboGestion.findFirst({ where: { decision: { declaracionId: id } } });
  if (!recibo) falla('Este expediente no tiene un recibo emitido. Los registros históricos no se acreditan retroactivamente.', 404);
  require('./recibos').verificarSello(recibo);
  if (formato === 'xlsx') {
    if (complementaria || !recibo.datos.af06) falla('Este recibo histórico no conserva el desglose AF-06. Consulte su PDF original.', 404);
    return { numero: recibo.numero, contenido: await require('./af06').excel(recibo.datos, recibo.sello) };
  }
  const contenido = complementaria ? recibo.complementaria : recibo.contenido;
  if (!contenido) falla('No existe ese documento para esta declaración.', 404);
  return { numero: complementaria ? recibo.numeroComplementaria : recibo.numero, contenido };
}
async function auditoria(id, pagina, usuario) {
  const u = await actor(usuario);
  if (!u.administra) falla('No tiene permisos para consultar la auditoría técnica.', 403);
  const p = Math.max(1, Math.floor(Number(pagina) || 1));
  return prisma.eventoGestion.findMany({ where: { declaracionId: id }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (p - 1) * 25, take: 25 });
}
async function historial(id, pagina, usuario) {
  await actor(usuario);
  return require('./historial-expediente').consultar(id, pagina);
}
module.exports = { actor, detalle, buscar, listar, empresas, verificar, archivo, decidir, recuperarRecibo, auditoria, validarArchivo, filtros,
  cambiarExcepcional, consultarComprobante, documentosPortal, historial };
