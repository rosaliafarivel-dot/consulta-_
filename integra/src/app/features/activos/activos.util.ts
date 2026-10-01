import { CALIDAD_ACTIVO_UI, ESTADO_ACTIVO_UI, EstadoActivo, CalidadActivo } from '../../core/models/activo.model';

export function textoEstado(e: EstadoActivo | string): string {
  return ESTADO_ACTIVO_UI[e as EstadoActivo]?.texto ?? e;
}

export function tonoEstado(e: EstadoActivo | string) {
  return ESTADO_ACTIVO_UI[e as EstadoActivo]?.tono ?? 'neutral';
}

export function textoCalidad(c: CalidadActivo | string): string {
  return CALIDAD_ACTIVO_UI[c as CalidadActivo]?.texto ?? c;
}

export function tonoCalidad(c: CalidadActivo | string) {
  return CALIDAD_ACTIVO_UI[c as CalidadActivo]?.tono ?? 'warning';
}

/** dd/mm/aaaa en hora de Bolivia. Las columnas @db.Date llegan como medianoche UTC: se muestran en UTC para no correrse un día. */
export function formatearFecha(iso: string | null | undefined, soloFecha = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const opciones: Intl.DateTimeFormatOptions = soloFecha
    ? { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }
    : { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/La_Paz' };
  return d.toLocaleString('es-BO', opciones);
}

/** Mensaje legible de un error HTTP del backend ({ error: { message } }). */
export function mensajeError(err: any, porDefecto = 'No se pudo completar la operación'): string {
  return err?.error?.message || err?.error?.error?.message || porDefecto;
}
