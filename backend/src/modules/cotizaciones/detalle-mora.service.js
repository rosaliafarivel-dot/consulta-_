/**
 * Reporte "Detalle de Mora" (Reportes Generales › Cotizaciones y Mora).
 *
 * Solo lectura: no crea notas, liquidaciones ni bloqueos. La fórmula de
 * liquidación replica la de `liquidarMora` (UFV + interés BCB + 10 % sobre
 * intereses, DS 25714) pero como función pura, sin valores por defecto ficticios.
 */
const prisma = require('../../config/prisma-client');
const UfvService = require('../../services/ufv.service');

const TASA_BCB_DEFECTO = 4.5;
const MULTA_SOBRE_INTERESES = 0.1;
const DIAS_AVISO = 10;
const DIAS_CARGO = 10;
/** Feriados nacionales (YYYY-MM-DD). Vacío a propósito: solo se excluyen sábados y domingos. */
const FERIADOS = new Set();

const ACCIONES = {
  PLAN_DE_PAGOS: { codigo: 'PLAN_DE_PAGOS', nombre: 'Plan de Pagos', nivel: 0 },
  NOTA_DE_AVISO: { codigo: 'NOTA_DE_AVISO', nombre: 'Nota de Aviso', nivel: 1 },
  NOTA_DE_CARGO: { codigo: 'NOTA_DE_CARGO', nombre: 'Nota de Cargo', nivel: 2 },
  PROCESO_COACTIVO: { codigo: 'PROCESO_COACTIVO', nombre: 'Proceso Coactivo', nivel: 3 },
};
const TIPOS = { PRIVADO: 'Privada', PUBLICO: 'Pública', PUBLICA: 'Pública', MIXTO: 'Mixta', MIXTA: 'Mixta', INDEPENDIENTE: 'Independiente' };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const redondear = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const fechaIso = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null);
const diaLocal = (v = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(v));
const sumarDias = (iso, n) => new Date(Date.parse(iso) + n * 86400000).toISOString().slice(0, 10);
const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);

function esDiaHabil(iso) {
  const d = new Date(`${iso}T00:00:00Z`).getUTCDay();
  return d !== 0 && d !== 6 && !FERIADOS.has(iso);
}

/**
 * Días hábiles de mora transcurridos. El día de mora 1 es el día calendario
 * siguiente al vencimiento; solo cuentan lunes a viernes (hasta `hoy`, inclusive).
 */
function diasHabilesMora(fechaVencimiento, hoy) {
  const venc = fechaIso(fechaVencimiento);
  const fin = fechaIso(hoy);
  let n = 0;
  for (let d = sumarDias(venc, 1); d <= fin; d = sumarDias(d, 1)) if (esDiaHabil(d)) n += 1;
  return n;
}

/** Etapa por plazo: 1-10 aviso, 11-20 cargo, 21+ coactivo (días hábiles). */
function accionPorPlazo(diasHabiles) {
  if (diasHabiles > DIAS_AVISO + DIAS_CARGO) return ACCIONES.PROCESO_COACTIVO;
  if (diasHabiles > DIAS_AVISO) return ACCIONES.NOTA_DE_CARGO;
  return ACCIONES.NOTA_DE_AVISO;
}

function determinarAccion({ vencimientoMasAntiguo, hoy, convenioVigente, notasAviso = [], notasCargo = [], informes = [] }) {
  const dias = diasHabilesMora(vencimientoMasAntiguo, hoy);
  if (convenioVigente) {
    return { ...ACCIONES.PLAN_DE_PAGOS, diasHabilesMora: dias, documentoEmitido: true, fechaUltimaAccion: fechaIso(convenioVigente.fechaSuscripcion) };
  }
  const activos = (lista, malo) => lista.filter((x) => !malo.includes(x.estado ?? x.estadoProceso));
  const informe = activos(informes, ['ARCHIVADO'])[0];
  const cargo = activos(notasCargo, ['ANULADA'])[0];
  const aviso = activos(notasAviso, ['ANULADA'])[0];
  const real = informe ? ACCIONES.PROCESO_COACTIVO : cargo ? ACCIONES.NOTA_DE_CARGO : aviso ? ACCIONES.NOTA_DE_AVISO : null;
  const plazo = accionPorPlazo(dias);
  const accion = real && real.nivel >= plazo.nivel ? real : plazo;
  const doc = accion === ACCIONES.PROCESO_COACTIVO ? informe : accion === ACCIONES.NOTA_DE_CARGO ? cargo : aviso;
  return { ...accion, diasHabilesMora: dias, documentoEmitido: Boolean(doc), fechaUltimaAccion: doc ? fechaIso(doc.fechaEmision) : null };
}

const etiquetaPeriodo = (g, m) => `${MESES[m - 1]} ${g}`;
const ordinal = (p) => p.gestion * 12 + (p.mes - 1);
const meses = (n) => `${n} ${n === 1 ? 'mes' : 'meses'}`;

