import { TonoEstado } from '../../shared/components/status-chip/status-chip.component';

export interface SolicitudAlp {
  id: number; referencia: string; area: string; solicitante: string; gestion: number; fecha: string; estado: string; estado_texto: string;
  creada_en: string; actualizada_en: string; atender: boolean;
}

export interface ItemSolicitudAlp {
  producto_id: number; codigo: string; nombre: string; unidad: string; partida: string; cantidad: number; verificada: number | null; entregada: number | null; observacion: string;
}

export interface DetalleSolicitudAlp extends SolicitudAlp {
  propia: boolean; puede_corregir: boolean; puede_cancelar: boolean; archivo: { nombre: string; cargado_en: string } | null; items: ItemSolicitudAlp[];
  eventos: { id: number; usuario: string; etapa: string; accion: string; observacion: string; fecha: string }[];
}

export interface PedidoAlp { area: string; fecha: string; lineas: { producto_id: number | null; cantidad: number | null; observacion: string }[]; }

export function tonoSolicitud(estado: string): TonoEstado {
  if (estado === 'entregada') return 'success';
  if (estado === 'rechazada' || estado === 'cancelada') return 'danger';
  return estado === 'pendiente_ajuste' || estado === 'pendiente_correccion' ? 'warning' : 'info';
}
