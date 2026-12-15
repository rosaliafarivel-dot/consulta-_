const crypto = require('crypto');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const { actor } = require('./gestion.service');
const { dinero, vencimiento, falla, situacion } = require('./reglas');

// Adaptador de lectura del legado. No presenta borradores, calcula aportes,
// acredita pagos, transforma resoluciones ASUSS en códigos patronales ni escribe al portal.
function desdePlanilla(p) {
  const codigoOrigen = p.codigoTramite || /(?:Trámite:|COT-01:|NTC:|CUT:)\s*([A-Z0-9-]+)/i.exec(p.observaciones || '')?.[1]?.toUpperCase();
  const codigo = codigoOrigen || null;
  const fechaLimite = vencimiento(p.periodoGestion, p.periodoMes);
  const diaPresentacion = p.fechaPresentacion.toISOString().slice(0, 10);
  const aporte = dinero(p.totalAporte.toString());
  const liquidacion = p.liquidaciones?.[0];
  let referencia = null;
  const referenciaTexto = /LIQUIDACION_PORTAL:(\{[^\n]*\})/.exec(p.observaciones || '')?.[1];
  if (referenciaTexto) { try { referencia = JSON.parse(referenciaTexto); } catch { falla(`La liquidación almacenada de la planilla ${p.id} está dañada. Requiere aclaración.`, 422); } }
  const total = referencia?.resultado?.totalLiquidacionMora !== undefined ? dinero(String(referencia.resultado.totalLiquidacionMora)) : aporte;
  const recargos = new Prisma.Decimal(total).minus(aporte);
  const inconsistencias = [];
  if (recargos.isNegative()) inconsistencias.push('La liquidación existente es inferior al aporte declarado. Requiere aclaración de origen.');
  if (liquidacion && !new Prisma.Decimal(liquidacion.totalLiquidado).equals(total)) inconsistencias.push('El total de la liquidación vigente difiere del COT-01 registrado. Requiere aclaración del origen y una nueva versión.');
  return { envioId: `LEGADO:${p.id}`, codigo, empresaId: p.empresaId, planillaId: p.id,
    periodo: `${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`,
    // DATE legado: no existe hora de recepción. Se preserva el día a medianoche Bolivia y se indica la limitación.
    recibidoEn: new Date(`${diaPresentacion}T00:00:00-04:00`), diaPresentacion, fechaLimite,
    fueraPlazo: diaPresentacion > fechaLimite,
    estado: ['APROBADA', 'RECHAZADA'].includes(p.estado) ? p.estado : 'PENDIENTE', total,
    datos: { razonSocial: p.empresa.razonSocial, nit: p.empresa.nit, codigoPatronal: null,
      dependientes: p.numeroEmpleados, creadoEn: p.creadoEn.toISOString(), presentadoEn: `${diaPresentacion}T00:00:00-04:00`, horaPresentacionDisponible: false, aporte, complementarios: '0.00', recargos: recargos.toFixed(2),
      totalCalculado: liquidacion ? liquidacion.totalLiquidado.toString() : total, inconsistencias, fuente: 'Planilla de salarios existente', horaRecepcionDisponible: false,
      codigoAsignadoInternamente: false, codigoNoDisponible: !codigoOrigen, estadoOrigen: p.estado,
      advertencia: 'Expediente importado del registro existente. Sin archivos originales ni acreditación de pago inferida. El código patronal y la hora de recepción no constan en esta fuente.',
      detalles: JSON.parse(JSON.stringify(p.detalles || [])), liquidacion: liquidacion ? JSON.parse(JSON.stringify(liquidacion)) : null },
  };
}
async function sincronizar(usuario, cursor = 0) {
  const u = await actor(usuario);
  const origen = await prisma.planillaSalarios.findMany({
    where: { id: { gt: cursor }, estado: { in: ['PRESENTADA', 'OBSERVADA', 'APROBADA', 'RECHAZADA'] }, declaracionesGestion: { none: {} } },
    include: { empresa: true, detalles: true, liquidaciones: { where: { estado: { not: 'ANULADA' } }, orderBy: { creadoEn: 'desc' }, take: 1 } },
    orderBy: { id: 'asc' }, take: 100,
  });
  let incorporadas = 0;
  const incidencias = [];
  for (const p of origen) {
    let data;
    try { data = desdePlanilla(p); } catch (error) {
      if ([400, 409, 422].includes(error.status)) { incidencias.push(`Planilla ${p.id}: ${error.message}`); continue; }
      throw error;
    }
    // El código exacto es único. Las colisiones quedan pendientes de aclaración, nunca se selecciona otra empresa.
    try { await prisma.$transaction(async tx => {
      await require('./correlatividad').bloquearEmpresa(tx, data.empresaId);
      const existente = await tx.declaracionGestion.findUnique({ where: { envioId: data.envioId } });
      if (existente) return;
      const colision = data.codigo ? await tx.declaracionGestion.findUnique({ where: { codigo: data.codigo } }) : null;
      if (colision) falla(`Código duplicado ${data.codigo}. Se requiere aclaración del registro de origen.`, 409);
      const d = await tx.declaracionGestion.create({ data });
      await tx.eventoGestion.create({ data: { declaracionId: d.id, usuarioId: u.id, operacion: 'RECEPCION_LEGADO', resultado: 'Sin verificaciones inferidas' } });
      incorporadas++;
    }); } catch (error) {
      if (error.code === 'P2002' && await prisma.declaracionGestion.findUnique({ where: { envioId: data.envioId } })) continue;
      if ([400, 409, 422].includes(error.status)) { incidencias.push(`Planilla ${p.id}: ${error.message}`); continue; }
      throw error;
    }
  }
  return { incorporadas, hayMas: origen.length === 100, cursor: origen.at(-1)?.id || cursor, incidencias };
}