/** "enero 2026 - octubre 2026 (10 meses)"; si hay saltos: rangos separados por coma. */
function formatearPeriodosEnMora(periodos) {
  const ord = [...periodos].sort((a, b) => ordinal(a) - ordinal(b));
  if (!ord.length) return '';
  const rangos = [];
  for (const p of ord) {
    const ultimo = rangos[rangos.length - 1];
    if (ultimo && ordinal(ultimo.fin) + 1 === ordinal(p)) ultimo.fin = p;
    else if (!ultimo || ordinal(ultimo.fin) !== ordinal(p)) rangos.push({ inicio: p, fin: p });
  }
  const total = ord.length;
  const texto = rangos.map((r) => (ordinal(r.inicio) === ordinal(r.fin)
    ? etiquetaPeriodo(r.inicio.gestion, r.inicio.mes)
    : `${etiquetaPeriodo(r.inicio.gestion, r.inicio.mes)} - ${etiquetaPeriodo(r.fin.gestion, r.fin.mes)}`));
  if (rangos.length === 1) return `${texto[0]} (${meses(total)})`;
  return `${texto.join(', ')} (${meses(total)})`;
}

/** Liquidación pura de un período (misma fórmula que `liquidarMora`). */
function calcularDeudaPeriodo({ capital, fechaVencimiento, hoy, ufvVencimiento, ufvHoy, tasaBcb = TASA_BCB_DEFECTO, multaPlanilla = 0 }) {
  const dias = Math.max(1, diasEntre(fechaIso(fechaVencimiento), fechaIso(hoy)));
  const factor = ufvVencimiento && ufvHoy ? Number((ufvHoy / ufvVencimiento).toFixed(8)) : 1;
  const actualizado = redondear(Number(capital) * factor);
  const intereses = redondear(actualizado * ((Number(tasaBcb) / 100) / 365) * dias);
  const multaIntereses = redondear(intereses * MULTA_SOBRE_INTERESES);
  const multaFueraPlazo = redondear(multaPlanilla);
  return {
    capital: redondear(capital),
    actualizacionUfv: redondear(actualizado - Number(capital)),
    intereses,
    multas: redondear(multaIntereses + multaFueraPlazo),
    multaSobreIntereses: multaIntereses,
    multaFueraPlazo,
    diasMora: dias,
    total: redondear(actualizado + intereses + multaIntereses + multaFueraPlazo),
  };
}

const normalizarTipo = (v) => TIPOS[String(v || '').toUpperCase()] || (v ? String(v).charAt(0).toUpperCase() + String(v).slice(1).toLowerCase() : 'Sin tipo');
const enMora = (m, hoy) => !m.fechaPago && m.estadoAporte !== 'VIGENTE' && (fechaIso(m.fechaVencimiento) < hoy || ['EN_MORA', 'EN_CONVENIO', 'COACTIVO'].includes(m.estadoAporte));
const cancelado = (m) => m.estadoAporte === 'VIGENTE' || Boolean(m.fechaPago);

/** Última notificación enviada y los canales usados en esa misma etapa. */
function resumirUltimaNotificacion(lista = []) {
  const orden = [...lista].sort((a, b) => new Date(b.enviadoEn) - new Date(a.enviadoEn));
  const ultima = orden[0];
  if (!ultima) return null;
  const canales = [...new Set(orden
    .filter((n) => n.etapaAccion === ultima.etapaAccion && !['FALLIDO', 'PENDIENTE_INTEGRACION'].includes(n.estado))
    .map((n) => n.canal))];
  return { fecha: new Date(ultima.enviadoEn).toISOString(), etapaAccion: ultima.etapaAccion, canales, estado: ultima.estado };
}

