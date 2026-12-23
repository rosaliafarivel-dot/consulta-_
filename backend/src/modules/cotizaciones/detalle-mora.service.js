const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { createHash } = require('node:crypto');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const UfvService = require('../../services/ufv.service');
const { desplazarFecha, fechaIso } = require('../../services/liquidacion-portal');
const { bloquearEmpresa } = require('../gestion-planillas/correlatividad');
const { normalizarEstadoEmpresa } = require('../../utils/empresa');
const ApiError = require('../../utils/api-error');
const { prepararPeriodos, calcularPeriodo, liquidarPeriodo, calcularGastosJudiciales, decimal, moneda, totalizar, parte,
  ESTADOS, diaLocalBolivia, fechaCivilIso, evaluarActuacion, seguimientoConvenio, informeActivo } = require('./mora-periodos');
const { cargarMapaFeriados, feriadosParaEmpresa, sumarDiasHabiles } = require('./feriados-mora');
const { generarNumeroInformeCoactivo } = require('./correlativo-informe-coactivo');

async function obtenerMapaFeriados() {
  if (!prisma.rrhhFeriado?.findMany) return null;
  return cargarMapaFeriados(prisma);
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const TIPOS = { PRIVADO: 'Privada', PUBLICO: 'Pública', PUBLICA: 'Pública', MIXTO: 'Mixta', MIXTA: 'Mixta', INDEPENDIENTE: 'Independiente' };
const FORMATO_PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/;
const etiquetaPeriodo = (g, m) => `${MESES[m - 1]} ${g}`;
const orden = p => p.gestion * 12 + p.mes;
const normalizarTipo = v => TIPOS[String(v || '').toUpperCase()] || (v ? String(v) : 'Sin tipo');
const PRIORIDAD = ['CONGELAMIENTO', 'PROCESO_COACTIVO', 'NOTA_DE_CARGO', 'NOTA_DE_AVISO', 'PLAN_DE_PAGOS', 'MORA_INICIAL'];
const REQUIERE_INFORME = 'El congelamiento jurídico se encuentra disponible únicamente después del registro del Informe Coactivo correspondiente.';

function formatearPeriodosEnMora(periodos) {
  const distintos = [...new Map(periodos.map(p => [orden(p), p])).values()].sort((a, b) => orden(a) - orden(b));
  if (!distintos.length) return '';
  const rangos = [];
  for (const p of distintos) {
    const ultimo = rangos.at(-1);
    if (ultimo && orden(ultimo.fin) + 1 === orden(p)) ultimo.fin = p;
    else rangos.push({ inicio: p, fin: p });
  }
  const etiqueta = p => etiquetaPeriodo(p.gestion, p.mes);
  const texto = rangos.map(({ inicio, fin }) => inicio === fin ? etiqueta(inicio) : `${etiqueta(inicio)} - ${etiqueta(fin)}`);
  return `${texto.join(', ')} (${distintos.length} ${distintos.length === 1 ? 'mes' : 'meses'})`;
}

const resumenCongelamiento = {
  id: true, corteId: true, fecha: true, registrado: true, motivo: true, referencia: true, responsable: true, nombreArchivo: true, total: true,
  informeCoactivo: { select: { id: true, numeroInforme: true } },
  periodos: { orderBy: { periodo: 'asc' }, select: { periodo: true, datos: true } },
};

const fuentes = {
  accesoPortal: { select: { numeroPatronal: true } },
  afiliaciones: { where: { estado: 'ACTIVA' }, select: { totalGanado: true, estado: true } },
  matrizAportes: { select: { periodoGestion: true, periodoMes: true, fechaVencimiento: true, fechaPago: true, estadoAporte: true, montoAdeudado: true } },
  planillasSalarios: { select: { id: true, periodoGestion: true, periodoMes: true, estado: true, totalAporte: true, codigoTramite: true } },
  declaracionesGestion: {
    orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }],
    select: { periodo: true, total: true, estado: true,
      decision: { select: { recibo: { select: { numero: true, total: true } }, operacion: { select: { estado: true } } } } },
  },
  notasAviso: { orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }], include: { liquidacionMora: { select: { planillaSalariosId: true } } } },
  notasCargo: { orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }], include: { liquidacionMora: { select: { planillaSalariosId: true } } } },
  informesCoactivos: { orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }] },
  conveniosPago: { orderBy: { fechaSuscripcion: 'desc' }, select: {
    id: true, estado: true, fechaSuscripcion: true, numeroConvenio: true, saldoInsoluto: true,
    cuotas: { select: { estado: true, fechaVencimiento: true, fechaPago: true } },
  } },
  congelamientosMora: { select: resumenCongelamiento, orderBy: { id: 'asc' } },
  notificacionesMora: { orderBy: { enviadoEn: 'desc' }, take: 20 },
};
const ordenCortes = [{ fecha: 'desc' }, { revision: 'desc' }];
const selectCorte = { id: true, fecha: true, revision: true, motivo: true, total: true, actualizado: true, congelado: true, completo: true, registrado: true };
const mapCorte = c => ({ ...c, fecha: fechaCivilIso(c.fecha), total: Number(c.total), actualizado: Number(c.actualizado), congelado: Number(c.congelado) });
const huellaPeriodos = periodos => createHash('sha256').update(JSON.stringify(periodos)).digest('hex');
const sinCambiosDeSaldo = (fila, anterior) => !fila.registraSaldoCero && !fila.detallePeriodos.length &&
  (!anterior || (!decimal(anterior.total).gt(0) && anterior.completo));

async function cargarUfv(preparaciones, hoy) {
  const fechas = preparaciones.flatMap(p => p.morosos.filter(m => m.p || m.anterior || (m.aporteReferencial !== null && m.aporteReferencial !== undefined)).map(m => m.vencimiento));
  return obtenerUfvOficial(fechas.length ? [...fechas, desplazarFecha(hoy, -1)] : []);
}

