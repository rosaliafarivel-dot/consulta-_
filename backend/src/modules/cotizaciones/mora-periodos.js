const { Prisma } = require('.prisma/integra-app-client');
const { normalizarEstadoEmpresa } = require('../../utils/empresa');
const { fechaObligacion, desplazarFecha, calcularHojaMora } = require('../../services/liquidacion-portal');
const { ESTADOS_PLANILLA_PRESENTADA, tasaInteresAnualMora } = require('../../services/liquidacion-portal.service');
const { diaLocalBolivia, fechaCivilIso } = require('./portal-empleador-periodos.service');
const { primerDiaHabilDesde, sumarDiasHabiles, feriadosParaEmpresa } = require('./feriados-mora');

const ESTADOS = {
  MORA_INICIAL: { nombre: 'Mora inicial', nivel: 0 },
  PLAN_DE_PAGOS: { nombre: 'Plan de Pagos', nivel: 1 },
  NOTA_DE_AVISO: { nombre: 'Nota de Aviso', nivel: 2 },
  NOTA_DE_CARGO: { nombre: 'Nota de Cobro', nivel: 3 },
  PROCESO_COACTIVO: { nombre: 'Informe Coactivo', nivel: 4 },
};
const informeActivo = informe => ['EN_PROCESO', 'SENTENCIA'].includes(informe.estadoProceso);

const decimal = valor => new Prisma.Decimal(valor ?? 0);
const moneda = valor => decimal(valor).toDecimalPlaces(2).toNumber();
const totalizar = (filas, campo) => filas.reduce((total, fila) => total.plus(fila[campo] ?? 0), decimal(0)).toNumber();
const clave = (gestion, mes) => `${gestion}-${String(mes).padStart(2, '0')}`;
const parte = periodo => periodo.split('-').map(Number);
const indice = periodo => { const [g, m] = parte(periodo); return g * 12 + m - 1; };
const desdeIndice = i => clave(Math.floor(i / 12), (i % 12) + 1);

function fechaIngresoMora(gestion, mes, vencimiento = fechaObligacion(gestion, mes), feriadosSet = null) {
  return primerDiaHabilDesde(desplazarFecha(vencimiento, 1), feriadosSet);
}

function plazoNotaAviso(aviso, feriadosSet = null) {
  const emision = fechaCivilIso(aviso.fechaEmision);
  const vencimiento = fechaCivilIso(aviso.fechaVencimiento);
  // La nota emitida conserva su vencimiento. El emisor vigente suma diez días hábiles (día 11).
  return vencimiento || sumarDiasHabiles(emision, 10, feriadosSet);
}

function plazoNotaCargo(fechaEmision, feriadosSet = null) {
  // Informe coactivo a los tres días hábiles desde la Nota de Cargo (día 14).
  return sumarDiasHabiles(fechaCivilIso(fechaEmision), 3, feriadosSet);
}

function evaluarActuacion(periodo, hoy) {
  if (periodo.congelado) return { tipo: null, estado: 'CONGELADO', fecha: null, dias: null };
  const pasos = {
    MORA_INICIAL: ['aviso', periodo.ingresoMora],
    NOTA_DE_AVISO: ['cargo', periodo.cargoHabilitadoDesde],
    NOTA_DE_CARGO: ['informe', periodo.informeHabilitadoDesde],
  };
  const [tipo, fecha] = pasos[periodo.etapa] || [];
  if (!tipo || !fecha) return { tipo: null, estado: 'SEGUIMIENTO', fecha: null, dias: null };
  const dias = Math.round((Date.parse(fecha) - Date.parse(hoy)) / 86400000);
  const estado = dias > 0 ? 'EN_PLAZO' : periodo.total === null ? 'SIN_LIQUIDACION' :
    periodo.total <= 0 ? 'SIN_SALDO' : 'HABILITADA';
  return { tipo, fecha, dias, estado };
}

function periodosDocumento(documento, texto, porPlanilla) {
  const vinculado = porPlanilla.get(documento.liquidacionMora?.planillaSalariosId);
  const claves = new Set(vinculado ? [vinculado] : []);
  let valor = documento[texto];
  if (typeof valor === 'string') {
    try { valor = JSON.parse(valor); }
    catch { valor = valor.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/g); }
  }
  if (Array.isArray(valor)) {
    for (const dato of valor) {
      const periodo = typeof dato === 'string' ? dato : dato?.periodo ||
        clave(dato?.gestion ?? dato?.periodoGestion, dato?.mes ?? dato?.periodoMes);
      if (/^\d{4}-(?:0[1-9]|1[0-2])$/.test(periodo)) claves.add(periodo);
    }
  }
  return claves;
}

