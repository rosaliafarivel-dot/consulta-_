const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { Prisma } = require('.prisma/integra-app-client');
const { z } = require('zod/v4');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { presentar: ingreso } = require('./estado-ingresos');
const columnas = require('./kardex-columnas');

const esquema = z.object({
  empresaId: z.coerce.number().int().positive().max(2147483647),
  gestion: z.coerce.number().int().min(1900).max(2200),
  mes: z.coerce.number().int().min(1).max(12).optional(),
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
  tamano: z.coerce.number().refine(n => [20, 30].includes(n)).default(20),
}).strict();
const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
function validar(query) {
  const r = esquema.safeParse(query);
  if (!r.success) throw new ApiError(400, 'kardex_filtros_invalidos', 'Seleccione una empresa, gestión y filtros válidos.');
  return r.data;
}
function empresa(e, gestion) {
  return { id: e.id, numeroPatronal: e.accesoPortal?.numeroPatronal || e.numeroPatronal || null,
    nit: e.nit, representanteLegal: e.representanteLegal || null, nombre: e.razonSocial,
    direccion: e.direccion || null, telefono: e.telefono || null, gestion, zona: null,
    correo: e.correoNotificaciones || e.correoOficial || e.correoRepresentante || null };
}
function presentar(r, indice) {
  const original = ingreso(r, indice), c = original.campos;
  const [gestion, mes] = r.periodo.split('-').map(Number);
  return { id: r.id, declaracionId: r.declaracionId, codigo: original.codigo, periodo: r.periodo,
    cobrado: original.cobrado, saldo: original.saldo, estado: original.estado,
    campos: { mesConcepto: `${meses[mes - 1]} ${gestion}`, fechaPresentacion: r.diaPresentacion || null,
      fechaDeposito: c.fechaDeposito, numeroDeposito: c.comprobante,
      reciboAportes: c.reciboAportes, reciboCaja: c.recibo, trabajadores: c.trabajadores,
      salario: c.salario, aporteCorriente: c.aporte, devengados: c.devengados,
      totalAportes: c.aporte, bajasMedicas: null, minSalud: c.minSalud,
      aporteNeto: c.aporteNeto, actualizacion: c.actualizacion, interes: c.interes,
      multas: c.multaInteres, multaPlanillas: c.multaPlanillas, totalGeneral: c.totalGeneral } };
}
const uniones = Prisma.sql`FROM gestion_recibos_periodos r
  JOIN gestion_decisiones de ON de.id = r."decisionId"
  JOIN gestion_declaraciones d ON d.id = de."declaracionId"`;
async function consultar(tx, q, imprimir = false) {
  const e = await tx.empresa.findUnique({ where: { id: q.empresaId }, include: { accesoPortal: { select: { numeroPatronal: true } } } });
  if (!e) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa seleccionada no existe.');
  const periodo = q.mes ? `${q.gestion}-${String(q.mes).padStart(2, '0')}` : null;
  const where = Prisma.sql`d."empresaId" = ${q.empresaId} AND d.estado = 'APROBADA' AND de.tipo = 'APROBADA'
    AND r.total > 0 AND r.total = d.total
    AND ${periodo ? Prisma.sql`d.periodo = ${periodo}` : Prisma.sql`d.periodo LIKE ${q.gestion + '-%'}`}`;
  const [resumen] = await sqlCotizaciones(tx)(Prisma.sql`SELECT count(*)::int AS filas, count(DISTINCT r.numero)::int AS recibos,
    count(DISTINCT d.periodo)::int AS periodos, coalesce(sum(r.total), 0) AS cobrado,
    coalesce(sum(d.total), 0) AS liquidado, coalesce(sum(d.total - r.total), 0) AS saldo
    ${uniones} WHERE ${where}`);
  if (imprimir && resumen.filas > 5000) throw new ApiError(422, 'kardex_extenso', 'El reporte supera 5.000 periodos acreditados. Seleccione un mes para imprimir.');
  const paginas = Math.max(1, Math.ceil(resumen.filas / q.tamano));
  const pagina = Math.min(q.pagina, paginas), registros = [];
  const tamano = imprimir ? 200 : q.tamano;
  let offset = imprimir ? 0 : (pagina - 1) * q.tamano;
  do {
    const filas = await sqlCotizaciones(tx)(Prisma.sql`SELECT r.id, r.numero, r.fecha, r.total, r.datos,
      d.id AS "declaracionId", d."empresaId", d.periodo, d.codigo, d."diaPresentacion",
      d.total AS liquidado, d.datos AS origen ${uniones} WHERE ${where}
      ORDER BY d.periodo ASC, r.fecha ASC, r.id ASC LIMIT ${tamano} OFFSET ${offset}`);
    registros.push(...filas.map((r, i) => presentar(r, offset + i + 1)));
    offset += filas.length;
    if (!imprimir || filas.length < tamano) break;
  } while (offset < resumen.filas);
  return { empresa: empresa(e, q.gestion), columnas, registros, total: resumen.filas, pagina, paginas, tamano: q.tamano,
    resumen: { recibos: resumen.recibos, periodos: resumen.periodos,
      cobrado: new Prisma.Decimal(resumen.cobrado).toFixed(2), liquidado: new Prisma.Decimal(resumen.liquidado).toFixed(2), saldo: new Prisma.Decimal(resumen.saldo).toFixed(2) },
    filtros: q, consultadoEn: new Date().toISOString() };
}
async function listar(query, usuario, imprimir = false) {
  const q = validar(query);
  await require('./gestion.service').actor(usuario);
  return prisma.$transaction(tx => consultar(tx, q, imprimir), { isolationLevel: 'RepeatableRead', timeout: imprimir ? 60000 : 15000 });
}
module.exports = { listar, validar, empresa, presentar, consultar };
