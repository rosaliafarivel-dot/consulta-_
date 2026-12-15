const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { Prisma } = require('.prisma/integra-app-client');
const { z } = require('zod/v4');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { fechaCivil, diaBolivia } = require('./reglas');

const esquema = z.object({
  q: z.string().trim().max(160).optional(), rubro: z.string().trim().max(120).optional(),
  desde: z.string().optional(), hasta: z.string().optional(),
  fecha: z.enum(['recibo', 'deposito']).default('recibo'),
  periodo: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
  estado: z.enum(['todos', 'total', 'parcial']).default('todos'),
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
  tamano: z.coerce.number().refine(n => [20, 30].includes(n)).default(20),
  orden: z.enum(['asc', 'desc']).default('desc'),
  formato: z.enum(['resumen', 'detalle']).default('resumen'),
}).strict();

function validar(query) {
  const r = esquema.safeParse(query);
  if (!r.success) throw new ApiError(400, 'filtros_invalidos', 'Revise los filtros del estado de ingresos.');
  const q = r.data;
  if (q.desde) fechaCivil(q.desde);
  if (q.hasta) fechaCivil(q.hasta);
  if (q.desde && q.hasta && q.desde > q.hasta) throw new ApiError(400, 'rango_invalido', 'La fecha inicial debe ser anterior o igual a la final.');
  return q;
}

function condiciones(q) {
  const condiciones = [
    Prisma.sql`de.tipo = 'APROBADA'`,
    Prisma.sql`d.estado = 'APROBADA'`,
    Prisma.sql`r.total > 0 AND (r.total = d.total OR r."operacionId" IS NOT NULL)`
  ];
  if (q.q) {
    // Los comodines escritos por el operador son texto, no amplían la búsqueda.
    const texto = '%' + q.q.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\\%_]/g, '\\$&') + '%';
    // TRANSLATE también funciona en bases inicializadas con locale C, sin extensiones.
    const campos = [
      Prisma.sql`r.numero`,
      Prisma.sql`d.codigo`,
      Prisma.sql`COALESCE(r.datos->>'razonSocial', d.datos->>'razonSocial')`,
      Prisma.sql`COALESCE(r.datos->>'patronal', d.datos->>'codigoPatronal', e.mpr_numero_patronal)`,
      Prisma.sql`COALESCE(r.datos->>'nit', d.datos->>'nit')`,
      Prisma.sql`r.datos->'pago'->>'comprobante'`,
      Prisma.sql`r.datos::text`
    ];
    condiciones.push(Prisma.sql`(${Prisma.join(campos.map(c => Prisma.sql`translate(${c}, 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun') ILIKE ${texto}`), ' OR ')})`);
  }
  if (q.rubro) condiciones.push(Prisma.sql`e.mpr_sector = ${q.rubro}`);
  if (q.periodo) {
    condiciones.push(Prisma.sql`(
      d.periodo = ${q.periodo} OR
      (r.datos ? 'periodos' AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(r.datos->'periodos') elem
        WHERE elem->>'periodo' = ${q.periodo}
      ))
    )`);
  }
  if (q.estado === 'parcial') condiciones.push(Prisma.sql`FALSE`);
  for (const [dia, inicio] of [[q.desde, true], [q.hasta, false]]) {
    if (!dia) continue;
    if (q.fecha === 'deposito') condiciones.push(inicio
      ? Prisma.sql`r.datos->'pago'->>'fechaPago' >= ${dia}`
      : Prisma.sql`r.datos->'pago'->>'fechaPago' <= ${dia}`);
    else condiciones.push(inicio
      // Prisma almacena DateTime en timestamp sin zona: comparar explícitamente en UTC.
      ? Prisma.sql`r.fecha >= ${new Date(`${dia}T00:00:00-04:00`).toISOString()}::timestamp`
      : Prisma.sql`r.fecha < ${new Date(new Date(`${dia}T00:00:00-04:00`).getTime() + 86400000).toISOString()}::timestamp`);
  }
  return Prisma.join(condiciones, ' AND ');
}

const uniones = Prisma.sql`FROM gestion_recibos r
  JOIN gestion_decisiones de ON de.id = r."decisionId"
  JOIN gestion_declaraciones d ON d.id = de."declaracionId"
  LEFT JOIN gestion_operaciones op ON op.id = r."operacionId"
  JOIN empresas e ON e.mpr_id = COALESCE(op."empresaId", d."empresaId")`;