async function obtenerUfvOficial(fechas) {
  const porGestion = new Map();
  for (const f of new Set(fechas)) {
    const gestion = f.slice(0, 4);
    if (!porGestion.has(gestion)) porGestion.set(gestion, []);
    porGestion.get(gestion).push(f);
  }
  const ufv = new Map();
  // Se agrupa por gestión para respetar el límite de la API y reutilizar su caché oficial.
  for (const dias of porGestion.values()) {
    dias.sort();
    const { registros } = await UfvService.consultarRango(dias[0], dias.at(-1));
    for (const r of registros) ufv.set(r.fecha, r.valor);
  }
  return ufv;
}

function resumirUltimaNotificacion(lista = []) {
  const ultima = lista[0];
  if (!ultima) return null;
  const canales = [...new Set(lista.filter(n => n.etapaAccion === ultima.etapaAccion &&
    !['FALLIDO', 'PENDIENTE_INTEGRACION'].includes(n.estado)).map(n => n.canal))];
  return { fecha: new Date(ultima.enviadoEn).toISOString(), etapaAccion: ultima.etapaAccion, canales, estado: ultima.estado };
}

function construirEmpresa(empresa, preparacion, ufv) {
  const { hoy, morosos, pendientes, congelados, pagados, ultimoPagado, convenio, informesAsignados } = preparacion;
  const actualizables = morosos.map(m => calcularPeriodo(m, ufv));
  const detallePeriodos = [...actualizables, ...congelados.values()].sort((a, b) => a.periodo.localeCompare(b.periodo))
    .map(p => ({ ...p, actuacion: evaluarActuacion(p, hoy) }));
  const conSaldo = actualizables.filter(p => p.total === null || p.total > 0);
  const etapas = [...new Set(conSaldo.map(p => p.etapa))];
  const ultima = detallePeriodos.reduce((mejor, p) => !mejor || ESTADOS[p.etapa].nivel > ESTADOS[mejor.etapa].nivel ? p : mejor, null);
  if (convenio && (decimal(convenio.saldoInsoluto).gt(0) || conSaldo.some(p => p.enConvenio)) &&
      !etapas.includes('PLAN_DE_PAGOS')) etapas.push('PLAN_DE_PAGOS');
  const informes = (empresa.informesCoactivos || []).map(i => ({
    id: i.id, numeroInforme: i.numeroInforme, etapa: i.estadoProceso, fechaEmision: fechaCivilIso(i.fechaEmision),
    observaciones: i.observaciones, detallePeriodos: i.detallePeriodos, usuarioId: i.usuarioId,
  }));
  const informesConAlcance = new Set([...informesAsignados].filter(([periodo]) => !congelados.has(periodo)).map(([, i]) => i.id));
  const coactivoVigente = informes.find(i => informesConAlcance.has(i.id));
  const informesConMonto = new Set((empresa.informesCoactivos || []).filter(i => decimal(i.montoCoactivo).gt(0)).map(i => i.id));
  const informesCongelables = informes.filter(i => informesConMonto.has(i.id) && conSaldo.some(p => p.informe?.id === i.id));
  if (coactivoVigente && !etapas.includes('PROCESO_COACTIVO')) etapas.push('PROCESO_COACTIVO');
  if (congelados.size) etapas.push('CONGELAMIENTO');
  const estadoPrincipal = PRIORIDAD.find(estado => etapas.includes(estado)) ?? null;
  const montoActualizable = totalizar(actualizables, 'total');
  const montoCongelado = totalizar([...congelados.values()], 'total');
  const documentos = coactivoVigente || ultima?.informe || ultima?.cargo || ultima?.aviso;
  const ultimaAccion = coactivoVigente ? 'PROCESO_COACTIVO' : ultima?.etapa || (convenio ? 'PLAN_DE_PAGOS' : 'MORA_INICIAL');
  const afiliacion = fechaCivilIso(empresa.fechaAfiliacion);
  return {
    empresaId: empresa.id, numeroPatronal: empresa.accesoPortal?.numeroPatronal ?? empresa.numeroPatronal ?? null,
    nombreEmpresa: empresa.razonSocial, nit: empresa.nit, tipo: normalizarTipo(empresa.tipoEmpleador),
    registraSaldoCero: Boolean(normalizarEstadoEmpresa(empresa.estado) === 'alta' && afiliacion && afiliacion <= hoy),
    ultimoPeriodoCancelado: ultimoPagado ? etiquetaPeriodo(...parte(ultimoPagado)) : 'Sin registros',
    periodosEnMora: formatearPeriodosEnMora(detallePeriodos),
    cantidadMesesMora: detallePeriodos.length, detallePeriodos, pendientes, pagados, informes, informesCongelables,
    primerPeriodoMora: detallePeriodos[0]?.periodo ?? null, estadoPrincipal, tieneMora: Boolean(conSaldo.length || congelados.size),
    actuacionesHabilitadas: detallePeriodos.filter(p => p.actuacion.estado === 'HABILITADA').length,
    convenios: (empresa.conveniosPago || []).filter(c => fechaCivilIso(c.fechaSuscripcion) <= hoy).map(c => ({
      id: c.id, numero: c.numeroConvenio, estado: c.estado, fecha: fechaCivilIso(c.fechaSuscripcion), saldo: Number(c.saldoInsoluto ?? 0),
      ...seguimientoConvenio(c, hoy),
    })),
    montoDeuda: moneda(decimal(montoActualizable).plus(montoCongelado)), montoActualizable, montoCongelado,
    desgloseDeuda: Object.fromEntries(['capital', 'actualizacionUfv', 'intereses', 'multas', 'gastosJudiciales', 'pagos']
      .map(c => [c, totalizar(detallePeriodos, c)])),
    periodosSinDeclarar: detallePeriodos.filter(p => !p.planillaDeclarada).length,
    ufvDisponible: detallePeriodos.every(p => p.tipoCalculo === 'INSUFICIENTE' || p.total !== null),
    deudaCompleta: detallePeriodos.every(p => p.total !== null),
    etapas, ultimaAccion,
    ultimaAccionNombre: ultima || convenio || coactivoVigente ? ESTADOS[ultimaAccion].nombre : 'Sin mora',
    documentoEmitido: Boolean(documentos),
    fechaUltimaAccion: documentos?.fechaEmision ?? null,
    correo: empresa.correoNotificaciones || empresa.correoOficial || null,
    celular: empresa.celularNotificaciones || empresa.celularOficial || null,
    primerVencimientoMora: actualizables.map(p => p.vencimiento).sort()[0] || null,
    ultimaNotificacion: resumirUltimaNotificacion(empresa.notificacionesMora),
    congelamientos: (empresa.congelamientosMora || []).map(c => ({
      ...c, total: Number(c.total), fecha: fechaCivilIso(c.fecha), periodos: c.periodos.map(p => p.periodo),
      importesPorPeriodo: Object.fromEntries(c.periodos.map(p => [p.periodo, Number(p.datos.total)])),
    })),
  };
}

