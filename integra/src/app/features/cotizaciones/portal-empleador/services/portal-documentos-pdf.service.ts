import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';

export type TipoDocumentoPortalPdf = 'PLANILLA_SUELDOS' | 'LIQUIDACION_MORA' | 'COT_01';

export interface DocumentoPortalPdfItem {
  numero: number;
  tipo: TipoDocumentoPortalPdf;
  etiqueta: string;
  descripcion: string;
  nombreArchivo: string;
}

export interface TrabajadorPdfItem {
  ci: string;
  apellidosNombres: string;
  cargo: string;
  diasPagados: number;
  haberBasico: number;
  bonoAntiguedad: number;
  otrosBonos: number;
  totalGanado: number;
  afp: number;
  liquidoPagable: number;
  esMenorSmn: boolean;
  diferenciaSmn: number;
  aporteDiferencia10: number;
  aporteTotalTrabajador: number;
}

export interface FilaSeccionCPdf {
  nro: number;
  totalPlanilla: number;
  importe: number;
}

export interface DatosDocumentosPortalPdf {
  codigoTramiteCut: string;
  gestion: number;
  mes: number;
  nombreMes: string;
  fechaDeclaracionTexto: string;
  empresa: {
    razonSocial: string;
    numeroPatronal: string;
    nit: string;
    email?: string;
    telefono?: string;
    zona?: string;
    calle?: string;
    nro?: string;
  };
  representanteLegal: {
    nombre: string;
    ci: string;
  };
  tipoTramiteCot01: string;
  formCot02Nro?: string;
  formCot03Nro?: string;
  formularioInspeccion?: string;
  smnVigente: number;
  trabajadores: TrabajadorPdfItem[];
  trabajadoresBajoSmn: TrabajadorPdfItem[];
  totales: {
    totalHaberBasico: number;
    totalBonoAntiguedad: number;
    totalOtrosBonos: number;
    totalGanadoGlobal: number;
    totalDiferenciaSmn: number;
    subtotalPlanillaDiferencia: number;
    totalAfp1271: number;
    totalLiquidoPagable: number;
  };
  seccionC: {
    permanentes: FilaSeccionCPdf;
    eventuales: FilaSeccionCPdf;
    rentistas: FilaSeccionCPdf;
    voluntarios: FilaSeccionCPdf;
    diferenciaSmn: FilaSeccionCPdf;
    otros: FilaSeccionCPdf;
    totalCotizaciones: FilaSeccionCPdf;
  };
  mora: {
    esPeriodoEnMora: boolean;
    regionalMora: string;
    fechaObligacionFormal: string;
    fechaPago: string;
    fechaAnteriorPago: string;
    diasRetraso: number;
    tasaInteresAnual: number;
    salarioCotizableUltimaPlanilla?: number;
    cotizacionUltimaPlanilla?: number;
    ufvFechaObligacion: number | null;
    ufvFechaAnteriorPago: number | null;
    factorUfv: number;
    aporteBase: number;
    aporteActualizado: number;
    actualizacionUfv: number;
    intereses: number;
    multa10Interes: number;
    cotizacionUltimaActualizada: number;
    multa1PorcientoPlazo: number;
    totalRecargos: number;
    totalLiquidacion: number;
  };
  importeTotalACancelar: number;
  importeTotalEnLetras: string;
}

interface ColumnaTablaPdf {
  titulo: string;
  ancho: number;
  alineacion?: 'left' | 'center' | 'right';
}

interface FilaTablaPdf {
  celdas: string[];
  esTotal?: boolean;
  esDestacado?: boolean;
}

/**
 * Genera y descarga en formato PDF los formularios oficiales presentados desde
 * el Portal del Empleador para su entrega física en Ventanilla CSCyRA.
 */
@Injectable({ providedIn: 'root' })
export class PortalDocumentosPdfService {
  private logoCache?: Promise<string | null>;

  tieneLiquidacionFueraDePlazo(datos: DatosDocumentosPortalPdf): boolean {
    return Boolean(datos.mora.esPeriodoEnMora || datos.mora.totalRecargos > 0 || datos.mora.diasRetraso > 0);
  }

  obtenerDocumentosDisponibles(datos: DatosDocumentosPortalPdf): DocumentoPortalPdfItem[] {
    const mesPad = String(datos.mes).padStart(2, '0');
    const sufijo = `${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}`;
    const items: DocumentoPortalPdfItem[] = [
      {
        numero: 1,
        tipo: 'PLANILLA_SUELDOS',
        etiqueta: 'Descargar planilla de sueldos',
        descripcion:
          datos.trabajadoresBajoSmn.length > 0
            ? `Nómina salarial (${datos.trabajadores.length} trabajadores) + Subtabla de Nivelación SMN`
            : `Nómina de dependientes (${datos.trabajadores.length} trabajadores)`,
        nombreArchivo: `Planilla_Sueldos_${sufijo}.pdf`,
      },
    ];

    if (this.tieneLiquidacionFueraDePlazo(datos)) {
      items.push({
        numero: items.length + 1,
        tipo: 'LIQUIDACION_MORA',
        etiqueta: 'Descargar liquidación y planillas fuera de plazo',
        descripcion: `Hoja Oficial D.S. 25714 (${datos.mora.diasRetraso} días de retraso · Recargos Bs ${this.formatearMonto(datos.mora.totalRecargos)})`,
        nombreArchivo: `Liquidacion_Fuera_Plazo_${sufijo}.pdf`,
      });
    }

    items.push({
      numero: items.length + 1,
      tipo: 'COT_01',
      etiqueta: 'Descargar COT.01',
      descripcion: `Formulario Oficial FORM. COT. 01 · Total Bs ${this.formatearMonto(datos.importeTotalACancelar)}`,
      nombreArchivo: `FORM_COT01_${sufijo}.pdf`,
    });

    return items;
  }

  async descargarDocumento(tipo: TipoDocumentoPortalPdf, datos: DatosDocumentosPortalPdf): Promise<string> {
    if (tipo === 'PLANILLA_SUELDOS') {
      return this.generarPlanillaSueldosPdf(datos);
    }
    if (tipo === 'LIQUIDACION_MORA') {
      return this.generarLiquidacionFueraPlazoPdf(datos);
    }
    return this.generarCot01Pdf(datos);
  }

  async generarPlanillaSueldosPdf(datos: DatosDocumentosPortalPdf, guardar = true): Promise<string> {
    const { doc, nombreArchivo } = await this.construirPlanillaSueldosDoc(datos);
    if (guardar) doc.save(nombreArchivo);
    return nombreArchivo;
  }

