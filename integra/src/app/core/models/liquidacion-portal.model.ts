export interface UfvOficial {
  fecha: string;
  valor: number;
  fuente: string;
  url: string;
  verificadoEn: string | null;
}
export interface ResultadoMoraPortal {
  fechaPago: string;
  diasRetrasoMora: number;
  esPeriodoEnMora: boolean;
  factorUfvMora: number;
  aporteBaseMora: number;
  aporteActualizadoMora: number;
  actualizacionMora: number;
  interesMora: number;
  multa10InteresMora: number;
  cotizacionUltimaPlanilla: number;
  cotizacionUltimaActualizada: number;
  multa1PorcientoPlazoMora: number;
  totalRecargosMora: number;
  totalLiquidacionMora: number;
}
export interface PuntoMoraPortal extends ResultadoMoraPortal {
  ufv: UfvOficial | null;
  fechaUfv: string;
}
export interface PrevisualizacionMoraPortal {
  parametrosInstitucionales?: { tasaInteresAnualMora: number; salarioCotizableUltimaPlanilla: number; cotizacionUltimaPlanilla?: number; gastosJudicialesMora: number };
  fechaHoy: string;
  fechaPago: string;
  fechaObligacionFormal: string;
  fechaAnteriorPago: string;
  ufvHoy: UfvOficial | null;
  ufvObligacion: UfvOficial | null;
  ufvPago: UfvOficial | null;
  ultimaFechaDisponible: string | null;
  faltantes: string[];
  mensaje: string;
  resultado: ResultadoMoraPortal | null;
  puntos: PuntoMoraPortal[];
}

export type LiquidacionConfirmadaPortal = Pick<PrevisualizacionMoraPortal, 'fechaPago' | 'fechaObligacionFormal' | 'fechaAnteriorPago'> & {
  resultado: Omit<ResultadoMoraPortal, 'fechaPago'>;
  ufvObligacion?: Pick<UfvOficial, 'valor'> | null;
  ufvPago?: Pick<UfvOficial, 'valor'> | null;
  parametrosInstitucionales: NonNullable<PrevisualizacionMoraPortal['parametrosInstitucionales']>;
};

export interface LiquidacionPeriodoPortal {
  gestion: number;
  mes: number;
  regional?: string;
  salarioCotizable: number;
  liquidacion: LiquidacionConfirmadaPortal;
}

export interface GrupoDeclaracionPortal {
  id?: string;
  periodos: LiquidacionPeriodoPortal[];
}