// Contrato interno de la futura API: invocar sólo desde un transporte autenticado de confianza.
// No se expone un endpoint público de recepción ni se acepta identidad de un funcionario desde el portal.
async function recibirEnvio(envio, documentos = [], opcionesInstitucionales = {}) {
  if (!envio.envioId || !/^(COT-01-|NTC-|CUT-)[A-Z0-9-]+$/i.test(envio.codigo || '') || envio.estado !== 'PRESENTADA') falla('El envío debe identificar un formulario COT-01/NTC efectivamente presentado.');
  const huella = crypto.createHash('sha256').update(JSON.stringify({ envio, documentos: documentos.map(a => ({ tipo: a.tipo, nombre: a.originalname,
    sha256: crypto.createHash('sha256').update(a.buffer || Buffer.alloc(0)).digest('hex') })) })).digest('hex');
  try { return await prisma.$transaction(async tx => {
    await require('./correlatividad').bloquearEmpresa(tx, envio.empresaId);
    const anterior = await tx.declaracionGestion.findUnique({ where: { envioId: envio.envioId } });
    if (anterior) {
      if (anterior.datos.huellaEnvio !== huella) falla('Un envío ya recibido no puede sobrescribirse. Envíe una nueva versión.', 409);
      return anterior;
    }
    const fechaLimite = vencimiento(envio.gestion, envio.mes, opcionesInstitucionales.fechaLimiteAutorizada);
    const presentadoEn = new Date(envio.presentadoEn);
    const recibidoEn = opcionesInstitucionales.recibidoEn || new Date();
    if (!Number.isFinite(presentadoEn.getTime()) || !/([+-]\d{2}:\d{2}|Z)$/.test(envio.presentadoEn)) falla('La presentación requiere fecha y hora con zona horaria.');
    const { diaBolivia } = require('./reglas');
    const empresa = await tx.empresa.findUnique({ where: { id: envio.empresaId } });
    if (!empresa) falla('Empresa no registrada.');
    const diaPresentacion = diaBolivia(presentadoEn);
    const total = dinero(envio.total);
    const aporte = dinero(envio.aporte), complementarios = dinero(envio.complementarios), recargos = dinero(envio.recargos);
    if (!new Prisma.Decimal(aporte).plus(complementarios).plus(recargos).equals(total)) falla('El total no coincide con los importes del COT-01.');
    if (!Number.isInteger(envio.dependientes) || envio.dependientes < 0) falla('Cantidad de dependientes inválida.');
    const validos = [];
    for (const a of documentos) {
      if (!['COT01', 'PLANILLAS', 'LIQUIDACION'].includes(a.tipo)) falla('Los comprobantes presenciales no se reciben desde el portal.');
      const archivo = await require('./gestion.service').validarArchivo(a);
      validos.push({ ...archivo, tipo: a.tipo, origen: 'PORTAL' });
    }
    const d = await tx.declaracionGestion.create({ data: { envioId: envio.envioId, codigo: envio.codigo, empresaId: envio.empresaId,
      periodo: `${envio.gestion}-${String(envio.mes).padStart(2, '0')}`, recibidoEn, diaPresentacion, fechaLimite,
      fueraPlazo: situacion({ diaPresentacion, fechaLimite }, null).fueraPlazo, total,
      datos: { razonSocial: empresa.razonSocial, codigoPatronal: envio.codigoPatronal || null, dependientes: envio.dependientes,
        aporte, complementarios, recargos, totalCalculado: total, creadoEn: envio.creadoEn, presentadoEn: presentadoEn.toISOString(), horaPresentacionDisponible: true, fuente: 'Portal del Empleador',
        horaRecepcionDisponible: true, huellaEnvio: huella, detalles: envio.detalles || [], inconsistencias: [] },
      documentos: { create: validos } } });
    await tx.eventoGestion.create({ data: { declaracionId: d.id, operacion: 'RECEPCION_PORTAL', resultado: 'PRESENTADA' } });
    return d;
  }); } catch (error) {
    if (error.code === 'P2002') {
      const anterior = await prisma.declaracionGestion.findUnique({ where: { envioId: envio.envioId } });
      if (anterior?.datos.huellaEnvio === huella) return anterior;
      falla('El código o el identificador de envío ya corresponde a otra declaración.', 409);
    }
    throw error;
  }
}
async function sincronizarHistorico(usuario) {
  let cursor = 0, hayMas = true, incorporadas = 0; const incidencias = [];
  while (hayMas) { const r = await sincronizar(usuario, cursor); cursor = r.cursor; hayMas = r.hayMas; incorporadas += r.incorporadas; incidencias.push(...r.incidencias); }
  return { incorporadas, incidencias };
}
module.exports = { desdePlanilla, sincronizar, sincronizarHistorico, recibirEnvio };