async function registrarCorte(tx, fila, hoy, motivo = null) {
  const anterior = await tx.corteMora.findFirst({
    where: { empresaId: fila.empresaId, fecha: { lte: new Date(hoy) } }, orderBy: ordenCortes, select: { ...selectCorte, huella: true },
  });
  if (sinCambiosDeSaldo(fila, anterior)) return anterior;
  const huella = huellaPeriodos(fila.detallePeriodos);
  const mismoDia = fechaCivilIso(anterior?.fecha) === hoy;
  if (mismoDia && anterior.huella === huella) return anterior;
  return tx.corteMora.create({
    data: {
      empresaId: fila.empresaId, fecha: new Date(hoy), revision: mismoDia ? anterior.revision + 1 : 1,
      motivo: motivo || (mismoDia ? 'ACTUALIZACION_DE_FUENTES' : 'CORTE_DIARIO'), huella,
      completo: fila.deudaCompleta, total: fila.montoDeuda, actualizado: fila.montoActualizable, congelado: fila.montoCongelado,
      periodos: { create: fila.detallePeriodos.map(p => ({ periodo: p.periodo, planillaId: p.planillaId, total: p.total, datos: p })) },
    },
    select: selectCorte,
  });
}

async function actualizarEmpresa(empresaId, hoy, ufv, db = prisma, mapaFeriados = null) {
  const feriados = mapaFeriados ?? await obtenerMapaFeriados();
  return db.$transaction(async tx => {
    await bloquearEmpresa(tx, empresaId);
    const empresa = await tx.empresa.findUnique({ where: { id: empresaId }, include: fuentes });
    if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
    const fila = construirEmpresa(empresa, prepararPeriodos(empresa, hoy, feriados), ufv);
    const corte = await registrarCorte(tx, fila, hoy);
    return { ...fila, ultimaActualizacion: corte?.registrado ?? null };
  });
}

const enProceso = new Map();
async function actualizarTodas(ahora = new Date()) {
  const hoy = diaLocalBolivia(ahora);
  if (enProceso.has(hoy)) return enProceso.get(hoy);
  const proceso = recorrerEmpresas(hoy);
  enProceso.set(hoy, proceso);
  try { return await proceso; } finally { enProceso.delete(hoy); }
}

// Los informes son de lectura. Solo el programador y las actuaciones explícitas
// guardan cortes. No se comparte una promesa de consulta entre sedes.
async function recorrerEmpresas(hoy, consulta = null, recibir = null) {
    const mapaFeriados = await obtenerMapaFeriados();
    const filas = [];
    const filtro = consulta?.registradas === '1' ? { OR: [
      'planillasSalarios', 'declaracionesGestion', 'matrizAportes', 'conveniosPago',
      'notasAviso', 'notasCargo', 'informesCoactivos', 'congelamientosMora',
    ].map(campo => ({ [campo]: { some: {} } })) } : {};
    const lote = consulta ? 200 : 50;
    let ultimo = 0;
    for (;;) {
      const empresas = await prisma.empresa.findMany({
        where: { ...filtro, id: { gt: ultimo } }, take: lote, orderBy: { id: 'asc' },
        include: { ...fuentes, cortesMora: {
          where: { fecha: { lte: new Date(hoy) } }, take: 1, orderBy: ordenCortes, select: { ...selectCorte, huella: true },
        } },
      });
      if (!empresas.length) return filas;
      const preparaciones = new Map(empresas.map(e => [e.id, prepararPeriodos(e, hoy, mapaFeriados)]));
      const ufv = await cargarUfv([...preparaciones.values()], hoy);
      for (const e of empresas) {
        const previsto = construirEmpresa(e, preparaciones.get(e.id), ufv);
        const anterior = e.cortesMora?.[0];
        if (consulta) {
          previsto.ultimaActualizacion = anterior?.registrado ?? null;
          recibir(previsto);
          continue;
        }
        const vigente = fechaCivilIso(anterior?.fecha) === hoy && anterior.huella === huellaPeriodos(previsto.detallePeriodos);
        const fila = vigente || sinCambiosDeSaldo(previsto, anterior)
          ? { ...previsto, ultimaActualizacion: anterior?.registrado ?? null }
          : await actualizarEmpresa(e.id, hoy, ufv, prisma, mapaFeriados);
        filas.push(fila);
      }
      ultimo = empresas.at(-1).id;
      if (empresas.length < lote) return filas;
    }
}

