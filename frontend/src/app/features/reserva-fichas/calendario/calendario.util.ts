/**
 * Lógica pura del calendario de citas (sin Angular ni DOM).
 *
 * Todas las fechas viajan como texto `YYYY-MM-DD` en hora LOCAL. No se usa
 * `toISOString()`: convierte a UTC y, en Bolivia (UTC-4), de noche devuelve el
 * día siguiente, con lo que "hoy" y las citas del día se desplazarían.
 */

export type VistaCalendario = 'mes' | 'semana' | 'dia';

/** 1 = lunes. La semana boliviana (y la de la agenda médica) empieza el lunes. */
export const PRIMER_DIA_SEMANA = 1;

/** Franja horaria que muestran la semana y el día; se ensancha si hay citas fuera de ella. */
export const HORA_INICIO_POR_DEFECTO = 7;
export const HORA_FIN_POR_DEFECTO = 19;

export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
export const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const pad = (n: number): string => String(n).padStart(2, '0');

export function aIso(fecha: Date): string {
  return `${String(fecha.getFullYear()).padStart(4, '0')}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}`;
}

/** Medianoche local de un `YYYY-MM-DD`. */
export function deIso(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function hoyIso(ahora: Date = new Date()): string {
  return aIso(ahora);
}

export function sumarDias(iso: string, dias: number): string {
  const f = deIso(iso);
  f.setDate(f.getDate() + dias);
  return aIso(f);
}

/** Primer día (según `PRIMER_DIA_SEMANA`) de la semana que contiene la fecha. */
export function inicioSemana(iso: string): string {
  const f = deIso(iso);
  const atras = (f.getDay() - PRIMER_DIA_SEMANA + 7) % 7;
  return sumarDias(iso, -atras);
}

export function diasDeSemana(iso: string): string[] {
  const inicio = inicioSemana(iso);
  return Array.from({ length: 7 }, (_, i) => sumarDias(inicio, i));
}

/** Suma meses sin desbordar: 31/01 + 1 mes cae el 28/02 (o 29), no el 03/03. */
export function sumarMeses(iso: string, meses: number): string {
  const f = deIso(iso);
  const destino = new Date(f.getFullYear(), f.getMonth() + meses, 1);
  const ultimo = new Date(destino.getFullYear(), destino.getMonth() + 1, 0).getDate();
  destino.setDate(Math.min(f.getDate(), ultimo));
  return aIso(destino);
}

export interface RangoFechas {
  desde: string;
  hasta: string;
}

export interface CeldaMes {
  iso: string;
  dia: number;
  /** false en los días de relleno del mes anterior o siguiente. */
  delMes: boolean;
  esHoy: boolean;
}

/** Semanas completas que cubren el mes de `ancla`, de a 7 días (entre 4 y 6 semanas). */
export function celdasMes(ancla: string, hoy: string = hoyIso()): CeldaMes[][] {
  const primero = ancla.slice(0, 8) + '01';
  const f = deIso(primero);
  const ultimo = aIso(new Date(f.getFullYear(), f.getMonth() + 1, 0));
  const mes = f.getMonth();

  const semanas: CeldaMes[][] = [];
  let cursor = inicioSemana(primero);
  while (cursor <= ultimo) {
    semanas.push(Array.from({ length: 7 }, (_, i) => {
      const iso = sumarDias(cursor, i);
      const d = deIso(iso);
      return { iso, dia: d.getDate(), delMes: d.getMonth() === mes, esHoy: iso === hoy };
    }));
    cursor = sumarDias(cursor, 7);
  }
  return semanas;
}

/** Rango de fechas que hay que pedir al servidor para pintar la vista. */
export function rangoVisible(vista: VistaCalendario, ancla: string): RangoFechas {
  if (vista === 'dia') return { desde: ancla, hasta: ancla };
  if (vista === 'semana') {
    const dias = diasDeSemana(ancla);
    return { desde: dias[0], hasta: dias[6] };
  }
  const semanas = celdasMes(ancla);
  return { desde: semanas[0][0].iso, hasta: semanas[semanas.length - 1][6].iso };
}

/** Avanza (+1) o retrocede (-1) un período de la vista. */
export function desplazar(vista: VistaCalendario, ancla: string, sentido: 1 | -1): string {
  if (vista === 'dia') return sumarDias(ancla, sentido);
  if (vista === 'semana') return sumarDias(ancla, 7 * sentido);
  return sumarMeses(ancla, sentido);
}

const corto = (iso: string): string => {
  const d = deIso(iso);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
};

export function tituloPeriodo(vista: VistaCalendario, ancla: string): string {
  const d = deIso(ancla);
  if (vista === 'dia') {
    return `${DIAS_SEMANA[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  }
  if (vista === 'semana') {
    const dias = diasDeSemana(ancla);
    const fin = deIso(dias[6]);
    return `${corto(dias[0])} – ${corto(dias[6])} ${fin.getFullYear()}`;
  }
  return `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
}

// ── Citas ────────────────────────────────────────────────────────────

export interface CitaCalendario {
  rsr_fecha: string;
  rsr_hora: string;
  rsr_estado: string;
  rsr_medico_id: number;
  rsr_especialidad_id: number;
  rsr_persona_nombre?: string | null;
  rsr_persona_documento?: string | null;
}

/** Citas por día, cada día ordenado por hora. */
export function agruparPorDia<T extends CitaCalendario>(citas: T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  citas.forEach(c => {
    const lista = mapa.get(c.rsr_fecha);
    if (lista) lista.push(c);
    else mapa.set(c.rsr_fecha, [c]);
  });
  mapa.forEach(lista => lista.sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora)));
  return mapa;
}

