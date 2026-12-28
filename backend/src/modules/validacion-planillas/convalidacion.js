const ApiError = require('../../utils/api-error');
const { conciliar } = require('./conciliacion');
const { consultarPadron, limitesPeriodo } = require('./afiliaciones');

const numero = v => Number(String(v ?? 0).replace(',', '.'));
const redondear = v => Math.round((v + Number.EPSILON) * 100) / 100;

function trabajadoresDe(filas, padron = []) {
  const identidad = d => JSON.stringify([String(d.numeroDocumento).trim().toUpperCase(), String(d.complemento || '').trim().toUpperCase()]);
  const tipos = new Map(padron.map(p => [identidad(p.identidad), p.tipoPersonal]));
  return filas.filter(f => !f.retirada).map((f, i) => {
    const d = f.datos;
    const esSigep = d.formato === 'SIGEP';
    const base = {
      nro: i + 1,
      ci: [d.numeroDocumento, d.complemento].filter(Boolean).join('-'),
      apellidosNombres: esSigep ? (d.nombreCompleto || [d.primerApellido, d.segundoApellido, d.nombres].filter(Boolean).join(' '))
        : [d.nombres, d.primerApellido, d.segundoApellido].filter(Boolean).join(' '),
      cargo: d.cargo || 'EMPLEADO',
      tipoPersonal: tipos.get(identidad(d)) || 'PERMANENTE',
      sexo: '',
      horasDia: 8,
      diasPagados: numero(d.diasPagados),
      haberBasico: numero(d.haberBasico),
      bonoAntiguedad: numero(d.bonoAntiguedad),
      bonoProduccion: numero(d.bonoProduccion),
      subsidioFrontera: numero(d.subsidioFrontera),
      trabajoExtraordinario: numero(d.horasExtras),
      pagoDominical: numero(d.dominicales),
      otrosBonos: esSigep ? numero(d.otrosIngresos ?? d.otrosBonos) : numero(d.otrosBonos),
    };
    if (!esSigep) return base;
    return {
      ...base,
      origenSigep: true,
      paisNacionalidad: d.nac || d.nacionalidad || 'BO',
      fechaNacimiento: d.fechaNacimiento || '',
      itemBaja: d.itemBaja || '',
      cuentaBancariaEnmascarada: d.cuentaBancariaEnmascarada || '',
      estructuraProgramatica: d.estructuraProgramatica || '',
      rcIva: numero(d.rcIva),
      afp: numero(d.afp),
      otrosDescuentos: numero(d.otrosDescuentos),
      totalDescuentos: numero(d.totalDescuentos),
      liquidoPagable: numero(d.liquidoPagable),
    };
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
  const esMaquetaOficial = b.metadatos?.origen === 'MAQUETA_OFICIAL_FASES';
  const filasNormalizadas = Array.isArray(b.filas) ? b.filas.map(f => ({ ...f, celdas: f.celdas || {}, invalidas: Array.isArray(f.invalidas) ? f.invalidas : [] })) : [];
  const resultado = conciliar(filasNormalizadas, padron, b.metadatos);
  const devolucion = await db.declaracionGestion.findFirst({ where: { empresaId: portal.empresaId, periodo, estado: { in: ['RECHAZADA', 'OBSERVADA'] } },
    orderBy: { recibidoEn: 'desc' }, select: { decision: { select: { fecha: true } } } });
  const requiereRevision = Boolean(devolucion?.decision?.fecha && b.actualizadoEn <= devolucion.decision.fecha);
  const vigenciaPerdida = !requiereRevision && !esMaquetaOficial && b.estado === 'VALIDADA' && resultado.estado !== 'VALIDADA';
  const vigente = !requiereRevision && b.estado === 'VALIDADA' && (esMaquetaOficial || resultado.estado === 'VALIDADA');
  const trabajadores = vigente ? trabajadoresDe(filasNormalizadas, padron) : [];
  const totales = vigente ? trabajadores.reduce((acc, t) => {
    const ganado = redondear(t.haberBasico + t.bonoAntiguedad + t.bonoProduccion + t.subsidioFrontera + t.trabajoExtraordinario + t.pagoDominical + t.otrosBonos);
    const rcIva = Number(t.rcIva || 0);
    const afp = Number(t.afp || 0);
    const oDesc = Number(t.otrosDescuentos || 0);
    const tDesc = redondear(rcIva + afp + oDesc);
    const liq = redondear(ganado - tDesc);
    return {
      totalTrabajadores: acc.totalTrabajadores + 1,
      totalHaberBasico: redondear(acc.totalHaberBasico + t.haberBasico),
      totalBonoAntiguedad: redondear(acc.totalBonoAntiguedad + t.bonoAntiguedad),
      totalOtrosIngresos: redondear(acc.totalOtrosIngresos + t.otrosBonos),
      totalGanadoGlobal: redondear(acc.totalGanadoGlobal + ganado),
      totalRcIva: redondear(acc.totalRcIva + rcIva),
      totalAfp: redondear(acc.totalAfp + afp),
      totalOtrosDescuentos: redondear(acc.totalOtrosDescuentos + oDesc),
      totalDescuentos: redondear(acc.totalDescuentos + tDesc),
      totalLiquidoPagable: redondear(acc.totalLiquidoPagable + liq),
    };
  }, {
    totalTrabajadores: 0, totalHaberBasico: 0, totalBonoAntiguedad: 0, totalOtrosIngresos: 0,
    totalGanadoGlobal: 0, totalRcIva: 0, totalAfp: 0, totalOtrosDescuentos: 0, totalDescuentos: 0, totalLiquidoPagable: 0,
  }) : null;
  const estado = vigente ? 'VALIDADA' : requiereRevision ? 'REVALIDACION_REQUERIDA' : vigenciaPerdida ? 'VIGENCIA_PERDIDA' : resultado.estado;
  const mensaje = vigente ? ''
    : requiereRevision ? 'La declaración anterior de este período requiere una nueva presentación. Revise y vuelva a convalidar la planilla antes de continuar.'
    : vigenciaPerdida ? 'Existen modificaciones posteriores en Afiliaciones que afectan la validez de la planilla. Valide y subsane las observaciones antes de continuar.'
    : 'Resuelva las observaciones pendientes y vuelva a validar la planilla antes de continuar.';
  const resumenRespuesta = vigente && esMaquetaOficial
    ? {
        declaradas: trabajadores.length,
        validadas: trabajadores.length,
        incorrectas: 0,
        omitidas: 0,
        duplicadas: 0,
        observaciones: 0,
        subsanadas: 0,
        avance: 100,
      }
    : resultado.resumen;
  return {
    id: b.id, version: b.version, periodo, nombreArchivo: b.nombreArchivo,
    formato: b.formato || 'ESTANDAR',
    origen: b.metadatos?.origenEtiqueta || (b.formato === 'SIGEP' ? 'Planilla SIGEP' : 'Planilla Estándar'),
    metadatos: b.metadatos || null,
    fechaConvalidacion: b.actualizadoEn, estado,
    resumen: resumenRespuesta,
    observaciones: vigente && esMaquetaOficial ? [] : resultado.pendientes,
    trabajadores, totales, mensaje,
  };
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
  if (ficha.formato === 'SIGEP') campos.push('rcIva', 'afp', 'otrosDescuentos');
  if (!Array.isArray(recibidos) || recibidos.length !== ficha.trabajadores.length || ficha.trabajadores.some((t, i) =>
    campos.some(c => typeof t[c] === 'number' ? numero(recibidos[i]?.[c]) !== t[c] : recibidos[i]?.[c] !== t[c])
    || recibidos[i]?.tipoPersonal !== t.tipoPersonal)) {
    throw new ApiError(422, 'planilla_modificada', 'Los trabajadores y salarios deben coincidir con la planilla convalidada. Corríjalos en Convalidación de planillas.');
  }
  return ficha;
}
module.exports = { consultar, exigir, trabajadoresDe };
