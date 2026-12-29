export type FiltroReporte = 'periodo' | 'medico' | 'empresa' | 'tipo' | 'q';
export interface DefinicionReporte { ruta: string; clave: string; titulo: string; nota: string; filtros: FiltroReporte[]; inicio?: 'hoy' | 'mes' | 'todo'; etiquetas?: [string, string]; }

export const REPORTES: DefinicionReporte[] = [
  { ruta: 'reportes/informe-diario', clave: 'informe-diario', titulo: 'Informe diario por médico', nota: 'Pacientes atendidos, fichas bloqueadas y registros administrativos.', filtros: ['medico', 'periodo'] },
  { ruta: 'reportes/mensual', clave: 'mensual', titulo: 'Estadístico mensual', nota: 'Revisiones, programaciones y exámenes registrados.', filtros: ['periodo'], inicio: 'mes' },
  { ruta: 'reportes/medico', clave: 'medico', titulo: 'Estadístico por médico', nota: 'Atenciones de cada médico por tipo de examen.', filtros: ['periodo'], inicio: 'mes' },
  { ruta: 'reportes/asuss', clave: 'asuss', titulo: 'Reporte ASUSS', nota: 'Actividades y diagnósticos por grupo de edad y sexo.', filtros: ['periodo'], inicio: 'mes' },
  { ruta: 'reportes/empresa', clave: 'empresa', titulo: 'Estadístico por empresa', nota: 'Trabajadores atendidos de una empresa.', filtros: ['empresa', 'tipo', 'periodo'], inicio: 'mes' },
  { ruta: 'reportes/estadisticas', clave: 'estadisticas', titulo: 'Estadísticas', nota: 'Resumen de los últimos 12 meses.', filtros: [] },
  { ruta: 'reportes/atenciones', clave: 'atenciones', titulo: 'Reporte de atenciones', nota: 'Pacientes con certificado o revisión médica.', filtros: ['periodo'], inicio: 'mes' },
  { ruta: 'reportes/afiliacion', clave: 'afiliacion', titulo: 'Certificados para Afiliación', nota: 'Lista de certificados que se entregan a Afiliación.', filtros: ['periodo'], etiquetas: ['Fecha de examen', 'Fecha de envío'] },
  { ruta: 'depurados', clave: 'depurados', titulo: 'Exámenes depurados', nota: 'Citas que caducaron sin que el paciente fuera atendido.', filtros: ['q', 'tipo', 'periodo'], inicio: 'todo', etiquetas: ['Caducó desde', 'Hasta'] },
  { ruta: 'informes-laboratorio/listado', clave: 'laboratorio', titulo: 'Listado de informes de laboratorio', nota: 'Informes de preocupacionales y postocupacionales.', filtros: ['periodo'] },
  { ruta: 'informes-rayos-x/listado', clave: 'rayos-x', titulo: 'Listado de informes de rayos X', nota: 'Informes de preocupacionales y postocupacionales.', filtros: ['periodo'] },
];