const importe = v => {
  if (v === null || v === undefined || v === '') return null;
  try { const n = new Prisma.Decimal(v); return n.isFinite() ? n.toFixed(2) : null; } catch { return null; }
};
function presentar(r, numero) {
  const datos = r.datos || {}, af = datos.af06 || {}, pago = datos.pago || {}, origen = r.origen || {};
  const cobrado = importe(r.total), liquidado = importe(r.liquidado || r.total);
  const saldo = cobrado !== null && liquidado !== null ? new Prisma.Decimal(liquidado).minus(cobrado).toFixed(2) : null;
  const diferencia = importe(pago.monto) !== null && liquidado !== null ? new Prisma.Decimal(pago.monto).minus(liquidado).toFixed(2) : null;
  const subtotal = importe(af.aporte) !== null && importe(af.recargos) !== null
    ? new Prisma.Decimal(af.aporte).plus(af.recargos).toFixed(2) : null;

  const periodosArray = (datos.periodos && Array.isArray(datos.periodos)) ? datos.periodos : [];
  const esConsolidado = periodosArray.length > 1;
  const periodos = esConsolidado ? periodosArray.map(p => p.periodo) : [r.periodo || datos.periodo].filter(Boolean);
  const concepto = esConsolidado ? `Aportes / ${periodos.join(', ')}` : `Aportes / ${r.periodo || datos.periodo}`;

  const declaraciones = esConsolidado ? periodosArray.map((p, idx) => {
    const afP = p.af06 || {};
    const subtotalP = importe(afP.aporte) !== null && importe(afP.recargos) !== null
      ? new Prisma.Decimal(afP.aporte).plus(afP.recargos).toFixed(2) : null;
    return {
      id: `${r.id}:${p.declaracionId}`,
      declaracionId: p.declaracionId,
      empresaId: r.empresaId,
      codigo: p.codigo || null,
      periodo: p.periodo,
      importe: importe(p.importe),
      cobrado: importe(p.importe),
      saldo: '0.00',
      estado: 'Pago total',
      complementaria: null,
      banco: pago.banco || null,
      funcionario: datos.funcionario || null,
      campos: {
        numero: `${numero}.${idx + 1}`,
        fechaRecibo: diaBolivia(new Date(r.fecha)),
        recibo: r.numero,
        patronal: datos.patronal || origen.codigoPatronal || r.patronalEmpresa || null,
        rubro: r.rubro || null,
        empresa: datos.razonSocial || origen.razonSocial || null,
        concepto: `Aportes / ${p.periodo}`,
        fechaDeposito: pago.fechaPago || null,
        comprobante: pago.comprobante || null,
        deposito: importe(p.importe),
        trabajadores: afP.trabajadores ?? null,
        reciboAportes: null,
        salario: importe(afP.salario),
        aporte: importe(afP.aporte),
        devengados: null, minSalud: null, pagosAnteriores: null,
        aporteNeto: importe(afP.aporte),
        actualizacion: importe(afP.actualizacion),
        interes: importe(afP.intereses),
        multaInteres: importe(afP.multaIntereses),
        multaPlanillas: importe(afP.multaPlanillas),
        actualizacionCargo: null,
        multaBaja: null, multaAfiliacion: null, multaNovedades: null,
        subtotalAportes: subtotalP,
        otrosIngresos: null, inspecciones: null, subtotalOtros: null,
        totalGeneral: importe(p.importe),
        diferencia: '0.00',
        cobrado: importe(p.importe),
      }
    };
  }) : [];

  return {
    id: r.id, declaracionId: r.declaracionId, empresaId: r.empresaId,
    codigo: datos.codigo || r.codigo || null, cobrado, saldo,
    estado: saldo === null ? 'Sin dato' : new Prisma.Decimal(saldo).isZero() ? 'Pago total' : new Prisma.Decimal(saldo).gt(0) ? 'Pago con saldo pendiente' : 'Revisar diferencia',
    complementaria: datos.numeroComplementaria || null, banco: pago.banco || null,
    funcionario: datos.funcionario || null,
    esConsolidado,
    cantidadDeclaraciones: esConsolidado ? periodosArray.length : 1,
    periodos,
    declaraciones,
    campos: {
      numero, fechaRecibo: diaBolivia(new Date(r.fecha)), recibo: r.numero,
      patronal: datos.patronal || origen.codigoPatronal || r.patronalEmpresa || null, rubro: r.rubro || null,
      empresa: datos.razonSocial || origen.razonSocial || null, concepto,
      fechaDeposito: pago.fechaPago || null, comprobante: pago.comprobante || null,
      deposito: importe(pago.monto), trabajadores: af.trabajadores ?? null,
      reciboAportes: null, salario: importe(af.salario), aporte: importe(af.aporte),
      devengados: null, minSalud: null, pagosAnteriores: null,
      aporteNeto: importe(af.aporte), actualizacion: importe(af.actualizacion),
      interes: importe(af.intereses), multaInteres: importe(af.multaIntereses),
      multaPlanillas: importe(af.multaPlanillas), actualizacionCargo: null,
      multaBaja: null, multaAfiliacion: null, multaNovedades: null,
      subtotalAportes: subtotal, otrosIngresos: null, inspecciones: null,
      subtotalOtros: null, totalGeneral: liquidado, diferencia, cobrado,
    },
  };
}

