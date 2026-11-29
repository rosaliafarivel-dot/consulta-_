import { Especialidad } from '../models/medico.model';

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
  return lista.find(e => e.spc_id === id)?.spc_codigo ||
    lista.find(e => !!e.spc_codigo && mismaEspecialidad(lista, e.spc_id, id))?.spc_codigo || null;
}
