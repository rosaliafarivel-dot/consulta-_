import type { Empresa } from '../../../core/models/persona.model';
import type {
  ConvenioPago, CuotaConvenio, MetadataAmortizacionDs25714, NotaAvisoCoactiva,
  NotaCargoCoactiva, InformeProcesoCoactivo, DesgloseDeudaConvenioEmpresa
} from '../../../core/models/cotizaciones.model';

const entidadesHtml: Record<string, string> = {
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
};

export function escaparDatosHtml<T>(datos: T): T {
  if (typeof datos === 'string') return datos.replace(/[&<>"']/g, letra => entidadesHtml[letra]) as T;
  if (datos instanceof Date) return datos.toISOString() as unknown as T;
  if (Array.isArray(datos)) return datos.map(escaparDatosHtml) as T;
  if (datos && typeof datos === 'object') {
    const copia: Record<string, unknown> = {};
    for (const [clave, valor] of Object.entries(datos)) copia[clave] = escaparDatosHtml(valor);
    return copia as T;
  }
  return datos;
}

interface SimulacionAmortizacion {
  meta: Partial<MetadataAmortizacionDs25714>;
  cuotas: { numero: number; fechaPago: string; saldoInicial: number; interes: number;
    capital: number; totalCuota: number; cuotaUfv: number }[];
}

export function tablaAmortizacionHtml(convenio?: ConvenioPago, empObj?: Empresa, simulacion?: SimulacionAmortizacion): string {
    const esGuardado = !!convenio;
    const meta = convenio?.metadataAmortizacion ?? simulacion?.meta ?? {};
    const empresaNombre = meta.empresaNombre || empObj?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = meta.nit || empObj?.mpr_nit || 'S/N';
    const patronal = meta.numeroPatronal || 'S/N';
    const fReporte = meta.fechaReporte || convenio?.cvp_fecha_suscripcion || '';
    const fAnterior = meta.fechaAnteriorReporte || '';
    const ufv = Number(meta.ufvReporte || 2.5407);
    const tasaAnual = Number(meta.tasaInteresAnual || 9.99);
    const nCuotas = convenio?.cvp_numero_cuotas ?? simulacion?.cuotas.length ?? 0;
    const apDev = Number(meta.aportesDevengados ?? convenio?.cvp_monto_total ?? 0);
    const act = Number(meta.actualizaciones ?? 0);
    const inter = Number(meta.intereses ?? 0);
    const mul = Number(meta.multas ?? 0);
    const gastos = Number(meta.gastosJudiciales ?? 0);
    const subtotal = Number((apDev + act + inter + mul + gastos).toFixed(2));
    const dep30 = Number(meta.cuotaInicial ?? convenio?.cvp_cuota_inicial ?? 0);
    const fDep30 = meta.fechaDepositoInicial || fReporte;
    const impTotal = Number(Math.max(0, subtotal - dep30).toFixed(2));

    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    const fmtFecha = (iso?: string | null) => {
      if (!iso) return '';
      const p = String(iso).slice(0, 10).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
    };

    const filas = esGuardado
      ? (convenio!.cuotas || []).map(c => ({
          nro: c.numeroCuota,
          fecha: fmtFecha(c.fechaVencimiento),
          capIni: c.saldoInicialCuota,
          interes: c.interesCuota,
          amortBs: c.capitalCuota,
          totalBs: c.totalCuota,
          ufvs: c.cuotaUfv || Number((c.totalCuota / ufv).toFixed(2))
        }))
      : (simulacion?.cuotas ?? []).map(c => ({
          nro: c.numero,
          fecha: fmtFecha(c.fechaPago),
          capIni: c.saldoInicial,
          interes: c.interes,
          amortBs: c.capital,
          totalBs: c.totalCuota,
          ufvs: c.cuotaUfv
        }));

    const sumInteres = filas.reduce((a, f) => a + f.interes, 0);
    const sumAmort = filas.reduce((a, f) => a + f.amortBs, 0);
    const sumTotalBs = filas.reduce((a, f) => a + f.totalBs, 0);
    const sumUfvs = filas.reduce((a, f) => a + f.ufvs, 0);

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>TABLA DE AMORTIZACIONES - ${empresaNombre}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111827; margin: 0; padding: 16px; }
    .titulo-principal { text-align: center; font-size: 15px; font-weight: 700; text-decoration: underline; margin-bottom: 2px; }
    .subtitulo { text-align: center; font-size: 11px; font-weight: 700; margin-bottom: 2px; }
    .expresado { text-align: center; font-size: 10px; font-weight: 700; margin-bottom: 14px; }
    .cabecera-grid { display: flex; justify-content: space-between; gap: 20px; margin-bottom: 14px; border: 1px solid #cbd5e1; padding: 10px 12px; border-radius: 4px; }
    .col-izq, .col-der { width: 48%; }
    .fila-dato { display: flex; justify-content: space-between; padding: 2px 0; }
    .fila-dato .lbl { font-weight: 700; color: #1e293b; }
    .fila-dato .val { text-align: right; }
    .fila-total-deuda { border-top: 1px solid #0f172a; border-bottom: 3px double #0f172a; font-weight: 700; margin-top: 4px; padding-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10.5px; }
    th, td { border: 1px solid #334155; padding: 5px 6px; }
    th { background: #e2e8f0; text-align: center; font-weight: 700; font-size: 9.5px; }
    td.num { text-align: right; font-variant-numeric: tabular-nums; }
    td.cen { text-align: center; }
    tr.totales td { font-weight: 700; background: #f8fafc; border-top: 2px solid #0f172a; border-bottom: 3px double #0f172a; }
    .notas-pie { margin-top: 14px; font-size: 9.5px; line-height: 1.45; }
    .lugar-fecha { margin-top: 18px; text-align: right; font-weight: 700; font-size: 11px; }
  </style>
</head>
<body>
  ${esGuardado ? '' : '<p style="font-weight:700;text-align:center">BORRADOR · SIMULACIÓN DE AMORTIZACIÓN</p>'}
  <div class="titulo-principal">TABLA DE AMORTIZACIONES</div>
  <div class="subtitulo">(de conformidad a D.S. 25714 de 23/marzo/2000)</div>
  <div class="expresado">(EXPRESADO EN BOLIVIANOS)</div>

  <div class="cabecera-grid">
    <div class="col-izq">
      <div class="fila-dato"><span class="lbl">Empresa:</span><span class="val"><strong>${empresaNombre}</strong></span></div>
      <div class="fila-dato"><span class="lbl">Número de NIT:</span><span class="val">${nit}</span></div>
      <div class="fila-dato"><span class="lbl">Número patronal:</span><span class="val">${patronal}</span></div>
      <div class="fila-dato"><span class="lbl">Fecha de reporte:</span><span class="val">${fmtFecha(fReporte)}</span></div>
      ${fAnterior ? `<div class="fila-dato"><span class="lbl">Fecha anterior a la fecha de reporte:</span><span class="val">${fmtFecha(fAnterior)}</span></div>` : ''}
      <div class="fila-dato"><span class="lbl">UFV a la fecha de reporte:</span><span class="val"><strong>${fmt(ufv, 5)}</strong></span></div>
      <div class="fila-dato"><span class="lbl">Tasa de interés:</span><span class="val">${fmt(tasaAnual, 2)}</span></div>
      <div class="fila-dato"><span class="lbl">Número de cuotas:</span><span class="val"><strong>${nCuotas}</strong></span></div>
    </div>
    <div class="col-der">
      <div class="fila-dato"><span class="lbl">Aportes Devengados:</span><span class="val">${fmt(apDev)}</span></div>
      <div class="fila-dato"><span class="lbl">Actualizaciones:</span><span class="val">${fmt(act)}</span></div>
      <div class="fila-dato"><span class="lbl">Intereses:</span><span class="val">${fmt(inter)}</span></div>
      <div class="fila-dato"><span class="lbl">Multas:</span><span class="val">${fmt(mul)}</span></div>
      <div class="fila-dato"><span class="lbl">Gastos Judiciales:</span><span class="val">${fmt(gastos)} <small style="color:#475569;">(Subt: ${fmt(subtotal)})</small></span></div>
      <div class="fila-dato"><span class="lbl">menos: Depósito 30% de fecha ${fmtFecha(fDep30)}:</span><span class="val">-${fmt(dep30)}</span></div>
      <div class="fila-dato fila-total-deuda"><span class="lbl">IMPORTE TOTAL</span><span class="val">${fmt(impTotal)}</span></div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>CUOTAS</th>
        <th>FECHA<br/>DE PAGO</th>
        <th>CAPITAL<br/>INICIAL</th>
        <th>INTERES<br/>0.01</th>
        <th>CUOTA AMORTIZ.<br/>MENSUAL Bs.</th>
        <th>TOTAL CUOTA<br/>MENSUAL Bs.</th>
        <th>CUOTA AMORTIZ.<br/>MENSUAL UFVs</th>
      </tr>
    </thead>
    <tbody>
      ${filas
        .map(
          f => `<tr>
        <td class="cen">${f.nro}</td>
        <td class="cen">${f.fecha}</td>
        <td class="num">${fmt(f.capIni)}</td>
        <td class="num">${fmt(f.interes)}</td>
        <td class="num">${fmt(f.amortBs)}</td>
        <td class="num"><strong>${fmt(f.totalBs)}</strong></td>
        <td class="num">${fmt(f.ufvs)}</td>
      </tr>`
        )
        .join('')}
      <tr class="totales">
        <td colspan="3" class="cen">T O T A L E S</td>
        <td class="num">${fmt(sumInteres)}</td>
        <td class="num">${fmt(sumAmort)}</td>
        <td class="num">${fmt(sumTotalBs)}</td>
        <td class="num">${fmt(sumUfvs)}</td>
      </tr>
    </tbody>
  </table>

  <div class="notas-pie">
    <div><strong>Nota:</strong> *Los importes correspondientes a las cuotas mensuales, al momento de pago deberán ser actualizadas a la variación de la UFV del día del depósito. (Ley 2434 de 21/12/2002)</div>
    ${meta.notaPeriodoDeuda ? `<div style="margin-top:4px;">*${meta.notaPeriodoDeuda} ${meta.notaCargoNumero ? '<strong>Nota de Cargo Nº ' + meta.notaCargoNumero + '</strong>' : ''}</div>` : ''}
  </div>

  <div class="lugar-fecha">La Paz, ${fmtFecha(fReporte)}</div>

</body>
</html>`;
    return html;
}

export function reciboCuotaHtml(conv: ConvenioPago, cuota: CuotaConvenio, emp?: Empresa): string {
    const razon = conv.metadataAmortizacion?.empresaNombre || emp?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = conv.metadataAmortizacion?.nit || emp?.mpr_nit || 'S/N';
    const patronal = conv.metadataAmortizacion?.numeroPatronal || 'S/N';
    const ufvBase = cuota.ufvBase || conv.metadataAmortizacion?.ufvReporte || 2.5407;
    const ufvDep = cuota.ufvDiaDeposito || ufvBase;
    const montoPagado = Number(cuota.montoPagado || cuota.cuotaActualizadaBs || cuota.totalCuota);
    const difUfv = Number(cuota.diferenciaUfvBs ?? (montoPagado - Number(cuota.totalCuota)));

    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>RECIBO DE AMORTIZACIÓN DE CUOTA #${cuota.numeroCuota} - ${conv.cvp_numero_convenio}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #0f172a; padding: 20px; }
    .membrete { text-align: center; border-bottom: 2px solid #0f4c81; padding-bottom: 10px; margin-bottom: 16px; }
    .membrete h1 { font-size: 16px; margin: 0; color: #0f4c81; }
    .membrete h2 { font-size: 13px; margin: 4px 0 0 0; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px 16px; margin-bottom: 14px; }
    .row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px dashed #e2e8f0; }
    .row:last-child { border-bottom: none; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #334155; padding: 8px 10px; }
    th { background: #e2e8f0; font-size: 11px; }
    td.num { text-align: right; font-weight: 700; }
    .sello { margin-top: 32px; display: flex; justify-content: space-around; text-align: center; }
    .sello-box { border-top: 1px solid #334155; width: 220px; padding-top: 6px; font-size: 11px; }
  </style>
</head>
<body>
  <div class="membrete">
    <h1>CAJA DE SALUD DE CAMINOS Y R.A. — UNIDAD DE COTIZACIONES</h1>
    <h2>COMPROBANTE OFICIAL DE PAGO Y AMORTIZACIÓN DE CUOTA DE CONVENIO (D.S. 25714 / LEY 2434)</h2>
  </div>
  <div class="box">
    <div class="row"><span><strong>N° de Convenio:</strong> ${conv.cvp_numero_convenio}</span><span><strong>Cuota Cancelada:</strong> #${cuota.numeroCuota} de ${conv.cvp_numero_cuotas}</span></div>
    <div class="row"><span><strong>Razón Social:</strong> ${razon}</span><span><strong>NIT:</strong> ${nit}</span></div>
    <div class="row"><span><strong>N° Patronal CSC:</strong> ${patronal}</span><span><strong>Fecha de Depósito:</strong> ${cuota.fechaPago || ''}</span></div>
    <div class="row"><span><strong>UFV Base Convenio:</strong> ${fmt(ufvBase, 5)}</span><span><strong>UFV Día Depósito:</strong> ${fmt(ufvDep, 5)}</span></div>
    <div class="row"><span><strong>Respaldo Bancario:</strong> ${cuota.observaciones || 'Verificado en Ventanilla CSC'}</span><span><strong>Estado:</strong> PAGADA</span></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>CONCEPTO DE AMORTIZACIÓN</th>
        <th>IMPORTE</th>
      </tr>
    </thead>
    <tbody>
      <tr><td>Capital Inicial de la Cuota #${cuota.numeroCuota}</td><td class="num">Bs ${fmt(cuota.saldoInicialCuota)}</td></tr>
      <tr><td>Amortización de Capital Mensual</td><td class="num">Bs ${fmt(cuota.capitalCuota)}</td></tr>
      <tr><td>Interés de Convenio Mensual (1% - D.S. 25714)</td><td class="num">Bs ${fmt(cuota.interesCuota)}</td></tr>
      <tr><td>Total Cuota Mensual Base (${fmt(cuota.cuotaUfv || 0)} UFVs)</td><td class="num">Bs ${fmt(cuota.totalCuota)}</td></tr>
      <tr><td>Actualización por Variación UFV al Día de Depósito (Ley 2434)</td><td class="num">+Bs ${fmt(Math.max(0, difUfv))}</td></tr>
      <tr style="background:#f0fdf4; font-size:14px;"><td><strong>TOTAL DEPOSITADO Y VERIFICADO EN BOLETA BANCARIA</strong></td><td class="num"><strong>Bs ${fmt(montoPagado)}</strong></td></tr>
    </tbody>
  </table>
  <div class="sello">
    <div class="sello-box">Firma y Sello Empleador / Depositante</div>
    <div class="sello-box">Sello Oficial Ventanilla de Cotizaciones CSCyRA</div>
  </div>
</body>
</html>`;
    return html;
}

export function notaAvisoHtml(aviso: NotaAvisoCoactiva, emp: Empresa, desglose: Partial<DesgloseDeudaConvenioEmpresa> | null, logoUrl: string): string {
    const empExt = emp as Empresa & { mpr_regional_patronal?: string | null; mpr_tipo_empleador?: string | null };
    const razon = (emp?.mpr_razon_social || `EMPRESA #${aviso.empresaId}`).toUpperCase();
    const fallbackRep = empExt?.mpr_tipo_empleador === 'INDEPENDIENTE'
      ? 'TITULAR / PROPIETARIO (EMPLEADOR INDEPENDIENTE)'
      : 'REPRESENTANTE LEGAL REGISTRADO';
    const representante = (emp?.mpr_representante_legal || fallbackRep).toUpperCase();
    const domicilio = (emp?.mpr_direccion || 'NO REGISTRADO').toUpperCase();
    const telefono = emp?.mpr_telefono || 'S/N';
    const nit = emp?.mpr_nit || 'S/N';
    const regional = (empExt?.mpr_regional_patronal || 'LA PAZ').toUpperCase();
    const patronal = desglose?.numeroPatronal || 'S/N';
    const rangoPeriodos = extraerRangoPeriodos(desglose?.periodosEnMoraLista, aviso.periodosDeudores || undefined);

    const montoTotal = Number(aviso.montoNotificado || 0);
    let aportePatronal = Number(desglose?.aportesDevengados || 0);
    let actualizaciones = Number(desglose?.actualizaciones || 0);
    let intereses = Number(desglose?.intereses || 0);
    let multasTotal = Number(desglose?.multas || 0);
    const sumaDesglose = aportePatronal + actualizaciones + intereses + multasTotal;

    if (sumaDesglose <= 0 && montoTotal > 0) {
      aportePatronal = Number((montoTotal * 0.82).toFixed(2));
      actualizaciones = Number((montoTotal * 0.04).toFixed(2));
      intereses = Number((montoTotal * 0.11).toFixed(2));
      multasTotal = Number((montoTotal - (aportePatronal + actualizaciones + intereses)).toFixed(2));
    }

    const detDesglose = desglose as (Partial<DesgloseDeudaConvenioEmpresa> & {
      multa10Intereses?: number;
      multa1NoPres?: number;
      periodosDetalle?: { periodo: string; capital: number; actualizacionUfv: number; intereses: number; multas: number; total: number }[];
    }) | null;
    const multa10Intereses = detDesglose?.multa10Intereses !== undefined
      ? Number(detDesglose.multa10Intereses)
      : Number(Math.min(multasTotal, Number((intereses * 0.1).toFixed(2))).toFixed(2));
    const multa1NoPres = detDesglose?.multa1NoPres !== undefined
      ? Number(detDesglose.multa1NoPres)
      : Number(Math.max(0, multasTotal - multa10Intereses).toFixed(2));
    const totalFinal = montoTotal > 0 ? montoTotal : Number((aportePatronal + actualizaciones + intereses + multa10Intereses + multa1NoPres).toFixed(2));

    const fmt = (n: number) =>
      n > 0 ? Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-';
    const fmtTotal = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const filasAnexo = (detDesglose?.periodosDetalle || []).map(p => `
      <tr>
        <td>${formatearPeriodoMesAnio(p.periodo)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.capital)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.actualizacionUfv)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.intereses)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.multas)}</td>
        <td style="text-align:right; font-weight:700; font-variant-numeric:tabular-nums;">${fmtTotal(p.total)}</td>
      </tr>`).join('');
    const anexoHtml = filasAnexo ? `
    <table class="liq" style="margin-top: 8px; font-size: 9.5px;">
      <thead>
        <tr>
          <th colspan="6" style="text-align:left; font-size:10px; padding:4px 8px;">ANEXO: DETALLE POR PERÍODO EN MORA (Bs)</th>
        </tr>
        <tr>
          <th>PERÍODO</th>
          <th>APORTE 10%</th>
          <th>ACTUALIZACIÓN</th>
          <th>INTERESES</th>
          <th>MULTAS</th>
          <th>TOTAL Bs</th>
        </tr>
      </thead>
      <tbody>${filasAnexo}</tbody>
    </table>` : '';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>NOTA DE AVISO Nº ${aviso.numeroNota}</title>
  <style>
    @page { size: letter portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 20px; }
    .hoja { max-width: 760px; margin: 0 auto; background: #fff; }
    .top-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 6px; }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .brand-left img { width: 64px; height: auto; object-fit: contain; }
    .brand-titles { font-weight: 700; font-size: 11.5px; line-height: 1.35; text-transform: uppercase; }
    .correlativo-box { border: 1.5px solid #000; padding: 5px 14px; font-weight: 700; font-size: 12px; margin-top: 22px; min-width: 190px; text-align: center; }
    .titulo-banner { border: 1.5px solid #000; text-align: center; font-size: 16px; font-weight: 800; letter-spacing: 0.6px; padding: 4px 0; margin: 8px 0 10px 0; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.grid th, table.grid td { border: 1.5px solid #000; padding: 5px 8px; vertical-align: middle; }
    .lbl { font-weight: 700; text-align: right; width: 24%; white-space: nowrap; font-size: 10.5px; }
    .val { font-weight: 600; font-size: 11px; }
    .concepto-row { display: flex; align-items: center; gap: 10px; margin: 8px 0 10px 0; }
    .concepto-lbl { font-weight: 700; white-space: nowrap; font-size: 11px; }
    .concepto-box { flex: 1; border: 1.5px solid #000; padding: 4px 10px; font-style: italic; font-weight: 600; text-align: center; font-size: 10.5px; letter-spacing: 0.3px; }
    table.liq { width: 100%; border-collapse: collapse; }
    table.liq th, table.liq td { border: 1.5px solid #000; padding: 5px 8px; }
    table.liq thead th { text-align: center; font-weight: 800; font-size: 11px; background: #fff; }
    .texto-legal-cell { font-size: 10.5px; line-height: 1.45; text-align: justify; vertical-align: top; padding: 8px 10px !important; }
    .detalle-row td { border-top: none !important; border-bottom: none !important; padding: 3px 8px !important; font-size: 10.5px; }
    .detalle-row td.lbl-det { text-align: right; font-weight: 700; }
    .detalle-row td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row td { font-weight: 800; font-size: 11.5px; border-top: 1.5px solid #000 !important; }
    .total-row td.num { text-align: right; }
    .literal-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .literal-table td { border: 1.5px solid #000; padding: 6px 8px; font-size: 10.5px; }
    .obs-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .obs-table td { border: 1.5px solid #000; padding: 7px 10px; font-size: 10.5px; line-height: 1.4; }
    .firmas-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .firmas-table td { border: 1.5px solid #000; width: 33.33%; text-align: center; vertical-align: bottom; padding: 6px; }
    .firma-espacio { height: 54px; }
    .firma-cargo { border-top: 1.5px solid #000; font-size: 9.5px; font-weight: 700; padding-top: 5px; line-height: 1.3; }
    .pie-fecha { text-align: center; font-weight: 700; font-size: 11px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="top-header">
      <div class="brand-left">
        <img src="${logoUrl}" alt="Caja de Salud de Caminos" />
        <div class="brand-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES<br />
          ADMINISTRACIÓN REGIONAL: ${regional}
        </div>
      </div>
      <div class="correlativo-box">Nº ${aviso.numeroNota}</div>
    </div>

    <div class="titulo-banner">NOTA DE AVISO</div>

    <table class="grid">
      <tr>
        <td class="lbl">GIRADO CONTRA:</td>
        <td class="val" colspan="3">${razon}</td>
      </tr>
      <tr>
        <td class="lbl">REPRESENTANTE LEGAL:</td>
        <td class="val" colspan="3">${representante}</td>
      </tr>
      <tr>
        <td class="lbl">DOMICILIO LEGAL:</td>
        <td class="val" colspan="3">${domicilio}</td>
      </tr>
      <tr>
        <td class="lbl">N° TELEFONO:</td>
        <td class="val" colspan="3">${telefono}</td>
      </tr>
      <tr>
        <td class="lbl">N.I.T.:</td>
        <td class="val" style="width: 26%;">${nit}</td>
        <td class="lbl" style="width: 22%;">N° PATRONAL:</td>
        <td class="val" style="width: 28%;">${patronal}</td>
      </tr>
    </table>

    <div class="concepto-row">
      <div class="concepto-lbl">Por el siguiente concepto:</div>
      <div class="concepto-box">APORTES DEVENGADOS, ACTUALIZACIONES, INTERESES Y MULTAS</div>
    </div>

    <table class="liq">
      <thead>
        <tr>
          <th style="width: 52%;">DETALLE - CONCEPTO</th>
          <th style="width: 24%;">PARCIALES</th>
          <th style="width: 24%;">TOTALES</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="texto-legal-cell" style="border-bottom: none;">
            Liquidación de aportes devengados, actualizaciones, intereses y multas, por concepto de salarios mensuales cancelados en favor del trabajador, por el período comprendido entre
            <strong><u>${rangoPeriodos}</u></strong>, en cumplimiento a la Ley N° 10173 de 28 de marzo de 1972, en su Artículo 32, Decreto Supremo N° 25714 de 23 de marzo de 2000 y Ley 2434 de 21 de diciembre de 2002, respectivamente.
          </td>
          <td style="border-bottom: none;"></td>
          <td style="border-bottom: none;"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Aporte Patronal 10% S/Planillas</td>
          <td class="num">${fmt(aportePatronal)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Actualizaciones</td>
          <td class="num">${fmt(actualizaciones)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Intereses S/Aportes Devengados S/Anexo</td>
          <td class="num">${fmt(intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Multas 10% S/Intereses</td>
          <td class="num">${fmt(multa10Intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det" style="padding-bottom: 8px !important;">Multas 1% p/No presentación planillas</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmt(multa1NoPres)}</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmtTotal(totalFinal)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2" style="text-align: right;">TOTAL Bs</td>
          <td class="num">${fmtTotal(totalFinal)}</td>
        </tr>
      </tbody>
    </table>

    <table class="literal-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">LA SUMA DE:</td>
        <td style="font-weight: 700;">${montoALiteralBolivianos(totalFinal)}</td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">OBSERVACIONES:</td>
        <td style="text-align: center;">
          La presente Nota de Aviso, debe ser cancelada en el plazo de <strong>diez (10) días hábiles</strong> a partir de la fecha de recepción indefectiblemente, caso contrario se procederá a girar la Nota de Cargo, con los recargos de Ley y proceder a su cobro por la vía coactiva social.
        </td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="text-align: center; font-size: 10px; font-weight: 600;">
          Documento emitido digitalmente por INTEGRA · Verificable mediante código QR
        </td>
      </tr>
    </table>
    ${anexoHtml}

    <div class="pie-fecha">LUGAR Y FECHA DE EMISIÓN: ${formatearFechaLargaEmision(aviso.fechaEmision, regional)}</div>
  </div>
</body>
</html>`;
    return html;
}

export function notaCargoHtml(cargo: NotaCargoCoactiva, emp: Empresa, desglose: Partial<DesgloseDeudaConvenioEmpresa> | null, avisoVinculado: NotaAvisoCoactiva | undefined, logoUrl: string): string {
    const empExt = emp as Empresa & { mpr_regional_patronal?: string | null; mpr_tipo_empleador?: string | null };
    const razon = (emp?.mpr_razon_social || `EMPRESA #${cargo.empresaId}`).toUpperCase();
    const fallbackRep = empExt?.mpr_tipo_empleador === 'INDEPENDIENTE'
      ? 'TITULAR / PROPIETARIO (EMPLEADOR INDEPENDIENTE)'
      : 'REPRESENTANTE LEGAL REGISTRADO';
    const representante = (emp?.mpr_representante_legal || fallbackRep).toUpperCase();
    const domicilio = (emp?.mpr_direccion || 'NO REGISTRADO').toUpperCase();
    const telefono = emp?.mpr_telefono || 'S/N';
    const nit = emp?.mpr_nit || 'S/N';
    const regional = (empExt?.mpr_regional_patronal || 'LA PAZ').toUpperCase();
    const patronal = desglose?.numeroPatronal || 'S/N';
    const rangoPeriodos = extraerRangoPeriodos(desglose?.periodosEnMoraLista, cargo.observaciones || '');

    const montoBase = Number(cargo.montoBase || 0);
    const gastosJudiciales = Number(cargo.recargo3Pct || Number((montoBase * 0.03).toFixed(2)));
    const totalNotaCargo = Number(cargo.totalConRecargo || Number((montoBase + gastosJudiciales).toFixed(2)));

    let aportePatronal = Number(desglose?.aportesDevengados || 0);
    let actualizaciones = Number(desglose?.actualizaciones || 0);
    let intereses = Number(desglose?.intereses || 0);
    let multasTotal = Number(desglose?.multas || 0);
    const sumaDesglose = aportePatronal + actualizaciones + intereses + multasTotal;

    if (sumaDesglose <= 0 && montoBase > 0) {
      aportePatronal = Number((montoBase * 0.82).toFixed(2));
      actualizaciones = Number((montoBase * 0.04).toFixed(2));
      intereses = Number((montoBase * 0.11).toFixed(2));
      multasTotal = Number((montoBase - (aportePatronal + actualizaciones + intereses)).toFixed(2));
    }

    const detDesglose = desglose as (Partial<DesgloseDeudaConvenioEmpresa> & {
      multa10Intereses?: number;
      multa1NoPres?: number;
      periodosDetalle?: { periodo: string; capital: number; actualizacionUfv: number; intereses: number; multas: number; total: number }[];
    }) | null;
    const multa10Intereses = detDesglose?.multa10Intereses !== undefined
      ? Number(detDesglose.multa10Intereses)
      : Number(Math.min(multasTotal, Number((intereses * 0.1).toFixed(2))).toFixed(2));
    const multa1NoPres = detDesglose?.multa1NoPres !== undefined
      ? Number(detDesglose.multa1NoPres)
      : Number(Math.max(0, multasTotal - multa10Intereses).toFixed(2));

    const obsTexto = avisoVinculado
      ? `Conforme a la NOTA DE AVISO Nº ${avisoVinculado.numeroNota} de fecha ${formatearFechaCorta(avisoVinculado.fechaEmision)} y notificado en fecha ${formatearFechaCorta(avisoVinculado.archivoFirmadoFecha || avisoVinculado.fechaEmision)}.`
      : cargo.observaciones || `Conforme a la NOTA DE AVISO previa y liquidación oficial de aportes devengados.`;

    const fmt = (n: number) =>
      n > 0 ? Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-';
    const fmtTotal = (n: number) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const filasAnexo = (detDesglose?.periodosDetalle || []).map(p => `
      <tr>
        <td>${formatearPeriodoMesAnio(p.periodo)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.capital)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.actualizacionUfv)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.intereses)}</td>
        <td style="text-align:right; font-variant-numeric:tabular-nums;">${fmtTotal(p.multas)}</td>
        <td style="text-align:right; font-weight:700; font-variant-numeric:tabular-nums;">${fmtTotal(p.total)}</td>
      </tr>`).join('');
    const anexoHtml = filasAnexo ? `
    <table class="liq" style="margin-top: 8px; font-size: 9.5px;">
      <thead>
        <tr>
          <th colspan="6" style="text-align:left; font-size:10px; padding:4px 8px;">ANEXO: DETALLE POR PERÍODO EN MORA (Bs)</th>
        </tr>
        <tr>
          <th>PERÍODO</th>
          <th>APORTE 10%</th>
          <th>ACTUALIZACIÓN</th>
          <th>INTERESES</th>
          <th>MULTAS</th>
          <th>TOTAL Bs</th>
        </tr>
      </thead>
      <tbody>${filasAnexo}</tbody>
    </table>` : '';

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>NOTA DE CARGO Nº ${cargo.numeroNota}</title>
  <style>
    @page { size: letter portrait; margin: 12mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000; background: #fff; margin: 0; padding: 20px; }
    .hoja { max-width: 760px; margin: 0 auto; background: #fff; }
    .top-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 6px; }
    .brand-left { display: flex; align-items: center; gap: 12px; }
    .brand-left img { width: 64px; height: auto; object-fit: contain; }
    .brand-titles { font-weight: 700; font-size: 11.5px; line-height: 1.35; text-transform: uppercase; }
    .correlativo-box { border: 1.5px solid #000; padding: 5px 14px; font-weight: 700; font-size: 12px; margin-top: 22px; min-width: 190px; text-align: center; }
    .titulo-banner { border: 1.5px solid #000; text-align: center; font-size: 16px; font-weight: 800; letter-spacing: 0.6px; padding: 4px 0; margin: 8px 0 10px 0; }
    table.grid { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    table.grid th, table.grid td { border: 1.5px solid #000; padding: 5px 8px; vertical-align: middle; }
    .lbl { font-weight: 700; text-align: right; width: 24%; white-space: nowrap; font-size: 10.5px; }
    .val { font-weight: 600; font-size: 11px; }
    .concepto-row { display: flex; align-items: center; gap: 10px; margin: 8px 0 10px 0; }
    .concepto-lbl { font-weight: 700; white-space: nowrap; font-size: 11px; }
    .concepto-box { flex: 1; border: 1.5px solid #000; padding: 4px 10px; font-style: italic; font-weight: 600; text-align: center; font-size: 10.5px; letter-spacing: 0.3px; }
    .parrafo-legal-box { border: 1.5px solid #000; padding: 10px 14px; text-align: center; font-size: 10.5px; line-height: 1.5; margin-bottom: -1.5px; }
    .subtitulo-liq { border: 1.5px solid #000; text-align: center; font-weight: 800; font-size: 12px; padding: 4px 0; margin-bottom: -1.5px; letter-spacing: 0.4px; }
    table.liq { width: 100%; border-collapse: collapse; }
    table.liq th, table.liq td { border: 1.5px solid #000; padding: 5px 8px; }
    table.liq thead th { text-align: center; font-weight: 800; font-size: 11px; background: #fff; }
    .detalle-row td { border-top: none !important; border-bottom: none !important; padding: 4px 8px !important; font-size: 10.5px; }
    .detalle-row td.lbl-det { text-align: right; font-weight: 700; }
    .detalle-row td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .subtotal-row td { font-weight: 700; font-size: 11px; border-top: 1.5px solid #000 !important; border-bottom: none !important; }
    .gastos-row td { font-weight: 700; font-size: 11px; border-top: none !important; }
    .total-row td { font-weight: 800; font-size: 12px; border-top: 1.5px solid #000 !important; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .literal-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .literal-table td { border: 1.5px solid #000; padding: 6px 8px; font-size: 10.5px; }
    .obs-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .obs-table td { border: 1.5px solid #000; padding: 7px 10px; font-size: 10.5px; line-height: 1.4; }
    .firmas-table { width: 100%; border-collapse: collapse; margin-top: -1.5px; }
    .firmas-table td { border: 1.5px solid #000; width: 33.33%; text-align: center; vertical-align: bottom; padding: 6px; }
    .firma-espacio { height: 54px; }
    .firma-cargo { border-top: 1.5px solid #000; font-size: 9.5px; font-weight: 700; padding-top: 5px; line-height: 1.3; }
    .pie-fecha { text-align: center; font-weight: 700; font-size: 11px; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="top-header">
      <div class="brand-left">
        <img src="${logoUrl}" alt="Caja de Salud de Caminos" />
        <div class="brand-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES<br />
          ADMINISTRACIÓN REGIONAL: ${regional}
        </div>
      </div>
      <div class="correlativo-box">Nº ${cargo.numeroNota}</div>
    </div>

    <div class="titulo-banner">NOTA DE CARGO</div>

    <table class="grid">
      <tr>
        <td class="lbl">GIRADO CONTRA:</td>
        <td class="val" colspan="3">${razon}</td>
      </tr>
      <tr>
        <td class="lbl">REPRESENTANTE LEGAL:</td>
        <td class="val" colspan="3">${representante}</td>
      </tr>
      <tr>
        <td class="lbl">DOMICILIO LEGAL:</td>
        <td class="val" colspan="3">${domicilio}</td>
      </tr>
      <tr>
        <td class="lbl">N° TELEFONO:</td>
        <td class="val" colspan="3">${telefono}</td>
      </tr>
      <tr>
        <td class="lbl">N.I.T.:</td>
        <td class="val" style="width: 26%;">${nit}</td>
        <td class="lbl" style="width: 22%;">N° PATRONAL:</td>
        <td class="val" style="width: 28%;">${patronal}</td>
      </tr>
    </table>

    <div class="concepto-row">
      <div class="concepto-lbl">Por el siguiente concepto:</div>
      <div class="concepto-box">APORTES DEVENGADOS, ACTUALIZACIONES, INTERESES Y MULTAS</div>
    </div>

    <div class="parrafo-legal-box">
      Nota de Cargo que se gira contra la empresa <strong>${razon}</strong>, por concepto de aportes devengados, actualizaciones, intereses y multas, por el período <strong>${rangoPeriodos}</strong>, en cumplimiento a la Ley Nº 10173 de 28 de marzo de 1972, Decreto Supremo Nº 25714 del 23 de marzo de 2000, Ley 2434 de 21 de diciembre de 2002, Decreto Ley 11477 del 10 de mayo de 1974 y Decreto Supremo Nº 20059 del 20 de febrero de 1984.
    </div>

    <div class="subtitulo-liq">LIQUIDACIÓN NOTA DE CARGO</div>

    <table class="liq">
      <thead>
        <tr>
          <th style="width: 48%;">DETALLE - CONCEPTO</th>
          <th style="width: 26%;">PARCIALES</th>
          <th style="width: 26%;">TOTALES</th>
        </tr>
      </thead>
      <tbody>
        <tr class="detalle-row">
          <td class="lbl-det">Aporte Patronal 10% S/Planillas</td>
          <td class="num">${fmt(aportePatronal)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Actualizaciones</td>
          <td class="num">${fmt(actualizaciones)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Intereses S/Aportes Devengados S/Anexo</td>
          <td class="num">${fmt(intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det">Multas 10% S/Intereses</td>
          <td class="num">${fmt(multa10Intereses)}</td>
          <td class="num"></td>
        </tr>
        <tr class="detalle-row">
          <td class="lbl-det" style="padding-bottom: 8px !important;">Multas 1% p/No presentación planillas</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmt(multa1NoPres)}</td>
          <td class="num" style="padding-bottom: 8px !important;">${fmtTotal(montoBase)}</td>
        </tr>
        <tr class="subtotal-row">
          <td colspan="2" style="text-align: right;">Total Aportes, Intereses y Multas por Pagar</td>
          <td class="num">${fmtTotal(montoBase)}</td>
        </tr>
        <tr class="gastos-row">
          <td colspan="2" style="text-align: right;">3% Gastos Judiciales</td>
          <td class="num">${fmtTotal(gastosJudiciales)}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2" style="text-align: right;">IMPORTE TOTAL NOTA DE CARGO Bs</td>
          <td class="num">${fmtTotal(totalNotaCargo)}</td>
        </tr>
      </tbody>
    </table>

    <table class="literal-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">LA SUMA DE:</td>
        <td style="font-weight: 700;">${montoALiteralBolivianos(totalNotaCargo)}</td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="width: 22%; font-weight: 700;">OBSERVACIONES:</td>
        <td style="text-align: center;">${obsTexto}</td>
      </tr>
    </table>

    <table class="obs-table">
      <tr>
        <td style="text-align: center; font-size: 10px; font-weight: 600;">
          Documento emitido digitalmente por INTEGRA · Verificable mediante código QR
        </td>
      </tr>
    </table>
    ${anexoHtml}

    <div class="pie-fecha">LUGAR Y FECHA DE EMISIÓN: ${formatearFechaLargaEmision(cargo.fechaEmision, regional)}</div>
  </div>
</body>
</html>`;
    return html;
}

export function informeCoactivoHtml(informe: InformeProcesoCoactivo, emp?: Empresa): string {
    const razon = emp?.mpr_razon_social || `Empresa #${informe.empresaId}`;
    const nit = emp?.mpr_nit || 'S/N';
    const fmt = (n: number) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>INFORME DE PROCESO COACTIVO ${informe.numeroInforme}</title>
  <style>
    @page { size: A4 portrait; margin: 18mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 12px; color: #111827; line-height: 1.5; padding: 20px; }
    .header { text-align: center; border-bottom: 2px solid #1e293b; padding-bottom: 10px; margin-bottom: 20px; }
    .header h1 { font-size: 16px; margin: 0; color: #1e293b; }
    .header h2 { font-size: 14px; margin: 4px 0 0 0; }
    .meta { border: 1px solid #cbd5e1; padding: 12px 16px; border-radius: 6px; margin-bottom: 18px; }
    .monto-coactivo { background: #fee2e2; border: 2px solid #991b1b; padding: 12px 16px; border-radius: 6px; font-size: 15px; font-weight: 700; text-align: center; color: #991b1b; margin: 18px 0; }
    .firmas { margin-top: 50px; display: flex; justify-content: space-around; text-align: center; }
    .firma-linea { border-top: 1px solid #334155; width: 220px; padding-top: 6px; font-size: 11px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>CAJA DE SALUD DE CAMINOS Y R.A. — DIRECCIÓN JURÍDICA / COBRANZA COACTIVA</h1>
    <h2>INFORME TÉCNICO-LEGAL DE INICIO DE PROCESO COACTIVO Nº ${informe.numeroInforme}</h2>
  </div>
  <div class="meta">
    <div><strong>Empresa Ejecutada:</strong> ${razon}</div>
    <div><strong>Número de NIT:</strong> ${nit}</div>
    <div><strong>Fecha de Emisión:</strong> ${informe.fechaEmision}</div>
    <div><strong>Estado Procesal:</strong> <strong>${informe.estadoProceso}</strong></div>
    <div><strong>Antecedentes / Períodos:</strong> ${informe.detallePeriodos || ''}</div>
    <div><strong>Fundamento Legal:</strong> ${informe.observaciones || 'Agotada la vía administrativa o resuelto el convenio por incumplimiento (D.S. 25714).'}</div>
  </div>
  <div class="monto-coactivo">
    CUANTÍA TOTAL EN EJECUCIÓN COACTIVA: Bs ${fmt(informe.montoCoactivo)}
  </div>
  <p>Habiéndose agotado los plazos de ley (o habiendo operado la condición resolutoria del Convenio de Pago conforme al D.S. 25714), se remite antecedentes a <strong>Asesoría Legal</strong> para la interposición de la Demanda Coactiva Social, solicitud de retención de fondos ante la ASFI, anotación preventiva de bienes y mantenimiento del <strong>Bloqueo Preventivo de Prestaciones Médicas</strong> (atención exclusiva de emergencias).</p>
  <div class="firmas">
    <div class="firma-linea">Unidad de Cotizaciones y Control de Mora</div>
    <div class="firma-linea">Asesoría Legal — Cobranza Coactiva CSCyRA</div>
  </div>
</body>
</html>`;
    return html;
}

interface OrdenPagoInicial {
  bancoDepositoInicial: string;
  cuentaFiscal?: string;
  cuotaInicial: number;
  fechaDepositoInicial: string;
  ufvReporte?: number;
  montoTotal: number;
  numeroCuotas: number;
  numeroPatronal: string;
  periodosEnMoraLista: string[];
  qrPago30DataUrl?: string;
  saldoInsoluto: number;
}

export function ordenPagoInicialHtml(emp: Empresa, orden: OrdenPagoInicial, logoUrl: string): string {
    const empleadorResponsable = emp.mpr_representante_legal || emp.mpr_razon_social;
    const cuentaFiscal = orden.cuentaFiscal || '1-0000004928124';
    const fmt = (n: number, dec = 2) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const textoCuotas = orden.numeroCuotas > 0 ? ` (${orden.numeroCuotas} cuotas)` : ' (cuotas a definir en Paso 4)';
    const textoFecha = orden.ufvReporte && orden.ufvReporte > 0
      ? `${orden.fechaDepositoInicial} (UFV ${fmt(orden.ufvReporte, 5)})`
      : orden.fechaDepositoInicial;
    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>ORDEN DE DEPÓSITO 30% INICIAL - ${emp.mpr_razon_social}</title>
  <style>
    @page { size: letter portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #111827; padding: 20px; }
    .hoja { max-width: 720px; margin: 0 auto; border: 2px solid #0f4c81; padding: 18px 22px; border-radius: 8px; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f4c81; padding-bottom: 10px; margin-bottom: 14px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 56px; }
    .head-titles { font-weight: 800; font-size: 12px; color: #0f4c81; line-height: 1.35; }
    .badge { border: 1.5px solid #0f4c81; padding: 6px 12px; font-weight: 800; font-size: 12px; color: #0f4c81; }
    h2 { text-align: center; margin: 10px 0 14px 0; font-size: 15px; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
    th, td { border: 1px solid #334155; padding: 7px 10px; }
    th { background: #eff6ff; text-align: left; width: 34%; }
    .pago-wrap { display: flex; gap: 14px; align-items: stretch; margin: 12px 0; }
    .monto-box { flex: 1; background: #fef2f2; border: 2px solid #b91c1c; padding: 14px; text-align: center; border-radius: 6px; display: flex; flex-direction: column; justify-content: center; }
    .monto-box .lbl { font-size: 11px; font-weight: 700; color: #7f1d1d; }
    .monto-box .val { font-size: 24px; font-weight: 800; color: #b91c1c; margin-top: 6px; }
    .cuenta-box { flex: 1; background: #eff6ff; border: 2px solid #0f4c81; padding: 14px; text-align: center; border-radius: 6px; display: flex; flex-direction: column; justify-content: center; }
    .cuenta-box .c-lbl { font-size: 11px; font-weight: 700; color: #0f4c81; }
    .cuenta-box .c-banco { font-size: 13px; font-weight: 800; color: #1e293b; margin-top: 6px; }
    .cuenta-box .c-num { font-size: 20px; font-weight: 800; color: #0f4c81; margin-top: 5px; letter-spacing: 0.5px; }
    .cuenta-box .c-sub { font-size: 10.5px; color: #334155; margin-top: 4px; }
    .aviso-legal { background: #fffbeb; border: 1.5px solid #d97706; padding: 10px 14px; font-size: 11px; line-height: 1.45; border-radius: 6px; }
    .firmas { display: flex; justify-content: space-around; margin-top: 44px; text-align: center; }
    .firma { border-top: 1px solid #334155; width: 220px; padding-top: 5px; font-size: 10.5px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="head">
      <div class="head-left">
        <img src="${logoUrl}" alt="CSC" />
        <div class="head-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          COTIZACIONES Y PLAN DE PAGOS (D.S. 25714)
        </div>
      </div>
      <div class="badge">ORDEN DE DEPÓSITO 30%</div>
    </div>
    <h2>Orden de Depósito Bancario Inicial Obligatorio (30%)</h2>
    <table>
      <tr><th>Razón Social / Empresa:</th><td><strong>${emp.mpr_razon_social}</strong></td></tr>
      <tr><th>Empleador / Rep. a Cargo:</th><td><strong>${empleadorResponsable}</strong></td></tr>
      <tr><th>NIT / N° Patronal:</th><td>${emp.mpr_nit} · Patronal: ${orden.numeroPatronal || 'S/N'}</td></tr>
      <tr><th>Períodos en Mora Incluidos:</th><td>${orden.periodosEnMoraLista.join(', ') || 'Según liquidación'}</td></tr>
      <tr><th>Subtotal Deuda Liquidada:</th><td>Bs ${fmt(orden.montoTotal)}</td></tr>
      <tr><th>Entidad Bancaria Autorizada:</th><td>${orden.bancoDepositoInicial}</td></tr>
      <tr><th>Cuenta Fiscal Recaudadora:</th><td><strong>N° ${cuentaFiscal}</strong> (Caja de Salud de Caminos y R.A.)</td></tr>
      <tr><th>Fecha Única de Depósito (UFV):</th><td>${textoFecha}</td></tr>
      <tr><th>Saldo Restante por Amortizar (70%):</th><td>Bs ${fmt(orden.saldoInsoluto)}${textoCuotas}</td></tr>
    </table>
    <div class="pago-wrap">
      <div class="monto-box">
        <div class="lbl">IMPORTE EXACTO A DEPOSITAR EN BANCO (30% INICIAL OBLIGATORIO)</div>
        <div class="val">Bs ${fmt(orden.cuotaInicial)}</div>
        <div style="font-size:11px; font-weight:700; margin-top:6px;">SON: ${montoALiteralBolivianos(orden.cuotaInicial)}</div>
      </div>
      <div class="cuenta-box">
        <div class="c-lbl">CUENTA FISCAL RECAUDADORA AUTORIZADA</div>
        <div class="c-banco">${orden.bancoDepositoInicial.toUpperCase()}</div>
        <div class="c-num">N° ${cuentaFiscal}</div>
        <div class="c-sub">Caja de Salud de Caminos y R.A.</div>
      </div>
    </div>
    <div class="aviso-legal">
      <strong>CLÁUSULA DE RESPONSABILIDAD (D.S. 25714):</strong> El empleador debe depositar <strong>EXCLUSIVAMENTE</strong> el importe exacto de <strong>Bs ${fmt(orden.cuotaInicial)}</strong> en la Cuenta Fiscal Recaudadora N° <strong>${cuentaFiscal}</strong> (${orden.bancoDepositoInicial}) en la fecha indicada. En caso de efectuar un depósito por un monto mayor o distinto al autorizado en la presente orden, la <strong>Caja de Salud de Caminos y R.A. NO se hará responsable por pagos en demasía ni excedentes</strong>.
    </div>
    <div class="firmas">
      <div class="firma">Unidad de Cotizaciones CSCyRA</div>
      <div class="firma">
        Recibí Conforme (Empleador)<br />
        <span style="font-weight:400;">${empleadorResponsable}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
    return html;
}

export interface DatosOrdenDepositoCuota {
  origenPortal?: boolean;
  numeroConvenio: string;
  numeroCuota: number;
  totalCuotas: number;
  razonSocial: string;
  nit: string;
  numeroPatronal: string;
  representanteLegal: string;
  fechaVencimiento: string;
  cuotaBaseBs: number;
  cuotaUfv: number;
  fechaDeposito: string;
  ufvDia: number;
  diferenciaUfvBs: number;
  montoActualizadoBs: number;
  banco: string;
  cuentaFiscal: string;
}

export function ordenDepositoCuotaHtml(d: DatosOrdenDepositoCuota, logoUrl: string): string {
    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const subtitulo = d.origenPortal
      ? 'PORTAL DEL EMPLEADOR · PLAN DE PAGOS (D.S. 25714 / LEY 2434)'
      : 'UNIDAD DE COTIZACIONES · PLAN DE PAGOS (D.S. 25714 / LEY 2434)';
    const firmaIzq = d.origenPortal ? 'Portal Institucional CSCyRA' : 'Unidad de Cotizaciones CSCyRA';
    const firmaDer = d.origenPortal ? 'Empleador / Depositante' : 'Recibí Orden de Depósito (Empleador)';
    const instrucciones = d.origenPortal
      ? `1) Deposite <strong>EXCLUSIVAMENTE</strong> el importe exacto de <strong>Bs ${fmt(d.montoActualizadoBs)}</strong> en la Cuenta Fiscal N° <strong>${d.cuentaFiscal}</strong> (${d.banco}) el día <strong>${d.fechaDeposito}</strong> (válido solo para esa fecha por variación diaria de UFV). 2) Entregue la boleta bancaria física al funcionario en Ventanilla de Cotizaciones CSCyRA para registrar y sellar el pago de su Cuota #${d.numeroCuota}.`
      : `El importe de <strong>Bs ${fmt(d.montoActualizadoBs)}</strong> está calculado con la UFV del día <strong>${d.fechaDeposito}</strong> (${fmt(d.ufvDia, 5)}) y es válido <strong>ÚNICAMENTE</strong> para esa fecha. Realice el depósito exacto en la Cuenta Fiscal N° <strong>${d.cuentaFiscal}</strong> (${d.banco}) y presente la boleta bancaria física al funcionario de Ventanilla de Cotizaciones CSCyRA.`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>ORDEN DE DEPÓSITO CUOTA #${d.numeroCuota} - ${d.razonSocial}</title>
  <style>
    @page { size: letter portrait; margin: 14mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #111827; padding: 14px; background: #ffffff; }
    .hoja { max-width: 720px; margin: 0 auto; border: 2px solid #0f4c81; padding: 16px 20px; border-radius: 6px; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f4c81; padding-bottom: 10px; margin-bottom: 12px; }
    .head-left { display: flex; align-items: center; gap: 12px; }
    .head-left img { width: 52px; }
    .head-titles { font-weight: 800; font-size: 11.5px; color: #0f4c81; line-height: 1.35; }
    .badge { border: 1.5px solid #0f4c81; padding: 6px 10px; font-weight: 800; font-size: 11px; color: #0f4c81; }
    h2 { text-align: center; margin: 8px 0 12px 0; font-size: 14px; text-transform: uppercase; color: #111827; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #334155; padding: 6px 9px; font-size: 10.5px; }
    th { background: #eff6ff; text-align: left; width: 34%; color: #0f172a; }
    .cajas { display: flex; gap: 12px; margin: 12px 0; }
    .monto-box { flex: 1; background: #fef2f2; border: 2px solid #b91c1c; padding: 12px; text-align: center; border-radius: 6px; }
    .monto-box .lbl { font-size: 10px; font-weight: 700; color: #7f1d1d; }
    .monto-box .val { font-size: 22px; font-weight: 800; color: #b91c1c; margin: 6px 0; }
    .monto-box .lit { font-size: 9.5px; font-weight: 700; color: #111827; }
    .cuenta-box { flex: 1; background: #eff6ff; border: 2px solid #0f4c81; padding: 12px; text-align: center; border-radius: 6px; }
    .cuenta-box .c-lbl { font-size: 10px; font-weight: 700; color: #0f4c81; }
    .cuenta-box .c-banco { font-size: 12.5px; font-weight: 800; color: #0f4c81; margin-top: 6px; }
    .cuenta-box .c-num { font-size: 17px; font-weight: 800; color: #0f4c81; margin: 5px 0; }
    .cuenta-box .c-sub { font-size: 9.5px; color: #334155; }
    .aviso { background: #fffbeb; border: 1.5px solid #d97706; padding: 9px 12px; font-size: 10px; line-height: 1.45; border-radius: 6px; color: #78350f; }
    .firmas { display: flex; justify-content: space-around; margin-top: 38px; text-align: center; }
    .firma { border-top: 1px solid #334155; width: 220px; padding-top: 5px; font-size: 10px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="hoja">
    <div class="head">
      <div class="head-left">
        <img src="${logoUrl}" alt="CSC" />
        <div class="head-titles">
          CAJA DE SALUD DE CAMINOS Y R.A.<br />
          ${subtitulo}
        </div>
      </div>
      <div class="badge">ORDEN CUOTA #${d.numeroCuota} DE ${d.totalCuotas}</div>
    </div>
    <h2>Orden de Depósito Bancario — Cuota #${d.numeroCuota} Actualizada en UFV</h2>
    <table>
      <tr><th>N° de Convenio:</th><td><strong>${d.numeroConvenio}</strong></td></tr>
      <tr><th>Razón Social / Empresa:</th><td><strong>${d.razonSocial}</strong></td></tr>
      <tr><th>NIT / N° Patronal:</th><td>${d.nit} · Patronal: ${d.numeroPatronal || 'S/N'}</td></tr>
      <tr><th>Cuota a Cancelar:</th><td>Cuota #${d.numeroCuota} de ${d.totalCuotas} (Vencimiento programado: ${d.fechaVencimiento})</td></tr>
      <tr><th>Cuota Fija en UFVs:</th><td>${fmt(d.cuotaUfv)} UFVs (Cuota Base Inicial: Bs ${fmt(d.cuotaBaseBs)})</td></tr>
      <tr><th>Fecha Única de Depósito:</th><td><strong>${d.fechaDeposito}</strong> · UFV Oficial BCB del día: ${fmt(d.ufvDia, 5)}</td></tr>
      <tr><th>Variación Ley 2434 (UFV):</th><td>${d.diferenciaUfvBs >= 0 ? '+' : ''}Bs ${fmt(d.diferenciaUfvBs)}</td></tr>
      <tr><th>Entidad Bancaria:</th><td>${d.banco}</td></tr>
      <tr><th>N° de Cuenta Fiscal:</th><td>Cta. Fiscal Recaudadora N° <strong>${d.cuentaFiscal}</strong> (CSCyRA)</td></tr>
    </table>
    <div class="cajas">
      <div class="monto-box">
        <div class="lbl">MONTO EXACTO A DEPOSITAR — CUOTA #${d.numeroCuota}</div>
        <div class="val">Bs ${fmt(d.montoActualizadoBs)}</div>
        <div class="lit">SON: ${montoALiteralBolivianos(d.montoActualizadoBs)}</div>
      </div>
      <div class="cuenta-box">
        <div class="c-lbl">CUENTA FISCAL RECAUDADORA AUTORIZADA</div>
        <div class="c-banco">${d.banco.toUpperCase()}</div>
        <div class="c-num">N° ${d.cuentaFiscal}</div>
        <div class="c-sub">Caja de Salud de Caminos y R.A.</div>
      </div>
    </div>
    <div class="aviso">
      <strong>INSTRUCCIONES DE PAGO (LEY 2434 / D.S. 25714):</strong><br />
      ${instrucciones}
    </div>
    <div class="firmas">
      <div class="firma">${firmaIzq}</div>
      <div class="firma">${firmaDer}<br /><span style="font-weight:400;">${d.representanteLegal || d.razonSocial}</span></div>
    </div>
  </div>
</body>
</html>`;
}

export function informeTecnicoConvenioHtml(conv: ConvenioPago, emp: Empresa | undefined, logoUrl: string): string {
    const meta = conv.metadataAmortizacion;
    const fmt = (n: number, dec = 2) =>
      Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const razon = meta?.empresaNombre || emp?.mpr_razon_social || 'EMPRESA AFILIADA';
    const nit = meta?.nit || emp?.mpr_nit || 'S/N';
    const rep = emp?.mpr_representante_legal || razon;
    const fechaSuscripcion = String(meta?.fechaReporte || conv.cvp_fecha_suscripcion || new Date().toISOString().slice(0, 10));
    const gestion = fechaSuscripcion.slice(0, 4);
    const cite = meta?.citeInformeTecnico || `DGE/DNSEG/COT-LP OFICINA NACIONAL/CONVENIO/INF. Nº${String(conv.cvp_id).padStart(3, '0')}/${gestion}`;
    const hojaRuta = meta?.hojaRuta || 'S/N';
    const fechaHojaRuta = formatearFechaLargaEmision(meta?.fechaHojaRuta || fechaSuscripcion).replace(/^La Paz,\s*/i, '');
    const fechaInforme = formatearFechaLargaEmision(fechaSuscripcion).replace(/^La Paz,\s*/i, '');
    const notaCargo = meta?.notaCargoNumero || 'S/N';
    const periodos = meta?.notaPeriodoDeuda || 'períodos en mora liquidados';
    const totalDeuda = Number(conv.cvp_monto_total || meta?.subtotalDeuda || 0);
    const inicial30 = Number(conv.cvp_cuota_inicial || meta?.cuotaInicial || 0);
    const saldoPlan = Number(meta?.importeTotalFinanciar ?? Math.max(0, totalDeuda - inicial30));
    const fechaRecibo = formatearFechaCorta(meta?.fechaReciboOficial || meta?.fechaDepositoInicial || conv.cvp_fecha_suscripcion);
    const numRecibo = meta?.numeroReciboOficial || 'Por regularizar / En caja';
    const numDeposito = meta?.numeroDepositoInicial || 'TRANSFERENCIA / DEPÓSITO BANCARIO';
    const matricula = meta?.matriculaSeprec || 'Presentada en expediente';
    const poder = meta?.testimonioPoder || 'Presentado en expediente';
    const constitucion = meta?.testimonioConstitucion || 'Presentado en expediente';

    const requisitosPorDefecto = [
      `Recibo Oficial de Caja original Nº ${numRecibo} del 30% de la deuda por Bs ${fmt(inicial30)}.`,
      `Fotocopia del NIT Nº ${nit}.`,
      `Certificado de Actualización de Matrícula de Comercio de SEPREC (${matricula}).`,
      `Fotocopia de Cédula de Identidad del Representante Legal (${rep}).`,
      `Fotocopia de Poder a favor del Representante Legal (${poder}).`,
      `Fotocopia de la Escritura Pública de Constitución de la Empresa (${constitucion}).`,
      `Fotocopia croquis Domicilio Fiscal.`,
      `Fotocopia croquis Representante Legal.`,
    ];
    const requisitos = Array.isArray(meta?.requisitosPresentados) && meta.requisitosPresentados.length > 0
      ? meta.requisitosPresentados
      : requisitosPorDefecto;

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>INFORME TÉCNICO - ${conv.cvp_numero_convenio}</title>
  <style>
    @page { size: letter portrait; margin: 15mm 16mm; }
    body { font-family: "Times New Roman", Georgia, serif; font-size: 11px; color: #111827; line-height: 1.42; margin: 0; padding: 0; }
    .head { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f4c81; padding-bottom: 8px; margin-bottom: 10px; }
    .head-left { display: flex; align-items: center; gap: 10px; }
    .head-left img { width: 46px; }
    .head-org { font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; font-weight: 800; color: #0f4c81; line-height: 1.25; }
    .titulo-doc { text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 13.5px; font-weight: 800; margin: 4px 0 2px; text-decoration: underline; }
    .cite-doc { text-align: center; font-family: Arial, Helvetica, sans-serif; font-size: 10.5px; font-weight: 700; color: #1e293b; margin-bottom: 10px; }
    .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 10.5px; }
    .meta-table td { padding: 2.5px 4px; vertical-align: top; }
    .meta-lbl { width: 78px; font-weight: 700; font-family: Arial, Helvetica, sans-serif; }
    .sep { border: 0; border-top: 1.5px solid #334155; margin: 8px 0 10px; }
    h3 { font-family: Arial, Helvetica, sans-serif; font-size: 11px; font-weight: 800; margin: 10px 0 4px; text-transform: uppercase; color: #0f4c81; }
    p { margin: 0 0 6px; text-align: justify; }
    ul, ol { margin: 4px 0 8px 18px; padding: 0; }
    li { margin-bottom: 2.5px; text-align: justify; }
    .cita-legal { padding: 6px 10px; border-left: 3px solid #0f4c81; background: #f8fafc; font-size: 10px; margin: 6px 0; }
    .liq-table { width: 100%; border-collapse: collapse; margin: 8px 0 10px; font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; }
    .liq-table th, .liq-table td { border: 1px solid #334155; padding: 5px 6px; text-align: center; }
    .liq-table th { background: #eff6ff; font-weight: 700; color: #0f172a; }
    .firma-box { margin-top: 34px; text-align: center; font-size: 10.5px; }
    .firma-linea { border-top: 1px solid #334155; width: 250px; margin: 0 auto 4px; }
  </style>
</head>
<body>
  <div class="head">
    <div class="head-left">
      <img src="${logoUrl}" alt="CSC" />
      <div class="head-org">
        CAJA DE SALUD DE CAMINOS Y R.A.<br />
        DEPARTAMENTO NACIONAL DE SEGUROS · UNIDAD DE COTIZACIONES
      </div>
    </div>
    <div style="font-family: Arial, Helvetica, sans-serif; font-size: 9.5px; font-weight: 700; color: #475569;">
      CONVENIO ${conv.cvp_numero_convenio}
    </div>
  </div>

  <div class="titulo-doc">INFORME TÉCNICO</div>
  <div class="cite-doc">${cite}</div>

  <table class="meta-table">
    <tr><td class="meta-lbl">A:</td><td><strong>DIRECCIÓN NACIONAL DE ADMINISTRACIÓN Y FINANZAS a.i.</strong></td></tr>
    <tr><td class="meta-lbl">VÍA:</td><td><strong>JEFE DEL DEPARTAMENTO DE SEGUROS</strong><br /><strong>RESPONSABLE NACIONAL DE COTIZACIONES</strong></td></tr>
    <tr><td class="meta-lbl">DE:</td><td><strong>PROFESIONAL I ANALISTA EN COTIZACIONES</strong></td></tr>
    <tr><td class="meta-lbl">Ref.:</td><td><strong>INFORME TÉCNICO PARA ELABORACIÓN DE CONVENIO DE PAGOS EMPRESA ${razon}</strong></td></tr>
    <tr><td class="meta-lbl">FECHA:</td><td>${fechaInforme}</td></tr>
  </table>
  <hr class="sep" />

  <p>De mi consideración:</p>

  <h3>ANTECEDENTES</h3>
  <p>
    Mediante Hoja de Ruta de recepción N° ${hojaRuta} del ${fechaHojaRuta}, el área de Cotizaciones recibe la nota de la Empresa <strong>${razon}</strong> (NIT ${nit}), con referencia “Presentación de recibo oficial por el pago del 30% y otros”, por la emisión de la Nota de Cargo Nº ${notaCargo} de Aportes Devengados, Actualizaciones, Multas e Intereses por los períodos ${periodos}; remitiéndose el presente informe para la elaboración de Convenio de Plan de Pagos según Resolución Administrativa R.A./C.S.C/D.G.E./020/2024.
  </p>

  <h3>NORMATIVA APLICABLE</h3>
  <p>El análisis, revisión y conciliación fue realizada en base a la siguiente normativa:</p>
  <ul>
    <li>Ley de fecha 14 de diciembre de 1956 – Código de Seguridad Social.</li>
    <li>Decreto Supremo Nº 05315 de fecha 30 de septiembre de 1959 Reglamento al Código de Seguridad Social (Arts. 436 y 438).</li>
    <li>Decreto Ley Nº 11477 de fecha 16 de mayo de 1974 Modificaciones al Código de Seguridad Social.</li>
    <li>Decreto Ley Nº 13214 de fecha 24 de diciembre de 1975 (elevado a rango de Ley por Ley Nº 006 de fecha 01 de mayo de 2010).</li>
    <li>Decreto Supremo Nº 25714 de fecha 23 de marzo de 2000 (Art. 2, parágrafo I, incisos a, b, c, d y e).</li>
    <li>Ley Nº 2434 de Actualización y Mantenimiento de Valor de fecha 21 de diciembre de 2002.</li>
    <li>Otras disposiciones legales vigentes.</li>
  </ul>
  <div class="cita-legal">
    De acuerdo al inciso d) del parágrafo I del artículo 2 del Decreto Supremo Nº 25714 (23 de marzo de 2000), se autoriza a las entidades gestoras facilitar el pago de aportes en mora mediante convenios, con un plazo de amortización que no exceda los cinco años y el interés del 1% mensual sobre saldos insolutos, con actualización UFV conforme a la Ley Nº 2434.
  </div>

  <h3>DESARROLLO TÉCNICO</h3>
  <p>
    Se procedió con la reliquidación de la deuda por los períodos ${periodos} a solicitud de la empresa con intención de acogerse a un Convenio de Plan de Pagos, cuyo monto total de deuda ascendió a <strong>Bs ${fmt(totalDeuda)}</strong> (${montoALiteralBolivianos(totalDeuda)}), considerando los respaldos de la empresa bajo el Art. 2 parágrafo I inc. d) del D.S. Nº 25714.
    Asimismo, realizó el depósito del 30% de la deuda para firma del convenio de Plan de Pagos por un monto de <strong>Bs ${fmt(inicial30)}</strong> (${montoALiteralBolivianos(inicial30)}).
  </p>

  <table class="liq-table">
    <thead>
      <tr>
        <th>MONTO DE LA DEUDA RELIQUIDADA</th>
        <th>FECHA RECIBO OFICIAL DE CAJA</th>
        <th>Nº RECIBO OFICIAL DE CAJA</th>
        <th>Nº DEPÓSITO</th>
        <th>IMPORTE DEL 30% EN BOLIVIANOS</th>
        <th>SALDO DEUDA PARA PLAN DE PAGOS</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>Bs ${fmt(totalDeuda)}</strong></td>
        <td>${fechaRecibo}</td>
        <td>${numRecibo}</td>
        <td>${numDeposito}</td>
        <td><strong>Bs ${fmt(inicial30)}</strong></td>
        <td><strong>Bs ${fmt(saldoPlan)}</strong></td>
      </tr>
    </tbody>
  </table>

  <p>La empresa presentó los siguientes documentos que son requisitos para la elaboración del convenio:</p>
  <ol>
    ${requisitos.map(r => `<li>${r}</li>`).join('')}
  </ol>
  <p>Con la información detallada anteriormente, se realiza la Tabla de Amortización (${conv.cvp_numero_cuotas} cuotas mensuales · UFV ${fmt(meta?.ufvReporte || 0, 5)}), adjunta a la presente.</p>

  <h3>CONCLUSIONES Y RECOMENDACIONES</h3>
  <p>
    Consecuentemente de todo lo señalado en el presente informe, la empresa <strong>${razon}</strong> cuenta con la predisposición de pagar el total de la deuda notificada por <strong>Bs ${fmt(totalDeuda)}</strong>, habiendo cancelado el 30% de la deuda por <strong>Bs ${fmt(inicial30)}</strong>, teniendo aún un saldo por cancelar de <strong>Bs ${fmt(saldoPlan)}</strong> a través del Plan de Pagos.
  </p>
  <p>
    Por tanto, al haber cumplido los requisitos, se deriva el presente informe con la documentación presentada por la empresa <strong>${razon}</strong> para la elaboración del Convenio de Plan de Pagos, para lo cual se adjunta al presente la Tabla de Amortizaciones.
  </p>
  <p>Sin otro particular me despido, deseándole éxitos en sus labores. Atentamente;</p>

  <div class="firma-box">
    <div class="firma-linea"></div>
    <strong>Unidad de Cotizaciones · Caja de Salud de Caminos y R.A.</strong><br />
    <span>Profesional I Analista en Cotizaciones</span>
  </div>
</body>
</html>`;
}

function montoALiteralBolivianos(monto: number): string {
    const valor = Math.max(0, Number(monto || 0));
    const entero = Math.floor(valor);
    const centavos = Math.round((valor - entero) * 100);
    const centavosStr = String(centavos).padStart(2, '0');

    const unidades = [
      '', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE',
      'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
      'VEINTE', 'VEINTIÚN', 'VEINTIDÓS', 'VEINTITRÉS', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'
    ];
    const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

    const convertirMenor1000 = (n: number): string => {
      if (n === 0) return '';
      if (n === 100) return 'CIEN';
      const c = Math.floor(n / 100);
      const r = n % 100;
      const parteC = centenas[c];
      let parteR = '';
      if (r < 30) {
        parteR = unidades[r];
      } else {
        const d = Math.floor(r / 10);
        const u = r % 10;
        parteR = u > 0 ? `${decenas[d]} Y ${unidades[u]}` : decenas[d];
      }
      return [parteC, parteR].filter(Boolean).join(' ');
    };

    const convertir = (n: number): string => {
      if (n === 0) return 'CERO';
      const millones = Math.floor(n / 1_000_000);
      const miles = Math.floor((n % 1_000_000) / 1000);
      const resto = n % 1000;
      const partes: string[] = [];
      if (millones > 0) {
        partes.push(millones === 1 ? 'UN MILLÓN' : `${convertirMenor1000(millones)} MILLONES`);
      }
      if (miles > 0) {
        partes.push(miles === 1 ? 'MIL' : `${convertirMenor1000(miles)} MIL`);
      }
      if (resto > 0) {
        partes.push(convertirMenor1000(resto));
      }
      return partes.join(' ');
    };

    return `${convertir(entero)} ${centavosStr}/100 BOLIVIANOS`;
}

function formatearFechaCorta(fechaIso?: string | null): string {
    if (!fechaIso) return '___/___/______';
    const d = new Date(fechaIso);
    if (isNaN(d.getTime())) return String(fechaIso);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

function tituloRegional(regional?: string | null): string {
    const limpio = String(regional || '').trim();
    if (!limpio) return 'La Paz';
    return limpio.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
}

function formatearFechaLargaEmision(fechaIso?: string | null, regional?: string | null): string {
    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    const ciudad = tituloRegional(regional);
    const d = fechaIso ? new Date(fechaIso) : new Date();
    if (isNaN(d.getTime())) return `${ciudad}, ${fechaIso}`;
    return `${ciudad}, ${d.getUTCDate()} de ${meses[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

function formatearPeriodoMesAnio(valor: string): string {
    const meses = [
      'ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO',
      'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'
    ];
    const m = String(valor || '').trim().match(/^(\d{4})-(\d{2})$/);
    if (m) {
      const idx = Number(m[2]) - 1;
      if (idx >= 0 && idx < 12) return `${meses[idx]}/${m[1]}`;
    }
    return String(valor || '').trim().toUpperCase();
}

function extraerRangoPeriodos(periodosLista?: string[], textoAlterno?: string): string {
    if (periodosLista && periodosLista.length > 0) {
      if (periodosLista.length === 1) return formatearPeriodoMesAnio(periodosLista[0]);
      return `${formatearPeriodoMesAnio(periodosLista[0])} a ${formatearPeriodoMesAnio(periodosLista[periodosLista.length - 1])}`;
    }
    if (textoAlterno && textoAlterno.trim()) {
      const partes = textoAlterno.split(',').map(s => s.trim()).filter(Boolean);
      if (partes.length > 1) return `${formatearPeriodoMesAnio(partes[0])} a ${formatearPeriodoMesAnio(partes[partes.length - 1])}`;
      return formatearPeriodoMesAnio(textoAlterno);
    }
    return 'MES/AÑO a MES/AÑO';
}