function resumir(filas) {
  const por = c => filas.filter(f => f.etapas.includes(c)).length;
  return {
    totalEmpresasEnMora: filas.filter(f => f.tieneMora).length,
    empresasConNotaAviso: por('NOTA_DE_AVISO'), empresasConNotaCargo: por('NOTA_DE_CARGO'),
    empresasEnProcesoCoactivo: por('PROCESO_COACTIVO'), empresasEnPlanPagos: por('PLAN_DE_PAGOS'),
    empresasCongeladas: por('CONGELAMIENTO'),
  };
}

function filtrar(filas, { q, tipo, accion, principal } = {}) {
  const texto = String(q || '').trim().toLowerCase();
  return filas.filter(f => f.estadoPrincipal &&
    (!texto || [f.numeroPatronal, f.nombreEmpresa, f.nit].some(c => String(c || '').toLowerCase().includes(texto)))
    && (!tipo || tipo === 'TODOS' || f.tipo.toLowerCase() === String(tipo).toLowerCase())
    && (!accion || accion === 'TODAS' || f.etapas.includes(accion))
    && (!principal || f.estadoPrincipal === principal));
}

async function consultar(query = {}, ahora = new Date()) {
  const fechaCorte = diaLocalBolivia(ahora);
  await sincronizarEtapasSiCorresponde(ahora);
  const tipos = new Set();
  const distribucion = Object.fromEntries(PRIORIDAD.map(estado => [estado, 0]));
  const base = [];
  const empresas = [];
  const tamano = 25;
  const solicitada = Math.max(1, Math.trunc(Number(query.pagina)) || 1);
  let total = 0;
  // Conservar el detalle de la página solicitada o de la última disponible si el filtro la acorta.
  await recorrerEmpresas(fechaCorte, query, fila => {
    if (!fila.estadoPrincipal) return;
    tipos.add(fila.tipo);
    if (!filtrar([fila], { q: query.q, tipo: query.tipo }).length) return;
    distribucion[fila.estadoPrincipal] += 1;
    base.push({ etapas: fila.etapas, tieneMora: fila.tieneMora });
    if (!filtrar([fila], { accion: query.accion, principal: query.principal }).length) return;
    const actual = Math.floor(total++ / tamano) + 1;
    if (query.pagina && actual > solicitada) return;
    if (query.pagina && empresas.length === tamano) empresas.length = 0;
    empresas.push(fila);
  });
  const paginas = Math.max(1, Math.ceil(total / tamano));
  return { pagina: Math.min(paginas, solicitada), paginas, total, fechaCorte, resumen: resumir(base),
    distribucion, totalDistribucion: base.length, tipos: [...tipos].sort(), empresas };
}

async function buscarHistorico(q) {
  const texto = typeof q === 'string' ? q.trim().slice(0, 120) : '';
  if (texto.length < 2) return [];
  const contiene = { contains: texto, mode: 'insensitive' };
  const empresas = await prisma.empresa.findMany({
    where: { cortesMora: { some: { periodos: { some: {} } } },
      OR: [{ razonSocial: contiene }, { nit: contiene }, { numeroPatronal: contiene }, { accesoPortal: { numeroPatronal: contiene } }] },
    orderBy: [{ razonSocial: 'asc' }, { id: 'asc' }], take: 25,
    select: { id: true, razonSocial: true, nit: true, numeroPatronal: true, accesoPortal: { select: { numeroPatronal: true } } },
  });
  return empresas.map(e => ({ empresaId: e.id, nombreEmpresa: e.razonSocial, nit: e.nit,
    numeroPatronal: e.accesoPortal?.numeroPatronal ?? e.numeroPatronal }));
}

function idValido(valor) {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw new ApiError(400, 'identificador_invalido', 'El identificador no es válido.');
  return id;
}

async function consultarEmpresa(empresaId, ahora = new Date(), guardarCorte = false) {
  const id = idValido(empresaId);
  const hoy = diaLocalBolivia(ahora);
  const empresa = await prisma.empresa.findUnique({ where: { id }, include: fuentes });
  if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  const feriados = await obtenerMapaFeriados();
  const preparacion = prepararPeriodos(empresa, hoy, feriados);
  const ufv = await cargarUfv([preparacion], hoy);
  if (guardarCorte) return actualizarEmpresa(id, hoy, ufv, prisma, feriados);
  const corte = await prisma.corteMora.findFirst({ where: { empresaId: id, fecha: { lte: new Date(hoy) } },
    orderBy: ordenCortes, select: { registrado: true } });
  return { ...construirEmpresa(empresa, preparacion, ufv), ultimaActualizacion: corte?.registrado ?? null };
}

function validarPeriodo(periodo) {
  if (typeof periodo !== 'string' || !FORMATO_PERIODO.test(periodo)) throw new ApiError(400, 'periodo_invalido', 'Seleccione un período válido.');
  return periodo;
}

