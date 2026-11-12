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
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const logo = await this.obtenerLogoCscra();
    const margenX = 14;

    let y = this.dibujarEncabezadoInstitucional(doc, {
      titulo: 'CAJA DE SALUD DE CAMINOS Y R.A.',
      subtitulo: `DEPARTAMENTO DE CONTROL DE EMPRESAS — ${datos.mora.regionalMora}`,
      nota: 'LIQUIDACIÓN DE APORTES DEVENGADOS Y PRESENTACIÓN DE PLANILLAS FUERA DE PLAZO (D.S. 25714 / LEY 2434)',
      etiquetaDerecha: 'D.S. 25714',
      codigoCut: datos.codigoTramiteCut,
      estadoExtra: datos.mora.esPeriodoEnMora ? `EN MORA (${datos.mora.diasRetraso} DÍAS)` : 'EN TÉRMINO LEGAL',
      logo,
    });

    y = this.dibujarGrillaMetadatos(doc, margenX, y, [
      [
        { etiqueta: 'NOMBRE O RAZÓN SOCIAL', valor: datos.empresa.razonSocial, ancho: 94 },
        { etiqueta: 'N.º PATRONAL', valor: datos.empresa.numeroPatronal, ancho: 44 },
        { etiqueta: 'NIT', valor: datos.empresa.nit, ancho: 44 },
      ],
      [
        { etiqueta: 'PERÍODO COTIZADO', valor: `${datos.nombreMes.toUpperCase()} / ${datos.gestion}`, ancho: 62 },
        { etiqueta: 'FECHA OBLIGACIÓN FORMAL', valor: this.formatearFechaCorta(datos.mora.fechaObligacionFormal), ancho: 60 },
        { etiqueta: 'FECHA EFECTIVA PAGO', valor: this.formatearFechaCorta(datos.mora.fechaPago), ancho: 60 },
      ],
      [
        { etiqueta: 'DÍA ANTERIOR AL PAGO', valor: this.formatearFechaCorta(datos.mora.fechaAnteriorPago), ancho: 62 },
        { etiqueta: 'DÍAS RETRASO', valor: `${datos.mora.diasRetraso} días`, ancho: 60 },
        { etiqueta: 'TASA INTERÉS BANCARIA', valor: `${(datos.mora.tasaInteresAnual * 100).toFixed(2)}% anual`, ancho: 60 },
      ],
      [
        { etiqueta: 'UFV FECHA OBLIGACIÓN', valor: this.formatearNumero(datos.mora.ufvFechaObligacion, 5), ancho: 62 },
        { etiqueta: 'UFV DÍA ANTERIOR PAGO', valor: this.formatearNumero(datos.mora.ufvFechaAnteriorPago, 5), ancho: 60 },
        { etiqueta: 'FACTOR UFV', valor: this.formatearNumero(datos.mora.factorUfv, 8), ancho: 60 },
      ],
    ]);

    y += 4;
    const columnas: ColumnaTablaPdf[] = [
      { titulo: 'CÓD.', ancho: 14, alineacion: 'center' },
      { titulo: 'CONCEPTO LEGAL / RUBRO LIQUIDADO', ancho: 86, alineacion: 'left' },
      { titulo: 'BASE DE CÁLCULO', ancho: 28, alineacion: 'right' },
      { titulo: 'FACTOR / TASA', ancho: 26, alineacion: 'center' },
      { titulo: 'IMPORTE (BS)', ancho: 28, alineacion: 'right' },
    ];

    const baseCotizableTotal = datos.seccionC.totalCotizaciones.totalPlanilla || datos.totales.totalGanadoGlobal + datos.totales.totalDiferenciaSmn;
    const filas: FilaTablaPdf[] = [
      {
        celdas: [
          '09',
          'APORTE PATRONAL DEL PERÍODO (10% TOTAL COTIZABLE)',
          `Bs ${this.formatearMonto(baseCotizableTotal)}`,
          '10.00 %',
          `Bs ${this.formatearMonto(datos.mora.aporteBase)}`,
        ],
      },
      {
        celdas: [
          '—',
          'Aporte Patronal Actualizado al Día Anterior al Pago (UFV)',
          `Bs ${this.formatearMonto(datos.mora.aporteBase)}`,
          this.formatearNumero(datos.mora.factorUfv, 8),
          `Bs ${this.formatearMonto(datos.mora.aporteActualizado)}`,
        ],
      },
      {
        celdas: [
          '15',
          'ACTUALIZACIÓN POR MANTENIMIENTO DE VALOR UFV (D.S. 25714 / LEY 2434)',
          'Diferencia UFV',
          'UFV BCB',
          `Bs ${this.formatearMonto(datos.mora.actualizacionUfv)}`,
        ],
      },
      {
        celdas: [
          '16',
          `INTERESES BANCARIOS COMERCIALES (${(datos.mora.tasaInteresAnual * 100).toFixed(2)}% / 360 × ${datos.mora.diasRetraso} DÍAS)`,
          `Bs ${this.formatearMonto(datos.mora.aporteActualizado)}`,
          `${(datos.mora.tasaInteresAnual * 100).toFixed(2)}% anual`,
          `Bs ${this.formatearMonto(datos.mora.intereses)}`,
        ],
      },
      {
        celdas: [
          '17',
          'MULTA DEL 10% SOBRE INTERÉS POR MORA (D.S. 25714 ART. 2 PARÁG. I)',
          `Bs ${this.formatearMonto(datos.mora.intereses)}`,
          '10.00 %',
          `Bs ${this.formatearMonto(datos.mora.multa10Interes)}`,
        ],
      },
      {
        celdas: [
          '18',
          'MULTA 1% POR PRESENTACIÓN FUERA DE PLAZO (D.S. 25714 ART. 2 PARÁG. II)',
          `Bs ${this.formatearMonto(datos.mora.cotizacionUltimaActualizada)}`,
          '1.00 %',
          `Bs ${this.formatearMonto(datos.mora.multa1PorcientoPlazo)}`,
        ],
      },
      {
        esTotal: true,
        celdas: [
          '19',
          'TOTAL RECARGOS LIQUIDADOS (CÓD. 15 + CÓD. 16 + CÓD. 17 + CÓD. 18)',
          '',
          '',
          `Bs ${this.formatearMonto(datos.mora.totalRecargos)}`,
        ],
      },
      {
        esTotal: true,
        esDestacado: true,
        celdas: [
          '20',
          'TOTAL GENERAL DE LIQUIDACIÓN A PAGAR (APORTE BASE + RECARGOS)',
          '',
          '',
          `Bs ${this.formatearMonto(datos.mora.totalLiquidacion)}`,
        ],
      },
    ];

    y = this.dibujarTabla(doc, margenX, y, columnas, filas);
    y = this.dibujarCajaSonLetras(doc, margenX, y + 4, 182, datos.importeTotalEnLetras);
    this.dibujarFirmasDobleColumna(
      doc,
      margenX,
      y + 12,
      datos.representanteLegal,
      'DEPTO. CONTROL DE EMPRESAS',
      'CAJA DE SALUD DE CAMINOS Y R.A.',
      'SELLO OFICIAL DE LIQUIDACIÓN'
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
      doc.setFillColor(226, 232, 240);
      doc.setDrawColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(15, 23, 42);
      for (const col of columnas) {
        doc.rect(cx, cursorY, col.ancho, altoHeader, 'FD');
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

      let cx = x;
      for (let idx = 0; idx < columnas.length; idx++) {
        const col = columnas[idx];
        doc.setDrawColor(148, 163, 184);
        if (fila.esDestacado) {
          doc.setFillColor(238, 242, 255);
        } else if (fila.esTotal) {
          doc.setFillColor(241, 245, 249);
        } else {
          doc.setFillColor(255, 255, 255);
        }
        doc.rect(cx, cursorY, col.ancho, altoFila, 'FD');

        doc.setFont('helvetica', fila.esTotal ? 'bold' : 'normal');
        doc.setFontSize(7);
        doc.setTextColor(15, 23, 42);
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
}
