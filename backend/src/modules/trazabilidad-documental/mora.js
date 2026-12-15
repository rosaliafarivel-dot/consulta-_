const { z } = require('zod/v4');
const ApiError = require('../../utils/api-error');
const servicio = require('../cotizaciones/detalle-mora.service');
const registro = require('./documentos.service');
const { htmlPdf } = require('./html-pdf');

const opciones = z.object({
  vista: z.enum(['resumen', 'periodos', 'notas', 'historico', 'planes', 'juridico']),
  corteId: z.number().int().positive().max(2147483647).optional(),
  seleccion: z.enum(['TODOS', 'PENDIENTES', 'REGULARIZADOS', 'ACTUACIONES', 'MORA_INICIAL',
    'PLAN_DE_PAGOS', 'NOTA_DE_AVISO', 'NOTA_DE_CARGO', 'PROCESO_COACTIVO']).optional(),
  filtro: z.object({
    desde: z.string().max(10).optional(), hasta: z.string().max(10).optional(),
    gestion: z.string().max(4).optional(), periodo: z.string().max(7).optional(),
    rango: z.string().max(22).optional(),
  }).strict().optional(),
}).strict();
const nombres = { resumen: 'Resumen de mora', periodos: 'Períodos y liquidación actual',
  notas: 'Seguimiento de notas de mora', historico: 'Histórico de liquidaciones',
  planes: 'Planes de pago', juridico: 'Congelamiento jurídico' };
const extraer = datos => require('../../../generated/documentos/app/features/cotizaciones/convenios/convenios-plantillas')
  .escaparDatosHtml(String(datos ?? '—'));
const monto = valor => valor === null || valor === undefined ? '—' : Number(valor)
  .toLocaleString('es-BO', { style: 'currency', currency: 'BOB', minimumFractionDigits: 2 });