async function historial(empresaId, filtros = {}) {
  const id = idValido(empresaId);
  const hoy = diaLocalBolivia();
  const hasta = filtros.hasta ? fechaIso(filtros.hasta) : hoy;
  const desde = filtros.desde ? fechaIso(filtros.desde) : filtros.rango === 'todo' ? null : desplazarFecha(hasta, -29);
  if (hasta > hoy || (desde && desde > hasta)) {
    throw new ApiError(400, 'rango_invalido', 'Seleccione un rango válido que termine hasta hoy.');
  }
  const periodo = filtros.periodo ? validarPeriodo(filtros.periodo) : null;
  const gestion = filtros.gestion ? String(filtros.gestion) : null;
  if (gestion && !/^\d{4}$/.test(gestion)) throw new ApiError(400, 'gestion_invalida', 'Seleccione una gestión válida.');
  if (gestion && periodo && !periodo.startsWith(gestion + '-')) {
    throw new ApiError(400, 'gestion_invalida', 'El período adeudado debe pertenecer a la gestión seleccionada.');
  }
  const filtrado = Boolean(periodo || gestion);
  const alcance = periodo ? Prisma.sql`AND p.periodo = ${periodo}`
    : gestion ? Prisma.sql`AND p.periodo LIKE ${gestion + '-%'}` : Prisma.empty;
  const cortes = await sqlCotizaciones(prisma)(Prisma.sql`
    SELECT c.id, c.fecha, c.revision, c.motivo, c.total, c.actualizado, c.congelado, c.completo, c.registrado,
      count(p.id)::int AS "cantidadPeriodos",
      coalesce(sum(p.total), 0) AS "sumaPeriodos",
      coalesce(sum(p.total) FILTER (WHERE p.datos->>'congelado' = 'true'), 0) AS "sumaCongelada",
      coalesce(bool_and(p.total IS NOT NULL) FILTER (WHERE p.id IS NOT NULL), true) AS "filtroCompleto",
      coalesce(sum((p.datos->>'capital')::numeric), 0) AS capital,
      coalesce(sum((p.datos->>'actualizacionUfv')::numeric), 0) AS "actualizacionUfv",
      coalesce(sum((p.datos->>'intereses')::numeric), 0) AS intereses,
      coalesce(sum((p.datos->>'multas')::numeric), 0) AS multas,
      coalesce(sum((p.datos->>'gastosJudiciales')::numeric), 0) AS "gastosJudiciales",
      coalesce(sum((p.datos->>'pagos')::numeric), 0) AS pagos
    FROM mora_cortes c
    LEFT JOIN mora_cortes_periodos p ON p."corteId" = c.id ${alcance}
    WHERE c."empresaId" = ${id} AND c.fecha <= CAST(${hasta} AS date)
      ${desde ? Prisma.sql`AND c.fecha >= CAST(${desde} AS date)` : Prisma.empty}
    GROUP BY c.id
    ${filtrado ? Prisma.sql`HAVING count(p.id) > 0` : Prisma.empty}
    ORDER BY c.fecha DESC, c.revision DESC`);
  return cortes.map(({ sumaPeriodos, sumaCongelada, capital, actualizacionUfv, intereses, multas, gastosJudiciales, pagos, ...c }) => ({
    ...mapCorte(c), totalFiltrado: filtrado ? Number(sumaPeriodos) : null,
    congeladoFiltrado: filtrado ? Number(sumaCongelada) : null,
    desglose: { capital: Number(capital), actualizacionUfv: Number(actualizacionUfv), intereses: Number(intereses),
      multas: Number(multas), gastosJudiciales: Number(gastosJudiciales), pagos: Number(pagos) },
  }));
}

async function detalleCorte(empresaId, corteId) {
  const corte = await prisma.corteMora.findFirst({
    where: { id: idValido(corteId), empresaId: idValido(empresaId) },
    select: { ...selectCorte, periodos: { orderBy: { periodo: 'asc' }, select: { datos: true } } },
  });
  if (!corte) throw new ApiError(404, 'corte_no_encontrado', 'No existe la liquidación solicitada.');
  return { ...mapCorte(corte), periodos: corte.periodos.map(p => p.datos) };
}

function validarInformeCongelamiento(empresa, preparacion, informeId, fecha, hoy) {
  if (fecha > hoy) throw new ApiError(400, 'fecha_futura', 'La fecha efectiva debe ser de hoy o anterior.');
  const informe = empresa.informesCoactivos.find(i => i.id === informeId && informeActivo(i) &&
    decimal(i.montoCoactivo).gt(0) && fechaCivilIso(i.fechaEmision) <= hoy);
  if (!informe) throw new ApiError(409, 'informe_requerido', REQUIERE_INFORME);
  if (fecha < fechaCivilIso(informe.fechaEmision)) {
    throw new ApiError(400, 'fecha_anterior_informe', 'La fecha efectiva debe ser igual o posterior a la emisión del Informe Coactivo.');
  }
  const vigentes = new Set(preparacion.morosos.filter(p => p.documentos.informe?.id === informe.id).map(p => p.periodo));
  if (!vigentes.size) throw new ApiError(409, 'sin_alcance', 'El Informe Coactivo no tiene períodos pendientes de congelar.');
  return vigentes;
}

async function candidatoCongelamiento(db, empresaId, informeId, fecha, vigentes) {
  const corte = await db.corteMora.findFirst({
    where: { empresaId, fecha: new Date(fecha) }, orderBy: { revision: 'desc' },
    select: { ...selectCorte, periodos: { orderBy: { periodo: 'asc' } } },
  });
  const alcanceInforme = corte?.periodos.filter(p => vigentes.has(p.periodo) &&
    !p.datos.congelado && p.datos.informe?.id === informeId);
  if (!corte || alcanceInforme.some(p => p.total === null)) {
    throw new ApiError(422, 'corte_no_verificable',
      'La fecha seleccionada no tiene un corte completo verificable. Se requiere revisión administrativa de las fuentes históricas.');
  }
  const periodos = alcanceInforme.filter(p => decimal(p.total).gt(0));
  if (!periodos.length) throw new ApiError(409, 'sin_alcance', 'El corte seleccionado no tiene saldo pendiente de congelar para este Informe Coactivo.');
  const alcance = huellaPeriodos([informeId, ...periodos.map(p => p.id)]);
  return { corte, periodos, total: totalizar(periodos, 'total'), alcance };
}

