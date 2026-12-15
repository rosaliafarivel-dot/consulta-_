const crypto = require('crypto');
const { Prisma } = require('.prisma/integra-app-client');
const { PDFDocument } = require('pdf-lib');
const ApiError = require('../../utils/api-error');
const prisma = require('../../config/prisma-client');
const { TIPOS, falla, diaBolivia, fechaCivil, dinero, validarPagoTotal, coincidePagoTotal, situacion, requisitos, impedimentos,
  impedimentosCierre, documentosPendientes, mensajeDocumentosPendientes, verificacionesVigentes, pagoConsolidado,
  documentoConDatos, requiereExplicacionExcepcional, exigirExplicacionExcepcional } = require('./reglas');
const comprobantes = require('./comprobantes');
const orden = require('./correlatividad');
const operaciones = require('./operaciones');

const documentosSelect = { id: true, tipo: true, origen: true, nombre: true, mime: true, sha256: true, creadoEn: true };
const include = { documentos: { select: documentosSelect }, verificaciones: { orderBy: [{ secuencia: 'desc' }, { fecha: 'desc' }, { id: 'desc' }] },
  empresa: { select: { id: true, razonSocial: true, nit: true, tipoEmpleador: true, sector: true } },
  decision: { include: { recibo: { select: operaciones.selectRecibo }, operacion: { select: { recibo: { select: operaciones.selectRecibo } } } } } };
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
  return { id: u.id, nombre: `${u.nombre} ${u.apellido}`, rolCodigo: u.rol.codigo, puedeRevisar: revisor, administra: u.rol.codigo === 'admin' };
}
async function evento(tx, id, u, operacion, resultado = 'OK') {
  await tx.eventoGestion.create({ data: { declaracionId: id, usuarioId: u.id, operacion, resultado } });
}
async function detalle(id, usuario, controlar = false) {
  const u = await actor(usuario);
  if (id.startsWith('fuente:')) return require('./historial-fuentes').detalleFuente(id, u);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, include });
  if (!d) falla('Declaración no encontrada.', 404);
  const datos = presentar(d, u);
  const formatos = require('./recibos-institucionales');
  if (formatos.aplica(d)) {
    const representantes = await formatos.designaciones(prisma, [d]);
    datos.requiereRecibosInstitucionales = true;
    datos.representantes = representantes;
    if (d.estado === 'PENDIENTE') {
      datos.revisionRecibos = formatos.huellaVista({ id: d.id, revision: d.revision }, representantes);
    } else if (d.estado === 'APROBADA' && prisma.documentoEmitido?.findMany) {
      const fuentes = [{ origen: 'GESTION_PLANILLAS', referencia: d.id }];
      if (d.decision?.operacionId) fuentes.push({ origen: 'OPERACION_PAGO', referencia: d.decision.operacionId });
      datos.recibosInstitucionales = await prisma.documentoEmitido.findMany({
        where: { tipo: { in: Object.keys(formatos.tipos) }, expediente: { OR: fuentes } },
        select: { uuid: true, tipo: true, titulo: true },
      });
    }
  }
  if (controlar && d.estado === 'PENDIENTE') {
    const [filas, activa] = await Promise.all([orden.obligaciones(prisma, d.empresaId),
      prisma.operacionGestion.findFirst({ where: { empresaId: d.empresaId, estado: 'ABIERTA' }, select: { id: true } })]);
    datos.bloqueo = orden.bloqueo(d.periodo, filas.filter(f => f.periodo < d.periodo));
    datos.operacionAbiertaId = activa?.id || null;
    if (datos.bloqueo || activa || !filas.some(f => f.elegible && f.declaracionId === id)) datos.permisos.revisar = false;
  }
  return datos;
}
function presentar(d, u) {
  const pago = pagoConsolidado(d);
  const { decision, ...datos } = json(d);
  const decisionVisible = decision && { ...decision, recibo: decision.recibo || decision.operacion?.recibo || null };
  if (decisionVisible) delete decisionVisible.operacion;
  return { ...datos, decision: decisionVisible, total: d.total.toFixed(2), montoAcreditado: pago?.monto || null, situacion: situacion(d, pago),
    requisitos: requisitos(d), impedimentos: impedimentos(d), impedimentosCierre: impedimentosCierre(d),
    permisos: { revisar: u.puedeRevisar }, funcionarioActual: u.nombre,
    parametrosPago: { banco: BANCO_HABILITADO, fechaServidor: new Date().toISOString() } };
}
async function buscar(codigo, usuario, controlar = false) {
  await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({ where: { codigo: String(codigo).trim().toUpperCase() }, select: { id: true } });
  if (!d) falla('No se encontró una declaración con ese código COT-01 exacto.', 404);
  return detalle(d.id, usuario, controlar);
}
function filtros(q, historial = false) {
  const where = historial || q.ambito ? {} : { estado: 'PENDIENTE' };
  if (q.empresaId) {
    where.empresaId = Number(q.empresaId);
    if (!Number.isInteger(where.empresaId) || where.empresaId <= 0 || where.empresaId > 2147483647) falla('Seleccione una empresa.');
  }
  if ((historial || q.ambito) && q.estado) where.estado = q.estado;
  const texto = q.q?.trim().slice(0, 160);
  if (texto) {
    const coincidencia = { contains: texto, mode: 'insensitive' };
    where.OR = [
      { codigo: coincidencia },
      { empresa: { razonSocial: coincidencia } },
      { empresa: { nit: coincidencia } },
      { empresa: { accesoPortal: { numeroPatronal: coincidencia } } },
      { datos: { path: ['codigoPatronal'], string_contains: texto } },
      ...(/^\d{1,10}$/.test(texto) && Number(texto) <= 2147483647 ? [{ empresaId: Number(texto) }] : []),
    ];
  }
  if (q.gestion) {
    if (!/^\d{4}$/.test(q.gestion)) falla('Gestión inválida.');
    where.periodo = { startsWith: q.gestion + '-' };
  }
  if (q.periodo) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(q.periodo)) falla('Periodo inválido.');
    if (q.gestion) where.AND = [{ periodo: q.periodo }];
    else where.periodo = q.periodo;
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
  const historial = !q.ambito && Boolean(q.empresaId);
  const base = filtros(q, historial);
  if (historial) return require('./historial-fuentes').listarHistorial(q, base, u, presentar);
  const operacionAbierta = { operacion: { estado: 'ABIERTA' } };
  const categorias = {
    dentro: { estado: 'PENDIENTE', fueraPlazo: false },
    mora: { estado: 'PENDIENTE', fueraPlazo: true },
    'por-revisar': { estado: 'PENDIENTE', periodosOperacion: { none: operacionAbierta } },
    'en-revision': { estado: 'PENDIENTE', periodosOperacion: { some: operacionAbierta } },
    observadas: { estado: { in: ['RECHAZADA', 'OBSERVADA'] } },
  };
  const categoria = categorias[q.categoria];
  const where = categoria ? { AND: [base, categoria] } : base;
  const { estado: _estado, ...condiciones } = base;
  const pendientesFiltro = { ...condiciones, estado: 'PENDIENTE' };
  const criterio = q.orden || (q.ambito ? 'institucion-asc' : 'desc');
  const direccion = criterio.endsWith('asc') ? 'asc' : 'desc';
  const orderBy = criterio.startsWith('institucion-')
    ? [{ empresa: { razonSocial: direccion } }, { empresaId: 'asc' }, { periodo: 'asc' }, { recibidoEn: 'desc' }, { id: 'asc' }]
    : criterio.startsWith('periodo-')
      ? [{ periodo: direccion }, { recibidoEn: direccion }, { id: direccion }]
      : [{ recibidoEn: direccion }, { id: direccion }];
  const paginaSolicitada = Math.max(1, Math.min(1000000, Math.floor(Number(q.pagina) || 1)));
  return prisma.$transaction(async tx => {
    const [total, porEstado, mora, enRevision] = await Promise.all([
      tx.declaracionGestion.count({ where }),
      tx.declaracionGestion.groupBy({ by: ['estado'], where: condiciones, _count: { _all: true } }),
      tx.declaracionGestion.count({ where: { ...pendientesFiltro, fueraPlazo: true } }),
      tx.declaracionGestion.count({ where: { ...pendientesFiltro, periodosOperacion: { some: operacionAbierta } } }),
    ]);
    const cifras = new Map(porEstado.map(r => [r.estado, r._count._all]));
    const pendientes = cifras.get('PENDIENTE') || 0;
    const paginas = Math.max(1, Math.ceil(total / 25)), pagina = Math.min(paginaSolicitada, paginas);
    const registros = await tx.declaracionGestion.findMany({ where, take: 25, skip: (pagina - 1) * 25,
      orderBy,
      select: { id: true, codigo: true, empresaId: true, periodo: true, recibidoEn: true, diaPresentacion: true, fechaLimite: true,
        fueraPlazo: true, estado: true, total: true, datos: true, pagoVerificado: true, excepcional: true,
        empresa: { select: { razonSocial: true, nit: true, numeroPatronal: true, accesoPortal: { select: { numeroPatronal: true } } } },
        verificaciones: { where: { tipo: 'PAGO', instancia: { not: 'principal' } }, orderBy: { secuencia: 'desc' },
          select: { tipo: true, instancia: true, pago: true, verificado: true, retirado: true } },
        decision: { select: { funcionario: true, fecha: true, tipo: true } } } });
    const empresasPagina = [...new Set(registros.map(d => d.empresaId))];
    const cronologia = await orden.obligacionesPorEmpresa(tx, empresasPagina);
    // No enviar nóminas ni todos los documentos en un listado nacional.
    return { registros: registros.map(({ verificaciones, empresa, ...d }) => ({ ...json(d),
      seleccionable: d.estado === 'PENDIENTE' && cronologia.get(d.empresaId).some(f => f.elegible && f.declaracionId === d.id),
      primerPendiente: cronologia.get(d.empresaId)[0] || null,
      cantidadPendientes: cronologia.get(d.empresaId).length,
      bloqueo: d.estado === 'PENDIENTE' ? orden.bloqueo(d.periodo, cronologia.get(d.empresaId).filter(f => f.periodo < d.periodo)) : null,
      datos: { razonSocial: empresa.razonSocial, codigoPatronal: empresa.accesoPortal?.numeroPatronal || empresa.numeroPatronal || d.datos.codigoPatronal, nit: empresa.nit,
      dependientes: d.datos.dependientes, horaRecepcionDisponible: d.datos.horaRecepcionDisponible, aporte: d.datos.aporte, complementarios: d.datos.complementarios, recargos: d.datos.recargos }, situacion: situacion(d, pagoConsolidado({ ...d, verificaciones })) })),
      total, pagina, paginas, resumen: {
        registradas: porEstado.reduce((cantidad, fila) => cantidad + fila._count._all, 0),
        pendientes, enRevision, dentro: pendientes - mora, mora, aprobadas: cifras.get('APROBADA') || 0,
        rechazadas: cifras.get('RECHAZADA') || 0, observadas: cifras.get('OBSERVADA') || 0,
      },
      consultadoEn: new Date().toISOString(), puedeRevisar: u.puedeRevisar };
  }, { isolationLevel: 'RepeatableRead' });
}
async function empresas(q, usuario) {
  await actor(usuario);
  const texto = String(q || '').trim().slice(0, 120);
  if (texto.length < 2) return [];
  return prisma.empresa.findMany({ where: texto ? { OR: [{ razonSocial: { contains: texto, mode: 'insensitive' } }, { nit: { contains: texto } }, { numeroPatronal: { contains: texto, mode: 'insensitive' } }, { accesoPortal: { numeroPatronal: { contains: texto, mode: 'insensitive' } } }] } : {},
    select: { id: true, razonSocial: true, nit: true, numeroPatronal: true, accesoPortal: { select: { numeroPatronal: true } } }, orderBy: { razonSocial: 'asc' }, take: 30 });
}
async function transaccion(id, revision, usuario, accion, control) {
  const u = await actor(usuario, true);
  if (!Number.isInteger(revision) || revision < 0) falla('Falta la versión del expediente. Actualice la consulta.');
  try { return await prisma.$transaction(async tx => {
    const identificada = await tx.declaracionGestion.findUnique({ where: { id } });
    if (!identificada) falla('Declaración no encontrada.', 404);
    await orden.bloquearEmpresa(tx, identificada.empresaId);
    const vigente = await tx.declaracionGestion.findUnique({ where: { id } });
    const pagoOperacion = control && await operaciones.contextoExpediente(tx, vigente, control.operacionId, control.pagoIndividual);
    // La escritura condicional toma el bloqueo de fila antes de leer checklist y decidir.
    const cambio = await tx.declaracionGestion.updateMany({ where: { id, revision, estado: 'PENDIENTE' }, data: { revision: { increment: 1 } } });
    if (cambio.count !== 1) falla('Otro funcionario modificó o resolvió esta declaración. Actualice el expediente.', 409);
    const d = await tx.declaracionGestion.findUnique({ where: { id }, include });
    return accion(tx, d, u, control?.operacionId ? pagoOperacion : undefined);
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
async function cambiarExcepcional(id, body, usuario, controlar = false) {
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
  }, controlar && { operacionId: body.operacionId });
  return detalle(id, usuario);
}
async function consultarComprobante(id, body, usuario, controlar = false) {
  const u = await actor(usuario, true);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, include });
  if (!d || d.estado !== 'PENDIENTE') falla('Declaración pendiente no encontrada.', 404);
  const { tipo, instancia, comprobante } = body;
  if (controlar) await operaciones.contextoExpediente(prisma, d, body.operacionId, tipo === 'PAGO');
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
async function verificar(id, body, usuario, controlar = false) {
  const { tipo, verificado, inconsistencia = false, faltante = false, instancia = 'principal', accion = 'REVISAR' } = body;
  if (!TIPOS.includes(tipo) || typeof verificado !== 'boolean' || typeof inconsistencia !== 'boolean' || typeof faltante !== 'boolean') falla('Verificación inválida.');
  const observaciones = String(body.observaciones || '').trim();
  if (observaciones.length > 2000) falla('La observación no debe superar 2000 caracteres.');
  if (accion === 'REVISAR' && (inconsistencia || faltante) && !observaciones) {
    throw new ApiError(422, 'motivo_documental_requerido', 'Indique el motivo del rechazo del documento.');
  }
  await transaccion(id, body.revision, usuario, async (tx, d, u, pagoOperacion) => {
    const r = requisitos(d, pagoOperacion).find(item => item.tipo === tipo);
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
      if (archivoId && verificado && esPago(tipo)) {
        verificarIntegridadArchivo(await tx.documentoGestion.findFirst({ where: { id: archivoId, declaracionId: id, tipo } }));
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
  }, controlar && { operacionId: body.operacionId, pagoIndividual: tipo === 'PAGO' });
  return detalle(id, usuario);
}
async function verificarPago(tx, d, u, tipo, instancia, p, previo) {
  const comprobante = comprobantes.numero(p.comprobante);
  await comprobantes.reservar(tx, comprobante, comprobantes.propietario(d.id, tipo, instancia), previo?.comprobante);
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
function verificarIntegridadArchivo(archivo) {
  if (!archivo?.contenido?.length || crypto.createHash('sha256').update(archivo.contenido).digest('hex') !== archivo.sha256) {
    throw new ApiError(422, 'evidencia_pago_ilegible', 'El archivo del comprobante está dañado. Adjunte una copia legible.');
  }
}
async function archivo(id, archivoId, usuario, control) {
  const u = await actor(usuario);
  if (u.puedeRevisar && control?.operacionId) {
    const d = await prisma.declaracionGestion.findUnique({ where: { id } });
    if (d) await operaciones.contextoExpediente(prisma, d, control.operacionId);
  }
  const a = await prisma.documentoGestion.findFirst({ where: { id: archivoId, declaracionId: id } });
  if (!a) falla('Documento no disponible en esta declaración.', 404);
  if (esPago(a.tipo)) verificarIntegridadArchivo(a);
  await evento(prisma, id, u, 'CONSULTAR_DOCUMENTO');
  return a;
}
async function documentosPortal(id, usuario, control) {
  const u = await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, select: { id: true, estado: true, codigo: true, empresaId: true, periodo: true, planillaId: true, datos: true } });
  if (d && u.puedeRevisar && control?.operacionId) await operaciones.contextoExpediente(prisma, d, control.operacionId);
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
async function buscarBorradorSigepExpediente(d) {
  const sigepId = d.datos?.portal?.convalidacion?.id || d.datos?.portal?.sigep?.id || null;
  if (sigepId) {
    const porId = await prisma.portalPlanillaValidacion.findFirst({
      where: { id: sigepId, empresaId: d.empresaId, periodo: d.periodo },
      select: { id: true, nombreArchivo: true, archivoOriginal: true, formato: true, metadatos: true, filas: true },
    });
    if (porId) return porId;
  }
  return prisma.portalPlanillaValidacion.findFirst({
    where: { empresaId: d.empresaId, periodo: d.periodo, formato: 'SIGEP', estado: 'VALIDADA' },
    orderBy: [{ actualizadoEn: 'desc' }, { id: 'desc' }],
    select: { id: true, nombreArchivo: true, archivoOriginal: true, formato: true, metadatos: true, filas: true },
  });
}
async function archivoSigepOriginal(id, usuario, control) {
  const u = await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({
    where: { id },
    select: { id: true, empresaId: true, periodo: true, codigo: true, datos: true, empresa: { select: { tipoEmpleador: true } } },
  });
  if (!d) falla('Declaración no encontrada.', 404);
  if (u.puedeRevisar && control?.operacionId) await operaciones.contextoExpediente(prisma, d, control.operacionId);
  if (d.empresa?.tipoEmpleador !== 'PUBLICO') falla('Solo las empresas públicas utilizan el formato SIGEP.', 404);
  const b = await buscarBorradorSigepExpediente(d);
  if (!b?.archivoOriginal?.length) falla('Esta declaración no conserva un archivo Excel SIGEP original adjunto.', 404);
  await evento(prisma, id, u, 'CONSULTAR_DOCUMENTO', 'PLANILLA_SIGEP_ORIGINAL');
  return { nombre: b.nombreArchivo || `planilla-original-${d.codigo}-${d.periodo}.xlsx`, contenido: b.archivoOriginal };
}
async function archivoSigepConvalidado(id, usuario, control) {
  const u = await actor(usuario);
  const d = await prisma.declaracionGestion.findUnique({
    where: { id },
    select: {
      id: true, empresaId: true, periodo: true, codigo: true, datos: true,
      empresa: { select: { razonSocial: true, nit: true, tipoEmpleador: true, accesoPortal: { select: { numeroPatronal: true } } } },
    },
  });
  if (!d) falla('Declaración no encontrada.', 404);
  if (u.puedeRevisar && control?.operacionId) await operaciones.contextoExpediente(prisma, d, control.operacionId);
  if (d.empresa?.tipoEmpleador !== 'PUBLICO') falla('Solo las empresas públicas utilizan el formato SIGEP.', 404);
  const b = await buscarBorradorSigepExpediente(d);
  const portal = d.datos?.portal || {};
  const trabajadoresPortal = Array.isArray(portal.trabajadores) ? portal.trabajadores : [];
  if (!b && !portal.sigep && !trabajadoresPortal.some(t => t.origenSigep)) {
    falla('No se encontraron datos SIGEP convalidados para esta declaración.', 404);
  }
  const filas = b?.filas?.length
    ? b.filas.filter(f => !f.retirada)
    : trabajadoresPortal.map(t => ({
      nombreCompleto: t.apellidosNombres,
      documentoOriginal: t.ci,
      nac: t.paisNacionalidad || 'BO',
      fechaNacimiento: t.fechaNacimiento || '',
      itemBaja: t.itemBaja || '',
      diasPagados: t.diasPagados,
      cuentaBancariaEnmascarada: t.cuentaBancariaEnmascarada || '',
      cargo: t.cargo || '',
      haberBasico: t.haberBasico,
      bonoAntiguedad: t.bonoAntiguedad,
      otrosIngresos: t.otrosBonos,
      rcIva: t.rcIva || 0,
      afp: t.afp || 0,
      otrosDescuentos: t.otrosDescuentos || 0,
    }));
  const contenido = await require('../validacion-planillas/sigep').generarExcelSigep({
    empresa: {
      razonSocial: d.empresa.razonSocial,
      nit: d.empresa.nit,
      numeroPatronal: d.empresa.accesoPortal?.numeroPatronal || portal.empresa?.numeroPatronal || '',
    },
    periodo: d.periodo,
    filas,
    metadatos: b?.metadatos || portal.sigep?.metadatos || {},
    modo: 'CONVALIDADA',
  });
  await evento(prisma, id, u, 'CONSULTAR_DOCUMENTO', 'PLANILLA_SIGEP_CONVALIDADA');
  return { nombre: `planilla-convalidada-${d.codigo}-${d.periodo}.xlsx`, contenido };
}
function normalizarPagoParaRecibos(pago) {
  if (!pago) return null;
  return Array.isArray(pago.pagos) && pago.pagos.length ? pago : { pagos: [pago] };
}
async function previsualizarRecibosIndividual(id, revisionEsperada, usuario) {
  const u = await actor(usuario, true);
  const d = await prisma.declaracionGestion.findUnique({ where: { id }, include });
  if (!d) falla('Declaración no encontrada.', 404);
  if (d.estado !== 'PENDIENTE') falla('La declaración ya tiene una decisión definitiva.', 409);
  if (d.revision !== revisionEsperada) throw new ApiError(409, 'revision_cambio', 'Otro funcionario actualizó el expediente. Consulte los cambios antes de continuar.');
  const formatos = require('./recibos-institucionales');
  if (!formatos.aplica(d)) falla('Esta declaración usa el formato de recibo histórico.', 422);
  if (requiereExplicacionExcepcional(d)) exigirExplicacionExcepcional();
  const revision = requisitos(d);
  if (documentosPendientes(revision)) throw new ApiError(422, 'documentos_pendientes', mensajeDocumentosPendientes);
  const faltantes = impedimentos(d);
  if (faltantes.length) falla(faltantes[0], 422);
  const pago = pagoConsolidado(d);
  if (!pago) falla('Debe acreditar el pago total antes de previsualizar los recibos.', 422);
  const representantes = await formatos.designaciones(prisma, [d]);
  const datos = formatos.contexto({ id: d.id, total: d.total }, [d], normalizarPagoParaRecibos(pago), representantes, new Date());
  const archivos = await Promise.all(Object.entries(formatos.tipos).map(async ([tipo, titulo]) => ({
    tipo, titulo, pdf: (await formatos.renderizar(tipo, datos, true)).toString('base64'),
  })));
  const revisionVista = formatos.huellaVista({ id: d.id, revision: d.revision }, representantes);
  return { revision: revisionVista, confirmacion: formatos.confirmacionVista(revisionVista, u.id), archivos };
}
async function archivoReciboInstitucionalIndividual(id, uuid, usuario) {
  await actor(usuario, true);
  const formatos = require('./recibos-institucionales');
  return require('../trazabilidad-documental/documentos.service').consultar(uuid, {
    tipo: { in: Object.keys(formatos.tipos) },
    expediente: { OR: [{ origen: 'GESTION_PLANILLAS', referencia: id }] },
  }, true);
}
async function decidir(id, body, usuario, controlar = false) {
  const u = await actor(usuario, true);
  if (!['APROBADA', 'RECHAZADA', 'OBSERVADA'].includes(body.tipo) || body.confirmado !== true || !/^[\w-]{16,80}$/.test(body.claveOperacion || '')) falla('Confirme la decisión y su identificador de operación.');
  const motivo = String(body.motivo || '').trim();
  if (body.tipo === 'OBSERVADA' && !motivo) throw new ApiError(422, 'motivo_observacion_requerido', 'Indique el motivo de la observación.');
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
      const formatos = require('./recibos-institucionales');
      let datosInstitucionales = null;
      if (body.tipo === 'APROBADA' && formatos.aplica(d)) {
        const representantes = await formatos.designaciones(tx, [d]);
        const pago = pagoConsolidado(d);
        datosInstitucionales = formatos.contexto({ id: d.id, total: d.total }, [d], normalizarPagoParaRecibos(pago), representantes, new Date());
      }
      const decision = await tx.decisionGestion.create({ data: { declaracionId: id, claveOperacion: body.claveOperacion, tipo: body.tipo,
        usuarioId: responsable.id, funcionario: responsable.nombre, motivo, checklist: json(revision) } });
      await tx.declaracionGestion.update({ where: { id }, data: { estado: body.tipo } });
      if (d.planillaId) await tx.planillaSalarios.update({ where: { id: d.planillaId }, data: { estado: body.tipo } });
      if (d.planillaId && body.tipo !== 'APROBADA') await require('../trazabilidad-documental/documentos.service').sustituirDocumentosPortal(tx, d.planillaId, motivo);
      if (body.tipo === 'APROBADA') {
        const pago = pagoConsolidado(d);
        const recibo = await require('./recibos').emitir(tx, { ...d, pagoVerificado: pago }, decision, responsable.nombre);
        if (datosInstitucionales) await formatos.emitir(tx, { id: d.id, empresaId: d.empresaId }, decision, datosInstitucionales, 'GESTION_PLANILLAS');
        const [gestion, mes] = d.periodo.split('-').map(Number);
        await regularizarMatriz(tx, d, pago.fechaPago, recibo.numero, gestion, mes);
      }
      await evento(tx, id, responsable, body.tipo);
    }, controlar && {});
    } catch (error) {
      // Un doble envío puede haber esperado el bloqueo y encontrar la decisión ya confirmada.
      // Sólo se recupera el mismo contenido, usuario y clave; otros intentos siguen en conflicto.
      if (error.status !== 409 || !mismoIntento(await prisma.decisionGestion.findUnique({ where: { declaracionId: id } }))) throw error;
    }
  }
  return { ...await detalle(id, usuario), avisoRecibo: null };
}
async function regularizarMatriz(tx, d, fechaPago, numero, gestion, mes) {
  const valores = { estadoAporte: 'VIGENTE', fechaPago: new Date(fechaPago), montoAdeudado: '0.00', observaciones: 'Recibo ' + numero };
  await tx.matrizControlAportes.upsert({ where: { empresaId_periodoGestion_periodoMes: { empresaId: d.empresaId, periodoGestion: gestion, periodoMes: mes } },
    create: { ...valores, empresaId: d.empresaId, periodoGestion: gestion, periodoMes: mes, planillaSalariosId: d.planillaId, fechaVencimiento: new Date(d.fechaLimite) }, update: valores });
}
async function recuperarRecibo(id, usuario, complementaria = false, formato = 'pdf') {
  await actor(usuario);
  const recibo = await prisma.reciboGestion.findFirst({ where: { OR: [{ decision: { declaracionId: id } },
    { operacion: { decisiones: { some: { declaracionId: id } } } }] } });
  if (!recibo) falla('Este expediente no tiene un recibo emitido. Los registros históricos no se acreditan retroactivamente.', 404);
  require('./recibos').verificarSello(recibo);
  if (formato === 'xlsx') {
    if (complementaria || !recibo.datos.af06) falla('Este recibo histórico no conserva el desglose AF-06. Consulte su PDF original.', 404);
    return { numero: recibo.numero, contenido: await require('./af06').excel(recibo.datos, recibo.sello) };
  }
  return require('./recibos').archivoRecibo(recibo, complementaria);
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
function construirVersionRechazada(d, indice, versiones, emitidos = []) {
  const siguiente = versiones[indice + 1] || null;
  const ultima = versiones.at(-1) || d;
  const portal = d.datos?.portal || d.datos?.original?.portalDatos || null;
  const liq = portal?.liquidacion?.resultado || null;
  const checklist = Array.isArray(d.decision?.checklist) ? d.decision.checklist : [];
  const observacionesInstitucionales = {
    justificacionExcepcional: d.justificacionExcepcional || null,
    documentos: checklist.filter(r => r?.aplica !== false && (r?.estadoRevision === 'RECHAZADO' || r?.verificacion?.observaciones?.trim()))
      .map(r => ({
        tipo: r.tipo,
        nombre: r.nombre,
        estadoRevision: r.estadoRevision,
        observaciones: r.verificacion?.observaciones?.trim() || null,
      })),
  };
  const documentosEmitidos = emitidos.filter(doc => doc.codigoTramite === d.codigo);
  return {
    id: d.id,
    codigo: d.codigo,
    periodo: d.periodo,
    version: indice + 1,
    totalVersiones: versiones.length,
    empresa: {
      id: d.empresaId,
      razonSocial: d.empresa?.razonSocial || d.datos?.razonSocial || '',
      nit: d.empresa?.nit || d.datos?.nit || '',
      numeroPatronal: d.empresa?.accesoPortal?.numeroPatronal || d.datos?.codigoPatronal || portal?.empresa?.numeroPatronal || null,
      tipoEmpleador: d.empresa?.tipoEmpleador || portal?.empresa?.tipoEmpleador || 'PRIVADO',
    },
    presentadoEn: d.datos?.presentadoEn || d.recibidoEn,
    recibidoEn: d.recibidoEn,
    rechazadoEn: d.decision?.fecha || null,
    funcionario: d.decision?.funcionario || null,
    motivo: d.decision?.motivo || null,
    observacionesInstitucionales,
    datosSalariales: {
      dependientes: d.datos?.dependientes ?? (d.datos?.detalles || []).length,
      totalHaberBasico: portal?.totales?.totalHaberBasico ?? null,
      totalGanadoGlobal: portal?.totales?.totalGanadoGlobal ?? null,
      subtotalPlanillaGeneral: portal?.totales?.subtotalPlanillaGeneral ?? d.datos?.aporte ?? null,
      subtotalPlanillaDiferencia: portal?.totales?.subtotalPlanillaDiferencia ?? null,
      trabajadoresBajoSmn: portal?.totales?.trabajadoresBajoSmn ?? null,
      convalidacion: portal?.convalidacion || null,
    },
    nomina: d.datos?.detalles || d.datos?.original?.detalles || [],
    importes: {
      aporte: d.datos?.aporte || '0.00',
      complementarios: d.datos?.complementarios || '0.00',
      recargos: d.datos?.recargos || '0.00',
      actualizacion: liq?.actualizacion ?? liq?.mantenimientoValor ?? null,
      intereses: liq?.interesMora ?? liq?.interesesMora ?? null,
      multas: liq?.multaSobreInteres ?? liq?.multaSobreIntereses ?? null,
      total: d.total.toFixed(2),
    },
    datos: d.datos,
    documentos: d.documentos || [],
    documentosEmitidos,
    representantes: d.designacionesPagador || [],
    sustituidaPor: siguiente?.id ?? null,
    versionSustituta: siguiente ? {
      id: siguiente.id,
      codigo: siguiente.codigo,
      version: indice + 2,
      estado: siguiente.estado,
      recibidoEn: siguiente.recibidoEn,
    } : null,
    estadoVigente: ultima.estado,
    codigoVigente: ultima.codigo,
    idVigente: ultima.id,
  };
}
async function documentosEmitidosDePlanillas(planillaIds, versionesPorPlanilla) {
  const ids = [...new Set(planillaIds.filter(Boolean).map(String))];
  if (!ids.length || !prisma.documentoEmitido?.findMany) return new Map();
  const revisionDoc = require('../trazabilidad-documental/documentos.service').revisionDocumental;
  const mapaRevision = new Map();
  for (const versiones of versionesPorPlanilla.values()) {
    for (const v of versiones) {
      const fecha = v.datos?.original?.presentadaEn || v.datos?.presentadoEn || v.recibidoEn;
      if (v.codigo && fecha) {
        mapaRevision.set(revisionDoc(`${v.codigo}:${new Date(fecha).toISOString()}`), v.codigo);
      }
    }
  }
  const docs = await prisma.documentoEmitido.findMany({
    where: { expediente: { origen: 'PLANILLA_SALARIOS', referencia: { in: ids } } },
    select: {
      uuid: true, codigo: true, tipo: true, titulo: true, version: true, estado: true, emitidoEn: true, revisionOrigen: true,
      expediente: { select: { referencia: true, codigo: true } },
    },
    orderBy: [{ version: 'asc' }],
  });
  const porPlanilla = new Map();
  for (const doc of docs) {
    const ref = doc.expediente.referencia;
    const lista = porPlanilla.get(ref) || [];
    lista.push({
      uuid: doc.uuid, codigo: doc.codigo, tipo: doc.tipo, titulo: doc.titulo,
      version: doc.version, estado: doc.estado, emitidoEn: doc.emitidoEn,
      expedienteCodigo: doc.expediente.codigo,
      codigoTramite: mapaRevision.get(doc.revisionOrigen) || null,
    });
    porPlanilla.set(ref, lista);
  }
  return porPlanilla;
}
async function historialRechazadas(id, usuario) {
  await actor(usuario);
  const vigente = await prisma.declaracionGestion.findUnique({ where: { id }, select: { id: true, planillaId: true, empresaId: true } });
  if (!vigente) return [];
  const where = vigente.planillaId
    ? { planillaId: vigente.planillaId, empresaId: vigente.empresaId }
    : { id: vigente.id, empresaId: vigente.empresaId };
  const versiones = await prisma.declaracionGestion.findMany({
    where,
    orderBy: [{ recibidoEn: 'asc' }, { id: 'asc' }],
    include: {
      empresa: { select: { id: true, razonSocial: true, nit: true, tipoEmpleador: true, accesoPortal: { select: { numeroPatronal: true } } } },
      decision: true,
      documentos: { select: documentosSelect },
      designacionesPagador: { orderBy: { version: 'desc' } },
    },
  });
  const porPlanilla = new Map([[String(vigente.planillaId || ''), versiones]]);
  const emitidos = await documentosEmitidosDePlanillas([vigente.planillaId], porPlanilla);
  const docsPlanilla = emitidos.get(String(vigente.planillaId || '')) || [];
  return versiones.flatMap((d, indice) => d.estado !== 'RECHAZADA' ? [] : [construirVersionRechazada(d, indice, versiones, docsPlanilla)]);
}
async function listarRechazadas(q, usuario) {
  await actor(usuario);
  const base = filtros({ ...q, ambito: 'revision', estado: 'RECHAZADA' }, true);
  if (q.tipoEmpleador) base.empresa = { ...(base.empresa || {}), tipoEmpleador: q.tipoEmpleador };
  const paginaSolicitada = Math.max(1, Math.min(100000, Math.floor(Number(q.pagina) || 1)));
  const total = await prisma.declaracionGestion.count({ where: base });
  const paginas = Math.max(1, Math.ceil(total / 20));
  const pagina = Math.min(paginaSolicitada, paginas);
  const rechazadas = await prisma.declaracionGestion.findMany({
    where: base,
    orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }],
    skip: (pagina - 1) * 20,
    take: 20,
    select: { id: true, planillaId: true, empresaId: true },
  });
  if (!rechazadas.length) return { registros: [], total, pagina, paginas };
  const planillaIds = [...new Set(rechazadas.map(r => r.planillaId).filter(Boolean))];
  const sinPlanillaIds = rechazadas.filter(r => !r.planillaId).map(r => r.id);
  const condicionesVersiones = [
    ...(planillaIds.length ? [{ planillaId: { in: planillaIds } }] : []),
    ...(sinPlanillaIds.length ? [{ id: { in: sinPlanillaIds } }] : []),
  ];
  const todasVersiones = await prisma.declaracionGestion.findMany({
    where: { OR: condicionesVersiones },
    orderBy: [{ recibidoEn: 'asc' }, { id: 'asc' }],
    include: {
      empresa: { select: { id: true, razonSocial: true, nit: true, tipoEmpleador: true, accesoPortal: { select: { numeroPatronal: true } } } },
      decision: true,
      documentos: { select: documentosSelect },
      designacionesPagador: { orderBy: { version: 'desc' } },
    },
  });
  const grupos = new Map();
  for (const v of todasVersiones) {
    const clave = v.planillaId ? `P:${v.planillaId}` : `D:${v.id}`;
    const lista = grupos.get(clave) || [];
    lista.push(v);
    grupos.set(clave, lista);
  }
  const emitidos = await documentosEmitidosDePlanillas(
    planillaIds,
    new Map([...grupos.entries()].filter(([k]) => k.startsWith('P:')).map(([k, v]) => [k.slice(2), v]))
  );
  const porId = new Map();
  for (const [clave, versiones] of grupos.entries()) {
    const docsPlanilla = clave.startsWith('P:') ? (emitidos.get(clave.slice(2)) || []) : [];
    versiones.forEach((v, idx) => {
      if (v.estado === 'RECHAZADA') porId.set(v.id, construirVersionRechazada(v, idx, versiones, docsPlanilla));
    });
  }
  return {
    registros: rechazadas.map(r => porId.get(r.id)).filter(Boolean),
    total,
    pagina,
    paginas,
  };
}
module.exports = { actor, detalle, buscar, listar, empresas, verificar, archivo, decidir, previsualizarRecibosIndividual, archivoReciboInstitucionalIndividual, recuperarRecibo, auditoria, validarArchivo, verificarIntegridadArchivo, filtros,
  cambiarExcepcional, consultarComprobante, documentosPortal, archivoSigepOriginal, archivoSigepConvalidado, historial, historialRechazadas, listarRechazadas, include, presentar, regularizarMatriz };
