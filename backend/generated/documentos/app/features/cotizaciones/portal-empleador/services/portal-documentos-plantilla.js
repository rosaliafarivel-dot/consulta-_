"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PortalDocumentosPlantilla = void 0;
exports.moraPdfPortal = moraPdfPortal;
const jspdf_1 = __importDefault(require("jspdf"));
const numero_a_letras_util_1 = require("../../../../core/utils/numero-a-letras.util");
function moraPdfPortal(liquidacion, regionalMora = '') {
    const { resultado: res, parametrosInstitucionales: parametros } = liquidacion;
    return {
        esPeriodoEnMora: res.esPeriodoEnMora, regionalMora, fechaPago: liquidacion.fechaPago,
        fechaObligacionFormal: liquidacion.fechaObligacionFormal, fechaAnteriorPago: liquidacion.fechaAnteriorPago,
        diasRetraso: res.diasRetrasoMora, tasaInteresAnual: parametros.tasaInteresAnualMora,
        salarioCotizableUltimaPlanilla: parametros.salarioCotizableUltimaPlanilla, cotizacionUltimaPlanilla: res.cotizacionUltimaPlanilla,
        ufvFechaObligacion: liquidacion.ufvObligacion?.valor ?? null, ufvFechaAnteriorPago: liquidacion.ufvPago?.valor ?? null,
        factorUfv: res.factorUfvMora, aporteBase: res.aporteBaseMora, aporteActualizado: res.aporteActualizadoMora,
        actualizacionUfv: res.actualizacionMora, intereses: res.interesMora, multa10Interes: res.multa10InteresMora,
        cotizacionUltimaActualizada: res.cotizacionUltimaActualizada, multa1PorcientoPlazo: res.multa1PorcientoPlazoMora,
        totalRecargos: res.totalRecargosMora, gastosJudiciales: parametros.gastosJudicialesMora, totalLiquidacion: res.totalLiquidacionMora,
    };
}
const clavePeriodoPdf = ({ gestion, mes }) => `${gestion}-${String(mes).padStart(2, '0')}`;
const mesesPdf = new Intl.DateTimeFormat('es-BO', { month: 'long', timeZone: 'UTC' });
const sumarImportesPdf = (importes) => importes.reduce((total, valor) => total + Math.round(valor * 100), 0) / 100;
/**
 * Genera y descarga en formato PDF los formularios oficiales presentados desde
 * el Portal del Empleador para su entrega física en Ventanilla CSCyRA.
 */