async function reconstruirCorteConUfv(empresaId, fecha) {
  const where = { empresaId, fecha: new Date(fecha) };
  const orden = { revision: 'desc' };
  const corte = await prisma.corteMora.findFirst({
    where, orderBy: orden,
    select: { id: true, completo: true, periodos: { orderBy: { periodo: 'asc' }, select: { datos: true } } },
  });
  if (!corte || corte.completo) return;
  const pendientes = corte.periodos.filter(p => p.datos.total === null).map(p => p.datos);
  // Con el capital, la tasa, los pagos y la etapa registrados en esa fecha, la UFV
  // oficial faltante puede completarse sin consultar el estado actual de la empresa.
  if (!pendientes.length || pendientes.some(p => !Number.isFinite(p.capital) || !Number.isFinite(p.cotizacionUltimaPlanilla))) return;
  const ufv = await obtenerUfvOficial(pendientes.flatMap(p => [!p.ufvVencimiento && p.vencimiento, !p.ufvLiquidacion && p.fechaUfv].filter(Boolean)));
  const detallePeriodos = corte.periodos.map(({ datos: p }) => {
    if (p.total !== null) return p;
    const completo = liquidarPeriodo({ ...p, ufvVencimiento: p.ufvVencimiento ?? ufv.get(p.vencimiento) ?? null,
      ufvLiquidacion: p.ufvLiquidacion ?? ufv.get(p.fechaUfv) ?? null });
    return { ...completo, actuacion: evaluarActuacion(completo, fecha) };
  });
  if (detallePeriodos.some(p => p.total === null)) return;
  const montoActualizable = totalizar(detallePeriodos.filter(p => !p.congelado), 'total');
  const montoCongelado = totalizar(detallePeriodos.filter(p => p.congelado), 'total');
  await prisma.$transaction(async tx => {
    await bloquearEmpresa(tx, empresaId);
    const vigente = await tx.corteMora.findFirst({ where, orderBy: orden, select: { id: true } });
    if (vigente?.id !== corte.id) return;
    await registrarCorte(tx, { empresaId, detallePeriodos, montoActualizable, montoCongelado,
      deudaCompleta: true, montoDeuda: moneda(decimal(montoActualizable).plus(montoCongelado)) }, fecha, 'RECONSTRUCCION_UFV_VERIFICADA');
  });
}

async function previsualizarCongelamiento(empresaId, fechaEfectiva, informeCoactivoId, ahora = new Date()) {
  const id = idValido(empresaId), fecha = fechaIso(fechaEfectiva), hoy = diaLocalBolivia(ahora);
  const informeId = idValido(informeCoactivoId);
  const empresa = await prisma.empresa.findUnique({ where: { id }, include: fuentes });
  if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  const vigentes = validarInformeCongelamiento(empresa, prepararPeriodos(empresa, hoy), informeId, fecha, hoy);
  if (fecha === hoy) await consultarEmpresa(id, ahora, true);
  if (fecha < hoy) await reconstruirCorteConUfv(id, fecha);
  const { corte, periodos, total, alcance } = await candidatoCongelamiento(prisma, id, informeId, fecha, vigentes);
  return { corteId: corte.id, informeId, fecha, total, alcance, periodos: periodos.map(p => p.datos) };
}

