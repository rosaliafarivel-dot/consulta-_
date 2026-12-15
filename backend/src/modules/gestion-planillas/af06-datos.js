const { Prisma } = require('.prisma/integra-app-client');

const decimal = v => v !== null && v !== undefined && v !== '' && new Prisma.Decimal(v).isFinite() ? new Prisma.Decimal(v) : null;
const importe = v => decimal(v)?.toFixed(2) ?? null;

// Se captura al aprobar: las descargas nunca vuelven a leer una nómina mutable.
function capturar(d) {
  const fuente = d.datos || {}, portal = fuente.portal || {};
  const totales = portal.totales || {};
  const mora = portal.liquidacion?.resultado || {};
  const detalles = fuente.detalles || [];
  const completos = detalles.length > 0 && detalles.length === fuente.dependientes && detalles.every(t => decimal(t.totalGanado) !== null);
  const salario = importe(totales.totalGanadoGlobal) ?? (completos ? detalles.reduce((s, t) => s.plus(t.totalGanado), new Prisma.Decimal(0)).toFixed(2) : null);
  const aporte = importe(fuente.aporte);
  let general = importe(totales.subtotalPlanillaGeneral), nivelacion = importe(totales.subtotalPlanillaDiferencia);
  // Sólo desglosar si los subtotales de origen concilian con el aporte aprobado.
  if (general === null || nivelacion === null || aporte === null || !new Prisma.Decimal(general).plus(nivelacion).equals(aporte)) general = nivelacion = null;
  const actualizacion = importe(mora.actualizacionMora), intereses = importe(mora.interesMora);
  const multaIntereses = importe(mora.multa10InteresMora), multaPlanillas = importe(mora.multa1PorcientoPlazoMora);
  const recargos = importe(fuente.recargos);
  const desgloseMora = [actualizacion, intereses, multaIntereses, multaPlanillas];
  const moraConciliada = recargos !== null && desgloseMora.every(v => v !== null) && desgloseMora.reduce((s, v) => s.plus(v), new Prisma.Decimal(0)).equals(recargos);
  const tipoEmpresa = String(d.empresa?.tipoEmpleador || d.empresa?.sector || fuente.tipoEmpleador || fuente.sector || portal.empresa?.tipoEmpleador || 'PRIVADO').trim().toUpperCase();
  const conceptoAportes = tipoEmpresa === 'PRIVADO' ? 'Enfermedad, maternidad, riesgo profesional' : null;
  return {
    regional: portal.liquidacion?.cot01?.regionalMora || portal.formulario?.regionalMora || portal.empresa?.regional || null,
    salario, aporte, general, nivelacion, complementarios: importe(fuente.complementarios),
    trabajadores: fuente.dependientes ?? null, diasMora: mora.diasRetrasoMora ?? null,
    actualizacion: moraConciliada ? actualizacion : null, intereses: moraConciliada ? intereses : null,
    multaIntereses: moraConciliada ? multaIntereses : null, multaPlanillas: moraConciliada ? multaPlanillas : null,
    recargos, desgloseMora: moraConciliada,
    conceptoAportes,
  };
}

function consolidar(periodos) {
  const [primero] = periodos;
  if (periodos.length === 1) return primero.af06;
  const campos = ['aporte', 'general', 'nivelacion', 'complementarios', 'actualizacion', 'intereses', 'multaIntereses', 'multaPlanillas', 'recargos'];
  const sumas = Object.fromEntries(campos.map(c => [c, periodos.every(p => p.af06[c] != null)
    ? periodos.reduce((s, p) => s.plus(p.af06[c]), new Prisma.Decimal(0)).toFixed(2) : null]));
  return { ...sumas, regional: periodos.every(p => p.af06.regional === primero.af06.regional) ? primero.af06.regional : null,
    salario: null, trabajadores: null, diasMora: null, desgloseMora: periodos.every(p => p.af06.desgloseMora),
    conceptoAportes: periodos.every(p => p.af06.conceptoAportes === primero.af06.conceptoAportes) ? primero.af06.conceptoAportes : null };
}

function enteroLetras(n) {
  const unidades = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const apocopar = s => s.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
  if (n < 30) return unidades[n];
  if (n < 100) return ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'][Math.floor(n / 10)] + (n % 10 ? ` y ${enteroLetras(n % 10)}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'][Math.floor(n / 100)] + (n % 100 ? ` ${enteroLetras(n % 100)}` : '');
  if (n < 1000000) return (n < 2000 ? 'mil' : `${apocopar(enteroLetras(Math.floor(n / 1000)))} mil`) + (n % 1000 ? ` ${enteroLetras(n % 1000)}` : '');
  if (n < 1000000000000) return (n < 2000000 ? 'un millón' : `${apocopar(enteroLetras(Math.floor(n / 1000000)))} millones`) + (n % 1000000 ? ` ${enteroLetras(n % 1000000)}` : '');
  if (n < Number.MAX_SAFE_INTEGER) return (n < 2000000000000 ? 'un billón' : `${apocopar(enteroLetras(Math.floor(n / 1000000000000)))} billones`) +
    (n % 1000000000000 ? ` ${enteroLetras(n % 1000000000000)}` : '');
  throw new Error('Importe fuera del rango del recibo AF-06.');
}
function enLetras(v) {
  const [entero, centavos] = new Prisma.Decimal(v).toFixed(2).split('.');
  return `${enteroLetras(Number(entero)).replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un')} ${centavos}/100 bolivianos`.toUpperCase();
}
module.exports = { capturar, consolidar, enLetras };