class PortalDocumentosPlantilla {
    cargarLogo;
    logoCache;
    constructor(cargarLogo = cargarLogoNavegador) {
        this.cargarLogo = cargarLogo;
    }
    tieneLiquidacionFueraDePlazo(datos) {
        return Boolean(datos.mora.esPeriodoEnMora || datos.mora.totalRecargos > 0 || datos.mora.diasRetraso > 0);
    }
    documentoLiquidacion(datos) {
        const periodos = (datos.grupo?.periodos ?? []).map(clavePeriodoPdf);
        const conjunta = periodos.length > 1;
        const meses = periodos.length > 24
            ? `${periodos[0]}_${periodos[periodos.length - 1]}_${periodos.length}_periodos`
            : periodos.join('_');
        return {
            numero: 2, tipo: 'LIQUIDACION_MORA',
            etiqueta: conjunta ? 'Detalle de liquidación de devengados' : 'Descargar liquidación y planillas fuera de plazo',
            descripcion: conjunta ? periodos.join(' · ')
                : `Hoja Oficial D.S. 25714 (${datos.mora.diasRetraso} días de retraso · Recargos Bs ${this.formatearMonto(datos.mora.totalRecargos)})`,
            nombreArchivo: conjunta ? `Liquidacion_Devengados_${meses}.pdf`
                : `Liquidacion_Fuera_Plazo_${datos.codigoTramiteCut}_${clavePeriodoPdf(datos)}.pdf`,
        };
    }
    obtenerDocumentosDisponibles(datos) {
        const mesPad = String(datos.mes).padStart(2, '0');
        const sufijo = `${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}`;
        const items = [
            {
                numero: 1,
                tipo: 'PLANILLA_SUELDOS',
                etiqueta: 'Descargar planilla de sueldos',
                descripcion: datos.trabajadoresBajoSmn.length > 0
                    ? `Nómina salarial (${datos.trabajadores.length} trabajadores) + Subtabla de Nivelación SMN`
                    : `Nómina de dependientes (${datos.trabajadores.length} trabajadores)`,
                nombreArchivo: `Planilla_Sueldos_${sufijo}.pdf`,
            },
        ];
        if ((datos.grupo?.periodos.length ?? 0) > 1 || this.tieneLiquidacionFueraDePlazo(datos)) {
            items.push(this.documentoLiquidacion(datos));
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
    async construirDocumento(tipo, datos) {
        if (tipo === 'PLANILLA_SUELDOS') {
            return this.construirPlanillaSueldosDoc(datos);
        }
        if (tipo === 'LIQUIDACION_MORA') {
            return this.construirLiquidacionMoraDoc(datos);
        }
        return this.construirCot01Doc(datos);
    }
    marcarPrevisualizacion(doc) {
        for (let pagina = 1; pagina <= doc.getNumberOfPages(); pagina++) {
            doc.setPage(pagina);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8);
            doc.setTextColor(128, 39, 39);
            doc.text('BORRADOR · PREVISUALIZACIÓN', doc.internal.pageSize.getWidth() / 2, doc.internal.pageSize.getHeight() - 12, { align: 'center' });
        }
    }
    async construirPlanillaSueldosDoc(datos) {
        const doc = new jspdf_1.default({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        if (datos.sigep) {
            return this.construirPlanillaSueldosSigepDoc(doc, datos);
        }
        const logo = await this.obtenerLogoCscra();
        const margenX = 6;
        const anchoTotal = 285;
        let y = this.dibujarEncabezadoInstitucional(doc, {
            titulo: 'CAJA DE SALUD DE CAMINOS Y R.A.',
            subtitulo: 'PLANILLA SALARIAL — FORMATO MINISTERIO DE TRABAJO',
            nota: `${datos.empresa.razonSocial} | N° Patronal: ${datos.empresa.numeroPatronal} | NIT: ${datos.empresa.nit} | Período: ${datos.nombreMes} / ${datos.gestion}`,
            etiquetaDerecha: 'PLANILLA SALARIAL',
            codigoCut: datos.codigoTramiteCut,
            logo,
            margenX,
        });
        y = this.dibujarBarraSeccion(doc, margenX, y, 'II. NÓMINA DE DEPENDIENTES (FORMATO MINISTERIO DE TRABAJO — 26 COLUMNAS)', anchoTotal);
        const gruposNomina = [
            { titulo: 'DATOS DEL TRABAJADOR', ancho: 116 },
            { titulo: 'INGRESOS (EN BOLIVIANOS)', ancho: 83 },
            { titulo: 'DESCUENTOS DE LEY, LÍQUIDO Y FIRMA', ancho: 60 },
            { titulo: 'COTIZACIÓN CSC', ancho: 26 },
        ];
        const columnasNomina = [
            { titulo: 'Nº', ancho: 5, alineacion: 'center' },
            { titulo: 'Documento de identidad', ancho: 15, alineacion: 'left' },
            { titulo: 'Apellidos y nombres', ancho: 25, alineacion: 'left' },
            { titulo: 'País de nacionalidad', ancho: 11, alineacion: 'left' },
            { titulo: 'Fecha de nacimiento', ancho: 11, alineacion: 'center' },
            { titulo: 'Sexo (V/M)', ancho: 6, alineacion: 'center' },
            { titulo: 'Ocupación que desempeña', ancho: 18, alineacion: 'left' },
            { titulo: 'Fecha de ingreso', ancho: 11, alineacion: 'center' },
            { titulo: 'Horas (Día)', ancho: 7, alineacion: 'center' },
            { titulo: 'Días (Mes)', ancho: 7, alineacion: 'center' },
            { titulo: '(1) Haber básico', ancho: 11, alineacion: 'right' },
            { titulo: '(2) Bono de Antigüedad', ancho: 10, alineacion: 'right' },
            { titulo: '(3) Bono de producción', ancho: 10, alineacion: 'right' },
            { titulo: '(4) Subsidio de frontera', ancho: 10, alineacion: 'right' },
            { titulo: '(5) Trabajo extraord.', ancho: 10, alineacion: 'right' },
            { titulo: '(6) Pago dominical', ancho: 10, alineacion: 'right' },
            { titulo: '(7) Otros bonos', ancho: 10, alineacion: 'right' },
            { titulo: '(8) TOTAL GANADO', ancho: 12, alineacion: 'right' },
            { titulo: '(9) Aporte AFPs', ancho: 10, alineacion: 'right' },
            { titulo: '(10) RC-IVA', ancho: 9, alineacion: 'right' },
            { titulo: '(11) Otros desc.', ancho: 9, alineacion: 'right' },
            { titulo: '(12) TOTAL DESC.', ancho: 11, alineacion: 'right' },
            { titulo: '(13) LÍQUIDO PAGABLE', ancho: 11, alineacion: 'right' },
            { titulo: '(14) Firma', ancho: 10, alineacion: 'center' },
            { titulo: 'Tipo Personal', ancho: 15, alineacion: 'center' },
            { titulo: 'Aporte CSC', ancho: 11, alineacion: 'right' },
        ];
        const etiquetaTipoPersonal = (tipo) => {
            const limpio = String(tipo || 'PERMANENTE').toUpperCase();
            if (limpio === 'RENTISTA')
                return 'Rentista (3%)';
            if (limpio === 'EVENTUAL')
                return 'Eventual (10%)';
            return 'Permanente (10%)';
        };
        const filasNomina = datos.trabajadores.map((t, i) => {
            const afp = Number(t.afp) || 0;
            const rcIva = Number(t.rcIva) || 0;
            const otrosDesc = Number(t.otrosDescuentos) || 0;
            const totDesc = t.totalDescuentos !== undefined ? Number(t.totalDescuentos) : Number((afp + rcIva + otrosDesc).toFixed(2));
            return {
                celdas: [
                    String(i + 1),
                    t.ci || '—',
                    t.apellidosNombres || '—',
                    t.paisNacionalidad || 'Bolivia',
                    t.fechaNacimiento || '—',
                    t.sexo || 'V',
                    t.cargo || 'EMPLEADO',
                    t.fechaIngreso || '—',
                    String(t.horasDia ?? (t.esMenorSmn ? 4 : 8)),
                    String(t.diasPagados || 30),
                    this.formatearMonto(t.haberBasico),
                    this.formatearMonto(t.bonoAntiguedad),
                    this.formatearMonto(t.bonoProduccion || 0),
                    this.formatearMonto(t.subsidioFrontera || 0),
                    this.formatearMonto(t.trabajoExtraordinario || 0),
                    this.formatearMonto(t.pagoDominical || 0),
                    this.formatearMonto(t.otrosBonos),
                    this.formatearMonto(t.totalGanado),
                    this.formatearMonto(afp),
                    this.formatearMonto(rcIva),
                    this.formatearMonto(otrosDesc),
                    this.formatearMonto(totDesc),
                    this.formatearMonto(t.liquidoPagable),
                    '',
                    etiquetaTipoPersonal(t.tipoPersonal),
                    this.formatearMonto(t.aporteTotalTrabajador),
                ],
            };
        });
        const totBonoProd = datos.totales.totalBonoProduccion ?? datos.trabajadores.reduce((s, t) => s + (Number(t.bonoProduccion) || 0), 0);
        const totSubFron = datos.totales.totalSubsidioFrontera ?? datos.trabajadores.reduce((s, t) => s + (Number(t.subsidioFrontera) || 0), 0);
        const totTrabExt = datos.totales.totalTrabajoExtraordinario ?? datos.trabajadores.reduce((s, t) => s + (Number(t.trabajoExtraordinario) || 0), 0);
        const totPagoDom = datos.totales.totalPagoDominical ?? datos.trabajadores.reduce((s, t) => s + (Number(t.pagoDominical) || 0), 0);
        const totRcIva = datos.totales.totalRcIva ?? datos.trabajadores.reduce((s, t) => s + (Number(t.rcIva) || 0), 0);
        const totOtrosDesc = datos.totales.totalOtrosDescuentos ?? datos.trabajadores.reduce((s, t) => s + (Number(t.otrosDescuentos) || 0), 0);
        const totDescGlobal = datos.totales.totalDescuentosGlobal ?? ((Number(datos.totales.totalAfp1271) || 0) + totRcIva + totOtrosDesc);
        const totAporteCsc = datos.totales.totalConsolidadoAporte ?? datos.trabajadores.reduce((s, t) => s + (Number(t.aporteTotalTrabajador) || 0), 0);
        filasNomina.push({
            esTotal: true,
            celdas: [
                '',
                '',
                'TOTALES GENERALES',
                `${datos.trabajadores.length} dep.`,
                '',
                '',
                '',
                '',
                '',
                '',
                this.formatearMonto(datos.totales.totalHaberBasico),
                this.formatearMonto(datos.totales.totalBonoAntiguedad),
                this.formatearMonto(totBonoProd),
                this.formatearMonto(totSubFron),
                this.formatearMonto(totTrabExt),
                this.formatearMonto(totPagoDom),
                this.formatearMonto(datos.totales.totalOtrosBonos),
                this.formatearMonto(datos.totales.totalGanadoGlobal),
                this.formatearMonto(datos.totales.totalAfp1271),
                this.formatearMonto(totRcIva),
                this.formatearMonto(totOtrosDesc),
                this.formatearMonto(totDescGlobal),
                this.formatearMonto(datos.totales.totalLiquidoPagable),
                '',
                '',
                this.formatearMonto(totAporteCsc),
            ],
        });
        y = this.dibujarTabla(doc, margenX, y, columnasNomina, filasNomina, {
            grupos: gruposNomina,
            headerFontSize: 4.5,
            bodyFontSize: 4.7,
            padding: 0.7,
            headerHeight: 8.2,
        });
        y = this.dibujarSubtablaSmn(doc, margenX, y, anchoTotal, datos);
        this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);
        const mesPad = String(datos.mes).padStart(2, '0');
        return { doc, nombreArchivo: `Planilla_Sueldos_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
    }
    async construirPlanillaSueldosSigepDoc(doc, datos) {
        const meta = datos.sigep?.metadatos || {};
        const margenX = 6;
        const anchoTotal = 285;
        let y = 7;
        // Cabecera institucional superior de 3 columnas compatible SIGEP
        doc.setDrawColor(148, 163, 184);
        doc.setFillColor(248, 250, 252);
        doc.rect(margenX, y, anchoTotal, 18, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(31, 59, 92);
        doc.text(String(meta['institucion'] || datos.empresa.razonSocial || '').toUpperCase(), margenX + 3, y + 6, { maxWidth: 80 });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(51, 65, 85);
        doc.text(`N° Patronal: ${datos.empresa.numeroPatronal || '—'} · NIT: ${datos.empresa.nit || '—'}`, margenX + 3, y + 11.5);
        doc.text(`Trámite CUT: ${datos.codigoTramiteCut}`, margenX + 3, y + 15.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        doc.text('PLANILLA MENSUAL DE SUELDOS', margenX + anchoTotal / 2, y + 5.5, { align: 'center' });
        doc.setFontSize(8);
        doc.setTextColor(31, 59, 92);
        doc.text(String(meta['urh'] || 'FORMATO COMPATIBLE SIGEP · SECTOR PÚBLICO'), margenX + anchoTotal / 2, y + 10.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(51, 65, 85);
        doc.text(`Mes: ${meta['mesTexto'] || datos.nombreMes} / Gestión: ${meta['gestion'] || datos.gestion}`, margenX + anchoTotal / 2, y + 15, { align: 'center' });
        doc.setFontSize(6.5);
        doc.text(`Planilla N°: ${meta['nroPlanilla'] || '—'} · Tipo: ${meta['tipoPlanilla'] || 'Ordinaria'}`, margenX + anchoTotal - 3, y + 5.5, { align: 'right' });
        doc.text(`Estado origen Excel: ${meta['estadoOrigen'] || 'No consignado'}`, margenX + anchoTotal - 3, y + 10, { align: 'right' });
        doc.text(`Validación INTEGRA: CONVALIDADA`, margenX + anchoTotal - 3, y + 14.5, { align: 'right' });
        y += 19.5;
        // Banda administrativa y barra programática
        doc.setFillColor(241, 245, 249);
        doc.rect(margenX, y, anchoTotal, 10, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.3);
        doc.setTextColor(30, 41, 59);
        doc.text(`Entidades: ${meta['entidades'] || datos.empresa.numeroPatronal || '—'}  |  URH: ${meta['urhRango'] || '—'}`, margenX + 2.5, y + 4);
        doc.text(`Período Pago: ${meta['periodoPago'] || `${datos.nombreMes}/${datos.gestion}`}  |  Modalidad: ${meta['modalidad'] || 'PERSONAL DE PLANTA'}`, margenX + 95, y + 4);
        doc.text(`Usuario origen: ${meta['usuarioOrigen'] || '—'}  |  Elaboración: ${meta['fechaElaboracion'] || '—'}`, margenX + anchoTotal - 2.5, y + 4, { align: 'right' });
        const estruc = meta['estructuraProgramatica']?.['resumen'] || (meta['estructurasProgramaticas'] || []).join(' · ') || 'Estructura Programática según planilla convalidada';
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(31, 59, 92);
        doc.text(`Estructura Programática: ${estruc}`, margenX + 2.5, y + 8.2, { maxWidth: anchoTotal - 5 });
        y += 11.5;
        const columnasSigep = [
            { titulo: 'Nombre Completo', ancho: 44, alineacion: 'left' },
            { titulo: 'Doc. Ident.', ancho: 15, alineacion: 'left' },
            { titulo: 'Nac.', ancho: 7, alineacion: 'center' },
            { titulo: 'Fecha Nac.', ancho: 15, alineacion: 'center' },
            { titulo: 'Item / Baja', ancho: 11, alineacion: 'center' },
            { titulo: 'Días', ancho: 8, alineacion: 'center' },
            { titulo: 'Nro. Cuenta Bancaria', ancho: 21, alineacion: 'left' },
            { titulo: 'Puesto Organiz. / Función', ancho: 31, alineacion: 'left' },
            { titulo: 'Haber Básico', ancho: 15, alineacion: 'right' },
            { titulo: 'Bono Antig.', ancho: 14, alineacion: 'right' },
            { titulo: 'Otros Ingr.', ancho: 14, alineacion: 'right' },
            { titulo: 'Total Ingresos', ancho: 16, alineacion: 'right' },
            { titulo: 'RC-IVA', ancho: 11, alineacion: 'right' },
            { titulo: 'AFP', ancho: 14, alineacion: 'right' },
            { titulo: 'Otros Desc.', ancho: 14, alineacion: 'right' },
            { titulo: 'Total Desc.', ancho: 15, alineacion: 'right' },
            { titulo: 'Líquido Pagable', ancho: 20, alineacion: 'right' },
        ];
        const filasSigep = datos.trabajadores.map(t => {
            const afp = Number(t.afp) || 0;
            const rcIva = Number(t.rcIva) || 0;
            const oDesc = Number(t.otrosDescuentos) || 0;
            const tDesc = t.totalDescuentos !== undefined ? Number(t.totalDescuentos) : Number((afp + rcIva + oDesc).toFixed(2));
            return {
                celdas: [
                    t.apellidosNombres || '—',
                    t.ci || '—',
                    t.paisNacionalidad || 'BO',
                    t.fechaNacimiento || '—',
                    t.itemBaja || '—',
                    String(t.diasPagados || 30),
                    t.cuentaBancariaEnmascarada || '—',
                    t.cargo || 'SERVIDOR PUBLICO',
                    this.formatearMonto(t.haberBasico),
                    this.formatearMonto(t.bonoAntiguedad),
                    this.formatearMonto(t.otrosBonos),
                    this.formatearMonto(t.totalGanado),
                    this.formatearMonto(rcIva),
                    this.formatearMonto(afp),
                    this.formatearMonto(oDesc),
                    this.formatearMonto(tDesc),
                    this.formatearMonto(t.liquidoPagable),
                ],
            };
        });
        const totOtrosIng = datos.totales.totalOtrosBonos;
        const totRcIva = datos.totales.totalRcIva ?? datos.trabajadores.reduce((s, t) => s + (Number(t.rcIva) || 0), 0);
        const totOtrosDesc = datos.totales.totalOtrosDescuentos ?? datos.trabajadores.reduce((s, t) => s + (Number(t.otrosDescuentos) || 0), 0);
        const totDesc = datos.totales.totalDescuentosGlobal ?? ((Number(datos.totales.totalAfp1271) || 0) + totRcIva + totOtrosDesc);
        const celdaTotales = (etiqueta) => ({
            esTotal: true,
            celdas: [
                etiqueta, '', '', '', '', '', '', '',
                this.formatearMonto(datos.totales.totalHaberBasico),
                this.formatearMonto(datos.totales.totalBonoAntiguedad),
                this.formatearMonto(totOtrosIng),
                this.formatearMonto(datos.totales.totalGanadoGlobal),
                this.formatearMonto(totRcIva),
                this.formatearMonto(datos.totales.totalAfp1271),
                this.formatearMonto(totOtrosDesc),
                this.formatearMonto(totDesc),
                this.formatearMonto(datos.totales.totalLiquidoPagable),
            ],
        });
        filasSigep.push(celdaTotales('Totales por Estructura Programática:'));
        filasSigep.push(celdaTotales('Totales:'));
        y = this.dibujarTabla(doc, margenX, y, columnasSigep, filasSigep, {
            headerFontSize: 4.8,
            bodyFontSize: 4.9,
            padding: 0.75,
            headerHeight: 8.5,
            headerFill: [31, 59, 92],
            headerTextColor: 255,
            rowAlternateFill: [248, 250, 252],
        });
        y += 3.5;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(31, 59, 92);
        doc.text(`Total Funcionarios: ${datos.trabajadores.length}  |  Aporte Patronal CSCyRA (Base Total Ganado 10% + Nivelación SMN, sin deducción de AFP/RC-IVA): Bs ${this.formatearMonto(datos.totales.totalConsolidadoAporte ?? datos.seccionC.totalCotizaciones.importe)}`, margenX, y);
        y += 3;
        y = this.dibujarSubtablaSmn(doc, margenX, y, anchoTotal, datos);
        const notaLegalY = Math.min(doc.internal.pageSize.getHeight() - 25, y + 4);
        doc.setDrawColor(148, 163, 184);
        doc.rect(margenX, notaLegalY, 130, 14);
        doc.rect(margenX + anchoTotal - 130, notaLegalY, 130, 14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(31, 59, 92);
        doc.text('CONTROL DOCUMENTAL: CAJA DE SALUD DE CAMINOS Y R.A.', margenX + 65, notaLegalY + 5, { align: 'center' });
        doc.text('REFERENCIA EMPLEADOR: ENTIDAD PÚBLICA DECLARANTE', margenX + anchoTotal - 65, notaLegalY + 5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(71, 85, 105);
        doc.text('Representación oficial INTEGRA sujeta a verificación bancaria y documental', margenX + 65, notaLegalY + 10.5, { align: 'center' });
        doc.text(`${datos.empresa.razonSocial} · Archivo convalidado en Portal`, margenX + anchoTotal - 65, notaLegalY + 10.5, { align: 'center' });
        this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);
        const mesPad = String(datos.mes).padStart(2, '0');
        return { doc, nombreArchivo: `Planilla_Sueldos_SIGEP_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
    }
    dibujarSubtablaSmn(doc, margenX, cursorY, anchoTotal, datos) {
        let y = cursorY;
        if (datos.trabajadoresBajoSmn.length > 0) {
            if (y > 145) {
                doc.addPage();
                y = 14;
            }
            else {
                y += 6;
            }
            y = this.dibujarBarraSeccion(doc, margenX, y, `III. SUBTABLA DE NIVELACIÓN AL SALARIO MÍNIMO NACIONAL (SMN Bs ${this.formatearMonto(datos.smnVigente)})`, anchoTotal);
            const columnasSmn = [
                { titulo: 'N°', ancho: 7, alineacion: 'center' },
                { titulo: 'Cédula de Identidad', ancho: 21, alineacion: 'left' },
                { titulo: 'Apellidos y Nombres', ancho: 43, alineacion: 'left' },
                { titulo: 'Cargo / Modalidad', ancho: 28, alineacion: 'left' },
                { titulo: 'Haber Básico', ancho: 22, alineacion: 'right' },
                { titulo: 'Total Bonos', ancho: 22, alineacion: 'right' },
                { titulo: 'Total Ganado', ancho: 23, alineacion: 'right' },
                { titulo: 'SMN de Referencia', ancho: 21, alineacion: 'right' },
                { titulo: 'Diferencia (3.300-HB)', ancho: 25, alineacion: 'right' },
                { titulo: 'Aporte 10% Bonos', ancho: 24, alineacion: 'right' },
                { titulo: 'Aporte 10% Nivelación', ancho: 24, alineacion: 'right' },
                { titulo: 'Aporte Total Efectivo', ancho: 25, alineacion: 'right' },
            ];
            const obtenerTotalBonos = (s) => s.totalBonos !== undefined && Number.isFinite(Number(s.totalBonos))
                ? Number(Number(s.totalBonos).toFixed(2))
                : Number(Math.max(0, (Number(s.totalGanado) || 0) - (Number(s.haberBasico) || 0)).toFixed(2));
            const obtenerAporteBonos10 = (s) => s.aporteBonos10 !== undefined && Number.isFinite(Number(s.aporteBonos10))
                ? Number(Number(s.aporteBonos10).toFixed(2))
                : String(s.tipoPersonal || 'PERMANENTE').toUpperCase() === 'RENTISTA'
                    ? 0
                    : Number((obtenerTotalBonos(s) * 0.10).toFixed(2));
            const filasSmn = datos.trabajadoresBajoSmn.map((s, idx) => ({
                celdas: [
                    String(idx + 1),
                    s.ci || '—',
                    s.apellidosNombres || '—',
                    s.cargo || 'EMPLEADO',
                    `Bs ${this.formatearMonto(s.haberBasico)}`,
                    `Bs ${this.formatearMonto(obtenerTotalBonos(s))}`,
                    `Bs ${this.formatearMonto(s.totalGanado)}`,
                    `Bs ${this.formatearMonto(datos.smnVigente)}`,
                    `Bs ${this.formatearMonto(s.diferenciaSmn)}`,
                    `Bs ${this.formatearMonto(obtenerAporteBonos10(s))}`,
                    `Bs ${this.formatearMonto(s.aporteDiferencia10)}`,
                    `Bs ${this.formatearMonto(s.aporteTotalTrabajador)}`,
                ],
            }));
            const totHaberBajoSmn = datos.trabajadoresBajoSmn.reduce((acc, s) => acc + (Number(s.haberBasico) || 0), 0);
            const totBonosBajoSmn = datos.trabajadoresBajoSmn.reduce((acc, s) => acc + obtenerTotalBonos(s), 0);
            const totGanadoBajoSmn = datos.trabajadoresBajoSmn.reduce((acc, s) => acc + (Number(s.totalGanado) || 0), 0);
            const totAporteBonos10BajoSmn = datos.trabajadoresBajoSmn.reduce((acc, s) => acc + obtenerAporteBonos10(s), 0);
            const totAporteEfectivoBajoSmn = datos.trabajadoresBajoSmn.reduce((acc, s) => acc + (Number(s.aporteTotalTrabajador) || 0), 0);
            filasSmn.push({
                esTotal: true,
                celdas: [
                    '',
                    '',
                    'TOTAL NIVELACIÓN DIFERENCIAL SMN',
                    `${datos.trabajadoresBajoSmn.length} caso(s)`,
                    `Bs ${this.formatearMonto(totHaberBajoSmn)}`,
                    `Bs ${this.formatearMonto(totBonosBajoSmn)}`,
                    `Bs ${this.formatearMonto(totGanadoBajoSmn)}`,
                    '',
                    `Bs ${this.formatearMonto(datos.totales.totalDiferenciaSmn)}`,
                    `Bs ${this.formatearMonto(totAporteBonos10BajoSmn)}`,
                    `Bs ${this.formatearMonto(datos.totales.subtotalPlanillaDiferencia)}`,
                    `Bs ${this.formatearMonto(totAporteEfectivoBajoSmn)}`,
                ],
            });
            y = this.dibujarTabla(doc, margenX, y, columnasSmn, filasSmn, {
                headerFontSize: 5.5,
                bodyFontSize: 5.7,
                padding: 1,
                headerHeight: 8.5,
            });
        }
        return y;
    }
    async construirLiquidacionMoraDoc(datos) {
        const doc = new jspdf_1.default({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        const grupo = datos.grupo?.periodos ?? [];
        const conjunta = grupo.length > 1;
        const referencia = conjunta ? datos.grupo?.id || 'EN REVISIÓN' : datos.codigoTramiteCut;
        const regionales = [...new Set(grupo.map(p => p.regional).filter(Boolean))];
        const regional = (conjunta ? (regionales.length === 1 ? regionales[0] : 'VARIAS') : datos.mora.regionalMora)
            ?.replace(/^REGIONAL\s+/i, '');
        const logo = await this.obtenerLogoCscra();
        const anchoPagina = doc.internal.pageSize.getWidth(); // 297 mm
        const margenX = 9.5;
        // 1. Encabezado institucional superior
        let y = 8;
        if (logo) {
            try {
                doc.addImage(logo, 'PNG', margenX, y, 15, 15);
            }
            catch { }
        }
        const inicioTextoX = logo ? margenX + 18 : margenX;
        doc.setTextColor(0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', inicioTextoX, y + 4);
        doc.setFontSize(7.5);
        doc.setTextColor(0);
        doc.text('DEPARTAMENTO NACIONAL DE SEGUROS - COTIZACIONES', inicioTextoX, y + 8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0);
        doc.text(`REGIONAL: ${regional || 'OFICINA NACIONAL'}`, inicioTextoX, y + 12);
        // Etiqueta oficial derecha
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.5);
        doc.setTextColor(0);
        doc.text('Oficial para envio a las regionales 29/09/22', anchoPagina - margenX, y + 3.5, { align: 'right' });
        // Cajetín CUT / NTC
        const cajaCutW = 58;
        const cajaCutX = anchoPagina - margenX - cajaCutW;
        doc.setDrawColor(0);
        doc.setLineWidth(0.25);
        this.dibujarCasilla(doc, cajaCutX, y + 5, cajaCutW, 9.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0);
        doc.text(conjunta ? referencia : `NTC: ${datos.codigoTramiteCut}`, cajaCutX + cajaCutW / 2, y + 9, { align: 'center' });
        doc.setFontSize(6.5);
        doc.setTextColor(0);
        doc.text(conjunta ? 'DECLARACIÓN CONJUNTA' : datos.mora.esPeriodoEnMora ? `EN MORA (${datos.mora.diasRetraso} DÍAS)` : 'EN TÉRMINO LEGAL', cajaCutX + cajaCutW / 2, y + 12.8, { align: 'center' });
        // 2. Títulos Centrales Oficiales (D.S. 25714 y Ley 2434)
        y = 27;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(0);
        doc.text(conjunta ? 'DETALLE DE LIQUIDACIÓN DE DEVENGADOS' : 'LIQUIDACIÓN DE APORTES DEVENGADOS Y PRESENTACIÓN DE PLANILLAS FUERA DE PLAZO', anchoPagina / 2, y, { align: 'center' });
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(0);
        doc.text('( D.S. 25714 de 23 de marzo de 2000 y LEY 2434 de 21 de diciembre de 2002)', anchoPagina / 2, y + 3.8, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.8);
        doc.setTextColor(0);
        doc.text('(Expresado en bolivianos)', anchoPagina / 2, y + 7.2, { align: 'center' });
        // 3. Parámetros y Datos de Cabecera (Idéntico al Excel oficial)
        y = 37;
        if (conjunta) {
            const periodos = doc.splitTextToSize(`Períodos declarados: ${grupo.map(clavePeriodoPdf).join(', ')}`, anchoPagina - 2 * margenX);
            doc.text(periodos, margenX, y);
            y += periodos.length * 3 + 2;
        }
        const altoMeta = 5.2;
        doc.setDrawColor(0);
        doc.setLineWidth(0.2);
        const tasaNominal = conjunta ? grupo[0].liquidacion.parametrosInstitucionales.tasaInteresAnualMora : (datos.mora.tasaInteresAnual || 0.0999);
        const salarioCotizUltima = datos.mora.salarioCotizableUltimaPlanilla ?? datos.totales.totalGanadoGlobal ?? 3300;
        const cotizUltimaBase = datos.mora.cotizacionUltimaPlanilla ?? Number((salarioCotizUltima * 0.1).toFixed(2));
        const baseCotizableTotal = datos.seccionC?.totalCotizaciones?.totalPlanilla || (datos.totales.totalGanadoGlobal + datos.totales.totalDiferenciaSmn);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        const lineasEmpresa = doc.splitTextToSize(`${datos.empresa.razonSocial} (NIT: ${datos.empresa.nit} · N° Patr: ${datos.empresa.numeroPatronal})`, 110);
        const lineasRegional = doc.splitTextToSize(regional || 'LA PAZ', 37);
        const altoPrimeraMeta = Math.max(altoMeta, Math.max(lineasEmpresa.length, lineasRegional.length) * 2.6 + 2.6);
        // La altura se adapta para conservar razones sociales extensas sin invadir la regional.
        this.dibujarCasilla(doc, margenX, y, 95, altoPrimeraMeta);
        this.dibujarCasilla(doc, margenX + 95, y, 128, altoPrimeraMeta);
        this.dibujarCasilla(doc, margenX + 223, y, 55, altoPrimeraMeta);
        doc.setTextColor(0);
        doc.text('TASA ANUAL ACTIVA BANCARIA COMERCIAL:', margenX + 2, y + 3.6);
        doc.setTextColor(0);
        doc.text(`${tasaNominal.toFixed(4)} (${(tasaNominal * 100).toFixed(2)}%)`, margenX + 66, y + 3.6);
        doc.setTextColor(0);
        doc.text('EMPRESA:', margenX + 97, y + 3.6);
        doc.setTextColor(0);
        doc.text(lineasEmpresa, margenX + 111, y + 3.6);
        doc.setTextColor(0);
        doc.text('REGIONAL:', margenX + 225, y + 3.6);
        doc.setTextColor(0);
        doc.text(lineasRegional, margenX + 239, y + 3.6);
        // Fila 2 de metadatos (5 columnas)
        y += altoPrimeraMeta;
        if (!conjunta) {
            this.dibujarCasilla(doc, margenX, y, 52, altoMeta);
            this.dibujarCasilla(doc, margenX + 52, y, 57, altoMeta);
            this.dibujarCasilla(doc, margenX + 109, y, 54, altoMeta);
            this.dibujarCasilla(doc, margenX + 163, y, 62, altoMeta);
            this.dibujarCasilla(doc, margenX + 225, y, 53, altoMeta);
            doc.setTextColor(0);
            doc.text('FECHA DE PAGO:', margenX + 2, y + 3.6);
            doc.setTextColor(0);
            doc.text(this.formatearFechaCorta(datos.mora.fechaPago), margenX + 24, y + 3.6);
            doc.setTextColor(0);
            doc.text('FECHA ANT. AL PAGO:', margenX + 54, y + 3.6);
            doc.setTextColor(0);
            doc.text(this.formatearFechaCorta(datos.mora.fechaAnteriorPago), margenX + 82, y + 3.6);
            doc.setTextColor(0);
            doc.text('UFV ANT. AL PAGO:', margenX + 111, y + 3.6);
            doc.setTextColor(0);
            doc.text(this.formatearNumero(datos.mora.ufvFechaAnteriorPago, 5), margenX + 137, y + 3.6);
            doc.setTextColor(0);
            doc.text('SALARIO COTIZ. ÚLTIMA:', margenX + 165, y + 3.6);
            doc.setTextColor(0);
            doc.text(`Bs ${this.formatearMonto(salarioCotizUltima)}`, margenX + 196, y + 3.6);
            doc.setTextColor(0);
            doc.text('COTIZ. ÚLTIMA (10%):', margenX + 227, y + 3.6);
            doc.setTextColor(0);
            doc.text(`Bs ${this.formatearMonto(cotizUltimaBase)}`, margenX + 256, y + 3.6);
        }
        // 4. Grilla de 16 Columnas con Super-Encabezados
        y += (conjunta ? 0 : altoMeta) + 2;
        const anchosCols = [
            12, // 0: GESTIÓN
            7, // 1: MES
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
            30 // 15: TOTAL A CANCELAR
        ];
        const xTab = margenX;
        // Fila Superheader (alto 5.2 mm)
        // Bloque 1: Cols 0-7 (129 mm)
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, xTab, y, 130, 5.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(0);
        doc.text('OBLIGACIÓN PATRONAL FORMAL', xTab + 130 / 2, y + 3.6, { align: 'center' });
        // Bloque 2: Cols 8-11 (69 mm)
        this.dibujarCasilla(doc, xTab + 130, y, 69, 5.2);
        doc.setTextColor(0);
        doc.text('MULTA POR PAGO DE APORTE FUERA DE PLAZO', xTab + 130 + 34.5, y + 3.6, { align: 'center' });
        // Bloque 3: Cols 12-14 (49 mm)
        this.dibujarCasilla(doc, xTab + 199, y, 49, 5.2);
        doc.setTextColor(0);
        doc.setFontSize(5.5);
        doc.text('MULTA POR PRESENTACIÓN FUERA DE PLAZO', xTab + 199 + 24.5, y + 3.6, { align: 'center' });
        // Bloque 4: Col 15 (30 mm)
        this.dibujarCasilla(doc, xTab + 248, y, 30, 5.2);
        doc.setTextColor(0);
        doc.setFontSize(6.2);
        doc.text('TOTAL A CANCELAR', xTab + 248 + 15, y + 3.6, { align: 'center' });
        // Fila Subheaders (alto 6.8 mm)
        y += 5.2;
        const titulosSub = [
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
        const dibujarColumnas = () => {
            let cx = xTab;
            doc.setDrawColor(0);
            for (let i = 0; i < anchosCols.length; i++) {
                const w = anchosCols[i];
                this.dibujarCasilla(doc, cx, y, w, 6.8);
                cx += w;
            }
            // Subheaders Paso 2: Textos sobre celdas
            cx = xTab;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(5.4);
            doc.setTextColor(0);
            for (let i = 0; i < anchosCols.length; i++) {
                const w = anchosCols[i];
                const tx = titulosSub[i].alig === 'right' ? cx + w - 1 : titulosSub[i].alig === 'center' ? cx + w / 2 : cx + 1;
                const texto = titulosSub[i].texto;
                doc.setFontSize(5.4);
                if (!texto.includes(' '))
                    doc.setFontSize(Math.min(5.4, 5.4 * (w - 1.8) / doc.getTextWidth(texto)));
                const partes = doc.splitTextToSize(texto, w - 1.5);
                doc.text(partes, tx, y + (partes.length > 1 ? 2.8 : 4.5), { align: titulosSub[i].alig || 'left' });
                cx += w;
            }
            y += 6.8;
        };
        dibujarColumnas();
        const paginaContinuacion = () => {
            doc.addPage();
            doc.setTextColor(0);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            doc.text('DETALLE DE LIQUIDACIÓN DE DEVENGADOS', xTab, 12);
            doc.setFontSize(7);
            doc.text(`${datos.empresa.razonSocial} · ${referencia}`, xTab, 17, { maxWidth: 278 });
            y = 25;
            dibujarColumnas();
        };
        const filas = conjunta ? grupo.map(p => ({
            gestion: p.gestion, mes: p.mes, nombreMes: mesesPdf.format(new Date(Date.UTC(p.gestion, p.mes - 1, 1))),
            salario: p.salarioCotizable, cotizacionUltima: p.liquidacion.resultado.cotizacionUltimaPlanilla,
            mora: moraPdfPortal(p.liquidacion, p.regional),
        })) : [{ ...datos, salario: baseCotizableTotal, cotizacionUltima: cotizUltimaBase }];
        const importes = filas.map(({ salario, mora, cotizacionUltima }) => [
            salario, mora.aporteBase, mora.aporteActualizado, mora.actualizacionUfv, mora.intereses, mora.multa10Interes,
            cotizacionUltima, mora.cotizacionUltimaActualizada, mora.multa1PorcientoPlazo, mora.totalLiquidacion,
        ]);
        filas.forEach(({ gestion, mes, nombreMes, mora }, fila) => {
            if (y > 180 || (fila === filas.length - 1 && y > 105))
                paginaContinuacion();
            const celdas = [String(gestion), String(mes), nombreMes.toUpperCase(),
                this.formatearFechaCorta(mora.fechaObligacionFormal), String(mora.diasRetraso),
                this.formatearNumero(mora.ufvFechaObligacion, 5), ...importes[fila].map(monto => this.formatearMonto(monto))];
            let x = xTab;
            doc.setFontSize(6.2);
            for (const [i, ancho] of anchosCols.entries()) {
                this.dibujarCasilla(doc, x, y, ancho, 5.8);
                const alig = titulosSub[i].alig;
                const posicion = alig === 'right' ? x + ancho - 1.2 : alig === 'center' ? x + ancho / 2 : x + 1.2;
                doc.setFont('helvetica', i === 0 || i === 1 || i === 6 ? 'bold' : 'normal');
                doc.setTextColor(0);
                doc.text(celdas[i], posicion, y + 4.1, { align: alig || 'left' });
                x += ancho;
            }
            y += 5.8;
            if (conjunta) {
                this.dibujarCasilla(doc, xTab, y, 278, 4.5);
                doc.text(`Pago: ${this.formatearFechaCorta(mora.fechaPago)} · UFV al ${this.formatearFechaCorta(mora.fechaAnteriorPago)}: ${this.formatearNumero(mora.ufvFechaAnteriorPago, 5)} · Salario última planilla: Bs ${this.formatearMonto(mora.salarioCotizableUltimaPlanilla ?? 0)} · ${mora.regionalMora}`, xTab + 2, y + 3.2);
                y += 4.5;
            }
        });
        // Fila TOTALES (alto 6.2 mm)
        const wTotalesLabel = anchosCols.slice(0, 6).reduce((a, b) => a + b, 0); // 87 mm
        // Totales Paso 1: Fondos
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, xTab, y, wTotalesLabel, 6.2);
        let cx = xTab + wTotalesLabel;
        for (let i = 6; i < anchosCols.length; i++) {
            const w = anchosCols[i];
            // Mantener blanco también el total final
            this.dibujarCasilla(doc, cx, y, w, 6.2);
            cx += w;
        }
        // Totales Paso 2: Textos
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        doc.setTextColor(0);
        doc.text('TOTALES', xTab + wTotalesLabel / 2, y + 4.3, { align: 'center' });
        cx = xTab + wTotalesLabel;
        doc.setFontSize(6.2);
        for (let i = 6; i < anchosCols.length; i++) {
            const w = anchosCols[i];
            doc.setTextColor(0);
            const tx = cx + w - 1.2;
            const total = sumarImportesPdf(importes.map(fila => fila[i - 6]));
            doc.text(this.formatearMonto(total), tx, y + 4.3, { align: 'right' });
            cx += w;
        }
        // 5. Caja Son Letras
        y += 7.5;
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, xTab, y, 278, 6.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(0);
        const acumular = (campo) => sumarImportesPdf(filas.map(fila => Number(fila.mora[campo]) || 0));
        const totalLiquidacion = acumular('totalLiquidacion');
        doc.text(`Son: ${conjunta ? (0, numero_a_letras_util_1.numeroALetras)(totalLiquidacion) : datos.importeTotalEnLetras}`, xTab + 3, y + 4.4);
        // 6. Sección Inferior: Resumen General (Sin bloque de firmas)
        y += 9.5;
        const yBloqueInf = y;
        // Resumen General (Tabla Izquierda: 145 mm)
        const wRes = 145;
        this.dibujarCasilla(doc, xTab, y, wRes, 5.2);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(0);
        doc.text('RESUMEN GENERAL', xTab + 3, y + 3.8);
        const gastosJudiciales = acumular('gastosJudiciales');
        const totalACancelarMora = sumarImportesPdf([totalLiquidacion, gastosJudiciales]);
        const filasResumen = [
            { c1: '* APORTE 10%', c2: this.formatearMonto(acumular('aporteBase')), bold: false },
            { c1: 'TOTAL COTIZACIONES', c2: this.formatearMonto(acumular('aporteBase')), bold: true },
            { c1: '* ACTUALIZACIÓN', c2: this.formatearMonto(acumular('actualizacionUfv')), bold: false },
            { c1: '* INTERESES', c2: this.formatearMonto(acumular('intereses')), bold: false },
            { c1: '* MULTA DEL 10% SOBRE INTERESES', c2: this.formatearMonto(acumular('multa10Interes')), bold: false },
            { c1: '* MULTA POR LA PRESENTACIÓN DE PLLA. FUERA DE PLAZO (1% S/ ÚLTIMA PLLA. PRESENTADA)', c2: this.formatearMonto(acumular('multa1PorcientoPlazo')), bold: false },
            { c1: 'TOTAL MULTAS', c2: this.formatearMonto(acumular('totalRecargos')), bold: true },
            { c1: 'TOTAL LIQUIDACIÓN', c2: this.formatearMonto(totalLiquidacion), bold: true },
            { c1: '3% GASTOS JUDICIALES', c2: this.formatearMonto(gastosJudiciales), bold: false },
            { c1: 'TOTAL A CANCELAR', c2: this.formatearMonto(totalACancelarMora), bold: true }
        ];
        let yr = y + 5.2;
        for (const fr of filasResumen) {
            doc.setDrawColor(0);
            this.dibujarCasilla(doc, xTab, yr, wRes - 35, 4.4);
            this.dibujarCasilla(doc, xTab + wRes - 35, yr, 35, 4.4);
            doc.setFont('helvetica', fr.bold ? 'bold' : 'normal');
            doc.setFontSize(5.8);
            doc.setTextColor(0);
            doc.text(fr.c1, xTab + 2, yr + 3.1);
            doc.text(`Bs ${fr.c2}`, xTab + wRes - 2, yr + 3.1, { align: 'right' });
            yr += 4.4;
        }
        // Bloque Derecho: Lugar, Fecha y Nota Oficial (sin campos de firma)
        const xDer = xTab + wRes + 8;
        const wDer = 278 - wRes - 8;
        const fechaTexto = conjunta ? datos.fechaDeclaracionTexto : `${datos.mora.regionalMora || 'La Paz'}, ${this.formatearFechaTexto(datos.mora.fechaPago)}`;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.2);
        doc.setTextColor(0);
        doc.text(fechaTexto, xDer + wDer, yBloqueInf + 30, { align: 'right' });
        // Nota Oficial inferior
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, xDer, yBloqueInf + 34, wDer, 8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        doc.setTextColor(0);
        const nota = doc.splitTextToSize('NOTA: DOCUMENTO DE CONSULTA. LOS IMPORTES SE CALCULAN EN EL SISTEMA; NO MODIFIQUE ESTE FORMULARIO IMPRESO.', wDer - 4);
        doc.text(nota, xDer + 2, yBloqueInf + (nota.length > 1 ? 37 : 39));
        this.aplicarPiesDePagina(doc, referencia, conjunta ? 'Operación' : 'NTC');
        return { doc, nombreArchivo: this.documentoLiquidacion(datos).nombreArchivo };
    }
    async construirCot01Doc(datos) {
        const doc = new jspdf_1.default({ orientation: 'portrait', unit: 'mm', format: 'a4' });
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
                { etiqueta: 'NOMBRE O RAZÓN SOCIAL', valor: datos.empresa.razonSocial, ancho: 96 },
                { etiqueta: 'TIPO DE EMPRESA', valor: datos.empresa.tipoEmpresa || 'PRIVADA', ancho: 36 },
                { etiqueta: 'N.º PATRONAL CSC', valor: datos.empresa.numeroPatronal, ancho: 50 },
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
                { etiqueta: 'COD. 01 FORM. COT. 02 N.º', valor: datos.formCot02Nro || '—', ancho: 91 },
                { etiqueta: '(B.1) FORMULARIO INSPECCIÓN', valor: datos.formularioInspeccion || '—', ancho: 91 },
            ],
        ]);
        y += 3;
        y = this.dibujarBarraSeccion(doc, margenX, y, '(C) DETERMINACIÓN DE LA BASE COTIZABLE', 182);
        const colsC = [
            { titulo: 'N°', ancho: 10, alineacion: 'center' },
            { titulo: 'TIPO DE PERSONAL', ancho: 64, alineacion: 'left' },
            { titulo: 'N° TRAB.', ancho: 20, alineacion: 'center' },
            { titulo: 'TOTAL PLANILLA', ancho: 32, alineacion: 'right' },
            { titulo: 'APORTE %', ancho: 18, alineacion: 'center' },
            { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
            { titulo: 'IMPORTE (BS)', ancho: 26, alineacion: 'right' },
        ];
        const celdaBlanco = (val, esMoneda = true) => {
            if (!val || val === 0)
                return '';
            return esMoneda ? this.formatearMonto(val) : String(val);
        };
        const transObj = datos.seccionC.transferencia || datos.seccionC.otros || { nro: 0, totalPlanilla: 0, importe: 0 };
        const filasC = [
            { celdas: ['1', 'PERMANENTES', celdaBlanco(datos.seccionC.permanentes.nro, false), celdaBlanco(datos.seccionC.permanentes.totalPlanilla), '10 %', '02', celdaBlanco(datos.seccionC.permanentes.importe)] },
            { celdas: ['2', 'EVENTUALES', celdaBlanco(datos.seccionC.eventuales.nro, false), celdaBlanco(datos.seccionC.eventuales.totalPlanilla), '10 %', '03', celdaBlanco(datos.seccionC.eventuales.importe)] },
            { celdas: ['3', 'RENTISTAS', celdaBlanco(datos.seccionC.rentistas.nro, false), celdaBlanco(datos.seccionC.rentistas.totalPlanilla), '3 %', '04', celdaBlanco(datos.seccionC.rentistas.importe)] },
            { celdas: ['4', 'APORTES VOLUNTARIOS', celdaBlanco(datos.seccionC.voluntarios.nro, false), celdaBlanco(datos.seccionC.voluntarios.totalPlanilla), '10 %', '05', celdaBlanco(datos.seccionC.voluntarios.importe)] },
            { celdas: ['5', 'TRANSFERENCIA', celdaBlanco(transObj.nro, false), celdaBlanco(transObj.totalPlanilla), '—', '06', celdaBlanco(transObj.importe)] },
            {
                esDestacado: true,
                celdas: ['6', 'DIFERENCIA SMN (R.A. ASUSS 035/2026)', celdaBlanco(datos.seccionC.diferenciaSmn.nro, false), celdaBlanco(datos.seccionC.diferenciaSmn.totalPlanilla), '10 %', '07', celdaBlanco(datos.seccionC.diferenciaSmn.importe)],
            },
            {
                esTotal: true,
                celdas: ['7', 'TOTAL COTIZACIONES (C02+C03+C04+C05+C06+C07)', celdaBlanco(datos.seccionC.totalCotizaciones.nro, false), this.formatearMonto(datos.seccionC.totalCotizaciones.totalPlanilla), '', '08', this.formatearMonto(datos.seccionC.totalCotizaciones.importe)],
            },
        ];
        y = this.dibujarTabla(doc, margenX, y, colsC, filasC);
        y += 3;
        y = this.dibujarBarraSeccion(doc, margenX, y, '(D) RECARGOS (DECRETO SUPREMO 25714 DEL 23/03/2000)', 182);
        const colsD = [
            { titulo: 'N°', ancho: 12, alineacion: 'center' },
            { titulo: 'CONCEPTO RECARGO', ancho: 132, alineacion: 'left' },
            { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
            { titulo: 'IMPORTE (BS)', ancho: 26, alineacion: 'right' },
        ];
        const filasD = [
            { celdas: ['8', 'ACTUALIZACIÓN', '09', celdaBlanco(datos.mora.actualizacionUfv)] },
            { celdas: ['9', 'INTERESES', '10', celdaBlanco(datos.mora.intereses)] },
            { celdas: ['10', 'MULTA DEL 10% SOBRE INTERESES', '11', celdaBlanco(datos.mora.multa10Interes)] },
            { celdas: ['11', 'MULTA POR PRESENTACIÓN DE PLANILLAS SALARIALES FUERA DE PLAZO', '12', celdaBlanco(datos.mora.multa1PorcientoPlazo)] },
            { esTotal: true, celdas: ['12', 'TOTAL RECARGOS GENERADOS (D9+D10+D11+D12)', '13', celdaBlanco(datos.mora.totalRecargos)] },
        ];
        y = this.dibujarTabla(doc, margenX, y, colsD, filasD);
        y += 3;
        y = this.dibujarBarraSeccion(doc, margenX, y, '(E) IMPORTE A CANCELAR', 182);
        const colsE = [
            { titulo: 'N°', ancho: 12, alineacion: 'center' },
            { titulo: 'IMPORTE LITERAL', ancho: 132, alineacion: 'left' },
            { titulo: 'CÓD.', ancho: 12, alineacion: 'center' },
            { titulo: 'TOTAL BS', ancho: 26, alineacion: 'right' },
        ];
        y = this.dibujarTabla(doc, margenX, y, colsE, [
            { esTotal: true, esDestacado: true, celdas: ['13', `SON: ${datos.importeTotalEnLetras}`, '14', `Bs ${this.formatearMonto(datos.importeTotalACancelar)}`] },
        ]);
        if (y > 225) {
            doc.addPage();
            y = 14;
        }
        else {
            y += 3;
        }
        y = this.dibujarBarraSeccion(doc, margenX, y, '(F) DECLARACIÓN JURADA', 182);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.5);
        doc.setTextColor(0);
        const textoJuramento = '"JURO LA EXACTITUD DE LOS DATOS CONSIGNADOS EN LA PRESENTE DECLARACIÓN JURADA. Inciso i) Artículo N.º 59 del Decreto Ley N.º 13214."';
        const lineasJuramento = doc.splitTextToSize(textoJuramento, 178);
        doc.text(lineasJuramento, margenX + 2, y + 4);
        y += lineasJuramento.length * 3.8 + 4;
        this.dibujarFirmasDobleColumna(doc, margenX, y, datos.representanteLegal, 'SELLO Y FECHA DE RECEPCIÓN DE LA C.S.C. y R.A.', 'Ventanilla de Cotizaciones', datos.fechaDeclaracionTexto);
        const yBancos = Math.min(271, y + 32);
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, margenX, yBancos, 182, 10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(0);
        doc.text('Cuenta Fiscal Recaudadora CSC: Banco Unión S.A. Cta. Fiscal N° 1-0000004928124', margenX + 3, yBancos + 4.2);
        doc.setFont('helvetica', 'normal');
        doc.text('Presentar este formulario impreso junto al comprobante de depósito en Ventanilla CSCyRA (Edificio Gaby, Av. 6 de Agosto).', margenX + 3, yBancos + 8.1);
        this.aplicarPiesDePagina(doc, datos.codigoTramiteCut);
        const mesPad = String(datos.mes).padStart(2, '0');
        return { doc, nombreArchivo: `FORM_COT01_${datos.codigoTramiteCut}_${datos.gestion}-${mesPad}.pdf` };
    }
    obtenerLogoCscra() {
        return this.logoCache ??= this.cargarLogo();
    }
    dibujarEncabezadoInstitucional(doc, cfg) {
        const anchoPagina = doc.internal.pageSize.getWidth();
        const margenX = cfg.margenX ?? (doc.internal.pageSize.getWidth() > 220 ? 12 : 14);
        const anchoContenido = anchoPagina - margenX * 2;
        const cajaDerAncho = 54;
        const inicioTextoX = cfg.logo ? margenX + 18 : margenX;
        const cajaX = margenX + anchoContenido - cajaDerAncho - 2;
        const anchoTexto = cajaX - inicioTextoX - 3;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        const titulo = doc.splitTextToSize(cfg.titulo, anchoTexto);
        doc.setFontSize(8.5);
        const subtitulo = doc.splitTextToSize(cfg.subtitulo, anchoTexto);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        const nota = doc.splitTextToSize(cfg.nota, anchoTexto);
        const ySubtitulo = 20.5 + (titulo.length - 1) * 4.5;
        const yNota = ySubtitulo + 4.5 + (subtitulo.length - 1) * 3.5;
        const altoEncabezado = Math.max(22, yNota + (nota.length - 1) * 3 + 3 - 10);
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, margenX, 10, anchoContenido, altoEncabezado);
        if (cfg.logo) {
            try {
                doc.addImage(cfg.logo, 'PNG', margenX + 2, 12.5, 14, 14);
            }
            catch {
                // Ignora errores de imagen en entornos sin canvas
            }
        }
        doc.setTextColor(0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(titulo, inicioTextoX, 15.5);
        doc.setTextColor(0);
        doc.setFontSize(8.5);
        doc.text(subtitulo, inicioTextoX, ySubtitulo);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(0);
        doc.text(nota, inicioTextoX, yNota);
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, cajaX, 12, cajaDerAncho, 18);
        doc.setTextColor(0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(cfg.etiquetaDerecha, cajaX + cajaDerAncho / 2, 16.5, { align: 'center' });
        doc.setFontSize(7.8);
        doc.setTextColor(0);
        doc.text(`NTC: ${cfg.codigoCut}`, cajaX + cajaDerAncho / 2, 21.8, { align: 'center' });
        if (cfg.estadoExtra) {
            doc.setFontSize(7);
            doc.setTextColor(0);
            doc.text(cfg.estadoExtra, cajaX + cajaDerAncho / 2, 26.8, { align: 'center' });
        }
        return 10 + altoEncabezado + 3;
    }
    dibujarCasilla(doc, x, y, ancho, alto) {
        // El texto cambia el color de relleno del flujo PDF. Fijarlo antes de CADA
        // casilla evita que las siguientes hereden negro y oculten sus datos.
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(0);
        doc.rect(x, y, ancho, alto, 'FD');
    }
    dibujarBarraSeccion(doc, x, y, texto, anchoCustom) {
        const ancho = anchoCustom ?? doc.internal.pageSize.getWidth() - x * 2;
        this.dibujarCasilla(doc, x, y, ancho, 6);
        doc.setTextColor(0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(texto, x + 2.5, y + 4.2);
        return y + 6.5;
    }
    dibujarGrillaMetadatos(doc, x, y, filas) {
        let cursorY = y;
        for (const fila of filas) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(7.5);
            const valores = fila.map(celda => doc.splitTextToSize(celda.valor || '—', celda.ancho - 3.6));
            const altoFila = Math.max(8.5, 4.5 + Math.max(...valores.map(lineas => lineas.length)) * 3.2);
            let cursorX = x;
            for (const [indice, celda] of fila.entries()) {
                doc.setDrawColor(0);
                this.dibujarCasilla(doc, cursorX, cursorY, celda.ancho, altoFila);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(6.2);
                doc.setTextColor(0);
                doc.text(celda.etiqueta, cursorX + 1.8, cursorY + 3.1);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(7.5);
                doc.setTextColor(0);
                doc.text(valores[indice], cursorX + 1.8, cursorY + 7);
                cursorX += celda.ancho;
            }
            cursorY += altoFila;
        }
        return cursorY;
    }
    dibujarTabla(doc, x, y, columnas, filas, opciones) {
        const altoPagina = doc.internal.pageSize.getHeight();
        const limiteInferior = altoPagina - 18;
        let cursorY = y;
        const headerFontSize = opciones?.headerFontSize ?? 6.8;
        const bodyFontSize = opciones?.bodyFontSize ?? 7;
        const padding = opciones?.padding ?? 1.5;
        const altoHeader = opciones?.headerHeight ?? 7;
        const dibujarCabecera = () => {
            if (opciones?.grupos && opciones.grupos.length > 0) {
                let gx = x;
                const altoGrupo = 5.2;
                doc.setDrawColor(0);
                for (const g of opciones.grupos) {
                    this.dibujarCasilla(doc, gx, cursorY, g.ancho, altoGrupo);
                    gx += g.ancho;
                }
                gx = x;
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(Math.max(5.2, headerFontSize + 0.6));
                doc.setTextColor(0);
                for (const g of opciones.grupos) {
                    doc.text(g.titulo, gx + g.ancho / 2, cursorY + 3.6, { align: 'center' });
                    gx += g.ancho;
                }
                cursorY += altoGrupo;
            }
            let cx = x;
            doc.setDrawColor(0);
            for (const col of columnas) {
                if (opciones?.headerFill) {
                    doc.setFillColor(...opciones.headerFill);
                    doc.rect(cx, cursorY, col.ancho, altoHeader, 'FD');
                }
                else {
                    this.dibujarCasilla(doc, cx, cursorY, col.ancho, altoHeader);
                }
                cx += col.ancho;
            }
            cx = x;
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(headerFontSize);
            doc.setTextColor(opciones?.headerTextColor ?? 0);
            for (const col of columnas) {
                const tx = col.alineacion === 'right'
                    ? cx + col.ancho - padding
                    : col.alineacion === 'center'
                        ? cx + col.ancho / 2
                        : cx + padding;
                const lineasTitulo = doc.splitTextToSize(col.titulo, Math.max(3, col.ancho - padding * 2));
                const yTexto = lineasTitulo.length > 1 ? cursorY + 3.2 : cursorY + altoHeader * 0.65;
                doc.text(lineasTitulo, tx, yTexto, { align: col.alineacion || 'left' });
                cx += col.ancho;
            }
            cursorY += altoHeader;
        };
        dibujarCabecera();
        let indiceFila = 0;
        for (const fila of filas) {
            doc.setFont('helvetica', fila.esTotal ? 'bold' : 'normal');
            doc.setFontSize(bodyFontSize);
            const lineasPorCelda = columnas.map((col, idx) => doc.splitTextToSize(String(fila.celdas[idx] ?? ''), Math.max(3, col.ancho - padding * 2)));
            const maxLineas = Math.max(1, ...lineasPorCelda.map((l) => l.length));
            const pasoLinea = bodyFontSize < 5.5 ? 2.5 : 3.4;
            const altoFila = Math.max(bodyFontSize < 5.5 ? 5.2 : 6, maxLineas * pasoLinea + 2.2);
            if (cursorY + altoFila > limiteInferior) {
                doc.addPage();
                cursorY = 14;
                dibujarCabecera();
            }
            // Paso 1: Todas las casillas blancas, o alternadas para SIGEP y totales
            let cx = x;
            doc.setDrawColor(0);
            for (let idx = 0; idx < columnas.length; idx++) {
                const col = columnas[idx];
                if (fila.esTotal && opciones?.headerFill) {
                    doc.setFillColor(237, 242, 247);
                    doc.rect(cx, cursorY, col.ancho, altoFila, 'FD');
                }
                else if (!fila.esTotal && opciones?.rowAlternateFill && indiceFila % 2 === 1) {
                    doc.setFillColor(...opciones.rowAlternateFill);
                    doc.rect(cx, cursorY, col.ancho, altoFila, 'FD');
                }
                else {
                    this.dibujarCasilla(doc, cx, cursorY, col.ancho, altoFila);
                }
                cx += col.ancho;
            }
            indiceFila++;
            // Paso 2: Textos sobre celdas
            cx = x;
            doc.setFont('helvetica', fila.esTotal ? 'bold' : 'normal');
            doc.setFontSize(bodyFontSize);
            doc.setTextColor(0);
            for (let idx = 0; idx < columnas.length; idx++) {
                const col = columnas[idx];
                const tx = col.alineacion === 'right'
                    ? cx + col.ancho - padding
                    : col.alineacion === 'center'
                        ? cx + col.ancho / 2
                        : cx + padding;
                doc.text(lineasPorCelda[idx], tx, cursorY + (bodyFontSize < 5.5 ? 3.4 : 4), { align: col.alineacion || 'left' });
                cx += col.ancho;
            }
            cursorY += altoFila;
        }
        return cursorY;
    }
    dibujarCajaSonLetras(doc, x, y, ancho, textoLetras) {
        doc.setDrawColor(0);
        this.dibujarCasilla(doc, x, y, ancho, 10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(0);
        const linea = doc.splitTextToSize(`SON: ${textoLetras}`, ancho - 6);
        doc.text(linea.slice(0, 2), x + 3, y + 6.2);
        return y + 10;
    }
    dibujarFirmasDobleColumna(doc, x, y, representante, tituloDer, subtituloDer, pieDer) {
        const anchoBloque = 86;
        const xDer = x + 96;
        doc.setDrawColor(0);
        doc.line(x + 8, y + 14, x + anchoBloque - 8, y + 14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0);
        doc.text(representante.nombre || 'REPRESENTANTE LEGAL', x + anchoBloque / 2, y + 18, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text('REPRESENTANTE LEGAL / EMPLEADOR', x + anchoBloque / 2, y + 21.5, { align: 'center' });
        doc.text(`C.I.: ${representante.ci || '—'}`, x + anchoBloque / 2, y + 25, { align: 'center' });
        this.dibujarCasilla(doc, xDer, y, anchoBloque, 26);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.text(tituloDer, xDer + anchoBloque / 2, y + 5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(0);
        doc.text(subtituloDer, xDer + anchoBloque / 2, y + 18.5, { align: 'center' });
        doc.text(pieDer, xDer + anchoBloque / 2, y + 22.5, { align: 'center' });
    }
    dibujarFirmasCompactas(doc, y, representante, selloTexto) {
        const alto = doc.internal.pageSize.getHeight();
        let posY = y;
        if (posY + 22 > alto - 14) {
            doc.addPage();
            posY = 14;
        }
        doc.setDrawColor(0);
        doc.line(20, posY + 10, 95, posY + 10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(0);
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
    aplicarPiesDePagina(doc, referencia, etiqueta = 'NTC') {
        const totalPaginas = doc.getNumberOfPages();
        for (let p = 1; p <= totalPaginas; p++) {
            doc.setPage(p);
            const ancho = doc.internal.pageSize.getWidth();
            const alto = doc.internal.pageSize.getHeight();
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(6.8);
            doc.setTextColor(0);
            doc.text(`Portal del Empleador CSCyRA · Presentar en Edificio Gaby, Av. 6 de Agosto · ${etiqueta}: ${referencia}`, 14, alto - 7);
            doc.text(`Página ${p} de ${totalPaginas}`, ancho - 14, alto - 7, { align: 'right' });
        }
    }
    formatearMonto(valor) {
        return (Number(valor) || 0).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }
    formatearNumero(valor, decimales) {
        if (valor === null || valor === undefined || Number.isNaN(Number(valor)))
            return 'Pendiente';
        return Number(valor).toFixed(decimales);
    }
    formatearFechaCorta(fecha) {
        if (!fecha)
            return '—';
        const match = String(fecha).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (match)
            return `${match[3]}/${match[2]}/${match[1]}`;
        return fecha;
    }
    formatearFechaTexto(fechaIso) {
        if (!fechaIso)
            return 'fecha actual';
        const partes = String(fechaIso).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!partes)
            return fechaIso;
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
exports.PortalDocumentosPlantilla = PortalDocumentosPlantilla;
async function cargarLogoNavegador() {
    try {
        const resp = await fetch('assets/icon/logo-cscra.png');
        if (!resp.ok)
            return null;
        const blob = await resp.blob();
        return await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    }
    catch {
        return null;
    }
}