async function congelar(empresaId, datos, usuarioId, archivo, ahora = new Date()) {
  const id = idValido(empresaId), corteId = idValido(datos.corteId), fecha = fechaIso(datos.fecha), hoy = diaLocalBolivia(ahora);
  const informeId = idValido(datos.informeId);
  const motivo = String(datos.motivo ?? '').trim(), referencia = String(datos.referencia ?? '').trim();
  if (!motivo || motivo.length > 1000 || referencia.length > 150) throw new ApiError(400, 'datos_invalidos', 'Indique un motivo de hasta 1000 caracteres y una referencia de hasta 150.');
  if (archivo && (!archivo.buffer.subarray(0, 5).equals(Buffer.from('%PDF-')) || archivo.mimetype !== 'application/pdf')) {
    throw new ApiError(400, 'archivo_invalido', 'Adjunte un documento PDF válido.');
  }
  const empresa = await prisma.empresa.findUnique({ where: { id }, include: fuentes });
  if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  const ufv = await cargarUfv([prepararPeriodos(empresa, hoy)], hoy);
  return prisma.$transaction(async tx => {
    await bloquearEmpresa(tx, id);
    const funcionario = await tx.usuario.findUnique({ where: { id: idValido(usuarioId) },
      select: { nombre: true, apellido: true, estado: true, rol: { select: { codigo: true, estado: true } } } });
    if (funcionario?.estado !== 'activo' || funcionario.rol.estado !== 'activo' || !['admin', 'juridica'].includes(funcionario.rol.codigo)) {
      throw new ApiError(403, 'no_autorizado', 'El usuario no tiene autorización para registrar el congelamiento.');
    }
    const actual = await tx.empresa.findUnique({ where: { id }, include: fuentes });
    const preparacion = prepararPeriodos(actual, hoy);
    const vigentes = validarInformeCongelamiento(actual, preparacion, informeId, fecha, hoy);
    if (fecha === hoy) await registrarCorte(tx, construirEmpresa(actual, preparacion, ufv), hoy);
    const { corte, periodos, total, alcance } = await candidatoCongelamiento(tx, id, informeId, fecha, vigentes);
    if (corte.id !== corteId || alcance !== datos.alcance) throw new ApiError(409, 'corte_actualizado', 'La liquidación cambió. Consulte el corte y confirme nuevamente.');
    const creado = await tx.congelamientoMora.create({
      data: {
        empresaId: id, corteId, informeCoactivoId: informeId, usuarioId: Number(usuarioId),
        responsable: `${funcionario.nombre} ${funcionario.apellido}`.trim(),
        fecha: new Date(fecha), registrado: ahora, total, motivo, referencia: referencia || null, nombreArchivo: archivo?.originalname,
        respaldo: archivo?.buffer, periodos: { create: periodos.map(p => ({ periodo: p.periodo, total: p.total, datos: p.datos, periodoCorteId: p.id })) },
      }, select: resumenCongelamiento,
    });
    actual.congelamientosMora.push(creado);
    await registrarCorte(tx, construirEmpresa(actual, prepararPeriodos(actual, hoy), ufv), hoy, 'CONGELAMIENTO_JURIDICO');
    return { ...creado, fecha, total, periodos: creado.periodos.map(p => p.periodo) };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
}

async function respaldoCongelamiento(empresaId, congelamientoId) {
  const archivo = await prisma.congelamientoMora.findFirst({
    where: { empresaId: idValido(empresaId), id: idValido(congelamientoId) }, select: { respaldo: true },
  });
  if (!archivo?.respaldo) throw new ApiError(404, 'respaldo_no_encontrado', 'Este congelamiento no tiene respaldo adjunto.');
  return archivo.respaldo;
}

async function impedirModificarCongelados(tx, empresaId, periodos) {
  const afectados = await tx.periodoCongelamientoMora.findMany({
    where: { empresaId, ...(periodos && { periodo: { in: periodos } }) }, select: { periodo: true },
  });
  if (afectados.length) throw new ApiError(409, 'periodo_congelado', `Congelamiento jurídico activo en ${afectados.map(p => p.periodo).join(', ')}. Solicite revisión jurídica.`);
}

async function emitirDocumento(empresaId, periodo, tipo, usuarioId, opciones = {}, ahora = new Date()) {
  const id = idValido(empresaId);
  validarPeriodo(periodo);
  const hoy = diaLocalBolivia(ahora);
  const mapaFeriados = await obtenerMapaFeriados();
  const empresa = await prisma.empresa.findUnique({ where: { id }, include: fuentes });
  if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  const ufv = await cargarUfv([prepararPeriodos(empresa, hoy, mapaFeriados)], hoy);
  return prisma.$transaction(async tx => {
    await bloquearEmpresa(tx, id);
    await impedirModificarCongelados(tx, id, [periodo]);
    const actual = await tx.empresa.findUnique({ where: { id }, include: fuentes });
    const feriadosSet = feriadosParaEmpresa(mapaFeriados, actual);
    const fila = construirEmpresa(actual, prepararPeriodos(actual, hoy, mapaFeriados), ufv);
    const p = fila.detallePeriodos.find(r => r.periodo === periodo);
    if (!p || p.total === null || p.total <= 0 || p.etapa === 'PLAN_DE_PAGOS') {
      throw new ApiError(409, 'periodo_no_disponible', 'Se requiere un período en mora con liquidación completa y saldo positivo.');
    }
    const sufijo = `${id}-${periodo}-${Date.now()}`;
    const fechaEmision = new Date(hoy);
    if (p.actuacion.estado !== 'HABILITADA' || p.actuacion.tipo !== tipo) {
      throw new ApiError(409, 'etapa_no_disponible', 'La etapa ya fue registrada o el plazo de la etapa anterior sigue vigente.');
    }
    const comunes = { empresaId: id, fechaEmision, creadoEn: ahora, usuarioId: idValido(usuarioId), observaciones: opciones.observaciones };
    await registrarCorte(tx, fila, hoy);
    let documento;
    if (tipo === 'aviso') {
      documento = await tx.notaAviso.create({ data: {
        ...comunes, numeroNota: opciones.numero || `NAV-${sufijo}`, fechaVencimiento: new Date(sumarDiasHabiles(hoy, 10, feriadosSet)),
        montoNotificado: p.total, periodosDeudores: JSON.stringify([periodo]),
      } });
    } else if (tipo === 'cargo' && (!opciones.notaAvisoId || opciones.notaAvisoId === p.aviso.id)) {
      const gastos = calcularGastosJudiciales(p.totalDevengados);
      documento = await tx.notaCargo.create({ data: {
        ...comunes, notaAvisoId: p.aviso.id, periodoMora: periodo, numeroNota: opciones.numero || `NCAR-${sufijo}`, montoBase: p.totalDevengados,
        recargo3Pct: gastos, totalConRecargo: moneda(decimal(p.totalDevengados).plus(gastos)),
      } });
    } else if (tipo === 'informe' && (!opciones.notaCargoId || opciones.notaCargoId === p.cargo.id)) {
      const numeroInforme = opciones.numero || await generarNumeroInformeCoactivo(tx, hoy);
      documento = await tx.informeCoactivo.create({ data: {
        ...comunes, notaCargoId: p.cargo.id, numeroInforme, montoCoactivo: p.total,
        detallePeriodos: JSON.stringify([periodo]), abogadoId: opciones.abogadoId,
      } });
    } else {
      throw new ApiError(409, 'etapa_no_disponible', 'La etapa ya fue registrada o el plazo de la etapa anterior sigue vigente.');
    }
    const vigente = await tx.empresa.findUnique({ where: { id }, include: fuentes });
    await registrarCorte(tx, construirEmpresa(vigente, prepararPeriodos(vigente, hoy, mapaFeriados), ufv), hoy, 'DOCUMENTO_DE_COBRANZA');
    return { periodo, tipo, documento };
  });
}

async function avanzarEtapasEmpresa(empresaId, ahora = new Date(), { usuarioId = null, mapaFeriados = null } = {}) {
  const id = idValido(empresaId);
  const hoy = diaLocalBolivia(ahora);
  const feriados = mapaFeriados ?? await obtenerMapaFeriados();
  const empresa = await prisma.empresa.findUnique({ where: { id }, include: fuentes });
  if (!empresa) return { empresaId: id, avisos: 0, cargos: 0, informes: 0 };
  const prepInicial = prepararPeriodos(empresa, hoy, feriados);
  const ufv = await cargarUfv([prepInicial], hoy);
  const filaInicial = construirEmpresa(empresa, prepInicial, ufv);
  const hayHabilitados = filaInicial.detallePeriodos.some(p => !p.congelado && p.etapa !== 'PLAN_DE_PAGOS' && p.actuacion?.estado === 'HABILITADA');
  if (!hayHabilitados) return { empresaId: id, avisos: 0, cargos: 0, informes: 0 };
  return prisma.$transaction(async tx => {
    await bloquearEmpresa(tx, id);
    const resumen = { empresaId: id, avisos: 0, cargos: 0, informes: 0 };
    for (let paso = 0; paso < 3; paso += 1) {
      const actual = await tx.empresa.findUnique({ where: { id }, include: fuentes });
      const feriadosSet = feriadosParaEmpresa(feriados, actual);
      const fila = construirEmpresa(actual, prepararPeriodos(actual, hoy, feriados), ufv);
      const habilitados = fila.detallePeriodos.filter(p => !p.congelado && p.etapa !== 'PLAN_DE_PAGOS' && p.actuacion?.estado === 'HABILITADA');
      if (!habilitados.length) break;
      let cambio = false;
      for (const p of habilitados) {
        const sufijo = `${id}-${p.periodo}-${Date.now()}-${paso}`;
        const fechaDoc = p.actuacion.fecha || hoy;
        const comunes = {
          empresaId: id, fechaEmision: new Date(fechaDoc), creadoEn: ahora,
          ...(usuarioId ? { usuarioId: idValido(usuarioId) } : {}),
          observaciones: `Generación automática por vencimiento de plazo (${p.periodo})`,
        };
        if (p.actuacion.tipo === 'aviso' && !p.aviso) {
          await tx.notaAviso.create({ data: {
            ...comunes, numeroNota: `NAV-AUTO-${sufijo}`,
            fechaVencimiento: new Date(sumarDiasHabiles(fechaDoc, 10, feriadosSet)),
            montoNotificado: p.total ?? 0, periodosDeudores: JSON.stringify([p.periodo]),
          } });
          resumen.avisos += 1;
          cambio = true;
        } else if (p.actuacion.tipo === 'cargo' && p.aviso && !p.cargo) {
          const base = p.totalDevengados ?? 0;
          const gastos = calcularGastosJudiciales(base);
          await tx.notaCargo.create({ data: {
            ...comunes, notaAvisoId: p.aviso.id, periodoMora: p.periodo,
            numeroNota: `NCAR-AUTO-${sufijo}`, montoBase: base,
            recargo3Pct: gastos, totalConRecargo: moneda(decimal(base).plus(gastos)),
          } });
          resumen.cargos += 1;
          cambio = true;
        } else if (p.actuacion.tipo === 'informe' && p.cargo && !p.informe) {
          const numeroInforme = await generarNumeroInformeCoactivo(tx, fechaDoc);
          await tx.informeCoactivo.create({ data: {
            ...comunes, notaCargoId: p.cargo.id, numeroInforme,
            montoCoactivo: p.total ?? 0, detallePeriodos: JSON.stringify([p.periodo]), estadoProceso: 'EN_PROCESO',
          } });
          resumen.informes += 1;
          cambio = true;
        }
      }
      if (!cambio) break;
    }
    if (resumen.avisos || resumen.cargos || resumen.informes) {
      const vigente = await tx.empresa.findUnique({ where: { id }, include: fuentes });
      await registrarCorte(tx, construirEmpresa(vigente, prepararPeriodos(vigente, hoy, feriados), ufv), hoy, 'ESCALAMIENTO_AUTOMATICO_MORA');
    }
    return resumen;
  });
}

const escalamientoEnCurso = new Map();
const diasSincronizados = new Set();
async function sincronizarEtapasSiCorresponde(ahora = new Date()) {
  if (typeof prisma.notaAviso?.create !== 'function' ||
      typeof prisma.notaCargo?.create !== 'function' ||
      typeof prisma.informeCoactivo?.create !== 'function') {
    return null;
  }
  const claveDia = diaLocalBolivia(ahora);
  if (process.env.MORA_ESCALAMIENTO_AUTO === '0' || diasSincronizados.has(claveDia)) return null;
  if (escalamientoEnCurso.has(claveDia)) return escalamientoEnCurso.get(claveDia);
  const tarea = avanzarEtapasAutomaticas(ahora).then(res => { diasSincronizados.add(claveDia); return res; }).catch(error => {
    console.error('[MORA] No se pudo sincronizar etapas automáticas:', error.message);
    return null;
  }).finally(() => {
    escalamientoEnCurso.delete(claveDia);
  });
  escalamientoEnCurso.set(claveDia, tarea);
  return tarea;
}

async function avanzarEtapasAutomaticas(ahora = new Date(), opciones = {}) {
  const mapaFeriados = await obtenerMapaFeriados();
  const empresas = await prisma.empresa.findMany({ select: { id: true }, orderBy: { id: 'asc' } });
  const totales = { empresas: empresas.length, avisos: 0, cargos: 0, informes: 0 };
  for (const e of empresas) {
    const r = await avanzarEtapasEmpresa(e.id, ahora, { ...opciones, mapaFeriados });
    totales.avisos += r.avisos;
    totales.cargos += r.cargos;
    totales.informes += r.informes;
  }
  return totales;
}

module.exports = { consultar, consultarEmpresa, actualizarTodas, construirEmpresa, resumir, filtrar, formatearPeriodosEnMora,
  buscarHistorico, historial, detalleCorte, previsualizarCongelamiento, congelar, respaldoCongelamiento, impedirModificarCongelados,
  emitirDocumento, avanzarEtapasEmpresa, avanzarEtapasAutomaticas };
