import { Especialidad } from '../models/medico.model';
import { CODIGO_ESPECIALIDAD } from '../constants/especialidades.constants';

function clave(e: Especialidad): string {
  return e.spc_nombre.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Una opción por especialidad, sin perder los identificadores históricos. */
export function especialidadesUnicas(lista: Especialidad[]): Especialidad[] {
  const grupos = new Map<string, Especialidad>();
  for (const e of lista) {
    const k = clave(e);
    const anterior = grupos.get(k);
    if (!anterior || (!anterior.spc_codigo && e.spc_codigo)) grupos.set(k, e);
  }
  return Array.from(grupos.values());
}

export function mismaEspecialidad(lista: Especialidad[], id: number, seleccion: number | null): boolean {
  if (id === seleccion) return true;
  const a = lista.find(e => e.spc_id === id);
  const b = lista.find(e => e.spc_id === seleccion);
  return !!a && !!b && clave(a) === clave(b);
}

export function codigoEspecialidad(lista: Especialidad[], id: number | null): string | null {
  const especialidad = lista.find(e => e.spc_id === id);
  const codigo = especialidad?.spc_codigo?.trim().toUpperCase() ||
    lista.find(e => !!e.spc_codigo?.trim() && mismaEspecialidad(lista, e.spc_id, id))?.spc_codigo?.trim().toUpperCase();
  // Algunas especialidades antiguas de odontología no tienen código o usan uno histórico.
  if (codigo === CODIGO_ESPECIALIDAD.ODONTOLOGIA || (especialidad && clave(especialidad) === 'odontologia')) {
    return CODIGO_ESPECIALIDAD.ODONTOLOGIA;
  }
  if (especialidad && clave(especialidad) === 'ginecologia') {
    return CODIGO_ESPECIALIDAD.GINECOLOGIA;
  }
  return codigo || null;
}

/** Las áreas de alta demanda o atención inmediata no requieren hoja de referencia. */
export function requiereHojaReferencia(especialidad: Especialidad | null | undefined): boolean {
  if (!especialidad) return false;
  const nombre = clave(especialidad);
  const codigo = String(especialidad.spc_codigo || '').trim().toUpperCase();
  const codigosExentos = new Set(['ODO', 'PED', 'GIN', 'OBS', 'EME', 'EMER', 'EMERGENCIAS', 'MG', 'MF', 'MGE9']);
  const nombreExento = /(odontolog|pediatr|ginecolog|obstetric|emergenc|medicina\s+general|medicina\s+familiar|\b(general|familiar)\b)/.test(nombre);
  return !codigosExentos.has(codigo) && !nombreExento;
}
