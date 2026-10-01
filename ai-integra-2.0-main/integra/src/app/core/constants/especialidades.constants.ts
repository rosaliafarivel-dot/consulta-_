/**
 * Códigos de negocio de las especialidades (`spc_codigo`).
 *
 * Se usa el código y no el id ni el nombre: el id es autoincremental y cambia
 * entre instalaciones, y el nombre lleva tildes y puede renombrarse.
 *
 * Sólo se listan las que tienen ficha clínica propia en consulta externa.
 */
export const CODIGO_ESPECIALIDAD = {
  ODONTOLOGIA: 'ODO',
  GINECOLOGIA: 'GIN',
  OBSTETRICIA: 'OBS',
  PEDIATRIA: 'PED',
  OFTALMOLOGIA: 'OFT',
} as const;

export type CodigoEspecialidad = typeof CODIGO_ESPECIALIDAD[keyof typeof CODIGO_ESPECIALIDAD];

/** Códigos que habilitan una ficha específica dentro de la consulta. */
export const CODIGOS_CON_FICHA: readonly string[] = Object.values(CODIGO_ESPECIALIDAD);
