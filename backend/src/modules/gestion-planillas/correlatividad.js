const { sqlCotizaciones } = require('../../middleware/sql-sede');
const ApiError = require('../../utils/api-error');
const { Prisma } = require('.prisma/integra-app-client');

const textoEmpresa = 'Solo puede seleccionar planillas pertenecientes a una misma institución. Finalice la revisión actual o limpie la selección para continuar con otra institución';
const periodo = (gestion, mes) => `${gestion}-${String(mes).padStart(2, '0')}`;
const estadosPendientes = ['PENDIENTE', 'PRESENTADA', 'OBSERVADA', 'RECHAZADA', 'PENDIENTE_SUBSANACION', 'EN_REVISION'];
const estadosDeuda = ['PENDIENTE', 'EN_MORA', 'EN_CONVENIO', 'COACTIVO'];

async function bloquearEmpresa(tx, empresaId) {
  await sqlCotizaciones(tx)`SELECT mpr_id FROM empresas WHERE mpr_id = ${empresaId} FOR UPDATE`;
}

async function obligaciones(db, empresaId) {
  return (await obligacionesPorEmpresa(db, [empresaId])).get(empresaId);
}

async function obligacionesPorEmpresa(db, ids) {
  const resultado = new Map();
  if (!ids.length) return resultado;
  const empresaId = { in: ids };
  const [declaraciones, matriz, planillas] = await Promise.all([
    db.declaracionGestion.findMany({ where: { empresaId }, orderBy: [{ periodo: 'asc' }, { recibidoEn: 'desc' }, { id: 'desc' }],
      select: { id: true, empresaId: true, periodo: true, estado: true, total: true, codigo: true, planillaId: true,
        decision: { select: { recibo: { select: { total: true } }, operacion: { select: { estado: true } } } } } }),
    db.matrizControlAportes.findMany({ where: { empresaId }, select: { empresaId: true, periodoGestion: true, periodoMes: true, estadoAporte: true, montoAdeudado: true, fechaPago: true } }),
    db.planillaSalarios.findMany({ where: { empresaId }, select: { id: true, empresaId: true, periodoGestion: true, periodoMes: true, estado: true } }),
  ]);
  for (const id of ids) resultado.set(id, reconstruir(declaraciones.filter(d => d.empresaId === id),
    matriz.filter(m => m.empresaId === id), planillas.filter(p => p.empresaId === id)));
  return resultado;
}

function reconstruir(declaraciones, matriz, planillas) {
  const deudas = new Map(matriz.map(m => [periodo(m.periodoGestion, m.periodoMes), m]));
  const origen = new Map(planillas.map(p => [periodo(p.periodoGestion, p.periodoMes), p]));
  const grupos = new Map();
  for (const d of declaraciones) {
    if (!grupos.has(d.periodo)) grupos.set(d.periodo, []);
    grupos.get(d.periodo).push(d);
  }
  const periodos = [...new Set([...grupos.keys(), ...deudas.keys(), ...origen.keys()])].sort();
  return periodos.flatMap(p => {
    const versiones = grupos.get(p) || [];
    const d = versiones[0], m = deudas.get(p), fuente = origen.get(p);
    const deuda = m && estadosDeuda.includes(m.estadoAporte) && new Prisma.Decimal(m.montoAdeudado).gt(0);
    const recibido = versiones.some(v => v.estado === 'APROBADA' && (v.decision?.operacion?.estado === 'APROBADA' || v.decision?.recibo?.total.eq(v.total)));
    const anticipo = versiones.some(v => v.estado === 'APROBADA' && v.decision?.recibo?.total.lt(v.total));
    const pendiente = d && (estadosPendientes.includes(d.estado) || anticipo);
    if (recibido || (!pendiente && !deuda && (fuente?.estado === 'APROBADA' || m?.estadoAporte === 'VIGENTE' && m.fechaPago))) return [];
    if (!pendiente && !deuda && !estadosPendientes.includes(fuente?.estado)) return [];
    const elegible = d?.estado === 'PENDIENTE' && d.total.gt(0) && (!fuente || d.planillaId === fuente.id && !['APROBADA', 'BORRADOR'].includes(fuente.estado));
    return [{ periodo: p, declaracionId: d?.id || null, codigo: d?.codigo || null, importe: elegible ? d.total.toFixed(2) : null,
      estado: d?.estado || fuente?.estado || m?.estadoAporte, elegible: Boolean(elegible) }];
  });
}

function bloqueo(periodoSolicitado, anteriores) {
  if (!anteriores.length) return null;
  return { periodoSolicitado, anterior: anteriores[0], cantidad: anteriores.length };
}

function errorBloqueo(b) {
  const error = new ApiError(409, 'periodo_anterior_pendiente',
    `Existe un periodo anterior pendiente. Para revisar ${b.periodoSolicitado}, seleccione o regularice primero ${b.anterior.periodo} (${b.cantidad} periodos anteriores pendientes).`);
  error.detalles = b;
  return error;
}

async function validarIndividual(db, d) {
  const filas = await obligaciones(db, d.empresaId);
  const b = bloqueo(d.periodo, filas.filter(x => x.periodo < d.periodo));
  if (b) throw errorBloqueo(b);
  if (d.planillaId != null && !filas.some(x => x.periodo === d.periodo && x.elegible && x.declaracionId === d.id)) {
    throw new ApiError(409, 'planilla_no_disponible', 'El expediente ya fue regularizado o requiere subsanación.');
  }
}

function validarSecuencia(filas, ids) {
  const seleccion = new Set(ids);
  if (seleccion.size !== ids.length) throw new ApiError(422, 'seleccion_duplicada', 'Cada planilla puede seleccionarse una sola vez.');
  const filasSeleccionadas = filas.filter(f => f.elegible && seleccion.has(f.declaracionId));
  if (filasSeleccionadas.length !== ids.length) throw new ApiError(409, 'planilla_no_disponible', 'Hay planillas que ya fueron regularizadas o requieren subsanación.');
  const ultima = filasSeleccionadas.at(-1);
  const omitidas = filas.filter(f => f.periodo < ultima.periodo && !filasSeleccionadas.includes(f));
  if (omitidas.length) throw errorBloqueo(bloqueo(ultima.periodo, omitidas));
  return filasSeleccionadas;
}

module.exports = { bloquearEmpresa, obligaciones, obligacionesPorEmpresa, bloqueo, errorBloqueo, validarIndividual, validarSecuencia, textoEmpresa, periodo };
