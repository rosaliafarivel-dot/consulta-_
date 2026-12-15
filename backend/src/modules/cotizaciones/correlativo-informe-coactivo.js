const { sqlCotizaciones } = require('../../middleware/sql-sede');
const PREFIJO_BASE = 'CSC/DGE/DNAF/DS/COT/ITC';

function anioDeFecha(fecha = new Date()) {
  if (typeof fecha === 'string' && /^\d{4}/.test(fecha)) {
    return Number(fecha.slice(0, 4));
  }
  const d = new Date(fecha);
  return Number.isNaN(d.getTime()) ? new Date().getUTCFullYear() : d.getUTCFullYear();
}

function formatearNumeroInformeCoactivo(correlativo, anio) {
  return `${PREFIJO_BASE}/${String(correlativo).padStart(3, '0')}/${anio}`;
}

async function generarNumeroInformeCoactivo(tx, fecha = new Date()) {
  const anio = anioDeFecha(fecha);
  const prefijoAnio = `${PREFIJO_BASE}/`;
  const sufijoAnio = `/${anio}`;

  if (typeof tx?.$queryRaw === 'function') {
    await sqlCotizaciones(tx)`SELECT pg_advisory_xact_lock(hashtext(current_schema()), hashtext(${`${prefijoAnio}${anio}`}))::text`;
  }

  let maximo = 0;
  if (tx?.informeCoactivo?.findMany) {
    const existentes = await tx.informeCoactivo.findMany({
      where: { numeroInforme: { startsWith: prefijoAnio, endsWith: sufijoAnio } },
      select: { numeroInforme: true },
    });
    if (Array.isArray(existentes)) {
      const patron = new RegExp(`^CSC\\/DGE\\/DNAF\\/DS\\/COT\\/ITC\\/(\\d+)\\/${anio}$`);
      for (const item of existentes) {
        const m = String(item?.numeroInforme || '').match(patron);
        if (m) {
          const n = Number(m[1]);
          if (Number.isFinite(n) && n > maximo) maximo = n;
        }
      }
    }
  }

  return formatearNumeroInformeCoactivo(maximo + 1, anio);
}

module.exports = {
  PREFIJO_BASE,
  anioDeFecha,
  formatearNumeroInformeCoactivo,
  generarNumeroInformeCoactivo,
};