function indexarDocumentos(empresa, hoy, porPlanilla) {
  const avisos = new Map(), cargos = new Map(), informes = new Map();
  const emitido = doc => fechaCivilIso(doc.fechaEmision) && fechaCivilIso(doc.fechaEmision) <= hoy;
  const indexar = (destino, periodos, doc) => {
    for (const periodo of periodos) if (!destino.has(periodo)) destino.set(periodo, doc);
  };
  const cargoPorId = new Map();
  const avisoPorId = new Map();
  for (const doc of empresa.notasAviso || []) {
    if (!emitido(doc) || ['ANULADA', 'REGULARIZADA'].includes(doc.estado)) continue;
    const alcance = periodosDocumento(doc, 'periodosDeudores', porPlanilla);
    avisoPorId.set(doc.id, alcance);
    indexar(avisos, alcance, doc);
  }
  for (const doc of empresa.notasCargo || []) {
    if (!emitido(doc) || ['ANULADA', 'PAGADA'].includes(doc.estado)) continue;
    const vinculado = porPlanilla.get(doc.liquidacionMora?.planillaSalariosId);
    const periodo = doc.periodoMora || vinculado;
    const alcance = periodo ? [periodo] : avisoPorId.get(doc.notaAvisoId) || [];
    cargoPorId.set(doc.id, alcance);
    indexar(cargos, alcance, doc);
  }
  for (const doc of empresa.informesCoactivos || []) {
    if (!emitido(doc) || !informeActivo(doc)) continue;
    const explicitos = periodosDocumento(doc, 'detallePeriodos', porPlanilla);
    indexar(informes, explicitos.size ? explicitos : cargoPorId.get(doc.notaCargoId) || [], doc);
  }
  return { avisos, cargos, informes };
}

const SMN_REFERENCIAL = 3300;

function calcularAporteReferencialAfiliacion(empresa, matriz) {
  const activas = (empresa.afiliaciones || []).filter(a => !a.estado || String(a.estado).toUpperCase() === 'ACTIVA');
  const tieneMatriz = matriz.size > 0;
  if (!activas.length && !tieneMatriz) return null;
  if (activas.length) {
    const masa = activas.reduce((sum, a) => sum + Math.max(Number(a.totalGanado || 0), SMN_REFERENCIAL), 0);
    return moneda(decimal(masa).times('0.10'));
  }
  return moneda(decimal(SMN_REFERENCIAL).times('0.10'));
}

function calcularPeriodo({ periodo, vencimiento, hoy, p: planilla, anterior, aporteReferencial, recibo, etapa, enConvenio, documentos, notificacionRestringida, feriadosSet }, ufv) {
  const [gestion, mes] = parte(periodo);
  const fuente = planilla || anterior;
  const fechaUfv = desplazarFecha(hoy, -1);
  const ufvVencimiento = ufv.get(vencimiento) ?? null;
  const ufvLiquidacion = ufv.get(fechaUfv) ?? null;
  const capital = fuente ? Number(fuente.totalAporte) : aporteReferencial ?? null;
  const pagos = Number(recibo?.total ?? 0);
  const tasa = tasaInteresAnualMora();
  const ingresoMora = fechaIngresoMora(gestion, mes, vencimiento, feriadosSet);
  const tipoCalculo = planilla ? 'REAL' : (anterior || aporteReferencial !== null && aporteReferencial !== undefined) ? 'REFERENCIAL' : 'INSUFICIENTE';
  return liquidarPeriodo({
    periodo, gestion, mes, vencimiento, ingresoMora,
    fechaLiquidacion: hoy, diasAntiguedad: Math.floor((Date.parse(hoy) - Date.parse(ingresoMora)) / 86400000),
    etapa, estado: ESTADOS[etapa].nombre, planillaDeclarada: Boolean(planilla),
    tipoCalculo,
    planillaId: fuente?.id ?? null, planillaReferencia: fuente ? clave(fuente.periodoGestion, fuente.periodoMes) : null,
    codigoPlanilla: fuente?.codigoTramite ?? null,
    capital, pagos, recibo: recibo?.numero ?? null, total: null, fechaUfv, ufvVencimiento, ufvLiquidacion, tasa,
    cotizacionUltimaPlanilla: Number(anterior?.totalAporte ?? aporteReferencial ?? 0),
    congelado: false, aviso: documentos.aviso, cargo: documentos.cargo, informe: documentos.informe,
    notificacionRestringida, ...(enConvenio && { enConvenio: true }),
    cargoHabilitadoDesde: documentos.aviso ? plazoNotaAviso(documentos.aviso, feriadosSet) : null,
    informeHabilitadoDesde: documentos.cargo ? plazoNotaCargo(documentos.cargo.fechaEmision, feriadosSet) : null,
  });
}

