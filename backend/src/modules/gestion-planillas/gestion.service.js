const crypto = require('crypto');
const { Prisma } = require('@prisma/client');
const { PDFDocument } = require('pdf-lib');
const prisma = require('../../config/prisma-client');
const { TIPOS, falla, diaBolivia, fechaCivil, vencimiento, dinero, situacion, requisitos, impedimentos } = require('./reglas');

const documentosSelect = { id: true, tipo: true, origen: true, nombre: true, mime: true, sha256: true, creadoEn: true };
const include = { documentos: { select: documentosSelect }, verificaciones: { orderBy: { fecha: 'desc' } },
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
  return { id: u.id, nombre: `${u.nombre} ${u.apellido}`, puedeRevisar: revisor };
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
  return { ...json(d), total: d.total.toFixed(2), situacion: situacion(d, d.pagoVerificado), requisitos: requisitos(d), impedimentos: impedimentos(d),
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
        fueraPlazo: true, estado: true, total: true, datos: true, pagoVerificado: true,
        decision: { select: { funcionario: true, fecha: true, tipo: true } } } });
    // No enviar nóminas ni todos los documentos en un listado nacional.
    return { registros: registros.map(d => ({ ...json(d), datos: { razonSocial: d.datos.razonSocial, codigoPatronal: d.datos.codigoPatronal,
      dependientes: d.datos.dependientes, horaRecepcionDisponible: d.datos.horaRecepcionDisponible, aporte: d.datos.aporte, complementarios: d.datos.complementarios, recargos: d.datos.recargos }, situacion: situacion(d, d.pagoVerificado) })),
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
  }); } catch (error) {
    const existe = await prisma.declaracionGestion.count({ where: { id } });
    await prisma.eventoGestion.create({ data: { declaracionId: existe ? id : null, usuarioId: u.id, operacion: 'OPERACION_RECHAZADA', resultado: String(error.status || error.code || 'ERROR') } });
    throw error;
  }
}
async function verificar(id, body, usuario) {
  const { tipo, verificado, inconsistencia = false, faltante = false } = body;
  if (!TIPOS.includes(tipo) || typeof verificado !== 'boolean' || typeof inconsistencia !== 'boolean' || typeof faltante !== 'boolean') falla('Verificación inválida.');
  const observaciones = String(body.observaciones || '').trim();
  if (observaciones.length > 2000) falla('La observación no debe superar 2000 caracteres.');
  if (inconsistencia && !observaciones) falla('Describa la inconsistencia documental.');
  await transaccion(id, body.revision, usuario, async (tx, d, u) => {
    const r = requisitos(d).find(item => item.tipo === tipo);
    if (!r.aplica || (verificado && (inconsistencia || faltante))) falla('Un requisito observado, faltante o no aplicable no puede marcarse como verificado.');
    if (tipo === 'PAGO') {
      let pago = null;
      if (verificado) {
        const p = body.pago || {};
        const ahora = new Date(), hoy = diaBolivia(ahora);
        // La recepción la fija el sistema; una consulta o nueva revisión no cambia su día original.
        const fechaPresencial = d.pagoVerificado?.fechaPresencial || hoy;
        fechaCivil(p.fechaPago);
        if (p.fechaPago > hoy || p.fechaPago > fechaPresencial) falla('La fecha del depósito no puede ser posterior a hoy ni a su presentación presencial.');
        if (!String(p.comprobante || '').trim()) falla('Indique el número de comprobante.');
        pago = { banco: d.pagoVerificado?.banco || BANCO_HABILITADO, comprobante: String(p.comprobante).trim().slice(0, 120),
          fechaPago: p.fechaPago, fechaPresencial, monto: dinero(p.monto), usuarioId: u.id, funcionario: u.nombre, verificadoEn: ahora.toISOString() };
      }
      await tx.declaracionGestion.update({ where: { id }, data: { pagoVerificado: pago || Prisma.DbNull, fueraPlazo: situacion(d, pago).fueraPlazo } });
    }
    await tx.verificacionGestion.create({ data: { declaracionId: id, tipo, verificado, inconsistencia, faltante, observaciones, usuarioId: u.id, funcionario: u.nombre } });
    await evento(tx, id, u, `VERIFICAR_${tipo}`, verificado ? 'VERIFICADO' : 'PENDIENTE');
  });
  return detalle(id, usuario);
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
async function decidir(id, body, usuario) {
  const u = await actor(usuario, true);
  if (!['APROBADA', 'RECHAZADA'].includes(body.tipo) || body.confirmado !== true || !/^[\w-]{16,80}$/.test(body.claveOperacion || '')) falla('Confirme la decisión y su identificador de operación.');
  const motivo = String(body.motivo || '').trim();
  if ((body.tipo === 'RECHAZADA' && !motivo) || motivo.length > 3000) falla('El rechazo requiere una justificación de hasta 3000 caracteres.');
  const previa = await prisma.decisionGestion.findUnique({ where: { declaracionId: id } });
  const mismoIntento = decision => decision && decision.claveOperacion === body.claveOperacion && decision.usuarioId === u.id && decision.tipo === body.tipo && decision.motivo === motivo;
  if (previa) {
    if (!mismoIntento(previa)) falla('La declaración ya fue resuelta por otro intento. Actualice el expediente.', 409);
  } else {
    try {
    await transaccion(id, body.revision, usuario, async (tx, d, responsable) => {
      const faltantes = impedimentos(d);
      if (body.tipo === 'APROBADA' && faltantes.length) falla(`No se puede aprobar: ${faltantes.join('; ')}.`, 422);
      const decision = await tx.decisionGestion.create({ data: { declaracionId: id, claveOperacion: body.claveOperacion, tipo: body.tipo,
        usuarioId: responsable.id, funcionario: responsable.nombre, motivo, checklist: json(requisitos(d)) } });
      await tx.declaracionGestion.update({ where: { id }, data: { estado: body.tipo } });
      if (d.planillaId) await tx.planillaSalarios.update({ where: { id: d.planillaId }, data: { estado: body.tipo } });
      if (body.tipo === 'APROBADA') {
        const recibo = await require('./recibos').emitir(tx, d, decision, responsable.nombre);
        const [gestion, mes] = d.periodo.split('-').map(Number);
        const saldo = new Prisma.Decimal(d.total).minus(d.pagoVerificado.monto);
        const valores = { estadoAporte: saldo.isZero() ? 'VIGENTE' : diaBolivia() > d.fechaLimite ? 'EN_MORA' : 'PENDIENTE',
          fechaPago: new Date(d.pagoVerificado.fechaPago), montoAdeudado: saldo,
          observaciones: `Recibo ${recibo.numero}${recibo.numeroComplementaria ? ' | Saldo: ' + recibo.numeroComplementaria : ''}` };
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
  await actor(usuario);
  const p = Math.max(1, Math.floor(Number(pagina) || 1));
  return prisma.eventoGestion.findMany({ where: { declaracionId: id }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (p - 1) * 25, take: 25 });
}
module.exports = { actor, detalle, buscar, listar, empresas, verificar, archivo, decidir, recuperarRecibo, auditoria, validarArchivo, filtros };