  async generarLiquidacionFueraPlazoPdf(datos: DatosDocumentosPortalPdf, guardar = true): Promise<string> {
    const { doc, nombreArchivo } = await this.construirLiquidacionMoraDoc(datos);
    if (guardar) doc.save(nombreArchivo);
    return nombreArchivo;
  }

  async generarCot01Pdf(datos: DatosDocumentosPortalPdf, guardar = true): Promise<string> {
    const { doc, nombreArchivo } = await this.construirCot01Doc(datos);
    if (guardar) doc.save(nombreArchivo);
    return nombreArchivo;
  }

  async construirPlanillaSueldosDoc(datos: DatosDocumentosPortalPdf): Promise<{ doc: jsPDF; nombreArchivo: string }> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const logo = await this.obtenerLogoCscra();
    const margenX = 12;
    let y = this.dibujarEncabezadoInstitucional(doc, {
      titulo: 'CAJA DE SALUD DE CAMINOS Y R.A.',
      subtitulo: 'ANEXO DE NÓMINA SALARIAL (FORMATO MINISTERIO DE TRABAJO)',
      nota: `${datos.empresa.razonSocial} | N° Patronal: ${datos.empresa.numeroPatronal} | Período: ${datos.nombreMes} / ${datos.gestion}`,
      etiquetaDerecha: 'PLANILLA SALARIAL',
      codigoCut: datos.codigoTramiteCut,
      logo,
    });

    y = this.dibujarBarraSeccion(doc, margenX, y, 'II. NÓMINA DE DEPENDIENTES (FORMATO MINISTERIO DE TRABAJO)');

    const columnasNomina: ColumnaTablaPdf[] = [
      { titulo: 'N°', ancho: 9, alineacion: 'center' },
      { titulo: 'Documento', ancho: 24, alineacion: 'left' },
      { titulo: 'Apellidos y Nombres', ancho: 56, alineacion: 'left' },
      { titulo: 'Cargo', ancho: 36, alineacion: 'left' },
      { titulo: 'Días', ancho: 11, alineacion: 'center' },
      { titulo: 'Haber Básico', ancho: 23, alineacion: 'right' },
      { titulo: 'Bono Antig.', ancho: 21, alineacion: 'right' },
      { titulo: 'Otros Bonos', ancho: 21, alineacion: 'right' },
      { titulo: 'TOTAL GANADO', ancho: 25, alineacion: 'right' },
      { titulo: 'Gestora 12.71%', ancho: 23, alineacion: 'right' },
      { titulo: 'Líquido Pag.', ancho: 24, alineacion: 'right' },
    ];

    const filasNomina: FilaTablaPdf[] = datos.trabajadores.map((t, i) => ({
      celdas: [
        String(i + 1),
        t.ci || '—',
        t.apellidosNombres || '—',
        t.cargo || 'EMPLEADO',
        String(t.diasPagados || 30),
        this.formatearMonto(t.haberBasico),
        this.formatearMonto(t.bonoAntiguedad),
        this.formatearMonto(t.otrosBonos),
        this.formatearMonto(t.totalGanado),
        this.formatearMonto(t.afp),
        this.formatearMonto(t.liquidoPagable),
      ],
    }));

    filasNomina.push({
      esTotal: true,
      celdas: [
        '',
        '',
        'TOTALES GENERALES',
        `${datos.trabajadores.length} dep.`,
        '',
        this.formatearMonto(datos.totales.totalHaberBasico),
        this.formatearMonto(datos.totales.totalBonoAntiguedad),
        this.formatearMonto(datos.totales.totalOtrosBonos),
        `Bs ${this.formatearMonto(datos.totales.totalGanadoGlobal)}`,
        this.formatearMonto(datos.totales.totalAfp1271),
        this.formatearMonto(datos.totales.totalLiquidoPagable),
      ],
    });

    y = this.dibujarTabla(doc, margenX, y, columnasNomina, filasNomina);

    if (datos.trabajadoresBajoSmn.length > 0) {
      if (y > 145) {
        doc.addPage();
        y = 14;
      } else {
        y += 6;
      }

      y = this.dibujarBarraSeccion(
        doc,
        margenX,
        y,
        `III. SUBTABLA DE NIVELACIÓN AL SALARIO MÍNIMO NACIONAL (SMN Bs ${this.formatearMonto(datos.smnVigente)})`
      );

      const columnasSmn: ColumnaTablaPdf[] = [
        { titulo: 'N°', ancho: 10, alineacion: 'center' },
        { titulo: 'CI', ancho: 26, alineacion: 'left' },
        { titulo: 'Apellidos y Nombres', ancho: 65, alineacion: 'left' },
        { titulo: 'Cargo', ancho: 42, alineacion: 'left' },
        { titulo: 'Total Ganado', ancho: 26, alineacion: 'right' },
        { titulo: 'SMN Base', ancho: 24, alineacion: 'right' },
        { titulo: 'Dif. Faltante', ancho: 27, alineacion: 'right' },
        { titulo: 'Aporte 10% Dif.', ancho: 26, alineacion: 'right' },
        { titulo: 'Aporte Efectivo', ancho: 27, alineacion: 'right' },
      ];

      const filasSmn: FilaTablaPdf[] = datos.trabajadoresBajoSmn.map((s, idx) => ({
        celdas: [
          String(idx + 1),
          s.ci || '—',
          s.apellidosNombres || '—',
          s.cargo || 'EMPLEADO',
          `Bs ${this.formatearMonto(s.totalGanado)}`,
          `Bs ${this.formatearMonto(datos.smnVigente)}`,
          `Bs ${this.formatearMonto(s.diferenciaSmn)}`,
          `Bs ${this.formatearMonto(s.aporteDiferencia10)}`,
          `Bs ${this.formatearMonto(s.aporteTotalTrabajador)}`,
        ],
      }));

      filasSmn.push({
        esTotal: true,
        celdas: [
          '',
          '',
          'TOTAL NIVELACIÓN SMN',
          `${datos.trabajadoresBajoSmn.length} caso(s)`,
          '',
          '',
          `Bs ${this.formatearMonto(datos.totales.totalDiferenciaSmn)}`,
          `Bs ${this.formatearMonto(datos.totales.subtotalPlanillaDiferencia)}`,
          `Bs ${this.formatearMonto(datos.trabajadoresBajoSmn.length * 330)}`,
        ],
      });

      y = this.dibujarTabla(doc, margenX, y, columnasSmn, filasSmn);
    }