/** Lo que cabe en la celda del mes y cuántas quedan para el "+N más". */
export function limitar<T>(items: T[], maximo: number): { visibles: T[]; ocultas: number } {
  if (items.length <= maximo) return { visibles: items, ocultas: 0 };
  return { visibles: items.slice(0, maximo), ocultas: items.length - maximo };
}

export interface FiltrosCalendario {
  medicoId: number | null;
  especialidadId: number | null;
  /** 'todas' o un estado de la reserva. */
  estado: string;
  texto: string;
}

export const SIN_FILTROS: FiltrosCalendario = { medicoId: null, especialidadId: null, estado: 'todas', texto: '' };

const sinTildes = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** `nombreMedico` se inyecta porque el nombre del médico no viene en la cita. */
export function filtrarCitas<T extends CitaCalendario>(
  citas: T[], filtros: FiltrosCalendario, nombreMedico: (medicoId: number) => string = () => '',
): T[] {
  const texto = sinTildes(filtros.texto.trim());
  return citas.filter(c => {
    if (filtros.medicoId !== null && c.rsr_medico_id !== filtros.medicoId) return false;
    if (filtros.especialidadId !== null && c.rsr_especialidad_id !== filtros.especialidadId) return false;
    if (filtros.estado !== 'todas' && c.rsr_estado !== filtros.estado) return false;
    if (!texto) return true;
    const pajar = sinTildes(`${c.rsr_persona_nombre ?? ''} ${c.rsr_persona_documento ?? ''} ${nombreMedico(c.rsr_medico_id)}`);
    return pajar.includes(texto);
  });
}

/** Horas "07".."18" de las filas de la semana/día, ensanchadas si hay citas fuera de la franja habitual. */
export function filasHorarias(citas: CitaCalendario[]): number[] {
  const horas = citas.map(c => Number(c.rsr_hora.slice(0, 2))).filter(h => !Number.isNaN(h));
  const inicio = Math.min(HORA_INICIO_POR_DEFECTO, ...horas);
  const fin = Math.max(HORA_FIN_POR_DEFECTO, ...horas.map(h => h + 1));
  return Array.from({ length: fin - inicio }, (_, i) => inicio + i);
}

/** Citas de un día que caen en una hora entera (la cita de las 08:30 va en la fila de las 8). */
export function citasDeHora<T extends CitaCalendario>(delDia: T[] | undefined, hora: number): T[] {
  return (delDia ?? []).filter(c => Number(c.rsr_hora.slice(0, 2)) === hora);
}

export const etiquetaHora = (hora: number): string => `${pad(hora)}:00`;

export function colorEstado(estado: string): string {
  const mapa: Record<string, string> = {
    pendiente: 'warning', confirmada: 'primary', atendida: 'success', cancelada: 'danger', no_asistio: 'medium',
  };
  return mapa[estado] ?? 'medium';
}

export function etiquetaEstado(estado: string): string {
  const mapa: Record<string, string> = {
    pendiente: 'Pendiente', confirmada: 'Confirmada', atendida: 'Atendida', cancelada: 'Cancelada',
    no_asistio: 'No asistió', todas: 'Todas',
  };
  return mapa[estado] ?? estado;
}

/** Una cita se puede mover mientras no haya ocurrido (misma regla que el backend). */
export const esReprogramable = (estado: string): boolean => estado === 'pendiente' || estado === 'confirmada';
