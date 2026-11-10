const asyncHandler = require('../../middleware/async-handler');
const service = require('./recibos.service');

const generarReciboAporte = asyncHandler(async (req, res) => {
  const { planillaId, totalSalarioCotizable, diasMora, actualizacionUfv, interesMora, multas, observaciones } = req.body;
  const usuarioId = req.usuario?.id || null;
  const recibo = await service.generarReciboAporte({
    planillaId,
    totalSalarioCotizable,
    diasMora,
    actualizacionUfv,
    interesMora,
    multas,
    observaciones,
    usuarioId
  });
  res.status(201).json({ data: recibo });
});

const reportarPago = asyncHandler(async (req, res) => {
  const { reciboAporteId, planillaId, nroTransaccion, fechaDeposito, montoDepositado, bancoOrigen, observaciones } = req.body;
  
  let adjuntoComprobante = req.body.adjuntoComprobante;
  if (req.file) {
    adjuntoComprobante = req.file.filename || req.file.originalname;
  }

  const recibo = await service.reportarPagoEmpleador({
    reciboAporteId,
    planillaId,
    nroTransaccion,
    fechaDeposito,
    montoDepositado,
    bancoOrigen,
    adjuntoComprobante,
    observaciones
  });
  res.json({ data: recibo });
});

const emitirReciboOficial = asyncHandler(async (req, res) => {
  const { reciboAporteId, nroDepositoTransferencia, banco, cuentaCorriente, fechaDeposito, importeDepositadoBs, observaciones } = req.body;
  const usuarioTesoreriaId = req.usuario?.id || null;
  const recibo = await service.emitirReciboOficial({
    reciboAporteId,
    nroDepositoTransferencia,
    banco,
    cuentaCorriente,
    fechaDeposito,
    importeDepositadoBs,
    observaciones,
    usuarioTesoreriaId
  });
  res.json({ data: recibo });
});

const obtenerRecibo = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const recibo = await service.obtenerReciboPorId(id);
  res.json({ data: recibo });
});

const obtenerReciboPorPlanilla = asyncHandler(async (req, res) => {
  const { planillaId } = req.params;
  const recibo = await service.obtenerReciboPorPlanilla(planillaId);
  res.json({ data: recibo });
});

const listarRecibosTesoreria = asyncHandler(async (req, res) => {
  const { estado, limit, offset } = req.query;
  const resultado = await service.listarRecibosTesoreria({ estado, limit, offset });
  res.json({ data: resultado });
});