function tabla(titulos, filas) {
  if (!filas.length) return '<p>Sin registros en la selección.</p>';
  return '<table><thead><tr>' + titulos.map(t => '<th>' + extraer(t) + '</th>').join('') + '</tr></thead><tbody>' +
    filas.map(f => '<tr>' + f.map(v => '<td>' + extraer(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
}

function periodos(filas) {
  return tabla(['Período', 'Vencimiento', 'Ingreso en mora', 'Capital', 'UFV', 'Intereses', 'Multas',
    'Gastos judiciales', 'Pagos', 'Deuda', 'Etapa', 'Documentos'],
    filas.map(p => [p.periodo, p.vencimiento, p.ingresoMora, monto(p.capital),
      monto(p.actualizacionUfv), monto(p.intereses), monto(p.multas), monto(p.gastosJudiciales), monto(p.pagos),
      monto(p.total), p.congelado ? 'Congelamiento jurídico' : (p.estado ?? p.etapa),
      [p.aviso?.numeroNota, p.cargo?.numeroNota, p.informe?.numeroInforme].filter(Boolean).join(', ')]));
}

function contenido(empresa, filtro, historico, corte) {
  const { vista, seleccion } = filtro;
  if (vista === 'resumen') return tabla(['Indicador', 'Resultado'], [
    ['Períodos pendientes', empresa.pendientes.length],
    ['Actuaciones habilitadas', empresa.actuacionesHabilitadas ?? 0],
    ['Planes de pago', empresa.convenios?.length ?? 0],
    ['Última actualización', empresa.ultimaActualizacion],
    ...['NOTA_DE_AVISO', 'NOTA_DE_CARGO', 'PROCESO_COACTIVO'].map(etapa =>
      [etapa.replaceAll('_', ' '), empresa.detallePeriodos.filter(p => p.etapa === etapa).length]),
  ]);
  if (vista === 'planes') return tabla(['Convenio', 'Suscripción', 'Seguimiento', 'Cuotas vencidas', 'Saldo'],
    (empresa.convenios ?? []).map(c => [c.numero, c.fecha, c.estadoSeguimiento, c.cuotasVencidas, monto(c.saldo)]));
  if (vista === 'juridico') return tabla(['Informe coactivo', 'Fecha efectiva', 'Total', 'Responsable', 'Períodos', 'Motivo', 'Referencia'],
    (empresa.congelamientos ?? []).map(c => [c.informeCoactivo?.numeroInforme, c.fecha, monto(c.total), c.responsable,
      c.periodos?.join(', '), c.motivo, c.referencia]));
  if (vista === 'historico') {
    if (corte) return '<h2>Liquidación del ' + extraer(corte.fecha) + ' · Revisión ' + extraer(corte.revision) +
      '</h2><p>Total empresa ' + extraer(monto(corte.total)) + '</p>' + periodos(corte.periodos.filter(p =>
      (!filtro.filtro?.periodo || p.periodo === filtro.filtro.periodo) &&
      (!filtro.filtro?.gestion || p.periodo.startsWith(filtro.filtro.gestion + '-'))));
    return tabla(['Fecha', 'Revisión', 'Períodos', 'Capital', 'UFV', 'Intereses', 'Multas', 'Gastos', 'Pagos', 'Congelado', 'Total'],
      historico.map(c => [c.fecha, c.revision, c.cantidadPeriodos, monto(c.desglose.capital),
        monto(c.desglose.actualizacionUfv), monto(c.desglose.intereses), monto(c.desglose.multas),
        monto(c.desglose.gastosJudiciales), monto(c.desglose.pagos), monto(c.congeladoFiltrado ?? c.congelado), monto(c.totalFiltrado ?? c.total)]));
  }
  if (vista === 'periodos' && seleccion === 'PENDIENTES') return tabla(['Período', 'Vencimiento', 'Ingreso previsto en mora', 'Declaración'],
    empresa.pendientes.map(p => [p.periodo, p.vencimiento, p.ingresoMora, p.planillaDeclarada ? 'Presentada' : 'Sin planilla']));
  if (vista === 'periodos' && seleccion === 'REGULARIZADOS') return tabla(['Período', 'Fecha de pago'], (empresa.pagados ?? []).map(p => [p.periodo, p.fechaPago]));
  const filas = ['periodos', 'notas'].includes(vista) && seleccion && seleccion !== 'TODOS'
    ? empresa.detallePeriodos.filter(p => seleccion === 'ACTUACIONES' ? p.actuacion?.estado === 'HABILITADA' : p.etapa === seleccion)
    : empresa.detallePeriodos;
  return periodos(filas) + (vista === 'notas' ? '<h2>Informes coactivos registrados</h2>' +
    tabla(['Informe', 'Emisión', 'Etapa', 'Observaciones'],
      (empresa.informes ?? []).map(i => [i.numeroInforme, i.fechaEmision, i.etapa, i.observaciones])) : '');
}

async function emitirDetalle(empresaId, consulta, usuario) {
  const p = opciones.safeParse(consulta);
  if (!p.success) throw new ApiError(400, 'reporte_invalido', 'La selección del reporte de mora no es válida.');
  const filtro = p.data;
  const empresa = await servicio.consultarEmpresa(empresaId);
  const corte = filtro.vista === 'historico' && filtro.corteId ? await servicio.detalleCorte(empresaId, filtro.corteId) : null;
  const historico = filtro.vista === 'historico' && !corte ? await servicio.historial(empresaId, filtro.filtro ?? {}) : [];
  const titulo = nombres[filtro.vista];
  const informe = `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    @page { size: A4 landscape; margin: 15mm; }
    body { font: 12px Arial, sans-serif; color: #20252a; }
    h1 { color: #0f4c81; font-size: 20px; border-bottom: 2px solid #0f4c81; padding-bottom: 8px; }
    h2 { font-size: 15px; } table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #a8b3bb; padding: 5px; text-align: left; overflow-wrap: anywhere; font-size: 10px; }
    th { background: #eaf2f8; }
    tr { break-inside: avoid; } thead { display: table-header-group; }
    </style></head><body><h1>CSCyRA · ${extraer(titulo)}</h1>
    <p><strong>${extraer(empresa.nombreEmpresa)}</strong> · NIT ${extraer(empresa.nit)} · Patronal ${extraer(empresa.numeroPatronal)}</p>
    <p>Deuda total ${extraer(monto(empresa.montoDeuda))} · Deuda congelada ${extraer(monto(empresa.montoCongelado))} ·
    Períodos en mora ${extraer(empresa.cantidadMesesMora)}</p>
    <p>Deuda actualizable ${extraer(monto(empresa.montoActualizable))} · Última actualización ${extraer(empresa.ultimaActualizacion)}</p>
    ${empresa.deudaCompleta ? '' : '<p>Hay períodos pendientes de completar con planilla o UFV oficial.</p>'}
    ${contenido(empresa, filtro, historico, corte)}</body></html>`;
  return registro.emitir({
    origen: corte ? 'CORTE_MORA' : 'REPORTES_MORA', referencia: corte ? String(corte.id) : registro.revisionDe({ empresaId, filtro }),
    empresaId: Number(empresaId), tipo: 'DETALLE_MORA', titulo,
    revision: registro.sha256(informe), nombre: 'Detalle_Mora_' + Number(empresaId) + '.pdf',
    usuarioId: usuario.id, renderizar: () => htmlPdf(informe),
  });
}

module.exports = { emitirDetalle };