function construirEmpresa(empresa, hoy, ufvPorFecha) {
  const pendientes = empresa.matrizAportes.filter((m) => enMora(m, hoy));
  if (!pendientes.length) return null;
  const periodos = pendientes.map((m) => ({ gestion: m.periodoGestion, mes: m.periodoMes }));
  const ultimoCancelado = empresa.matrizAportes.filter(cancelado)
    .sort((a, b) => b.periodoGestion * 12 + b.periodoMes - (a.periodoGestion * 12 + a.periodoMes))[0];
  const desglose = { capital: 0, actualizacionUfv: 0, intereses: 0, multas: 0 };
  let sinDeclarar = 0;
  let ufvDisponible = true;
  for (const m of pendientes) {
    const venc = fechaIso(m.fechaVencimiento);
    const capital = m.planillaSalarios ? Number(m.planillaSalarios.totalAporte || 0) : 0;
    if (!m.planillaSalarios) sinDeclarar += 1;
    const ufvV = ufvPorFecha.get(venc);
    const ufvH = ufvPorFecha.get(hoy);
    if (!ufvV || !ufvH) ufvDisponible = false;
    const sancion = m.planillaSalarios?.sancion;
    const multaPlanilla = sancion && sancion.estado === 'PENDIENTE' ? Number(sancion.montoMulta) : 0;
    const d = calcularDeudaPeriodo({ capital, fechaVencimiento: venc, hoy, ufvVencimiento: ufvV, ufvHoy: ufvH, multaPlanilla });
    desglose.capital += d.capital; desglose.actualizacionUfv += d.actualizacionUfv; desglose.intereses += d.intereses; desglose.multas += d.multas;
  }
  Object.keys(desglose).forEach((k) => { desglose[k] = redondear(desglose[k]); });
  const masAntiguo = pendientes.map((m) => fechaIso(m.fechaVencimiento)).sort()[0];
  const convenioVigente = (empresa.conveniosPago || []).find((c) => c.estado === 'VIGENTE');
  const accion = determinarAccion({
    vencimientoMasAntiguo: masAntiguo, hoy, convenioVigente,
    notasAviso: empresa.notasAviso || [], notasCargo: empresa.notasCargo || [], informes: empresa.informesCoactivos || [],
  });
  const tipo = normalizarTipo(empresa.tipoEmpleador);
  return {
    empresaId: empresa.id,
    numeroPatronal: empresa.accesoPortal?.numeroPatronal || empresa.numeroPatronal || null,
    nombreEmpresa: empresa.razonSocial,
    nit: empresa.nit,
    tipo,
    ultimoPeriodoCancelado: ultimoCancelado ? etiquetaPeriodo(ultimoCancelado.periodoGestion, ultimoCancelado.periodoMes) : 'Sin registros',
    periodosEnMora: formatearPeriodosEnMora(periodos),
    cantidadMesesMora: periodos.length,
    montoDeuda: redondear(desglose.capital + desglose.actualizacionUfv + desglose.intereses + desglose.multas),
    desgloseDeuda: desglose,
    periodosSinDeclarar: sinDeclarar,
    ufvDisponible,
    ultimaAccion: accion.codigo,
    ultimaAccionNombre: accion.nombre,
    diasHabilesMora: accion.diasHabilesMora,
    documentoEmitido: accion.documentoEmitido,
    fechaUltimaAccion: accion.fechaUltimaAccion,
    correo: empresa.correoNotificaciones || empresa.correoOficial || null,
    celular: empresa.celularNotificaciones || empresa.celularOficial || null,
    primerVencimientoMora: masAntiguo,
    ultimaNotificacion: resumirUltimaNotificacion(empresa.notificacionesMora),
  };
}

function resumir(filas) {
  const por = (c) => filas.filter((f) => f.ultimaAccion === c).length;
  return {
    totalEmpresasEnMora: filas.length,
    empresasConNotaAviso: por('NOTA_DE_AVISO'),
    empresasConNotaCargo: por('NOTA_DE_CARGO'),
    empresasEnProcesoCoactivo: por('PROCESO_COACTIVO'),
    empresasEnPlanPagos: por('PLAN_DE_PAGOS'),
  };
}

function filtrar(filas, { q, tipo, accion } = {}) {
  const texto = String(q || '').trim().toLowerCase();
  return filas.filter((f) => (!texto || [f.numeroPatronal, f.nombreEmpresa, f.nit].some((c) => String(c || '').toLowerCase().includes(texto)))
    && (!tipo || tipo === 'TODOS' || f.tipo.toLowerCase() === String(tipo).toLowerCase())
    && (!accion || accion === 'TODAS' || f.ultimaAccion === accion));
}

async function cargarUfv(empresas, hoy) {
  const mapa = new Map();
  const fechas = empresas.flatMap((e) => e.matrizAportes.map((m) => fechaIso(m.fechaVencimiento)));
  if (!fechas.length) return mapa;
  try {
    const desde = fechas.reduce((a, b) => (a < b ? a : b), hoy);
    const { registros } = await UfvService.consultarRango(desde, hoy);
    registros.forEach((r) => mapa.set(r.fecha, r.valor));
  } catch (_) { /* sin UFV oficial: factor 1 y ufvDisponible=false; nunca se inventa un valor */ }
  return mapa;
}

async function consultar(query = {}, ahora = new Date()) {
  const hoy = diaLocal(ahora);
  const empresas = await prisma.empresa.findMany({
    where: { matrizAportes: { some: { fechaPago: null, estadoAporte: { not: 'VIGENTE' } } } },
    include: {
      accesoPortal: { select: { numeroPatronal: true } },
      matrizAportes: { include: { planillaSalarios: { include: { sancion: true } } } },
      notasAviso: true, notasCargo: true, informesCoactivos: true, conveniosPago: true,
      notificacionesMora: { orderBy: { enviadoEn: 'desc' }, take: 20 },
    },
    orderBy: { razonSocial: 'asc' },
  });
  const ufv = await cargarUfv(empresas, hoy);
  const todas = empresas.map((e) => construirEmpresa(e, hoy, ufv)).filter(Boolean);
  const tipos = [...new Set(todas.map((f) => f.tipo))].sort();
  return { fechaCorte: hoy, resumen: resumir(todas), tipos, empresas: filtrar(todas, query) };
}

module.exports = {
  consultar, determinarAccion, diasHabilesMora, accionPorPlazo, formatearPeriodosEnMora,
  calcularDeudaPeriodo, construirEmpresa, resumir, filtrar, normalizarTipo, resumirUltimaNotificacion,
};