const descargarExcel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const buffer = await service.generarExcelRecibos(id);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="RECIBOS_CSCyRA_${id}.xlsx"`);
  res.send(Buffer.from(buffer));
});

const descargarPdfOImprimir = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { tipo } = req.query; // 'aportes' | 'caja'
  let recibo = await service.obtenerReciboPorId(id);

  // Cuando el funcionario visualiza o imprime el recibo, queda validado y habilitado como respaldo para el empleador
  if (!recibo.reciboOficial) {
    try {
      recibo = await service.emitirReciboOficial({
        reciboAporteId: recibo.id,
        observaciones: 'Validado y emitido oficialmente al imprimir comprobante CSCyRA'
      });
    } catch (_) {
      // Si ocurre algún inconveniente no bloqueante, continuar con el recibo actual
    }
  }

  const emp = recibo.planilla?.empresa || {};
  const perStr = `${recibo.planilla?.mes || ''}/${recibo.planilla?.gestion || ''}`;
  const roc = recibo.reciboOficial;

  const esCaja = tipo === 'caja';
  const tituloDoc = esCaja
    ? `Recibo Oficial de Caja (ROC) - ${roc?.nroReciboOficial || 'ROC-' + id}`
    : `Recibo de Pago de Aportes - RCA-${recibo.id}`;

  const numFormateado = String(recibo.id).padStart(6, '0');
  const cotizableStr = Number(recibo.totalSalarioCotizable || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const aporte10Str = Number(recibo.aportePatronal10 || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ded5Str = Number(recibo.deduccionMinSalud5 || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ufvStr = Number(recibo.actualizacionUfv || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const intMoraStr = Number(recibo.interesMora || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const multasStr = Number(recibo.multas || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const totalStr = Number(recibo.totalLiquidado || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rocMontoStr = Number(roc?.importeDepositadoBs || recibo.totalLiquidado || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fechaEmisionStr = roc?.fechaEmision ? new Date(roc.fechaEmision).toLocaleDateString('es-BO') : new Date().toLocaleDateString('es-BO');
  const fechaDepositoStr = roc?.fechaDeposito ? new Date(roc.fechaDeposito).toLocaleDateString('es-BO') : (recibo.fechaDepositoReportada ? new Date(recibo.fechaDepositoReportada).toLocaleDateString('es-BO') : new Date().toLocaleDateString('es-BO'));

  let sheetHtml = '';

  if (!esCaja) {
    // -------------------------------------------------------------
    // HOJA 1: RECIBO DE PAGO DE APORTES (FORM. REC-COT.01) — MEDIA HOJA
    // -------------------------------------------------------------
    sheetHtml = `
    <div class="recibo-sheet media-hoja">
      <div class="doc-header">
        <div class="dh-left">
          <div class="inst-line-1">CAJA DE SALUD DE CAMINOS Y R.A.</div>
          <div class="inst-line-2">DEPARTAMENTO FINANCIERO — UNIDAD DE COTIZACIONES</div>
          <div class="inst-line-3">OFICINA CENTRAL / REGIONAL LA PAZ — RECAUDACIONES FISCALES</div>
        </div>
        <div class="dh-right">
          <div class="doc-badge-title">RECIBO DE PAGO DE APORTES</div>
          <div class="doc-code">FORM. REC-COT.01 (D.S. 25714 / LEY 2024)</div>
          <div class="doc-number">N° <strong>${numFormateado}</strong></div>
        </div>
      </div>

      <table class="doc-meta-table">
        <tr>
          <td class="lbl">EMPRESA / RAZÓN SOCIAL:</td>
          <td class="val font-bold">${emp.razonSocial || 'Empresa Empleadora'}</td>
          <td class="lbl">N° PATRONAL CSC:</td>
          <td class="val font-mono font-bold">${emp.nroPatronal || '730-01-0046'}</td>
        </tr>
        <tr>
          <td class="lbl">NIT EMPLEADOR:</td>
          <td class="val font-mono">${emp.nit || '1023456789'}</td>
          <td class="lbl">PERÍODO COTIZADO:</td>
          <td class="val font-bold text-primary">${perStr}</td>
        </tr>
        <tr>
          <td class="lbl">CUENTA RECEPTORA:</td>
          <td class="val font-mono font-bold">BANCO UNIÓN S.A. — CTA. CTE. 10000004671158</td>
          <td class="lbl">CÓDIGO ÚNICO (CUT):</td>
          <td class="val font-mono">${recibo.planilla?.codigoTramite || 'CUT-' + (recibo.planilla?.gestion || '2026') + '-05-4921'}</td>
        </tr>
      </table>

      <table class="doc-table">
        <thead>
          <tr>
            <th style="width: 42px;" class="text-center">CÓD.</th>
            <th>CONCEPTO REGLAMENTARIO (D.S. 25714 / LEY 2024 / LEY 2434)</th>
            <th class="text-right" style="width: 140px;">BASE DE CÁLCULO</th>
            <th class="text-right" style="width: 130px;">IMPORTE (BS)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="text-center font-mono">01</td>
            <td>
              <strong>Aporte Patronal General (10%)</strong>
              <div class="sub-desc">Seguro Social de Salud a Corto Plazo sobre Masa Salarial Cotizable</div>
            </td>
            <td class="text-right">Bs ${cotizableStr}</td>
            <td class="text-right font-bold">Bs ${aporte10Str}</td>
          </tr>
          <tr>
            <td class="text-center font-mono">02</td>
            <td>
              <strong>Deducción 5% Ministerio de Salud y Deportes</strong>
              <div class="sub-desc">Aporte reglamentario CSC retenido según normativa vigente</div>
            </td>
            <td class="text-right">Bs ${aporte10Str}</td>
            <td class="text-right text-success font-bold">- Bs ${ded5Str}</td>
          </tr>
          <tr>
            <td class="text-center font-mono">03</td>
            <td>
              <strong>Actualización por Mantenimiento de Valor (UFV)</strong>
              <div class="sub-desc">Ley 2434 — Días de mora computados: ${recibo.diasMora || 0} días</div>
            </td>
            <td class="text-right">${recibo.diasMora || 0} días mora</td>
            <td class="text-right font-bold">Bs ${ufvStr}</td>
          </tr>
          <tr>
            <td class="text-center font-mono">04</td>
            <td>
              <strong>Interés por Mora</strong>
              <div class="sub-desc">Tasa reglamentaria activa según D.S. 25714</div>
            </td>
            <td class="text-right">—</td>
            <td class="text-right font-bold">Bs ${intMoraStr}</td>
          </tr>
          <tr>
            <td class="text-center font-mono">05</td>
            <td>
              <strong>Multas y Sanciones por Incumplimiento</strong>
              <div class="sub-desc">10% de recargo sobre interés de mora según reglamento CSCyRA</div>
            </td>
            <td class="text-right">—</td>
            <td class="text-right font-bold">Bs ${multasStr}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr class="tf-total">
            <td colspan="3" class="text-right font-bold">TOTAL LIQUIDADO EXIGIBLE A CANCELAR (BS):</td>
            <td class="text-right highlight-total">Bs ${totalStr}</td>
          </tr>
        </tfoot>
      </table>

      <div class="literal-box">
        <span class="lbl">SON:</span>
        <span class="val">${recibo.totalLiquidadoLiteral}</span>
      </div>

      <div class="doc-signatures">
        <div class="sig-col">
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-title">INTERESADO / EMPLEADOR</div>
          <div class="sig-sub">Aclaración, Firma y C.I.</div>
        </div>
        <div class="sig-col">
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-title">LIQUIDADO POR COTIZACIONES</div>
          <div class="sig-sub">Firma y Sello Funcionario CSCyRA</div>
        </div>
        <div class="sig-col">
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-title">SELLO DE RECEPCIÓN Y FECHA</div>
          <div class="sig-sub">Unidad de Recaudaciones CSCyRA</div>
        </div>
      </div>
    </div>`;
  } else {
    // -------------------------------------------------------------
    // HOJA 2: RECIBO OFICIAL DE INGRESO DE CAJA (ROC) — MEDIA HOJA
    // -------------------------------------------------------------
    sheetHtml = `
    <div class="recibo-sheet roc-sheet media-hoja">
      <div class="doc-header roc-header">
        <div class="dh-left">
          <div class="inst-line-1">ESTADO PLURINACIONAL DE BOLIVIA</div>
          <div class="inst-line-2 font-bold">CAJA DE SALUD DE CAMINOS Y R.A.</div>
          <div class="inst-line-3">DIRECCIÓN ADMINISTRATIVA FINANCIERA — UNIDAD DE TESORERÍA NACIONAL</div>
        </div>
        <div class="dh-right">
          <div class="roc-title-box">
            <div class="rt-label">RECIBO OFICIAL DE INGRESO DE CAJA</div>
            <div class="rt-number">${roc?.nroReciboOficial || 'ROC-' + new Date().getFullYear() + '-' + numFormateado}</div>
          </div>
        </div>
      </div>

      <table class="doc-meta-table roc-table-info">
        <tr>
          <td class="lbl">RECIBÍ DE:</td>
          <td class="val font-bold" colspan="3">${emp.razonSocial || 'Empresa Empleadora'} (N° Patronal: ${emp.nroPatronal || '730-01-0046'})</td>
        </tr>
        <tr>
          <td class="lbl">LA SUMA DE:</td>
          <td class="val font-bold" colspan="2">${roc?.importeLiteral || recibo.totalLiquidadoLiteral}</td>
          <td class="val text-right"><span class="monto-box">Bs ${rocMontoStr}</span></td>
        </tr>
        <tr>
          <td class="lbl">POR CONCEPTO DE:</td>
          <td class="val" colspan="3">Aporte Patronal Seguro Social de Salud Corto Plazo (10%), Período: ${perStr}. Formulario Oficial COT-01 N° ${recibo.planillaSalariosId}.</td>
        </tr>
        <tr>
          <td class="lbl">BANCO Y CUENTA FISCAL:</td>
          <td class="val font-bold">BANCO UNIÓN S.A. — Cta. Cte. 10000004671158</td>
          <td class="lbl">N° DEPÓSITO / TRANS.:</td>
          <td class="val font-mono font-bold text-primary">${roc?.nroDepositoTransferencia || recibo.nroTransaccion || 'S/N'} (Fecha: ${fechaDepositoStr})</td>
        </tr>
      </table>

      <div class="doc-signatures">
        <div class="sig-col">
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-title">INTERESADO / DEPOSITANTE</div>
          <div class="sig-sub">Firma y C.I.</div>
        </div>
        <div class="sig-col">
          <div class="sig-space"></div>
          <div class="sig-line"></div>
          <div class="sig-title">TESORERÍA Y CAJA CSCyRA</div>
          <div class="sig-sub">Firma Responsable de Caja</div>
        </div>
        <div class="sig-col">
          <div class="sig-seal-box">
            <div class="seal-inner">
              SELLO OFICIAL DE CAJA<br>
              CSCyRA — REGIONAL LA PAZ<br>
              FECHA: ${fechaEmisionStr}
            </div>
          </div>
        </div>
      </div>
    </div>`;
  }

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${tituloDoc}</title>
  <style>
    @page {
      size: letter portrait;
      margin: 6mm 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 10px;
    }
    .print-banner {
      position: sticky;
      top: 0;
      z-index: 10000;
      background: #0b2e59;
      color: #ffffff;
      padding: 10px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    }
    .print-banner .pb-title {
      font-size: 12.5px;
      font-weight: 800;
      letter-spacing: 0.3px;
    }
    .print-banner .pb-badge {
      background: rgba(56, 189, 248, 0.2);
      color: #38bdf8;
      border: 1px solid rgba(56, 189, 248, 0.4);
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 700;
      margin-left: 8px;
    }
    .print-banner .pb-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .print-banner .btn-action-print {
      background: #16a34a;
      color: #ffffff;
      border: none;
      padding: 9px 22px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 2px 8px rgba(22, 163, 74, 0.4);
      transition: background 0.15s ease, transform 0.15s ease;
    }
    .print-banner .btn-action-print:hover {
      background: #15803d;
      transform: scale(1.02);
    }
    .print-banner .btn-action-print:active {
      transform: scale(0.98);
    }
    .print-banner .btn-action-close {
      background: #475569;
      color: #ffffff;
      border: none;
      padding: 9px 14px;
      border-radius: 6px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .print-banner .btn-action-close:hover {
      background: #334155;
    }
    .sheet-wrapper {
      padding: 16px 12px;
      display: flex;
      justify-content: center;
    }

    /* FORMATO OFICIAL MEDIA HOJA (1/2 HOJA CARTA: 216mm x 138mm) */
    .recibo-sheet.media-hoja {
      background: #ffffff;
      width: 216mm;
      max-width: 100%;
      min-height: 128mm;
      max-height: 138mm;
      padding: 7mm 11mm;
      box-sizing: border-box;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.12);
      border: 1px solid #cbd5e1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0b2e59;
      padding-bottom: 6px;
      margin-bottom: 6px;
    }
    .doc-header .dh-left .inst-line-1 {
      font-size: 11.5px;
      font-weight: 900;
      color: #0b2e59;
      letter-spacing: 0.4px;
    }
    .doc-header .dh-left .inst-line-2 {
      font-size: 9px;
      font-weight: 700;
      color: #334155;
      margin-top: 1px;
    }
    .doc-header .dh-left .inst-line-3 {
      font-size: 8px;
      color: #64748b;
    }
    .doc-header .dh-right {
      text-align: right;
    }
    .doc-header .dh-right .doc-badge-title {
      font-size: 11px;
      font-weight: 800;
      color: #0b2e59;
    }
    .doc-header .dh-right .doc-code {
      font-size: 7.5px;
      font-weight: 600;
      color: #64748b;
      margin-top: 1px;
    }
    .doc-header .dh-right .doc-number {
      font-size: 9.5px;
      color: #dc2626;
      margin-top: 2px;
    }
    .doc-header .dh-right .doc-number strong {
      font-family: monospace;
      font-size: 13px;
    }
    .doc-meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 6px;
      font-size: 8.5px;
    }
    .doc-meta-table td {
      padding: 3px 6px;
      border: 1px solid #cbd5e1;
    }
    .doc-meta-table .lbl {
      font-weight: 700;
      color: #475569;
      background: #f8fafc;
      width: 22%;
    }
    .doc-meta-table .val {
      color: #0f172a;
      width: 28%;
    }
    .font-bold { font-weight: 700; }
    .font-mono { font-family: monospace; }
    .text-right { text-align: right; }
    .text-center { text-align: center; }
    .text-primary { color: #0b2e59; }
    .text-success { color: #16a34a; }

    .doc-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 5px;
    }
    .doc-table th {
      background: #0b2e59;
      color: #ffffff;
      padding: 4px 6px;
      font-size: 8.5px;
      font-weight: 700;
      border: 1px solid #0b2e59;
    }
    .doc-table td {
      padding: 3px 6px;
      border: 1px solid #cbd5e1;
      font-size: 8.5px;
    }
    .doc-table td .sub-desc {
      font-size: 7.5px;
      color: #64748b;
      line-height: 1.1;
    }
    .doc-table .tf-total td {
      background: #e0f2fe;
      font-size: 9.5px;
      border-top: 2px solid #0b2e59;
    }
    .doc-table .tf-total .highlight-total {
      color: #0b2e59;
      font-size: 11.5px;
      font-weight: 900;
    }
    .literal-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3px solid #0b2e59;
      padding: 3px 8px;
      border-radius: 3px;
      font-size: 8.5px;
      margin-bottom: 6px;
      display: flex;
      gap: 6px;
    }
    .literal-box .lbl {
      font-weight: 800;
      color: #0b2e59;
      flex-shrink: 0;
    }
    .literal-box .val {
      font-weight: 700;
      color: #1e293b;
      text-transform: uppercase;
      word-break: break-word;
    }
    .doc-signatures {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 6px;
      padding-top: 2px;
    }
    .doc-signatures .sig-col {
      flex: 1;
      text-align: center;
    }
    .doc-signatures .sig-col .sig-space {
      height: 22px;
    }
    .doc-signatures .sig-col .sig-line {
      border-top: 1px solid #334155;
      margin-bottom: 2px;
      width: 82%;
      margin-left: auto;
      margin-right: auto;
    }
    .doc-signatures .sig-col .sig-title {
      font-size: 8px;
      font-weight: 700;
      color: #1e293b;
    }
    .doc-signatures .sig-col .sig-sub {
      font-size: 7px;
      color: #64748b;
    }
    .doc-signatures .sig-col .sig-seal-box {
      border: 2px dashed #0284c7;
      padding: 3px 4px;
      border-radius: 4px;
      color: #0369a1;
      font-size: 7.5px;
      font-weight: 700;
      line-height: 1.25;
    }
    .roc-sheet {
      border-top: 3px solid #16a34a !important;
    }
    .roc-sheet .roc-header {
      border-bottom: 2px solid #16a34a !important;
    }
    .roc-sheet .roc-title-box {
      text-align: right;
    }
    .roc-sheet .roc-title-box .rt-label {
      font-size: 11px;
      font-weight: 800;
      color: #16a34a;
    }
    .roc-sheet .roc-title-box .rt-number {
      font-size: 12.5px;
      font-weight: 900;
      color: #dc2626;
      font-family: monospace;
      margin-top: 1px;
    }
    .roc-sheet .roc-table-info td {
      padding: 4px 6px;
    }
    .roc-sheet .roc-table-info .monto-box {
      display: inline-block;
      background: #dcfce7;
      color: #15803d;
      font-weight: 900;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
    }

    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
      }
      .no-print, .print-banner {
        display: none !important;
      }
      .sheet-wrapper {
        padding: 0 !important;
        display: block !important;
      }
      .recibo-sheet.media-hoja {
        width: 100% !important;
        min-height: auto !important;
        max-height: 138mm !important;
        margin: 0 !important;
        padding: 4mm 6mm !important;
        box-shadow: none !important;
        border: none !important;
        page-break-inside: avoid !important;
      }
    }
  </style>
</head>
<body>

  <div class="print-banner no-print">
    <div>
      <span class="pb-title">CAJA DE SALUD DE CAMINOS Y R.A.</span>
      <span class="pb-badge">${tituloDoc} (MEDIA HOJA)</span>
    </div>
    <div class="pb-actions">
      <button type="button" id="btnImprimirPrincipal" class="btn-action-print" onclick="ejecutarImpresionDirecta()">
        🖨️ IMPRIMIR / GUARDAR COMO PDF
      </button>
      <button type="button" id="btnCerrarVentana" class="btn-action-close" onclick="window.close()">
        ✕ Cerrar
      </button>
    </div>
  </div>

  <div class="sheet-wrapper">
    ${sheetHtml}
  </div>

  <script>
    function ejecutarImpresionDirecta() {
      try {
        window.focus();
        window.print();
      } catch (err) {
        console.error('Error al invocar impresión:', err);
      }
    }

    document.addEventListener('DOMContentLoaded', function() {
      var btnPrint = document.getElementById('btnImprimirPrincipal');
      if (btnPrint) {
        btnPrint.addEventListener('click', function(e) {
          e.preventDefault();
          ejecutarImpresionDirecta();
        });
      }
      var btnClose = document.getElementById('btnCerrarVentana');
      if (btnClose) {
        btnClose.addEventListener('click', function(e) {
          e.preventDefault();
          window.close();
        });
      }
    });

    window.addEventListener('load', function() {
      setTimeout(function() {
        ejecutarImpresionDirecta();
      }, 250);
    });

    // Soporte para acceso directo con teclado (Ctrl + P)
    window.addEventListener('keydown', function(e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        ejecutarImpresionDirecta();
      }
    });
  </script>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
});

module.exports = {
  generarReciboAporte,
  reportarPago,
  emitirReciboOficial,
  obtenerRecibo,
  obtenerReciboPorPlanilla,
  listarRecibosTesoreria,
  descargarExcel,
  descargarPdfOImprimir
};
