import { EstadoEnvio, EstadoMovimiento } from '../../core/models/farmadoc.model';

export type Tono = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const OPCIONES_MES = MESES.map((nombre, i) => ({ valor: i + 1, nombre }));

export function aniosDisponibles(centro = new Date().getFullYear()): number[] {
  return [centro - 2, centro - 1, centro, centro + 1];
}

export const ESTADO_MOV: Record<EstadoMovimiento, { texto: string; tono: Tono; icono: string }> = {
  borrador:  { texto: 'Borrador',  tono: 'neutral', icono: 'create-outline' },
  enviado:   { texto: 'Enviado',   tono: 'info',    icono: 'paper-plane-outline' },
  validado:  { texto: 'Validado',  tono: 'success', icono: 'checkmark-circle-outline' },
  rechazado: { texto: 'Rechazado', tono: 'danger',  icono: 'close-circle-outline' }
};

export const ESTADO_ENVIO: Record<EstadoEnvio, { texto: string; tono: Tono; icono: string }> = {
  enviado:   { texto: 'Enviado',   tono: 'success', icono: 'checkmark-circle-outline' },
  pendiente: { texto: 'Pendiente', tono: 'warning', icono: 'time-outline' },
  atrasado:  { texto: 'Atrasado',  tono: 'danger',  icono: 'alert-circle-outline' }
};

/** Redondea a 2 decimales (las cantidades del Kardex tienen centésimas). */
export const r2 = (n: number): number => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function periodo(mes: number, anio: number): string {
  return `${MESES[mes - 1] ?? ''} ${anio}`;
}

/** Descarga un Blob como archivo desde el navegador. */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}
