import { CALIDAD_ACTIVO_UI, ESTADO_ACTIVO_UI, EstadoActivo, CalidadActivo, DevolucionActivo } from '../../core/models/activo.model';
import { ActivoParaActa, DatosActaDevolucion } from '../../shared/services/pdf-activos.service';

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
  if (err instanceof Error && err.name === 'Error') return err.message || porDefecto;
  return err?.error?.message || err?.error?.error?.message || porDefecto;
}

/**
 * Agrupa las devoluciones a Activos Fijos por custodio que devuelve: se imprime un acta por cada uno, con todos
 * los bienes que entregó. `activos` trae los datos del bien tal como estaban ANTES del movimiento.
 */
export function actasDeDevolucion(
  devoluciones: DevolucionActivo[],
  activos: Map<number, ActivoParaActa & { estado?: string }>,
  opciones: { fecha?: string | Date | null; observaciones?: string | null } = {}
): DatosActaDevolucion[] {
  const grupos = new Map<number, DatosActaDevolucion>();
  for (const d of devoluciones) {
    const activo = activos.get(d.activoId);
    if (!activo || !d.de) continue;
    const g = grupos.get(d.de.id) ?? {
      activos: [], custodioAnterior: d.de.nombreCompleto, encargado: d.a?.nombreCompleto ?? null, area: d.de.area ?? null,
      tipo: activo.estado ?? 'ASIGNACION', fecha: opciones.fecha ?? null, observaciones: opciones.observaciones ?? null
    };
    g.activos.push(activo);
    grupos.set(d.de.id, g);
  }
  return [...grupos.values()];
}
