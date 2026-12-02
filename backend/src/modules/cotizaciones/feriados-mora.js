const { desplazarFecha } = require('../../services/liquidacion-portal');

const CODIGO_REGIONAL_POR_PATRONAL = {
  '01': 'LA_PAZ',
  '02': 'COCHABAMBA',
  '03': 'SANTA_CRUZ',
  '04': 'ORURO',
  '05': 'POTOSI',
  '06': 'CHUQUISACA',
  '07': 'TARIJA',
  '08': 'BENI',
  '09': 'PANDO',
  '10': 'OFICINA_NACIONAL',
};

function codigoRegionalEmpresa(empresa) {
  const raw = String(empresa?.regionalPatronal || '').trim();
  if (CODIGO_REGIONAL_POR_PATRONAL[raw]) return CODIGO_REGIONAL_POR_PATRONAL[raw];
  const numero = String(empresa?.numeroPatronal || empresa?.accesoPortal?.numeroPatronal || '');
  const match = numero.match(/^\d{3}-(\d{2})-/);
  return match && CODIGO_REGIONAL_POR_PATRONAL[match[1]] ? CODIGO_REGIONAL_POR_PATRONAL[match[1]] : 'LA_PAZ';
}

function esFinDeSemana(fechaIso) {
  const dia = new Date(`${fechaIso}T00:00:00Z`).getUTCDay();
  return dia === 0 || dia === 6;
}

function esDiaHabil(fechaIso, feriadosSet = null) {
  if (!fechaIso || esFinDeSemana(fechaIso)) return false;
  return !(feriadosSet && feriadosSet.has(fechaIso));
}

function primerDiaHabilDesde(fechaIso, feriadosSet = null) {
  let cursor = fechaIso;
  while (!esDiaHabil(cursor, feriadosSet)) {
    cursor = desplazarFecha(cursor, 1);
  }
  return cursor;
}

function sumarDiasHabiles(fechaIso, cantidadDiasHabiles, feriadosSet = null) {
  let cursor = fechaIso;
  for (let habiles = 0; habiles < cantidadDiasHabiles;) {
    cursor = desplazarFecha(cursor, 1);
    if (esDiaHabil(cursor, feriadosSet)) habiles += 1;
  }
  return cursor;
}

async function cargarMapaFeriados(prisma) {
  const filas = await prisma.rrhhFeriado.findMany({
    where: { activo: true },
    select: { fecha: true, regional: { select: { codigo: true } } },
  });
  const nacionales = new Set();
  const porRegional = new Map();
  for (const f of filas) {
    const fechaIso = new Date(f.fecha).toISOString().slice(0, 10);
    const codigo = f.regional?.codigo || null;
    if (!codigo) {
      nacionales.add(fechaIso);
    } else {
      if (!porRegional.has(codigo)) porRegional.set(codigo, new Set());
      porRegional.get(codigo).add(fechaIso);
    }
  }
  return { nacionales, porRegional };
}

function feriadosParaEmpresa(mapaFeriados, empresa) {
  if (!mapaFeriados) return null;
  const codigo = codigoRegionalEmpresa(empresa);
  const combinados = new Set(mapaFeriados.nacionales || []);
  const regionales = mapaFeriados.porRegional?.get(codigo);
  if (regionales) {
    for (const f of regionales) combinados.add(f);
  }
  return combinados;
}

module.exports = {
  CODIGO_REGIONAL_POR_PATRONAL,
  codigoRegionalEmpresa,
  esFinDeSemana,
  esDiaHabil,
  primerDiaHabilDesde,
  sumarDiasHabiles,
  cargarMapaFeriados,
  feriadosParaEmpresa,
};