async function consultar(tx, q, imprimir = false) {
  const where = condiciones(q);
  const [resumen] = await sqlCotizaciones(tx)(Prisma.sql`SELECT COUNT(*)::int AS registros,
    COALESCE(SUM(r.total), 0) AS cobrado,
    COALESCE(SUM(COALESCE(op.total, d.total)), 0) AS liquidado,
    COALESCE(SUM(COALESCE(op.total, d.total) - r.total), 0) AS saldo
    ${uniones} WHERE ${where}`);
  if (imprimir && resumen.registros > 5000) throw new ApiError(422, 'reporte_extenso', 'El reporte supera 5.000 registros. Reduzca el rango o filtre por empresa para imprimirlo.');
  const paginas = Math.max(1, Math.ceil(resumen.registros / q.tamano));
  const pagina = Math.min(q.pagina, paginas);
  const orden = q.orden === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
  const fecha = q.fecha === 'deposito' ? Prisma.sql`r.datos->'pago'->>'fechaPago'` : Prisma.sql`r.fecha`;
  const registros = [];
  const tomar = imprimir ? 200 : q.tamano;
  let offset = imprimir ? 0 : (pagina - 1) * q.tamano;
  do {
    const filas = await sqlCotizaciones(tx)(Prisma.sql`SELECT r.id, r.numero, r.fecha, r.total, r.datos,
      COALESCE(op.total, d.total) AS liquidado, d.id AS "declaracionId", d."empresaId", d.codigo, d.periodo,
      d.datos AS origen, e.mpr_sector AS rubro, e.mpr_numero_patronal AS "patronalEmpresa" ${uniones} WHERE ${where}
      ORDER BY ${fecha} ${orden} NULLS LAST, r.fecha ${orden}, r.id ${orden}
      LIMIT ${tomar} OFFSET ${offset}`);
    registros.push(...filas.map((r, i) => presentar(r, offset + i + 1)));
    offset += filas.length;
    if (!imprimir || filas.length < tomar) break;
  } while (offset < resumen.registros);
  const rubros = await tx.empresa.findMany({ distinct: ['sector'], select: { sector: true }, orderBy: { sector: 'asc' } });
  return { registros, pagina, paginas, tamano: q.tamano, total: resumen.registros,
    resumen: { cobrado: importe(resumen.cobrado), liquidado: importe(resumen.liquidado), saldo: importe(resumen.saldo) },
    columnas: require('./estado-ingresos-columnas'),
    rubros: rubros.map(r => r.sector).filter(Boolean), filtros: q, consultadoEn: new Date().toISOString() };
}
async function listar(query, usuario, imprimir = false) {
  const q = validar(query);
  await require('./gestion.service').actor(usuario);
  return prisma.$transaction(tx => consultar(tx, q, imprimir), { isolationLevel: 'RepeatableRead', timeout: imprimir ? 60000 : 15000 });
}
module.exports = { listar, validar, condiciones, presentar, consultar };
