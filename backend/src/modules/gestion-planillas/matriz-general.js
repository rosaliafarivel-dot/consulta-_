const { sqlCotizaciones } = require('../../middleware/sql-sede');
const { Prisma } = require('.prisma/integra-app-client');
const { z } = require('zod/v4');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const referencia = require('./matriz-referencia.json');
const { presentar: presentarIngreso } = require('./estado-ingresos');
const { calcularFechaLimite } = require('../cotizaciones/cotizaciones.service');

const estados = ['REVISAR', 'COACTIVO', 'EN_MORA', 'EN_CONVENIO', 'POR_PAGAR', 'PRE_LIQUIDADA', 'AL_DIA', 'CON_REGISTROS', 'NO_AFILIADA', 'SIN_DATO'];
const etiquetas = { REVISAR: 'Revisar diferencias', COACTIVO: 'Coactivo', EN_MORA: 'En mora', EN_CONVENIO: 'En convenio', POR_PAGAR: 'Por pagar', PRE_LIQUIDADA: 'Pre-liquidada', AL_DIA: 'Al día', CON_REGISTROS: 'Con registros', NO_AFILIADA: 'No afiliada', SIN_DATO: 'Sin información de pago' };
const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const esquema = z.object({
  gestion: z.coerce.number().int().min(1900).max(2200),
  q: z.string().trim().max(160).optional(), sector: z.string().trim().max(120).optional(),
  mes: z.coerce.number().int().min(1).max(12).optional(),
  estado: z.enum(['TODOS', ...estados]).default('TODOS'),
  vista: z.enum(['anual', 'deuda', 'cronograma', 'notificaciones', 'padron']).default('anual'),
  pagina: z.coerce.number().int().positive().max(1000000).default(1),
  tamano: z.coerce.number().refine(n => [20, 30].includes(n)).default(20),
  orden: z.enum(['nombre', 'saldo']).default('nombre'),
}).strict();
function validar(query) {
  const r = esquema.safeParse(query);
  if (!r.success) throw new ApiError(400, 'matriz_filtros_invalidos', 'Revise la gestión, el mes y los filtros de Matriz.');
  return r.data;
}
const decimal = v => v === null || v === undefined ? null : new Prisma.Decimal(v).toFixed(2);
// Una cifra registrada no convierte los meses ausentes en deuda cero.
function cte(q, empresaId) {
  const filtro = [Prisma.sql`TRUE`];
  if (empresaId) filtro.push(Prisma.sql`e.mpr_id = ${empresaId}`);
  if (q.sector) filtro.push(Prisma.sql`e.mpr_sector = ${q.sector}`);
  if (q.q) {
    const texto = '%' + q.q.normalize('NFD').replace(/\p{M}/gu, '').replace(/[\\%_]/g, '\\$&') + '%';
    filtro.push(Prisma.sql`translate(concat_ws(' ', e.mpr_razon_social, e.mpr_nit, a."numeroPatronal", e.mpr_numero_patronal), 'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun') ILIKE ${texto}`);
  }
  return Prisma.sql`WITH empresas_base AS (
    SELECT e.mpr_id AS id, e.mpr_razon_social AS nombre, e.mpr_nit AS nit,
      COALESCE(a."numeroPatronal", e.mpr_numero_patronal) AS patronal, e.mpr_sector AS sector, e.mpr_tipo_empleador AS tipo,
      (extract(year FROM e.mpr_fecha_afiliacion)::int * 12 + extract(month FROM e.mpr_fecha_afiliacion)::int) AS "inicioAfiliacion"
    FROM empresas e LEFT JOIN portal_accesos a ON a."empresaId" = e.mpr_id
    WHERE ${Prisma.join(filtro, ' AND ')}
  ), cobros AS (
    SELECT d."empresaId" AS id, d.periodo, sum(r.total) AS cobrado, sum(d.total) AS liquidado, count(*)::int AS recibos
    FROM gestion_declaraciones d JOIN gestion_decisiones de ON de."declaracionId" = d.id
      JOIN gestion_recibos_periodos r ON r."decisionId" = de.id JOIN empresas_base e ON e.id = d."empresaId"
    WHERE d.estado = 'APROBADA' AND de.tipo = 'APROBADA' AND r.total > 0 AND r.total = d.total AND d.periodo LIKE ${q.gestion + '-%'}
    GROUP BY d."empresaId", d.periodo
  ), periodos_base AS (
    SELECT e.id, s.mes, c.cobrado, c.liquidado, coalesce(c.recibos, 0) AS recibos,
      m.mca_estado_aporte AS "estadoOficial", m.mca_monto_adeudado AS "deudaMatriz",
      c.liquidado - c.cobrado AS "saldoRecibos",
      coalesce(m.mca_monto_adeudado, c.liquidado - c.cobrado) AS saldo,
      m.mca_fecha_vencimiento AS vencimiento, m.mca_fecha_pago AS "fechaPago", m.mca_observaciones AS observaciones,
      p.pls_id AS "planillaId", p.pls_estado AS "estadoPlanilla",
      (e."inicioAfiliacion" IS NOT NULL AND (${q.gestion} * 12 + s.mes) < e."inicioAfiliacion") AS "previoAfiliacion"
    FROM empresas_base e CROSS JOIN generate_series(1,12) AS s(mes)
    LEFT JOIN cobros c ON c.id = e.id AND c.periodo = ${String(q.gestion)} || '-' || lpad(s.mes::text,2,'0')
    LEFT JOIN matriz_control_aportes m ON m.mca_empresa_id = e.id AND m.mca_periodo_gestion = ${q.gestion} AND m.mca_periodo_mes = s.mes
      AND NOT EXISTS (
        SELECT 1 FROM gestion_declaraciones anterior
        JOIN gestion_decisiones decision ON decision."declaracionId" = anterior.id AND decision.tipo = 'APROBADA'
        JOIN gestion_recibos incompleto ON incompleto."decisionId" = decision.id
        WHERE anterior."empresaId" = e.id AND anterior.estado = 'APROBADA'
          AND anterior.periodo = ${String(q.gestion)} || '-' || lpad(s.mes::text,2,'0')
          AND incompleto.total < anterior.total
          AND m.mca_monto_adeudado = anterior.total - incompleto.total
          AND strpos(m.mca_observaciones, incompleto.numero) > 0
      )
    LEFT JOIN planillas_salarios p ON p.pls_empresa_id = e.id AND p.pls_periodo_gestion = ${q.gestion} AND p.pls_periodo_mes = s.mes
    ${q.mes ? Prisma.sql`WHERE s.mes = ${q.mes}` : Prisma.empty}
  ), periodos AS (
    SELECT *, CASE
      WHEN saldo < 0 OR ("deudaMatriz" IS NOT NULL AND "saldoRecibos" IS NOT NULL AND "deudaMatriz" <> "saldoRecibos")
        OR ("estadoOficial" = 'VIGENTE' AND saldo > 0) THEN 'REVISAR'
      WHEN "estadoOficial" IN ('COACTIVO','EN_MORA','EN_CONVENIO') THEN "estadoOficial"
      WHEN saldo > 0 THEN 'POR_PAGAR'
      WHEN "estadoOficial" = 'VIGENTE' OR (recibos > 0 AND "saldoRecibos" = 0) THEN 'AL_DIA'
      WHEN "estadoOficial" = 'PENDIENTE' OR "estadoPlanilla" IN ('BORRADOR','PRESENTADA','OBSERVADA') THEN 'PRE_LIQUIDADA'
      WHEN "previoAfiliacion" THEN 'NO_AFILIADA'
      ELSE 'SIN_DATO' END AS estado FROM periodos_base
  ), resumen_empresa AS (
    SELECT e.id, e.nombre, e.nit, e.patronal, e.sector, e.tipo,
      sum(p.cobrado) AS cobrado, sum(p.liquidado) AS liquidado, sum(p.saldo) AS saldo,
      sum(p.recibos)::int AS recibos, count(*) FILTER (WHERE p.estado = 'AL_DIA')::int AS "mesesAlDia",
      count(*) FILTER (WHERE p.saldo IS NULL AND p.estado <> 'NO_AFILIADA')::int AS "mesesSinImporte",
      count(*) FILTER (WHERE p.estado = 'SIN_DATO')::int AS "mesesSinPago",
      count(*) FILTER (WHERE p.estado = 'REVISAR')::int AS diferencias,
      CASE WHEN bool_or(p.estado='REVISAR') THEN 'REVISAR'
        WHEN bool_or(p.estado='COACTIVO') THEN 'COACTIVO' WHEN bool_or(p.estado='EN_MORA') THEN 'EN_MORA'
        WHEN bool_or(p.estado='EN_CONVENIO') THEN 'EN_CONVENIO' WHEN bool_or(p.estado='POR_PAGAR') THEN 'POR_PAGAR'
        WHEN bool_or(p.estado='PRE_LIQUIDADA') THEN 'PRE_LIQUIDADA'
        WHEN bool_and(p.estado='NO_AFILIADA') THEN 'NO_AFILIADA'
        WHEN bool_or(p.estado='AL_DIA') AND bool_and(
          p.estado IN ('AL_DIA','NO_AFILIADA')
          OR (${q.gestion} * 12 + p.mes) > (extract(year FROM (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'))::int * 12 + extract(month FROM (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz'))::int)
        ) THEN 'AL_DIA'
        WHEN bool_or(p.estado='AL_DIA') THEN 'CON_REGISTROS' ELSE 'SIN_DATO' END AS estado,
      (SELECT count(*)::int FROM notas_aviso n WHERE n.nav_empresa_id=e.id AND extract(year FROM n.nav_fecha_emision)=${q.gestion})
      + (SELECT count(*)::int FROM notas_cargo n WHERE n.nca_empresa_id=e.id AND extract(year FROM n.nca_fecha_emision)=${q.gestion}) AS notificaciones
    FROM empresas_base e JOIN periodos p ON p.id=e.id GROUP BY e.id,e.nombre,e.nit,e.patronal,e.sector,e.tipo
  ), filtradas AS (
    SELECT * FROM resumen_empresa r WHERE TRUE
    ${q.estado !== 'TODOS' ? Prisma.sql`AND r.estado = ${q.estado}` : Prisma.empty}
    ${q.vista === 'deuda' ? Prisma.sql`AND (r.saldo > 0 OR r.estado IN ('EN_MORA','COACTIVO','EN_CONVENIO','REVISAR'))` : Prisma.empty}
    ${q.vista === 'notificaciones' ? Prisma.sql`AND r.notificaciones > 0` : Prisma.empty}
  )`;
}
function filaEmpresa(r) {
  return { ...r, cobrado: decimal(r.cobrado), liquidado: decimal(r.liquidado), saldo: decimal(r.saldo) };
}
async function consultar(tx, q, imprimir = false) {
  const base = cte(q);
  const [control] = await sqlCotizaciones(tx)(Prisma.sql`${base} SELECT count(*)::int AS total,
    coalesce(sum(cobrado),0) AS cobrado, coalesce(sum(liquidado),0) AS liquidado, coalesce(sum(saldo),0) AS saldo,
    coalesce(sum("mesesSinImporte"),0)::int AS "mesesSinImporte", coalesce(sum(diferencias),0)::int AS diferencias FROM filtradas`);
  if (imprimir && control.total > 200) throw new ApiError(422, 'matriz_extensa', 'El PDF supera 200 empresas. Reduzca los filtros para imprimir el detalle completo.');
  const paginas = Math.max(1, Math.ceil(control.total / q.tamano)), pagina = Math.min(paginas, q.pagina);
  const orden = q.orden === 'saldo' ? Prisma.sql`saldo DESC NULLS LAST, nombre ASC, id ASC` : Prisma.sql`nombre ASC, id ASC`;
  const limite = imprimir ? 200 : q.tamano, offset = imprimir ? 0 : (pagina - 1) * q.tamano;
  const registros = await sqlCotizaciones(tx)(Prisma.sql`${base}
    SELECT f.*, EXISTS (SELECT 1 FROM mora_congelamientos c WHERE c."empresaId" = f.id) AS "congelamientoJuridico"
    FROM filtradas f ORDER BY ${orden} LIMIT ${limite} OFFSET ${offset}`);
  const sectores = await tx.empresa.findMany({ distinct: ['sector'], select: { sector: true }, orderBy: { sector: 'asc' } });
  const respuesta = { registros: registros.map(filaEmpresa), total: control.total, pagina, paginas, tamano: q.tamano,
    resumen: { cobrado: decimal(control.cobrado), liquidado: decimal(control.liquidado), saldo: decimal(control.saldo), mesesSinImporte: control.mesesSinImporte, diferencias: control.diferencias },
    sectores: sectores.map(e => e.sector), estados: etiquetas, filtros: q, consultadoEn: new Date().toISOString() };
  if (imprimir) {
    respuesta.detalles = [];
    for (const r of registros) respuesta.detalles.push(await detalle(tx, r.id, q));
  }
  return respuesta;
}
const camposMes = [
  ['mes', 'Mes', 'texto'], ['trabajadores', 'N.º trabajadores', 'numero'], ['salario', 'Salario cotizable', 'dinero'],
  ['aporte', 'Aporte aprobado', 'dinero'], ['actualizacion', 'Actualizaciones', 'dinero'], ['interes', 'Interés', 'dinero'],
  ['multaInteres', 'Multas', 'dinero'], ['multaPlanillas', 'Multa de planillas', 'dinero'], ['bajasMedicas', 'Bajas médicas', 'dinero'],
  ['minSalud', 'Ministerio de Salud', 'dinero'], ['aporteNeto', 'Aporte neto aprobado', 'dinero'],
].map(([clave, etiqueta, tipo]) => ({ clave, etiqueta, tipo }));
function sumar(filas, clave) {
  if (!filas.length || filas.some(r => r[clave] === null || r[clave] === undefined)) return null;
  return filas.reduce((s, r) => s.plus(r[clave]), new Prisma.Decimal(0)).toFixed(2);
}
function presentarDetalle(e, periodos, q) {
  const movimientos = (e.declaracionesGestion || []).flatMap(d => {
    if (d.estado !== 'APROBADA' || d.decision?.tipo !== 'APROBADA') return [];
    const recibo = d.decision.operacion?.recibo || d.decision.recibo;
    if (!recibo) return [];
    const periodo = d.decision.operacion?.recibo && recibo.datos?.periodos?.find(p => p.declaracionId === d.id);
    if (d.decision.operacion?.recibo && !periodo) return [];
    const cobrado = new Prisma.Decimal(periodo?.importe ?? recibo.total);
    if (!cobrado.gt(0) || !cobrado.eq(d.total)) return [];
    const r = periodo ? { ...recibo, id: `${recibo.id}:${d.id}`, total: periodo.importe,
      datos: { ...recibo.datos, codigo: d.codigo, af06: periodo.af06, pago: { ...recibo.datos.pago, monto: periodo.importe } } } : recibo;
    return [{ ...presentarIngreso({ ...r, declaracionId: d.id, empresaId: e.id, periodo: d.periodo, codigo: d.codigo,
      liquidado: d.total, origen: d.datos }, 1), periodo: d.periodo }];
  });
  const mensuales = periodos.map(p => {
    const periodo = `${q.gestion}-${String(p.mes).padStart(2, '0')}`;
    const recibos = movimientos.filter(r => r.periodo === periodo);
    const campos = Object.fromEntries(camposMes.map(c => [c.clave, c.clave === 'mes' ? meses[p.mes - 1]
      : ['trabajadores', 'salario'].includes(c.clave) && recibos.length !== 1 ? null
        : c.clave === 'trabajadores' ? recibos[0]?.campos.trabajadores ?? null : sumar(recibos.map(r => r.campos), c.clave)]));
    const planilla = e.planillasSalarios.find(m => m.periodoMes === p.mes);
    const limite = calcularFechaLimite(q.gestion, p.mes).toISOString().slice(0, 10);
    const individual = planilla?.sancion?.fechaLimitePresentacion?.toISOString().slice(0, 10) || p.vencimiento?.toISOString().slice(0, 10);
    return { mes: p.mes, periodo, nombre: meses[p.mes - 1], estado: p.estado, estadoOficial: p.estadoOficial,
      liquidado: decimal(p.liquidado), cobrado: decimal(p.cobrado), saldo: decimal(p.saldo), deudaMatriz: decimal(p.deudaMatriz), saldoRecibos: decimal(p.saldoRecibos),
      vencimiento: individual || limite, vencimientoFuente: individual ? 'Registro oficial' : 'Motor vigente (referencial)', fechaPago: p.fechaPago?.toISOString().slice(0, 10) || null,
      turnoPresentacion: null, planillaId: p.planillaId, observaciones: p.observaciones || null, campos, recibos };
  });
  const notas = [
    ...(e.notasAviso || []).map(n => ({ id: `aviso-${n.id}`, tipo: 'Nota de aviso', numero: n.numeroNota, emision: n.fechaEmision.toISOString().slice(0, 10), vencimiento: n.fechaVencimiento.toISOString().slice(0, 10), monto: decimal(n.montoNotificado), estado: n.estado, periodos: n.periodosDeudores || null, observaciones: n.observaciones || null, entrega: null, receptor: null, firma: null })),
    ...(e.notasCargo || []).map(n => ({ id: `cargo-${n.id}`, tipo: 'Nota de cargo', numero: n.numeroNota, emision: n.fechaEmision.toISOString().slice(0, 10), vencimiento: null, monto: decimal(n.totalConRecargo), estado: n.estado, periodos: null, observaciones: n.observaciones || null, entrega: null, receptor: null, firma: null })),
  ].sort((a, b) => b.emision.localeCompare(a.emision) || a.id.localeCompare(b.id));
  const ficha = { nombre: e.razonSocial, nit: e.nit, patronal: e.accesoPortal?.numeroPatronal || e.numeroPatronal || null,
    representante: e.representanteLegal || null, direccion: e.direccion || null, telefono: e.telefono || null,
    sector: e.sector, tipo: e.tipoEmpleador, estado: e.estado, observaciones: null, zona: null,
    correo: e.correoNotificaciones || e.correoOficial || e.correoRepresentante || null };
  const congelamientos = (e.congelamientosMora || []).map(c => ({
    fecha: c.fecha.toISOString().slice(0, 10), monto: decimal(c.total), periodos: c.periodos.map(p => p.periodo),
  }));
  // Devengados y retroactivos necesitan clasificación oficial; no se deducen del año del recibo.
  const pendiente = Object.fromEntries(camposMes.map(c => [c.clave, null]));
  return { empresaId: e.id, gestion: q.gestion, ficha, meses: mensuales, camposMes, congelamientos,
    devengados: { ...pendiente }, retroactivo: { ...pendiente }, notificaciones: notas,
    hojasAuxiliares: referencia.hojas.slice(1).map(hoja => ({ nombre: hoja.nombre,
      vista: hoja.nombre.startsWith('EM.MORA') ? 'Deuda y mora' : hoja.nombre.startsWith('CRONOGRAMA') ? 'Cronograma' : hoja.nombre === 'Hoja2' ? 'Notificaciones' : 'Padrón de empresas',
      campos: hoja.columnasReferencia.filter(c => c.encabezados.length).map(c => {
        const etiqueta = c.encabezados.map(h => h.texto.trim()).join(' / ');
        const normal = etiqueta.normalize('NFD').replace(/\p{M}/gu, '').replace(/[^A-Za-z]/g, '').toUpperCase();
        const clave = ({ RAZONSOCIAL: 'nombre', NOMBREDELAEMPRSA: 'nombre', ENTIDAD: 'nombre', NIT: 'nit', NUMEROPATRONAL: 'patronal', NROPATRONAL: 'patronal', NPATRONAL: 'patronal', TELEFONO: 'telefono', DIRECCION: 'direccion' })[normal];
        // Estado Galeno, acciones, entrega y turnos no se equiparan a campos actuales por similitud.
        return { letra: c.columna, etiqueta, tipo: 'texto', valor: clave && !(hoja.nombre === 'Hoja2' && clave === 'telefono') ? ficha[clave] : null };
      }) })),
    totalGeneral: sumar(mensuales, 'liquidado'), cobrado: sumar(mensuales, 'cobrado'), saldo: sumar(mensuales, 'saldo'),
    camposReferencia: referencia.hojas[0].columnasReferencia.filter(c => c.encabezados.length).map(c => {
      let valor = null, tipo = 'texto';
      const identidad = ['numero', 'nombre', 'observaciones', 'nit', 'patronal', 'representante', 'direccion', 'telefono'];
      if (c.grupo === 'identificacion') valor = ficha[identidad[c.numero - 1]] ?? (c.numero === 1 ? e.id : null);
      const mesIndice = meses.findIndex(m => m.toLocaleLowerCase('es') === c.grupo);
      if (mesIndice >= 0) {
        const inicio = referencia.hojas[0].columnasReferencia.find(x => x.grupo === c.grupo).numero;
        tipo = camposMes[c.numero - inicio]?.tipo || 'texto';
        valor = q.mes && mesIndice + 1 !== q.mes ? 'Fuera del filtro' : mensuales.find(m => m.mes === mesIndice + 1)?.campos[camposMes[c.numero - inicio]?.clave] ?? null;
      }
      if (c.grupo === 'totalGeneral') { valor = sumar(mensuales, 'liquidado'); tipo = 'dinero'; }
      if (c.grupo === 'resumenDeuda') {
        tipo = c.columna === 'FY' ? 'texto' : 'dinero';
        const indiceMes = ({ FK: 1, FL: 2, FM: 3, FN: 4, FP: 5, FQ: 6, FR: 7, FS: 8, FT: 9, FU: 10, FV: 11, FW: 12 })[c.columna];
        if (indiceMes) valor = q.mes && indiceMes !== q.mes ? 'Fuera del filtro' : mensuales.find(m => m.mes === indiceMes)?.saldo ?? null;
        if (c.columna === 'FX') valor = sumar(mensuales, 'saldo');
        if (c.columna === 'FY') valor = mensuales.filter(m => m.saldo !== null && new Prisma.Decimal(m.saldo).gt(0)).map(m => m.nombre).join(', ') || null;
      }
      return { letra: c.columna, grupo: c.grupo, etiqueta: c.encabezados.map(h => h.texto.trim()).join(' / '), tipo, valor };
    }) };
}
async function detalle(tx, empresaId, q) {
  const fechas = { gte: new Date(`${q.gestion}-01-01T00:00:00Z`), lt: new Date(`${q.gestion + 1}-01-01T00:00:00Z`) };
  const e = await tx.empresa.findUnique({ where: { id: empresaId }, include: {
    accesoPortal: { select: { numeroPatronal: true } },
    planillasSalarios: { where: { periodoGestion: q.gestion }, include: { sancion: true } },
    declaracionesGestion: { where: { periodo: { startsWith: `${q.gestion}-` }, estado: 'APROBADA' }, select: { id: true, periodo: true, estado: true, codigo: true, total: true, datos: true,
      decision: { select: { tipo: true, recibo: { select: require('./operaciones').selectRecibo },
        operacion: { select: { recibo: { select: require('./operaciones').selectRecibo } } } } } } },
    notasAviso: { where: { fechaEmision: fechas } }, notasCargo: { where: { fechaEmision: fechas } },
    congelamientosMora: { orderBy: { fecha: 'desc' }, select: {
      fecha: true, total: true, periodos: { orderBy: { periodo: 'asc' }, select: { periodo: true } },
    } },
  } });
  if (!e) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa seleccionada no existe.');
  const periodos = await sqlCotizaciones(tx)(Prisma.sql`${cte({ ...q, q: undefined, sector: undefined }, empresaId)} SELECT * FROM periodos ORDER BY mes ASC`);
  return presentarDetalle(e, periodos, q);
}
async function listar(query, usuario, imprimir = false) {
  const q = validar(query);
  await require('./gestion.service').actor(usuario);
  return prisma.$transaction(tx => consultar(tx, q, imprimir), { isolationLevel: 'RepeatableRead', timeout: imprimir ? 120000 : 20000 });
}
async function obtenerDetalle(id, query, usuario) {
  const empresaId = Number(id);
  if (!Number.isSafeInteger(empresaId) || empresaId <= 0 || empresaId > 2147483647) throw new ApiError(400, 'empresa_invalida', 'Seleccione una empresa válida.');
  const q = validar(query);
  await require('./gestion.service').actor(usuario);
  return prisma.$transaction(tx => detalle(tx, empresaId, q), { isolationLevel: 'RepeatableRead', timeout: 20000 });
}
module.exports = { listar, obtenerDetalle, consultar, detalle, presentarDetalle, validar, cte, sumar, etiquetas, camposMes, referencia };
