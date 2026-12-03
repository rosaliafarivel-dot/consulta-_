import { TonoEstado } from '../../shared/components/status-chip/status-chip.component';
import {
  EstadoAfiliacion, EstadoIdentidad, EstadoRelacion, Parentesco,
} from '../../core/models/persona.model';

/**
 * Las tres dimensiones de estado de la normativa tienen vocabularios distintos y
 * NO deben mezclarse en un solo mapa. Esto centraliza el tono y la etiqueta de
 * cada una para que las páginas no vuelvan a duplicarlos.
 */

export const TONO_IDENTIDAD: Record<EstadoIdentidad, TonoEstado> = {
  VALIDADO: 'success',
  OBSERVADO: 'warning',
  NO_VALIDADO: 'danger',
  PENDIENTE: 'neutral',
};

export const ETIQUETA_IDENTIDAD: Record<EstadoIdentidad, string> = {
  VALIDADO: 'Identidad validada',
  OBSERVADO: 'Identidad observada',
  NO_VALIDADO: 'Identidad no validada',
  PENDIENTE: 'Identidad pendiente',
};

export const TONO_AFILIACION: Record<EstadoAfiliacion, TonoEstado> = {
  ACTIVA: 'success',
  PENDIENTE: 'warning',
  INACTIVA: 'neutral',
  DESAFILIADA: 'danger',
};

export const ETIQUETA_AFILIACION: Record<EstadoAfiliacion, string> = {
  ACTIVA: 'Afiliación activa',
  PENDIENTE: 'Afiliación pendiente',
  INACTIVA: 'Afiliación inactiva',
  DESAFILIADA: 'Desafiliado',
};

export const TONO_RELACION: Record<EstadoRelacion, TonoEstado> = {
  VALIDADA: 'success',
  PENDIENTE: 'warning',
  OBSERVADA: 'warning',
  TERMINADA: 'neutral',
};

export const ETIQUETA_RELACION: Record<EstadoRelacion, string> = {
  VALIDADA: 'Vínculo acreditado',
  PENDIENTE: 'Vínculo sin acreditar',
  OBSERVADA: 'Vínculo observado',
  TERMINADA: 'Vínculo terminado',
};

export const ETIQUETA_PARENTESCO: Record<Parentesco, string> = {
  CONYUGE: 'Cónyuge',
  HIJO: 'Hijo/a',
  PADRE: 'Padre',
  MADRE: 'Madre',
  HERMANO: 'Hermano/a',
  OTRO: 'Otro',
};

export const ICONO_PARENTESCO: Record<Parentesco, string> = {
  CONYUGE: 'heart-outline',
  HIJO: 'happy-outline',
  PADRE: 'man-outline',
  MADRE: 'woman-outline',
  HERMANO: 'people-outline',
  OTRO: 'person-outline',
};

export const PARENTESCOS: Parentesco[] = ['CONYUGE', 'HIJO', 'PADRE', 'MADRE', 'HERMANO', 'OTRO'];

/**
 * Condiciones de afiliación. Espejo de `CONDICIONES` en
 * `backend/src/modules/afiliaciones/afiliaciones.service.js`, que es quien
 * valida; agregar una acá sin agregarla allá sólo consigue un 400.
 *
 * OTROS es la única que pide detalle: ver `CONDICION_CON_DETALLE`.
 */
export const CONDICIONES = [
  { valor: 'TRABAJADOR', etiqueta: 'Titular' },
  { valor: 'RENTISTA', etiqueta: 'Rentista' },
  { valor: 'DERECHOHABIENTE', etiqueta: 'Derecho habiente' },
  { valor: 'OTROS', etiqueta: 'Otros' },
  { valor: 'VOLUNTARIO', etiqueta: 'Voluntario' },
  { valor: 'TRANSFERENCIA', etiqueta: 'Transferencia' },
];

/**
 * Etiqueta visible por valor de condición. El valor guardado sigue siendo
 * 'TRABAJADOR' (lo valida el backend); sólo cambia cómo se muestra.
 */
export const ETIQUETA_CONDICION: Record<string, string> = CONDICIONES.reduce(
  (mapa, c) => { mapa[c.valor] = c.etiqueta; return mapa; },
  {} as Record<string, string>,
);

/** La única condición que exige explicar de qué se trata. */
export const CONDICION_CON_DETALLE = 'OTROS';

export const TIPOS_DOCUMENTO = [
  { valor: 'CI', etiqueta: 'Cédula de identidad' },
  { valor: 'CERT_NAC', etiqueta: 'Certificado de nacimiento' },
  { valor: 'PAS', etiqueta: 'Pasaporte' },
  { valor: 'CIE', etiqueta: 'Cédula de identidad de extranjero' },
];

/**
 * Departamentos de expedición, según los códigos que usa el SEGIP, más 'EX'
 * (Extranjero/Exterior) para personas con Carnet de Extranjero o Pasaporte.
 */
export const EXPEDICIONES = ['LP', 'CB', 'SC', 'OR', 'PT', 'CH', 'TJ', 'BE', 'PD', 'EX'];

export const ETIQUETA_DOCUMENTO: Record<string, string> = {
  CI: 'Cédula de identidad',
  PAS: 'Pasaporte',
  CIE: 'Cédula de identidad de extranjero',
  CE: 'Cédula de identidad de extranjero',
  CN: 'Certificado de nacimiento',
  CERT_NAC: 'Certificado de nacimiento',
  CERTIFICADO_NACIMIENTO: 'Certificado de nacimiento',
  CERTIFICADO_MATRIMONIO: 'Certificado de matrimonio',
  CERTIFICADO_DEFUNCION: 'Certificado de defunción',
  SENTENCIA_JUDICIAL: 'Sentencia judicial',
  FORMULARIO_AFILIACION: 'Formulario de afiliación',
  OTRO: 'Otro documento',
};