function liquidarPeriodo(registro) {
  const { capital, ufvVencimiento, ufvLiquidacion, fechaLiquidacion, vencimiento, cotizacionUltimaPlanilla, tasa, cargo, pagos } = registro;
  if (capital === null || !ufvVencimiento || !ufvLiquidacion) return registro;
  const calculo = calcularHojaMora({
    fechaPago: fechaLiquidacion, fechaObligacionFormal: vencimiento, aporteBase: capital,
    cotizacionUltimaPlanilla, tasaInteresAnualMora: tasa,
  }, ufvVencimiento, ufvLiquidacion);
  const gastosJudiciales = cargo ? calcularGastosJudiciales(calculo.totalLiquidacionMora) : 0;
  return {
    ...registro, factorUfv: calculo.factorUfvMora, actualizacionUfv: calculo.actualizacionMora,
    intereses: calculo.interesMora, multaIntereses: calculo.multa10InteresMora, multaPlazo: calculo.multa1PorcientoPlazoMora,
    multas: moneda(decimal(calculo.multa10InteresMora).plus(calculo.multa1PorcientoPlazoMora)), gastosJudiciales,
    totalDevengados: calculo.totalLiquidacionMora,
    total: moneda(Prisma.Decimal.max(0, decimal(calculo.totalLiquidacionMora).plus(gastosJudiciales).minus(pagos))),
  };
}

const calcularGastosJudiciales = base => moneda(decimal(base).times('0.03'));

function compactar(doc, campos) {
  if (!doc) return null;
  return Object.fromEntries(campos.map(c => [c, c === 'fechaEmision' ? fechaCivilIso(doc[c]) : doc[c] ?? null]));
}

