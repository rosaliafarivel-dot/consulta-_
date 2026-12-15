const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const { falla, vencimiento, diaBolivia } = require('./reglas');
const json = v => JSON.parse(JSON.stringify(v));
const incluirEmpresa = { empresa: { include: { accesoPortal: { select: { numeroPatronal: true } } } }, detalles: true };
function presentarFuente(p, u) {
  const fuente = p.portalDatos;
  const aporte = p.totalAporte.toString();
  const total = fuente?.liquidacion?.resultado?.totalLiquidacionMora ?? aporte;
  const fecha = p.presentadaEn;
  const limite = fuente?.liquidacion?.fechaObligacionFormal || vencimiento(p.periodoGestion, p.periodoMes);
  const dia = p.estado === 'BORRADOR' ? '' : fecha ? diaBolivia(fecha) : p.fechaPresentacion.toISOString().slice(0, 10);
  const tardia = Boolean(dia && dia > limite);
  const codigo = p.codigoTramite || /(?:Trámite:|COT-01:)\s*([A-Z0-9-]+)/i.exec(p.observaciones || '')?.[1] || '';
  return { id: `fuente:${p.id}`, codigo, empresaId: p.empresaId, periodo: `${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`,
    estado: p.estado, revision: p.versionPortal, total: String(total), recibidoEn: null, diaPresentacion: dia,
    fechaLimite: limite,
    datos: { razonSocial: p.empresa.razonSocial, codigoPatronal: p.empresa.accesoPortal?.numeroPatronal || p.empresa.numeroPatronal || null, dependientes: p.numeroEmpleados,
      aporte, totalCalculado: String(total), complementarios: '0.00', recargos: new Prisma.Decimal(total).minus(aporte).toFixed(2),
      creadoEn: p.creadoEn.toISOString(), presentadoEn: fecha?.toISOString() || (p.estado !== 'BORRADOR' ? p.fechaPresentacion.toISOString().slice(0, 10) : null),
      horaPresentacionDisponible: !!fecha, horaRecepcionDisponible: false, detalles: json(p.detalles), portal: fuente,
      advertencia: p.estado === 'BORRADOR' ? 'En preparación. No se ha presentado ni recibido para revisión.' : 'Registro histórico de origen. No existe un expediente documental relacionado con seguridad; se conserva para consulta, sin inferir verificaciones.' },
    situacion: { fueraPlazo: tardia, presentacionTardia: tardia, pagoTardio: false, pago: 'Sin pago acreditado' },
    requisitos: [], impedimentos: [], permisos: { revisar: false }, funcionarioActual: u.nombre, verificaciones: [], decision: null };
}
async function detalleFuente(id, u) {
  const numero = Number(id.slice(7));
  if (!Number.isSafeInteger(numero) || numero <= 0) falla('Identificador inválido.');
  const p = await prisma.planillaSalarios.findUnique({ where: { id: numero }, include: incluirEmpresa });
  if (!p) falla('Registro no encontrado.', 404);
  return presentarFuente(p, u);
}
async function listarHistorial(q, base, u, presentar) {
  const empresa = base.empresaId, paginaSolicitada = Math.max(1, Math.min(1000000, Number(q.pagina) || 1));
  const orden = Prisma.raw(q.orden === 'asc' ? 'ASC' : 'DESC');
  const union = Prisma.sql`SELECT id, 'gestion' AS fuente, estado, periodo, "recibidoEn" AS fecha FROM gestion_declaraciones WHERE "empresaId" = ${empresa}
    UNION ALL SELECT pls_id::text AS id, 'portal' AS fuente, pls_estado AS estado,
    (pls_periodo_gestion::text || '-' || lpad(pls_periodo_mes::text,2,'0')) AS periodo,
    "presentadaEn" AS fecha FROM planillas_salarios p WHERE pls_empresa_id = ${empresa}
    AND NOT EXISTS (SELECT 1 FROM gestion_declaraciones g WHERE g."planillaId" = p.pls_id)`;
  const filtro = Prisma.sql`${q.estado ? Prisma.sql`AND estado = ${q.estado}` : Prisma.empty}
    ${q.periodo ? Prisma.sql`AND periodo = ${q.periodo}` : Prisma.empty}
    ${base.recibidoEn?.gte ? Prisma.sql`AND fecha >= ${base.recibidoEn.gte}` : Prisma.empty}
    ${base.recibidoEn?.lte ? Prisma.sql`AND fecha <= ${base.recibidoEn.lte}` : Prisma.empty}`;
  return prisma.$transaction(async tx => {
    const [conteo] = await sqlCotizaciones(tx)`SELECT count(*)::int AS total FROM (${union}) registros WHERE true ${filtro}`;
    const paginas = Math.max(1, Math.ceil(conteo.total / 25)), pagina = Math.min(paginaSolicitada, paginas);
    const ids = await sqlCotizaciones(tx)`SELECT * FROM (${union}) registros WHERE true ${filtro} ORDER BY periodo ${orden}, fecha ${orden} NULLS LAST, id ${orden} LIMIT 25 OFFSET ${(pagina - 1) * 25}`;
    const declaraciones = await tx.declaracionGestion.findMany({ where: { id: { in: ids.filter(r => r.fuente === 'gestion').map(r => r.id) } }, include: { decision: { select: { tipo: true, funcionario: true, fecha: true } } } });
    const origen = await tx.planillaSalarios.findMany({ where: { id: { in: ids.filter(r => r.fuente === 'portal').map(r => Number(r.id)) } }, include: incluirEmpresa });
    const grupos = await tx.declaracionGestion.groupBy({ by: ['estado', 'fueraPlazo'], where: { empresaId: empresa }, _count: true });
    const resumen = { pendientes: 0, dentro: 0, mora: 0, aprobadas: 0, rechazadas: 0 };
    for (const g of grupos) { if (g.estado === 'PENDIENTE') { resumen.pendientes += g._count; resumen[g.fueraPlazo ? 'mora' : 'dentro'] += g._count; } else resumen[g.estado === 'APROBADA' ? 'aprobadas' : 'rechazadas'] += g._count; }
    return { registros: ids.map(r => r.fuente === 'gestion' ? presentar(declaraciones.find(d => d.id === r.id), u) : presentarFuente(origen.find(p => p.id === Number(r.id)), u)),
      total: conteo.total, pagina, paginas, resumen, consultadoEn: new Date().toISOString(), puedeRevisar: u.puedeRevisar };
  }, { isolationLevel: 'RepeatableRead' });
}
module.exports = { detalleFuente, listarHistorial };
