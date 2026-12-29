/** Lo que cambia entre los tres exámenes que se programan con las mismas pantallas. */
export type TipoTramite = 'PRE' | 'POST' | 'CONTROL';
export interface Tramite { tipo: TipoTramite; ruta: string; titulo: string; nombre: string; nuevo: string; documento: string; }

export const TRAMITES: Tramite[] = [
  { tipo: 'PRE', ruta: 'preocupacional', titulo: 'Exámenes preocupacionales', nombre: 'examen preocupacional', nuevo: 'Nuevo preocupacional', documento: 'EXAMEN PREOCUPACIONAL' },
  { tipo: 'POST', ruta: 'postocupacional', titulo: 'Exámenes postocupacionales', nombre: 'examen postocupacional', nuevo: 'Nuevo postocupacional', documento: 'EXAMEN POSTOCUPACIONAL' },
  { tipo: 'CONTROL', ruta: 'control', titulo: 'Control periódico de salud', nombre: 'control periódico', nuevo: 'Nuevo control', documento: 'CONTROL PERIÓDICO DE SALUD' },
];

/** Enlace al trámite de cualquier tipo. */
export const enlaceTramite = (x: { id: number; tipo: string }): (string | number)[] =>
  ['/medicina-trabajo', TRAMITES.find(t => t.tipo === x.tipo)?.ruta ?? 'incapacidades', x.id];

export const LAB_CONTROL: [string, string][] = [
  ['lab_hemograma', 'Hemograma completo'], ['lab_glicemia', 'Glicemia'], ['lab_creatinina', 'Creatinina'], ['lab_ego', 'E.G.O.'], ['lab_perfil_lipidico', 'Perfil lipídico'],
];
export const GRUPOS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
