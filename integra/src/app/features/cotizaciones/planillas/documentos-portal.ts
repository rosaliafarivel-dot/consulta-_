import { numeroALetras } from '../../../core/utils/numero-a-letras.util';
import type { DatosDocumentosPortalPdf, TipoDocumentoPortalPdf, TrabajadorPdfItem } from '../portal-empleador/services/portal-documentos-pdf.service';
import type { TipoRequisito } from './gestion-planillas.model';

type DatosPdf = DatosDocumentosPortalPdf;
type LiquidacionPortal = {
  fechaObligacionFormal: string;
  fechaPago: string;
  fechaAnteriorPago: string;
  ufvObligacion?: { valor: number } | null;
  ufvPago?: { valor: number } | null;
  parametrosInstitucionales: { tasaInteresAnualMora: number; salarioCotizableUltimaPlanilla: number; gastosJudicialesMora: number };
  resultado: {
    esPeriodoEnMora: boolean; diasRetrasoMora: number; factorUfvMora: number; aporteBaseMora: number; aporteActualizadoMora: number;
    actualizacionMora: number; interesMora: number; multa10InteresMora: number; cotizacionUltimaPlanilla: number;
    cotizacionUltimaActualizada: number; multa1PorcientoPlazoMora: number; totalRecargosMora: number; totalLiquidacionMora: number;
  };
};
export interface ExpedienteDocumentalPortal {
  codigo: string;
  gestion: number;
  mes: number;
  presentadaEn: string;
  portal: {
    empresa: DatosPdf['empresa'] & { sector?: string };
    formulario?: {
      tipoTramiteCot01?: string; formCot02Nro?: string; formCot03Nro?: string; formularioInspeccion?: string;
      regionalMora?: string; representanteLegal?: DatosPdf['representanteLegal']; seccionC?: DatosPdf['seccionC'];
      importeTotalEnLetras?: string;
      empresaContacto?: Pick<DatosPdf['empresa'], 'email' | 'telefono' | 'zona' | 'calle' | 'nro'>;
    };
    trabajadores: (TrabajadorPdfItem & { smnVigente: number })[];
    totales: Omit<DatosPdf['totales'], 'totalDiferenciaSmn' | 'totalOtrosDescuentos'> & { totalOtrosDesc?: number };
    liquidacion: LiquidacionPortal;
  };
}

export const tiposPdf: Partial<Record<TipoRequisito, TipoDocumentoPortalPdf>> = {
  COT01: 'COT_01', PLANILLAS: 'PLANILLA_SUELDOS', LIQUIDACION: 'LIQUIDACION_MORA',
};

export function datosPdfPortal(expediente: ExpedienteDocumentalPortal): DatosPdf {
  const { portal, gestion, mes } = expediente;
  const { empresa, trabajadores, totales, liquidacion } = portal;
  const formulario = portal.formulario || {};
  const bajoSmn = trabajadores.filter(t => t.esMenorSmn);
  const totalDiferenciaSmn = Number(bajoSmn.reduce((total, t) => total + t.diferenciaSmn, 0).toFixed(2));
  const { resultado: res, parametrosInstitucionales: parametros } = liquidacion;
  const importe = res.totalLiquidacionMora;
  const sinAporte = { nro: 0, totalPlanilla: 0, importe: 0 };
  const permanentes = trabajadores.filter(t => t.tipoPersonal !== 'RENTISTA');
  const rentistas = trabajadores.filter(t => t.tipoPersonal === 'RENTISTA');
  const subtotal = (grupo: TrabajadorPdfItem[]) => ({ nro: grupo.length,
    totalPlanilla: grupo.reduce((total, t) => total + t.totalGanado, 0),
    importe: grupo.reduce((total, t) => total + t.aporteTotalTrabajador - t.aporteDiferencia10, 0) });
  return {
    codigoTramiteCut: expediente.codigo, gestion, mes,
    nombreMes: new Intl.DateTimeFormat('es-BO', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(gestion, mes - 1, 1))),
    fechaDeclaracionTexto: new Intl.DateTimeFormat('es-BO', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/La_Paz' }).format(new Date(expediente.presentadaEn)),
    empresa: { ...empresa, ...formulario.empresaContacto, tipoEmpresa: empresa.sector },
    representanteLegal: formulario.representanteLegal || { nombre: '', ci: '' },
    tipoTramiteCot01: formulario.tipoTramiteCot01 || 'REGULAR', formCot02Nro: formulario.formCot02Nro,
    formCot03Nro: formulario.formCot03Nro, formularioInspeccion: formulario.formularioInspeccion,
    smnVigente: trabajadores[0].smnVigente,
    trabajadores, trabajadoresBajoSmn: bajoSmn,
    totales: { ...totales, totalDiferenciaSmn, totalOtrosDescuentos: totales.totalOtrosDesc },
    seccionC: formulario.seccionC || {
      permanentes: subtotal(permanentes), rentistas: subtotal(rentistas), eventuales: sinAporte, voluntarios: sinAporte, transferencia: sinAporte,
      diferenciaSmn: { nro: bajoSmn.length, totalPlanilla: totalDiferenciaSmn, importe: totales.subtotalPlanillaDiferencia },
      totalCotizaciones: { nro: trabajadores.length, totalPlanilla: totales.totalGanadoGlobal + totalDiferenciaSmn, importe: res.aporteBaseMora },
    },
    mora: {
      esPeriodoEnMora: res.esPeriodoEnMora, regionalMora: formulario.regionalMora || '', fechaPago: liquidacion.fechaPago,
      fechaObligacionFormal: liquidacion.fechaObligacionFormal, fechaAnteriorPago: liquidacion.fechaAnteriorPago,
      diasRetraso: res.diasRetrasoMora, tasaInteresAnual: parametros.tasaInteresAnualMora,
      salarioCotizableUltimaPlanilla: parametros.salarioCotizableUltimaPlanilla, cotizacionUltimaPlanilla: res.cotizacionUltimaPlanilla,
      ufvFechaObligacion: liquidacion.ufvObligacion?.valor ?? null, ufvFechaAnteriorPago: liquidacion.ufvPago?.valor ?? null,
      factorUfv: res.factorUfvMora, aporteBase: res.aporteBaseMora, aporteActualizado: res.aporteActualizadoMora,
      actualizacionUfv: res.actualizacionMora, intereses: res.interesMora, multa10Interes: res.multa10InteresMora,
      cotizacionUltimaActualizada: res.cotizacionUltimaActualizada, multa1PorcientoPlazo: res.multa1PorcientoPlazoMora,
      totalRecargos: res.totalRecargosMora, gastosJudiciales: parametros.gastosJudicialesMora, totalLiquidacion: importe,
    },
    importeTotalACancelar: importe, importeTotalEnLetras: formulario.importeTotalEnLetras || numeroALetras(importe),
  };
}
