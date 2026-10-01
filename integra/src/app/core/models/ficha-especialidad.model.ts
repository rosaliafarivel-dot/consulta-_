import { PiezaOdontograma } from './odontologia.model';

/**
 * Fichas clínicas específicas por especialidad. Se guardan junto a la nota SOAP,
 * no en su lugar: cada atención genera siempre una `NotaConsulta`, y además una
 * ficha cuando la especialidad la tiene.
 */

export type LateralidadOcular = 'od' | 'oi' | 'bilateral';

export interface FichaGinecologica {
  menarquiaEdad?: number | null;
  fum?: string | null;
  cicloDuracionDias?: number | null;
  cicloFrecuenciaDias?: number | null;
  cicloRegular?: boolean | null;
  caracteristicasSangrado?: string | null;
  dismenorrea?: string | null;
  menopausia?: boolean | null;
  edadMenopausia?: number | null;
  metodoAnticonceptivo?: string | null;
  antecedentesGinecologicos?: string | null;
  antecedentesIts?: string | null;

  inspeccionGenital?: string | null;
  especuloscopia?: string | null;
  cuelloUterino?: string | null;
  flujoVaginal?: string | null;
  tactoVaginal?: string | null;
  uteroAnexos?: string | null;
  hallazgos?: string | null;

  papFecha?: string | null;
  papResultado?: string | null;
  hpvFecha?: string | null;
  hpvResultado?: string | null;
  mamografiaFecha?: string | null;
  mamografiaResultado?: string | null;
  procedimientos?: string | null;
}

export interface FichaObstetrica {
  gestaciones?: number | null;
  partos?: number | null;
  cesareas?: number | null;
  abortos?: number | null;
  hijosVivos?: number | null;
  complicacionesPrevias?: string | null;

  fum?: string | null;
  /** Instantánea calculada en el servidor desde la FUM y la fecha del control. */
  edadGestacionalSemanas?: number | null;
  edadGestacionalDias?: number | null;
  fpp?: string | null;
  tipoEmbarazo?: string | null;
  embarazoRiesgo?: boolean | null;
  motivoRiesgo?: string | null;
  numeroControles?: number | null;

  peso?: number | null;
  presionArterial?: string | null;
  alturaUterina?: number | null;
  frecuenciaCardiacaFetal?: number | null;
  movimientosFetales?: boolean | null;
  presentacionFetal?: string | null;
  edema?: string | null;
  sangrado?: boolean | null;
  contracciones?: boolean | null;
  signosAlarma?: string | null;

  grupoRh?: string | null;
  laboratorios?: string | null;
  ecografia?: string | null;
  tamizajes?: string | null;
}

export interface FichaPediatrica {
  /** Antropometría del control; se guarda en la nota, acá sólo viaja para la curva. */
  perimetroCefalico?: number | null;

  desarrolloMotor?: string | null;
  desarrolloLenguaje?: string | null;
  desarrolloSocial?: string | null;
  desarrolloCognitivo?: string | null;
  hitosAlcanzados?: string | null;

  lactancia?: string | null;
  alimentacionComplementaria?: string | null;
  alimentacionActual?: string | null;
  evaluacionNutricional?: string | null;

  prematuridad?: boolean | null;
  semanasGestacionNacer?: number | null;
  pesoNacer?: number | null;
  complicacionesNeonatales?: string | null;
  hospitalizaciones?: string | null;

  responsableNombre?: string | null;
  responsableParentesco?: string | null;
}

export interface ExamenOcular {
  parpados?: string | null;
  conjuntiva?: string | null;
  cornea?: string | null;
  iris?: string | null;
  pupila?: string | null;
  cristalino?: string | null;
  retina?: string | null;
  fondoOjo?: string | null;
}

export interface FichaOftalmologica {
  avScOd?: string | null;
  avScOi?: string | null;
  avCcOd?: string | null;
  avCcOi?: string | null;

  esferaOd?: number | null;
  cilindroOd?: number | null;
  ejeOd?: number | null;
  adicionOd?: number | null;
  esferaOi?: number | null;
  cilindroOi?: number | null;
  ejeOi?: number | null;
  adicionOi?: number | null;
  distanciaPupilar?: number | null;

  examenOd?: ExamenOcular;
  examenOi?: ExamenOcular;

  pioOd?: number | null;
  pioOi?: number | null;
  pioMetodo?: string | null;

  movimientosOculares?: string | null;
  alineacion?: string | null;
  diplopia?: boolean | null;
  camposVisuales?: string | null;

  diagnosticoLateralidad?: LateralidadOcular | null;
  diagnosticoDetalle?: string | null;
}

/** Odontología entra al mismo registro que el resto. */
export interface FichaOdontologica {
  odontograma: PiezaOdontograma[];
}

export type DatosFicha =
  | FichaGinecologica | FichaObstetrica | FichaPediatrica
  | FichaOftalmologica | FichaOdontologica;

/** Lo que la consulta sabe de la atención cuando guarda la ficha. */
export interface ContextoAtencion {
  personaId: number;
  ci: string;
  nombreCompleto: string;
  reservaId: number | null;
  notaConsultaId: number;
  /** Se usan como motivo/diagnóstico de la ficha cuando ésta no los tiene propios. */
  motivo: string;
  diagnostico: string;
}
