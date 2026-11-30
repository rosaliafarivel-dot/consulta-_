/** Motivos por los que una fila del padrón anterior no entró a `personas`. */
export type MotivoRechazoLegado =
  | 'FECHA_INVALIDA'
  | 'SEXO_INVALIDO'
  | 'NOMBRE_INCOMPLETO'
  | 'DATOS_INCOMPLETOS'
  | 'EXPEDICION_FALTANTE'
  | 'DOCUMENTO_ILEGIBLE'
  | 'DOCUMENTO_DUPLICADO';

export interface ResumenPadronLegado {
  total: number;
  importadas: number;
  rechazadas: number;
  rechazadasPorMotivo: { motivo: MotivoRechazoLegado; cantidad: number }[];
  importadasPorTipo: { tipoAfiliado: string | null; estadoLegado: string | null; cantidad: number }[];
}

/** Datos crudos tal como estaban en el sistema anterior (texto libre, sin normalizar). */
export interface FilaRechazadaLegado {
  id: number;
  legadoId: number;
  motivo: MotivoRechazoLegado;
  detalle: string | null;
  coincideConPersonaId: number | null;
  matriculaLegada: string | null;
  tipoAfiliado: string | null;
  estadoLegado: string | null;
  cedula: string | null;
  nombres: string | null;
  apellidos: string | null;
  fechaNacimiento: string | null;
  sexo: string | null;
}

export interface RastroLegado {
  legadoId: number;
  matriculaLegada: string | null;
  tipoAfiliado: string | null;
  estadoLegado: string | null;
  importadoEn: string;
  /** Contacto de emergencia del padrón anterior (`numref`); null si no era un teléfono válido. */
  telefonoEmergencia: string | null;
}

/** Qué significa cada motivo y qué hacer; es lo que lee quien sanea. */
export const MOTIVOS_LEGADO: Record<MotivoRechazoLegado, { etiqueta: string; ayuda: string }> = {
  DOCUMENTO_DUPLICADO: {
    etiqueta: 'CI repetido',
    ayuda: 'Otra fila comparte el mismo CI. Si el detalle dice "mismo nombre" es la misma persona cargada dos veces; '
      + 'si dice "nombre distinto", el CI está mal digitado en una de las dos y hay que corregirlo en el origen.',
  },
  DOCUMENTO_ILEGIBLE: {
    etiqueta: 'CI ilegible',
    ayuda: 'El CI tiene un formato que no se puede interpretar sin adivinar (por ejemplo, extranjeros con "E-"). '
      + 'Integra solo maneja CI boliviano por ahora.',
  },
  EXPEDICION_FALTANTE: {
    etiqueta: 'CI sin expedición',
    ayuda: 'El CI no trae el lugar de expedición (LP, CB, OR…) y integra lo exige cuando hay documento.',
  },
  SEXO_INVALIDO: {
    etiqueta: 'Sexo inválido',
    ayuda: 'El campo sexo no es M ni F. De él depende la matrícula, así que no se puede suponer.',
  },
  FECHA_INVALIDA: {
    etiqueta: 'Fecha inválida',
    ayuda: 'La fecha de nacimiento no es una fecha real (por ejemplo 31/2/1980 o un año imposible).',
  },
  NOMBRE_INCOMPLETO: {
    etiqueta: 'Nombre incompleto',
    ayuda: 'Falta el nombre o el apellido.',
  },
  DATOS_INCOMPLETOS: {
    etiqueta: 'Datos incompletos',
    ayuda: 'Consulta el detalle de la fila para identificar el dato que falta en el padrón de origen.',
  },
};
