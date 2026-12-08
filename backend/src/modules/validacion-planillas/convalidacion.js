const ApiError = require('../../utils/api-error');
const { conciliar } = require('./conciliacion');
const { consultarPadron, limitesPeriodo } = require('./afiliaciones');

const numero = v => Number(String(v ?? 0).replace(',', '.'));
function trabajadoresDe(filas, padron = []) {
  const identidad = d => JSON.stringify([String(d.numeroDocumento).trim().toUpperCase(), String(d.complemento || '').trim().toUpperCase()]);
  const tipos = new Map(padron.map(p => [identidad(p.identidad), p.tipoPersonal]));
  return filas.filter(f => !f.retirada).map((f, i) => {
    const d = f.datos;
    return { nro: i + 1, ci: [d.numeroDocumento, d.complemento].filter(Boolean).join('-'),
      apellidosNombres: [d.nombres, d.primerApellido, d.segundoApellido].filter(Boolean).join(' '),
      cargo: 'EMPLEADO', tipoPersonal: tipos.get(identidad(d)) || 'PERMANENTE', sexo: '', horasDia: 8,
      diasPagados: numero(d.diasPagados), haberBasico: numero(d.haberBasico),
      bonoAntiguedad: numero(d.bonoAntiguedad), bonoProduccion: numero(d.bonoProduccion),
      subsidioFrontera: numero(d.subsidioFrontera), trabajoExtraordinario: numero(d.horasExtras),
      pagoDominical: numero(d.dominicales), otrosBonos: numero(d.otrosBonos) };
  });
}
async function consultar(db, portal, periodo) {
  if (!Number.isSafeInteger(portal.empresaId) || !portal.numeroPatronal) throw new ApiError(403, 'alcance_patronal_invalido', 'No se pudo identificar la empresa y su número patronal.');
  limitesPeriodo(periodo);
  const b = await db.portalPlanillaValidacion.findFirst({
    where: { empresaId: portal.empresaId, numeroPatronal: portal.numeroPatronal, periodo },
    orderBy: [{ actualizadoEn: 'desc' }, { id: 'desc' }],
  });
  if (!b) return { estado: 'SIN_PLANILLA', mensaje: 'No existe una planilla salarial convalidada para el período seleccionado. Debe cargar y convalidar su planilla antes de continuar con la declaración.', observaciones: [], trabajadores: [] };
  const padron = await consultarPadron(db, portal, periodo);
  const resultado = conciliar(b.filas, padron);
  const devolucion = await db.declaracionGestion.findFirst({ where: { empresaId: portal.empresaId, periodo, estado: { in: ['RECHAZADA', 'OBSERVADA'] } },
    orderBy: { recibidoEn: 'desc' }, select: { decision: { select: { fecha: true } } } });
  const requiereRevision = Boolean(devolucion?.decision?.fecha && b.actualizadoEn <= devolucion.decision.fecha);
  const vigenciaPerdida = !requiereRevision && b.estado === 'VALIDADA' && resultado.estado !== 'VALIDADA';
  const vigente = !requiereRevision && b.estado === 'VALIDADA' && resultado.estado === 'VALIDADA';
  const trabajadores = vigente ? trabajadoresDe(b.filas, padron) : [];
  const redondear = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const totales = vigente ? trabajadores.reduce((acc, t) => {
    const ganado = redondear(t.haberBasico + t.bonoAntiguedad + t.bonoProduccion + t.subsidioFrontera + t.trabajoExtraordinario + t.pagoDominical + t.otrosBonos);
    return {
      totalTrabajadores: acc.totalTrabajadores + 1,
      totalHaberBasico: redondear(acc.totalHaberBasico + t.haberBasico),
      totalGanadoGlobal: redondear(acc.totalGanadoGlobal + ganado),
    };
  }, { totalTrabajadores: 0, totalHaberBasico: 0, totalGanadoGlobal: 0 }) : null;
  const estado = vigente ? 'VALIDADA' : requiereRevision ? 'REVALIDACION_REQUERIDA' : vigenciaPerdida ? 'VIGENCIA_PERDIDA' : resultado.estado;
  const mensaje = vigente ? ''
    : requiereRevision ? 'La declaración anterior de este período requiere una nueva presentaci?n. Revise y vuelva a convalidar la planilla antes de continuar.'
    : vigenciaPerdida ? 'Existen modificaciones posteriores en Afiliaciones que afectan la validez de la planilla. Valide y subsane las observaciones antes de continuar.'
    : 'Resuelva las observaciones pendientes y vuelva a validar la planilla antes de continuar.';
  return { id: b.id, version: b.version, periodo, nombreArchivo: b.nombreArchivo,
    fechaConvalidacion: b.actualizadoEn, estado,
    resumen: resultado.resumen, observaciones: resultado.pendientes,
    trabajadores, totales, mensaje };
}
async function exigir(db, empresa, payload) {
  if (empresa.tipoEmpleador !== 'PUBLICO') return null;
  const acceso = await db.accesoPortal.findUnique({ where: { empresaId: empresa.id } });
  if (!acceso?.numeroPatronal) throw new ApiError(403, 'alcance_patronal_invalido', 'La empresa no tiene un acceso patronal válido.');
  const periodo = `${Number(payload.gestion || payload.periodoGestion)}-${String(Number(payload.mes || payload.periodoMes)).padStart(2, '0')}`;
  const ficha = await consultar(db, { empresaId: empresa.id, numeroPatronal: acceso?.numeroPatronal }, periodo);
  if (ficha.estado !== 'VALIDADA') throw new ApiError(422, 'convalidacion_requerida', ficha.mensaje);
  if (payload.convalidacion?.id !== ficha.id || payload.convalidacion?.version !== ficha.version) {
    throw new ApiError(409, 'convalidacion_desactualizada', 'Recupere la última versión validada de la planilla.');
  }
  const recibidos = payload.trabajadores || payload.lineas || payload.detalles;
  const campos = ['ci', 'apellidosNombres', 'diasPagados', 'haberBasico', 'bonoAntiguedad', 'bonoProduccion', 'subsidioFrontera', 'trabajoExtraordinario', 'pagoDominical', 'otrosBonos'];
  if (!Array.isArray(recibidos) || recibidos.length !== ficha.trabajadores.length || ficha.trabajadores.some((t, i) =>
    campos.some(c => typeof t[c] === 'number' ? numero(recibidos[i]?.[c]) !== t[c] : recibidos[i]?.[c] !== t[c])
    || recibidos[i]?.tipoPersonal !== t.tipoPersonal)) {
    throw new ApiError(422, 'planilla_modificada', 'Los trabajadores y salarios deben coincidir con la planilla convalidada. Corríjalos en Convalidación de planillas.');
  }
  return ficha;
}
module.exports = { consultar, exigir, trabajadoresDe };
