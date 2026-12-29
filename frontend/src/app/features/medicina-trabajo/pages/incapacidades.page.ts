import { Component } from '@angular/core';
import { ListaMdt } from '../lista-mdt';
import { Paciente } from '../medicina-trabajo.service';

export interface FilaIncapacidad extends Paciente {
  tipo_solicitud: 'INVALIDEZ' | 'PUESTO'; fecha_recepcion: string; derivado: string; anulado: boolean; reprogramado: boolean; revisado: boolean; con_signos: boolean; con_revision: boolean; finalizado: boolean;
  fecha_entrega: string | null; cita: { fecha: string; medico: string; desde: number; hasta: number } | null;
}
export interface Incapacidad extends FilaIncapacidad {
  apellido_paterno: string; apellido_materno: string; nombres: string; empresa_id: number; derivado_id: number; observaciones: string; enfermera_id: number | null; enfermera: string; quien_deriva: string;
  cite_nota: string; referencia: string; cite_salida: string; entregado_a: string[]; motivo_cambio: string; modificado_por: string | null; modificado_en: string | null; motivo_anulacion: string;
  anulado_por: string | null; anulado_en: string | null; creado_por: string; destinos: [string, string][];
}

export const estadoIncapacidad = (x: FilaIncapacidad): [string, string] =>
  x.anulado ? ['Anulado', 'peligro'] : x.fecha_entrega ? ['Entregado', ''] : x.finalizado ? ['Concluido', ''] : x.con_revision ? ['En revisión', 'aviso'] : x.revisado ? ['Atendido', ''] : x.cita ? ['Con cita', 'info'] : ['Recibido', 'info'];

@Component({ standalone: false, selector: 'app-mdt-incapacidades', templateUrl: './incapacidades.page.html' })
export class IncapacidadesPage extends ListaMdt<FilaIncapacidad> {
  readonly estado = estadoIncapacidad;
  protected endpoint(): string { return 'incapacidades'; }
  protected vacios() { return { q: '', solicitud: '', estado: '', desde: '', hasta: '' }; }
}