function prepararPeriodos(empresa, hoy, mapaFeriados = null) {
  const feriadosSet = feriadosParaEmpresa(mapaFeriados, empresa);
  const planillas = new Map();
  const fuentes = empresa.planillasSalarios || [];
  for (const p of fuentes) planillas.set(clave(p.periodoGestion, p.periodoMes), p);
  const planillaPorId = new Map(fuentes.map(p => [p.id, clave(p.periodoGestion, p.periodoMes)]));
  const matriz = new Map((empresa.matrizAportes || []).map(m => [clave(m.periodoGestion, m.periodoMes), m]));
  const declaraciones = new Map();
  for (const d of empresa.declaracionesGestion || []) {
    if (!declaraciones.has(d.periodo)) declaraciones.set(d.periodo, []);
    declaraciones.get(d.periodo).push(d);
  }
  const registrados = [...new Set([...matriz.keys(), ...planillas.keys(), ...declaraciones.keys()])]
    .filter(p => /^\d{4}-(?:0[1-9]|1[0-2])$/.test(p)).sort();
  const afiliacion = fechaCivilIso(empresa.fechaAfiliacion)?.slice(0, 7);
  const inicia = afiliacion || registrados[0];
  const ultimo = hoy.slice(0, 7);
  const periodos = new Set(registrados);
  if (inicia && normalizarEstadoEmpresa(empresa.estado) === 'alta') {
    for (let i = Math.max(indice(inicia), 2001 * 12); i <= indice(ultimo); i += 1) periodos.add(desdeIndice(i));
  }
  const pagosParciales = new Map();
  const validas = new Map();
  const pagados = [];
  const vigentes = new Set();
  for (const periodo of [...periodos].sort()) {
    const p = planillas.get(periodo);
    const m = matriz.get(periodo);
    const versiones = declaraciones.get(periodo) || [];
    const d = versiones[0];
    if (p && ESTADOS_PLANILLA_PRESENTADA.includes(p.estado) && (!d || ['PENDIENTE', 'APROBADA'].includes(d.estado))) validas.set(periodo, p);
    const aprobadas = versiones.filter(v => v.estado === 'APROBADA');
    const reciboParcial = aprobadas.find(v => v.decision?.recibo && decimal(v.decision.recibo.total).lt(v.total))?.decision.recibo;
    if (reciboParcial) pagosParciales.set(periodo, reciboParcial);
    const recibido = aprobadas.some(v => v.decision?.operacion?.estado === 'APROBADA' ||
      (v.decision?.recibo && decimal(v.decision.recibo.total).gte(v.total)));
    const saldoPendiente = Boolean(reciboParcial || (p?.estado === 'APROBADA' && decimal(m?.montoAdeudado).gt(0)));
    if (recibido || (!saldoPendiente && (m?.fechaPago || m?.estadoAporte === 'VIGENTE' || ['APROBADA', 'VIGENTE'].includes(p?.estado)))) {
      if (periodo <= ultimo) pagados.push({ periodo, fechaPago: fechaCivilIso(m?.fechaPago) });
      vigentes.add(periodo);
    }
  }
  const documentos = indexarDocumentos(empresa, hoy, planillaPorId);
  const congelados = new Map((empresa.congelamientosMora || []).flatMap(c => c.periodos.map(p => [
    p.periodo, { ...p.datos, congelado: true, congelamientoId: c.id },
  ])));
  const convenio = (empresa.conveniosPago || []).find(c => c.estado === 'VIGENTE' && fechaCivilIso(c.fechaSuscripcion) <= hoy);
  const aporteReferencial = calcularAporteReferencialAfiliacion(empresa, matriz);
  const morosos = [], pendientes = [];
  let anterior = null;
  for (const periodo of [...periodos].sort()) {
    const p = validas.get(periodo);
    const [gestion, mes] = parte(periodo);
    const m = matriz.get(periodo);
    if (!congelados.has(periodo) && !vigentes.has(periodo) && periodo <= ultimo && gestion >= 2001) {
      const vencimiento = fechaCivilIso(m?.fechaVencimiento) || fechaObligacion(gestion, mes);
      if (hoy < fechaIngresoMora(gestion, mes, vencimiento, feriadosSet)) {
        pendientes.push({ periodo, vencimiento, ingresoMora: fechaIngresoMora(gestion, mes, vencimiento, feriadosSet), planillaDeclarada: Boolean(p) });
      } else {
        const aviso = documentos.avisos.get(periodo);
        const cargo = documentos.cargos.get(periodo);
        const informe = documentos.informes.get(periodo);
        const enConvenio = convenio && m?.estadoAporte === 'EN_CONVENIO';
        const etapa = informe ? 'PROCESO_COACTIVO' : cargo ? 'NOTA_DE_CARGO' : enConvenio ? 'PLAN_DE_PAGOS' : aviso ? 'NOTA_DE_AVISO' : 'MORA_INICIAL';
        morosos.push({
          periodo, vencimiento, hoy, p, anterior, aporteReferencial, recibo: pagosParciales.get(periodo), etapa, enConvenio, feriadosSet,
          notificacionRestringida: m?.estadoAporte === 'COACTIVO' || Boolean(informe),
          documentos: {
            aviso: compactar(aviso, ['id', 'numeroNota', 'fechaEmision', 'fechaVencimiento', 'estado']),
            cargo: compactar(cargo, ['id', 'numeroNota', 'fechaEmision', 'estado']),
            informe: compactar(informe, ['id', 'numeroInforme', 'fechaEmision', 'estadoProceso', 'observaciones']),
          },
        });
        if (aviso) morosos.at(-1).documentos.aviso.fechaVencimiento = fechaCivilIso(aviso.fechaVencimiento);
      }
    }
    if (p) anterior = p;
  }
  return { hoy, morosos, pendientes, congelados, pagados, ultimoPagado: pagados.at(-1)?.periodo, convenio, informesAsignados: documentos.informes };
}

function seguimientoConvenio(convenio, hoy) {
  const cuotasVencidas = (convenio.cuotas || []).filter(c => fechaCivilIso(c.fechaVencimiento) < hoy &&
    (c.estado !== 'PAGADA' || (c.fechaPago && fechaCivilIso(c.fechaPago) > hoy))).length;
  return { cuotasVencidas, estadoSeguimiento: convenio.estado === 'VIGENTE' && cuotasVencidas ? 'INCUMPLIDO' : convenio.estado };
}

module.exports = { prepararPeriodos, calcularPeriodo, liquidarPeriodo, calcularGastosJudiciales, fechaIngresoMora, plazoNotaAviso, plazoNotaCargo,
  decimal, moneda, totalizar, clave, parte, ESTADOS, diaLocalBolivia, fechaCivilIso, periodosDocumento, evaluarActuacion, seguimientoConvenio, informeActivo, indexarDocumentos };