    this.dibujarFirmasCompactas(doc, y + 6, datos.representanteLegal, 'Ventanilla de Cotizaciones CSCyRA');
    this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);

    const mesPad = String(datos.mes).padStart(2, '0');
    return { doc, nombreArchivo: `Planilla_Sueldos_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
  }

  async construirLiquidacionMoraDoc(datos: DatosDocumentosPortalPdf): Promise<{ doc: jsPDF; nombreArchivo: string }> {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const logo = await this.obtenerLogoCscra();
    const anchoPagina = doc.internal.pageSize.getWidth(); // 297 mm
    const margenX = 9.5;

    // 1. Encabezado institucional superior
    let y = 8;
    if (logo) {
      try {
        doc.addImage(logo, 'PNG', margenX, y, 15, 15);
      } catch {}
    }

    const inicioTextoX = logo ? margenX + 18 : margenX;
    doc.setTextColor(11, 46, 89);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', inicioTextoX, y + 4);

    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text('DEPARTAMENTO NACIONAL DE SEGUROS - COTIZACIONES', inicioTextoX, y + 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`REGIONAL: ${datos.mora.regionalMora || 'OFICINA NACIONAL'}`, inicioTextoX, y + 12);

    // Etiqueta oficial derecha
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Oficial para envio a las regionales 29/09/22', anchoPagina - margenX, y + 3.5, { align: 'right' });

    // Cajetín CUT / NTC
    const cajaCutW = 58;
    const cajaCutX = anchoPagina - margenX - cajaCutW;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(11, 46, 89);
    doc.setLineWidth(0.25);
    doc.rect(cajaCutX, y + 5, cajaCutW, 9.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(11, 46, 89);
    doc.text(`NTC: ${datos.codigoTramiteCut}`, cajaCutX + cajaCutW / 2, y + 9, { align: 'center' });
    doc.setFontSize(6.5);
    doc.setTextColor(180, 83, 9);
    doc.text(datos.mora.esPeriodoEnMora ? `EN MORA (${datos.mora.diasRetraso} DÍAS)` : 'EN TÉRMINO LEGAL', cajaCutX + cajaCutW / 2, y + 12.8, { align: 'center' });

    // 2. Títulos Centrales Oficiales (D.S. 25714 y Ley 2434)
    y = 23;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 46, 89);
    doc.text('LIQUIDACIÓN DE APORTES DEVENGADOS Y PRESENTACIÓN DE PLANILLAS FUERA DE PLAZO', anchoPagina / 2, y, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    doc.text('( D.S. 25714 de 23 de marzo de 2000 y LEY 2434 de 21 de diciembre de 2002)', anchoPagina / 2, y + 3.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text('(Expresado en bolivianos)', anchoPagina / 2, y + 7.2, { align: 'center' });

    // 3. Parámetros y Datos de Cabecera (Idéntico al Excel oficial)
    y = 33;
    const altoMeta = 5.2;
    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(255, 255, 255);
    doc.setLineWidth(0.2);

    const tasaNominal = (datos.mora.tasaInteresAnual || 0.0999);
    const salarioCotizUltima = datos.mora.salarioCotizableUltimaPlanilla ?? datos.totales.totalGanadoGlobal ?? 3300;
    const cotizUltimaBase = datos.mora.cotizacionUltimaPlanilla ?? Number((salarioCotizUltima * 0.1).toFixed(2));
    const baseCotizableTotal = datos.seccionC?.totalCotizaciones?.totalPlanilla || (datos.totales.totalGanadoGlobal + datos.totales.totalDiferenciaSmn);

    // Fila 1 de metadatos (278 mm total)
    doc.rect(margenX, y, 95, altoMeta, 'FD');
    doc.rect(margenX + 95, y, 128, altoMeta, 'FD');
    doc.rect(margenX + 223, y, 55, altoMeta, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(71, 85, 105);
    doc.text('TASA DE INTERES ACTIVA BANCARIA COMERCIAL ANUAL:', margenX + 2, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`${tasaNominal.toFixed(4)} (${(tasaNominal * 100).toFixed(2)}%)`, margenX + 66, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('EMPRESA:', margenX + 97, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`${datos.empresa.razonSocial} (NIT: ${datos.empresa.nit} · N° Patr: ${datos.empresa.numeroPatronal})`, margenX + 111, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('REGIONAL:', margenX + 225, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(datos.mora.regionalMora || 'LA PAZ', margenX + 239, y + 3.6);

    // Fila 2 de metadatos (5 columnas)
    y += altoMeta;
    doc.rect(margenX, y, 52, altoMeta, 'FD');
    doc.rect(margenX + 52, y, 57, altoMeta, 'FD');
    doc.rect(margenX + 109, y, 54, altoMeta, 'FD');
    doc.rect(margenX + 163, y, 62, altoMeta, 'FD');
    doc.rect(margenX + 225, y, 53, altoMeta, 'FD');

    doc.setTextColor(71, 85, 105);
    doc.text('FECHA DE PAGO:', margenX + 2, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(this.formatearFechaCorta(datos.mora.fechaPago), margenX + 24, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('FECHA ANT. AL PAGO:', margenX + 54, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(this.formatearFechaCorta(datos.mora.fechaAnteriorPago), margenX + 82, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('UFV ANT. AL PAGO:', margenX + 111, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(this.formatearNumero(datos.mora.ufvFechaAnteriorPago, 5), margenX + 137, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('SALARIO COTIZ. ÚLTIMA:', margenX + 165, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`Bs ${this.formatearMonto(salarioCotizUltima)}`, margenX + 196, y + 3.6);

    doc.setTextColor(71, 85, 105);
    doc.text('COTIZ. ÚLTIMA (10%):', margenX + 227, y + 3.6);
    doc.setTextColor(15, 23, 42);
    doc.text(`Bs ${this.formatearMonto(cotizUltimaBase)}`, margenX + 256, y + 3.6);

    // 4. Grilla de 16 Columnas con Super-Encabezados
    y += altoMeta + 2;
    const anchosCols = [
      12, // 0: GESTIÓN
      7,  // 1: MES
      18, // 2: MES (LITERAL)
      22, // 3: FECHA LÍMITE
      11, // 4: DÍAS RETRASO
      17, // 5: UFV OBLIGACIÓN
      23, // 6: SALARIO COTIZABLE
      20, // 7: APORTE 10%
      20, // 8: APORTE ACTUALIZADO
      17, // 9: ACTUALIZACIÓN
      17, // 10: INTERES
      15, // 11: MULTA S/INT. 10%
      17, // 12: COTIZACIÓN ÚLTIMA
      17, // 13: ACTUALIZACIÓN ÚLTIMA
      15, // 14: MULTA 1%
      30  // 15: TOTAL A CANCELAR
    ];

    const xTab = margenX;

    // Fila Superheader (alto 5.2 mm)
    // Bloque 1: Cols 0-7 (129 mm)
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.rect(xTab, y, 130, 5.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(30, 41, 59);
    doc.text('OBLIGACIÓN PATRONAL FORMAL', xTab + 130 / 2, y + 3.6, { align: 'center' });

    // Bloque 2: Cols 8-11 (69 mm)
    doc.setFillColor(224, 238, 255);
    doc.rect(xTab + 130, y, 69, 5.2, 'FD');
    doc.setTextColor(11, 46, 89);
    doc.text('MULTA POR PAGO DE APORTE FUERA DE PLAZO', xTab + 130 + 34.5, y + 3.6, { align: 'center' });

    // Bloque 3: Cols 12-14 (49 mm)
    doc.setFillColor(254, 243, 199);
    doc.rect(xTab + 199, y, 49, 5.2, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFontSize(5.5);
    doc.text('MULTA PRESENTACIÓN FUERA PLAZO (DS 25714, Art 2)', xTab + 199 + 24.5, y + 3.6, { align: 'center' });

    // Bloque 4: Col 15 (30 mm)
    doc.setFillColor(226, 232, 240);
    doc.rect(xTab + 248, y, 30, 5.2, 'FD');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(6.2);
    doc.text('TOTAL A CANCELAR', xTab + 248 + 15, y + 3.6, { align: 'center' });

    // Fila Subheaders (alto 6.8 mm)
    y += 5.2;
    const titulosSub: Array<{ texto: string; alig?: 'center' | 'right' | 'left' }> = [
      { texto: 'GESTIÓN', alig: 'center' },
      { texto: 'MES', alig: 'center' },
      { texto: 'MES (LITERAL)', alig: 'left' },
      { texto: 'FECHA LÍMITE', alig: 'center' },
      { texto: 'DÍAS RETR.', alig: 'center' },
      { texto: 'UFV DÍA OBLIG.', alig: 'right' },
      { texto: 'SALARIO COTIZ.', alig: 'right' },
      { texto: 'APORTE 10%', alig: 'right' },
      { texto: 'APORTE ACTUALIZ.', alig: 'right' },
      { texto: 'ACTUALIZACIÓN', alig: 'right' },
      { texto: 'INTERES', alig: 'right' },
      { texto: 'MULTA 10%', alig: 'right' },
      { texto: 'COTIZ. ÚLT. PLLA.', alig: 'right' },
      { texto: 'ACT. ÚLT. PLLA.', alig: 'right' },
      { texto: 'MULTA 1%', alig: 'right' },
      { texto: 'TOTAL A PAGAR', alig: 'right' },
    ];

    // Subheaders Paso 1: Fondo de celdas (gris muy claro limpio)
    let cx = xTab;
    doc.setDrawColor(100, 116, 139);
    for (let i = 0; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      doc.setFillColor(241, 245, 249);
      doc.rect(cx, y, w, 6.8, 'FD');
      cx += w;
    }

    // Subheaders Paso 2: Textos sobre celdas
    cx = xTab;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(30, 41, 59);
    for (let i = 0; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      const tx = titulosSub[i].alig === 'right' ? cx + w - 1 : titulosSub[i].alig === 'center' ? cx + w / 2 : cx + 1;
      const partes = doc.splitTextToSize(titulosSub[i].texto, w - 1.5);
      doc.text(partes, tx, y + (partes.length > 1 ? 2.8 : 4.5), { align: titulosSub[i].alig || 'left' });
      cx += w;
    }

    // Filas de Datos (alto 5.8 mm) - Celdas con fondo BLANCO puro
    y += 6.8;
    const celdasFila = [
      String(datos.gestion),
      String(datos.mes),
      datos.nombreMes.toUpperCase(),
      this.formatearFechaCorta(datos.mora.fechaObligacionFormal),
      String(datos.mora.diasRetraso),
      this.formatearNumero(datos.mora.ufvFechaObligacion, 5),
      this.formatearMonto(baseCotizableTotal),
      this.formatearMonto(datos.mora.aporteBase),
      this.formatearMonto(datos.mora.aporteActualizado),
      this.formatearMonto(datos.mora.actualizacionUfv),
      this.formatearMonto(datos.mora.intereses),
      this.formatearMonto(datos.mora.multa10Interes),
      this.formatearMonto(cotizUltimaBase),
      this.formatearMonto(datos.mora.cotizacionUltimaActualizada),
      this.formatearMonto(datos.mora.multa1PorcientoPlazo),
      this.formatearMonto(datos.mora.totalLiquidacion)
    ];

    // Datos Paso 1: Dibujar rectángulos con fondo BLANCO PURO (#FFFFFF) para todas las 16 columnas
    cx = xTab;
    doc.setDrawColor(148, 163, 184);
    for (let i = 0; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      doc.setFillColor(255, 255, 255);
      doc.rect(cx, y, w, 5.8, 'FD');
      cx += w;
    }

    // Datos Paso 2: Dibujar textos sobre fondo blanco (negro slate para cálculos, rojo para inputs según plantilla)
    cx = xTab;
    doc.setFontSize(6.2);
    for (let i = 0; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      const alig = titulosSub[i].alig;
      const tx = alig === 'right' ? cx + w - 1.2 : alig === 'center' ? cx + w / 2 : cx + 1.2;
      if (i === 0 || i === 1 || i === 6) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(185, 28, 28); // Rojo oficial para variables de entrada
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(15, 23, 42); // Gris oscuro slate (#0f172a) nítido sobre blanco para cálculos
      }
      doc.text(celdasFila[i], tx, y + 4.1, { align: alig || 'left' });
      cx += w;
    }

    // Fila TOTALES (alto 6.2 mm)
    y += 5.8;
    const wTotalesLabel = anchosCols.slice(0, 6).reduce((a, b) => a + b, 0); // 87 mm

    // Totales Paso 1: Fondos
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(100, 116, 139);
    doc.rect(xTab, y, wTotalesLabel, 6.2, 'FD');

    cx = xTab + wTotalesLabel;
    for (let i = 6; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      // Fondo blanco en totales, excepto total final con suave realce
      doc.setFillColor(i === 15 ? 238 : 255, i === 15 ? 242 : 255, 255);
      doc.rect(cx, y, w, 6.2, 'FD');
      cx += w;
    }

    // Totales Paso 2: Textos
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    doc.text('TOTALES', xTab + wTotalesLabel / 2, y + 4.3, { align: 'center' });

    cx = xTab + wTotalesLabel;
    doc.setFontSize(6.2);
    for (let i = 6; i < anchosCols.length; i++) {
      const w = anchosCols[i];
      doc.setTextColor(i === 15 ? 11 : 15, i === 15 ? 46 : 23, i === 15 ? 89 : 42);
      const tx = cx + w - 1.2;
      doc.text(celdasFila[i], tx, y + 4.3, { align: 'right' });
      cx += w;
    }

    // 5. Caja Son Letras
    y += 7.5;
    doc.setDrawColor(148, 163, 184);
    doc.setFillColor(248, 250, 252);
    doc.rect(xTab, y, 278, 6.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(15, 23, 42);
    doc.text(`Son: ${datos.importeTotalEnLetras}`, xTab + 3, y + 4.4);

    // 6. Sección Inferior: Resumen General (Izquierda) y Firmas + Sello (Derecha)
    y += 9.5;
    const yBloqueInf = y;

    // Resumen General (Tabla Izquierda: 125 mm)
    const wRes = 125;
    doc.setFillColor(11, 46, 89);
    doc.rect(xTab, y, wRes, 5.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    doc.text('RESUMEN GENERAL', xTab + 3, y + 3.8);

    const filasResumen = [
      { c1: '* APORTE 10%', c2: this.formatearMonto(datos.mora.aporteBase), bold: false, fill: 255, highlight: false },
      { c1: 'TOTAL COTIZACIONES', c2: this.formatearMonto(datos.mora.aporteBase), bold: true, fill: 248, highlight: false },
      { c1: '* ACTUALIZACIÓN POR UFV (LEY 2434)', c2: this.formatearMonto(datos.mora.actualizacionUfv), bold: false, fill: 255, highlight: false },
      { c1: '* INTERESES POR MORA (TASA BCB)', c2: this.formatearMonto(datos.mora.intereses), bold: false, fill: 255, highlight: false },
      { c1: '* MULTA DEL 10% SOBRE INTERESES (D.S. 25714)', c2: this.formatearMonto(datos.mora.multa10Interes), bold: false, fill: 255, highlight: false },
      { c1: '* MULTA POR PRESENTACIÓN DE PLLA. FUERA DE PLAZO (1%)', c2: this.formatearMonto(datos.mora.multa1PorcientoPlazo), bold: false, fill: 255, highlight: false },
      { c1: 'TOTAL MULTAS Y RECARGOS', c2: this.formatearMonto(datos.mora.totalRecargos), bold: true, fill: 241, highlight: false },
      { c1: 'TOTAL LIQUIDACIÓN A CANCELAR', c2: this.formatearMonto(datos.mora.totalLiquidacion), bold: true, fill: 224, highlight: true }
    ];

    let yr = y + 5.2;
    for (const fr of filasResumen) {
      doc.setDrawColor(148, 163, 184);
      doc.setFillColor(fr.fill, fr.highlight ? 238 : fr.fill, fr.highlight ? 255 : fr.fill);
      doc.rect(xTab, yr, wRes - 35, 4.8, 'FD');
      doc.setFillColor(fr.fill, fr.highlight ? 238 : fr.fill, fr.highlight ? 255 : fr.fill);
      doc.rect(xTab + wRes - 35, yr, 35, 4.8, 'FD');

      doc.setFont('helvetica', fr.bold ? 'bold' : 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(fr.highlight ? 11 : 30, fr.highlight ? 46 : 41, fr.highlight ? 89 : 59);
      doc.text(fr.c1, xTab + 2, yr + 3.4);
      doc.text(`Bs ${fr.c2}`, xTab + wRes - 2, yr + 3.4, { align: 'right' });
      yr += 4.8;
    }

    // Bloque Derecho: Firmas, Lugar, Fecha y Nota Legal (X = 145 mm, W = 142 mm)
    const xDer = xTab + wRes + 10;
    const wDer = 278 - wRes - 10;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Elaborado por: Sello, nombre y firma', xDer, yBloqueInf + 3.5);

    const yFirmas = yBloqueInf + 17;
    // Firma 1: Empleador
    doc.setDrawColor(100, 116, 139);
    doc.line(xDer + 4, yFirmas, xDer + 64, yFirmas);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(datos.representanteLegal.nombre, xDer + 34, yFirmas + 3.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text(`C.I. ${datos.representanteLegal.ci}`, xDer + 34, yFirmas + 6.8, { align: 'center' });
    doc.text('Firma Empleador / Representante', xDer + 34, yFirmas + 10, { align: 'center' });

    // Firma 2: CSCyRA
    doc.line(xDer + 76, yFirmas, xDer + 136, yFirmas);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text('DEPTO. CONTROL DE EMPRESAS', xDer + 106, yFirmas + 3.5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', xDer + 106, yFirmas + 6.8, { align: 'center' });
    doc.text('Sello y Firma de Recepción Oficial', xDer + 106, yFirmas + 10, { align: 'center' });

    // Lugar y Fecha
    const fechaTexto = `${datos.mora.regionalMora || 'La Paz'}, ${this.formatearFechaTexto(datos.mora.fechaPago)}`;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(fechaTexto, xDer + wDer, yFirmas + 18, { align: 'right' });

    // Nota Oficial inferior
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(239, 68, 68);
    doc.rect(xDer, yFirmas + 21, wDer, 7, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(185, 28, 28);
    doc.text(
      'NOTA: SÓLO DEBERÁ MODIFICAR LAS COLUMNAS Y CELDAS DE COLOR ROJO, LAS DEMÁS COLUMNAS Y CELDAS CONTIENEN FÓRMULAS.',
      xDer + 2,
      yFirmas + 25.5
    );

    this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);

    const mesPad = String(datos.mes).padStart(2, '0');
    return { doc, nombreArchivo: `Liquidacion_Fuera_Plazo_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
  }

  async construirCot01Doc(datos: DatosDocumentosPortalPdf): Promise<{ doc: jsPDF; nombreArchivo: string }> {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const logo = await this.obtenerLogoCscra();
    const margenX = 14;

    let y = this.dibujarEncabezadoInstitucional(doc, {
      titulo: 'CAJA DE SALUD DE CAMINOS Y R.A.',
      subtitulo: 'RESUMEN MENSUAL DE PLANILLAS DE SALARIOS',
      nota: '(A ESTE RESUMEN DEBE IR ADJUNTAS LAS PLANILLAS SALARIALES)',
      etiquetaDerecha: 'FORM. COT. 01',
      codigoCut: datos.codigoTramiteCut,
      logo,
    });

    y = this.dibujarBarraSeccion(doc, margenX, y, '(A) NOMBRE O RAZÓN SOCIAL DE LA EMPRESA O INSTITUCIÓN', 182);
    y = this.dibujarGrillaMetadatos(doc, margenX, y, [
      [
        { etiqueta: 'NOMBRE O RAZÓN SOCIAL', valor: datos.empresa.razonSocial, ancho: 122 },
        { etiqueta: 'N.º PATRONAL CSC', valor: datos.empresa.numeroPatronal, ancho: 60 },
      ],
      [
        { etiqueta: 'N.º NIT', valor: datos.empresa.nit, ancho: 36 },
        { etiqueta: 'PERÍODO MES / AÑO', valor: `${datos.nombreMes.toUpperCase()} (${datos.mes}) / ${datos.gestion}`, ancho: 58 },
        { etiqueta: 'E-MAIL', valor: datos.empresa.email || '—', ancho: 52 },
        { etiqueta: 'TELÉFONO', valor: datos.empresa.telefono || '—', ancho: 36 },
      ],
      [
        { etiqueta: 'ZONA / BARRIO', valor: datos.empresa.zona || '—', ancho: 62 },
        { etiqueta: 'CALLE / AV.', valor: datos.empresa.calle || '—', ancho: 92 },
        { etiqueta: 'N.º', valor: datos.empresa.nro || '—', ancho: 28 },
      ],
    ]);

    y += 3;
    y = this.dibujarBarraSeccion(doc, margenX, y, `(B) FORMULARIOS ANEXOS — TRÁMITE: ${datos.tipoTramiteCot01}`, 182);
    y = this.dibujarGrillaMetadatos(doc, margenX, y, [
      [
        { etiqueta: 'COD. 01 FORM. COT. 02 N.º', valor: datos.formCot02Nro || '—', ancho: 60 },
        { etiqueta: 'COD. 02 FORM. COT. 03 N.º', valor: datos.formCot03Nro || '—', ancho: 60 },
        { etiqueta: '(B.1) FORMULARIO INSPECCIÓN', valor: datos.formularioInspeccion || '—', ancho: 62 },
      ],
    ]);

    y += 3;
    y = this.dibujarBarraSeccion(doc, margenX, y, '(C) DETERMINACIÓN DE LA BASE COTIZABLE', 182);
    const colsC: ColumnaTablaPdf[] = [
      { titulo: 'N°', ancho: 10, alineacion: 'center' },
      { titulo: 'TIPO DE PERSONAL', ancho: 64, alineacion: 'left' },
      { titulo: 'N° TRAB.', ancho: 20, alineacion: 'center' },
      { titulo: 'TOTAL PLANILLA', ancho: 32, alineacion: 'right' },
      { titulo: 'APORTE %', ancho: 18, alineacion: 'center' },
      { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
      { titulo: 'IMPORTE (BS)', ancho: 26, alineacion: 'right' },
    ];
    const filasC: FilaTablaPdf[] = [
      { celdas: ['1', 'PERMANENTES', String(datos.seccionC.permanentes.nro), this.formatearMonto(datos.seccionC.permanentes.totalPlanilla), '10 %', '03', this.formatearMonto(datos.seccionC.permanentes.importe)] },
      { celdas: ['2', 'EVENTUALES', String(datos.seccionC.eventuales.nro), this.formatearMonto(datos.seccionC.eventuales.totalPlanilla), '10 %', '04', this.formatearMonto(datos.seccionC.eventuales.importe)] },
      { celdas: ['3', 'RENTISTAS', String(datos.seccionC.rentistas.nro), this.formatearMonto(datos.seccionC.rentistas.totalPlanilla), '3 %', '05', this.formatearMonto(datos.seccionC.rentistas.importe)] },
      { celdas: ['4', 'APORTES VOLUNTARIOS', String(datos.seccionC.voluntarios.nro), this.formatearMonto(datos.seccionC.voluntarios.totalPlanilla), '10 %', '06', this.formatearMonto(datos.seccionC.voluntarios.importe)] },
      {
        esDestacado: true,
        celdas: ['5', 'DIFERENCIA SMN (R.A. ASUSS 035/2026)', String(datos.seccionC.diferenciaSmn.nro), this.formatearMonto(datos.seccionC.diferenciaSmn.totalPlanilla), '10 %', '07', this.formatearMonto(datos.seccionC.diferenciaSmn.importe)],
      },
      { celdas: ['6', 'OTROS', String(datos.seccionC.otros.nro), this.formatearMonto(datos.seccionC.otros.totalPlanilla), '—', '08', this.formatearMonto(datos.seccionC.otros.importe)] },
      {
        esTotal: true,
        celdas: ['7', 'TOTAL COTIZACIONES (C03+C04+C05+C06+C07+C08)', String(datos.seccionC.totalCotizaciones.nro), this.formatearMonto(datos.seccionC.totalCotizaciones.totalPlanilla), '', '09', this.formatearMonto(datos.seccionC.totalCotizaciones.importe)],
      },
    ];
    y = this.dibujarTabla(doc, margenX, y, colsC, filasC);

    y += 3;
    y = this.dibujarBarraSeccion(doc, margenX, y, '(D) RECARGOS (DECRETO SUPREMO 25714 DEL 23/03/2000)', 182);
    const colsD: ColumnaTablaPdf[] = [
      { titulo: 'N°', ancho: 12, alineacion: 'center' },
      { titulo: 'CONCEPTO RECARGO', ancho: 132, alineacion: 'left' },
      { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
      { titulo: 'IMPORTE (BS)', ancho: 26, alineacion: 'right' },
    ];
    const filasD: FilaTablaPdf[] = [
      { celdas: ['13', 'ACTUALIZACIÓN', '15', this.formatearMonto(datos.mora.actualizacionUfv)] },
      { celdas: ['14', 'INTERESES', '16', this.formatearMonto(datos.mora.intereses)] },
      { celdas: ['15', 'MULTA DEL 10% SOBRE INTERESES', '17', this.formatearMonto(datos.mora.multa10Interes)] },
      { celdas: ['16', 'MULTA POR PRESENTACIÓN DE PLANILLAS SALARIALES FUERA DE PLAZO', '18', this.formatearMonto(datos.mora.multa1PorcientoPlazo)] },
      { esTotal: true, celdas: ['17', 'TOTAL RECARGOS GENERADOS (E15+E16+E17+E18)', '19', this.formatearMonto(datos.mora.totalRecargos)] },
    ];
    y = this.dibujarTabla(doc, margenX, y, colsD, filasD);

    y += 3;
    y = this.dibujarBarraSeccion(doc, margenX, y, '(E) IMPORTE A CANCELAR', 182);
    const colsE: ColumnaTablaPdf[] = [
      { titulo: 'N°', ancho: 12, alineacion: 'center' },
      { titulo: 'IMPORTE LITERAL', ancho: 132, alineacion: 'left' },
      { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
      { titulo: 'TOTAL BS', ancho: 26, alineacion: 'right' },
    ];
    y = this.dibujarTabla(doc, margenX, y, colsE, [
      { esTotal: true, esDestacado: true, celdas: ['18', `SON: ${datos.importeTotalEnLetras}`, '20', `Bs ${this.formatearMonto(datos.importeTotalACancelar)}`] },
    ]);

    if (y > 225) {
      doc.addPage();
      y = 14;
    } else {
      y += 3;
    }

    y = this.dibujarBarraSeccion(doc, margenX, y, '(F) DECLARACIÓN JURADA', 182);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    const textoJuramento = '"JURO LA EXACTITUD DE LOS DATOS CONSIGNADOS EN LA PRESENTE DECLARACIÓN JURADA. Inciso i) Artículo N.º 59 del Decreto Ley N.º 13214."';
    const lineasJuramento = doc.splitTextToSize(textoJuramento, 178);
    doc.text(lineasJuramento, margenX + 2, y + 4);
    y += lineasJuramento.length * 3.8 + 4;

    this.dibujarFirmasDobleColumna(
      doc,
      margenX,
      y,
      datos.representanteLegal,
      'SELLO Y FECHA DE RECEPCIÓN CSCyRA',
      'Ventanilla de Cotizaciones',
      datos.fechaDeclaracionTexto
    );

    const yBancos = Math.min(271, y + 32);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.rect(margenX, yBancos, 182, 10, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(11, 46, 89);
    doc.text(
      'Cuentas Fiscales Recaudadoras CSC: Banco Unión S.A. Cta. Fiscal N° 1-0000004928124 | Banco Mercantil Santa Cruz Cta. Cte. N° 4010294812',
      margenX + 3,
      yBancos + 4.2
    );
    doc.setFont('helvetica', 'normal');
    doc.text(
      'Presentar este formulario impreso junto al comprobante de depósito en Ventanilla CSCyRA (Edificio Gaby, Av. 6 de Agosto).',
      margenX + 3,
      yBancos + 8.1
    );

    this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);

    const mesPad = String(datos.mes).padStart(2, '0');
    return { doc, nombreArchivo: `FORM_COT01_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
  }

  private async obtenerLogoCscra(): Promise<string | null> {
    if (this.logoCache) return this.logoCache;
    this.logoCache = (async () => {
      try {
        if (typeof fetch !== 'function') return null;
        const resp = await fetch('assets/icon/logo-cscra.png');
        if (!resp.ok) return null;
        const blob = await resp.blob();
        return await new Promise<string | null>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(blob);
        });
      } catch {
        return null;
      }
    })();
    return this.logoCache;
  }

  private dibujarEncabezadoInstitucional(
    doc: jsPDF,
    cfg: {
      titulo: string;
      subtitulo: string;
      nota: string;
      etiquetaDerecha: string;
      codigoCut: string;
      estadoExtra?: string;
      logo: string | null;
    }
  ): number {
    const anchoPagina = doc.internal.pageSize.getWidth();
    const margenX = doc.internal.pageSize.getWidth() > 220 ? 12 : 14;
    const anchoContenido = anchoPagina - margenX * 2;
    const cajaDerAncho = 54;
    const inicioTextoX = cfg.logo ? margenX + 18 : margenX;

    doc.setDrawColor(15, 23, 42);
    doc.setFillColor(248, 250, 252);
    doc.rect(margenX, 10, anchoContenido, 22, 'FD');

    if (cfg.logo) {
      try {
        doc.addImage(cfg.logo, 'PNG', margenX + 2, 12.5, 14, 14);
      } catch {
        // Ignora errores de imagen en entornos sin canvas
      }
    }

    doc.setTextColor(11, 46, 89);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(cfg.titulo, inicioTextoX, 15.5);

    doc.setTextColor(30, 41, 59);
    doc.setFontSize(8.5);
    doc.text(cfg.subtitulo, inicioTextoX, 20.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    const notaRecortada = doc.splitTextToSize(cfg.nota, anchoContenido - cajaDerAncho - 24);
    doc.text(notaRecortada.slice(0, 2), inicioTextoX, 25);

    const cajaX = margenX + anchoContenido - cajaDerAncho - 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(11, 46, 89);
    doc.rect(cajaX, 12, cajaDerAncho, 18, 'FD');

    doc.setTextColor(11, 46, 89);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(cfg.etiquetaDerecha, cajaX + cajaDerAncho / 2, 16.5, { align: 'center' });

    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(`NTC: ${cfg.codigoCut}`, cajaX + cajaDerAncho / 2, 21.8, { align: 'center' });

    if (cfg.estadoExtra) {
      doc.setFontSize(7);
      doc.setTextColor(180, 83, 9);
      doc.text(cfg.estadoExtra, cajaX + cajaDerAncho / 2, 26.8, { align: 'center' });
    }

    return 35;
  }

  private dibujarBarraSeccion(doc: jsPDF, x: number, y: number, texto: string, anchoCustom?: number): number {
    const ancho = anchoCustom ?? doc.internal.pageSize.getWidth() - x * 2;
    doc.setFillColor(11, 46, 89);
    doc.rect(x, y, ancho, 6, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(texto, x + 2.5, y + 4.2);
    return y + 6.5;
  }

  private dibujarGrillaMetadatos(
    doc: jsPDF,
    x: number,
    y: number,
    filas: Array<Array<{ etiqueta: string; valor: string; ancho: number }>>
  ): number {
    let cursorY = y;
    const altoFila = 8.5;
    for (const fila of filas) {
      let cursorX = x;
      for (const celda of fila) {
        doc.setDrawColor(148, 163, 184);
        doc.setFillColor(255, 255, 255);
        doc.rect(cursorX, cursorY, celda.ancho, altoFila, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(100, 116, 139);
        doc.text(celda.etiqueta, cursorX + 1.8, cursorY + 3.1);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        const val = doc.splitTextToSize(celda.valor || '—', celda.ancho - 3.6);
        doc.text(val[0] || '—', cursorX + 1.8, cursorY + 7);
        cursorX += celda.ancho;
      }
      cursorY += altoFila;
    }
    return cursorY;
  }

  private dibujarTabla(
    doc: jsPDF,
    x: number,
    y: number,
    columnas: ColumnaTablaPdf[],
    filas: FilaTablaPdf[]
  ): number {
    const altoPagina = doc.internal.pageSize.getHeight();
    const limiteInferior = altoPagina - 18;
    let cursorY = y;

    const dibujarCabecera = () => {
      let cx = x;
      const altoHeader = 7;
      doc.setDrawColor(100, 116, 139);
      for (const col of columnas) {
        doc.setFillColor(226, 232, 240);
        doc.rect(cx, cursorY, col.ancho, altoHeader, 'FD');
        cx += col.ancho;
      }
      cx = x;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      for (const col of columnas) {
        const tx =
          col.alineacion === 'right'
            ? cx + col.ancho - 1.5
            : col.alineacion === 'center'
            ? cx + col.ancho / 2
            : cx + 1.5;
        doc.text(col.titulo, tx, cursorY + 4.7, { align: col.alineacion || 'left' });
        cx += col.ancho;
      }
      cursorY += altoHeader;
    };

    dibujarCabecera();

    for (const fila of filas) {
      doc.setFont('helvetica', fila.esTotal ? 'bold' : 'normal');
      doc.setFontSize(7);
      const lineasPorCelda = columnas.map((col, idx) =>
        doc.splitTextToSize(String(fila.celdas[idx] ?? ''), Math.max(4, col.ancho - 3))
      );
      const maxLineas = Math.max(1, ...lineasPorCelda.map((l) => l.length));
      const altoFila = Math.max(6, maxLineas * 3.4 + 2.5);

      if (cursorY + altoFila > limiteInferior) {
        doc.addPage();
        cursorY = 14;
        dibujarCabecera();
      }

      // Paso 1: Fondos de celda limpios (blanco / destacado / total)
      let cx = x;
      doc.setDrawColor(148, 163, 184);
      for (let idx = 0; idx < columnas.length; idx++) {
        const col = columnas[idx];
        if (fila.esDestacado) {
          doc.setFillColor(238, 242, 255);
        } else if (fila.esTotal) {
          doc.setFillColor(241, 245, 249);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(cx, cursorY, col.ancho, altoFila, 'FD');
        cx += col.ancho;
      }

      // Paso 2: Textos sobre celdas
      cx = x;
      doc.setFont('helvetica', fila.esTotal ? 'bold' : 'normal');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      for (let idx = 0; idx < columnas.length; idx++) {
        const col = columnas[idx];
        const tx =
          col.alineacion === 'right'
            ? cx + col.ancho - 1.5
            : col.alineacion === 'center'
            ? cx + col.ancho / 2
            : cx + 1.5;
        doc.text(lineasPorCelda[idx], tx, cursorY + 4, { align: col.alineacion || 'left' });
        cx += col.ancho;
      }

      cursorY += altoFila;
    }

    return cursorY;
  }

  private dibujarCajaSonLetras(doc: jsPDF, x: number, y: number, ancho: number, textoLetras: string): number {
    doc.setDrawColor(15, 23, 42);
    doc.setFillColor(248, 250, 252);
    doc.rect(x, y, ancho, 10, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    const linea = doc.splitTextToSize(`SON: ${textoLetras}`, ancho - 6);
    doc.text(linea.slice(0, 2), x + 3, y + 6.2);
    return y + 10;
  }

  private dibujarFirmasDobleColumna(
    doc: jsPDF,
    x: number,
    y: number,
    representante: { nombre: string; ci: string },
    tituloDer: string,
    subtituloDer: string,
    pieDer: string
  ): void {
    const anchoBloque = 86;
    const xDer = x + 96;

    doc.setDrawColor(100, 116, 139);
    doc.line(x + 8, y + 14, x + anchoBloque - 8, y + 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(representante.nombre || 'REPRESENTANTE LEGAL', x + anchoBloque / 2, y + 18, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('REPRESENTANTE LEGAL / EMPLEADOR', x + anchoBloque / 2, y + 21.5, { align: 'center' });
    doc.text(`C.I.: ${representante.ci || '—'}`, x + anchoBloque / 2, y + 25, { align: 'center' });

    doc.rect(xDer, y, anchoBloque, 26, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(tituloDer, xDer + anchoBloque / 2, y + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(subtituloDer, xDer + anchoBloque / 2, y + 18.5, { align: 'center' });
    doc.text(pieDer, xDer + anchoBloque / 2, y + 22.5, { align: 'center' });
  }

  private dibujarFirmasCompactas(
    doc: jsPDF,
    y: number,
    representante: { nombre: string; ci: string },
    selloTexto: string
  ): void {
    const alto = doc.internal.pageSize.getHeight();
    const posY = Math.min(y, alto - 28);
    doc.setDrawColor(100, 116, 139);
    doc.line(20, posY + 10, 95, posY + 10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${representante.nombre} — C.I. ${representante.ci}`, 57.5, posY + 14, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text('Firma Empleador / Representante Legal', 57.5, posY + 17.5, { align: 'center' });

    doc.line(185, posY + 10, 270, posY + 10);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(selloTexto, 227.5, posY + 14, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text('Sello y Fecha de Recepción CSCyRA', 227.5, posY + 17.5, { align: 'center' });
  }

  private aplicarPiesDePagina(doc: jsPDF, codigoCut: string): void {
    const totalPaginas = doc.getNumberOfPages();
    for (let p = 1; p <= totalPaginas; p++) {
      doc.setPage(p);
      const ancho = doc.internal.pageSize.getWidth();
      const alto = doc.internal.pageSize.getHeight();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Portal del Empleador CSCyRA · Presentar en Edificio Gaby, Av. 6 de Agosto · NTC: ${codigoCut}`,
        14,
        alto - 7
      );
      doc.text(`Página ${p} de ${totalPaginas}`, ancho - 14, alto - 7, { align: 'right' });
    }
  }

  private formatearMonto(valor: number): string {
    return (Number(valor) || 0).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  private formatearNumero(valor: number | null, decimales: number): string {
    if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return 'Pendiente';
    return Number(valor).toFixed(decimales);
  }

  private formatearFechaCorta(fecha: string): string {
    if (!fecha) return '—';
    const match = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return fecha;
  }

  private formatearFechaTexto(fechaIso: string): string {
    if (!fechaIso) return 'fecha actual';
    const partes = String(fechaIso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!partes) return fechaIso;
    const anio = partes[1];
    const mesNum = parseInt(partes[2], 10);
    const dia = parseInt(partes[3], 10);
    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];
    const nombreMes = meses[mesNum - 1] || 'mes';
    return `${dia} de ${nombreMes} de ${anio}`;
  }
}
