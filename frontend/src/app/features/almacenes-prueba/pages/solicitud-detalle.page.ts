import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PaginaAlp } from '../pagina-alp';
import { DetalleSolicitudAlp, PedidoAlp, tonoSolicitud } from '../solicitud.model';

const PASOS = [
  { estado: 'pendiente_jefe_medico', texto: 'Jefatura médica' }, { estado: 'verificacion_almacen', texto: 'Verificación de almacén' },
  { estado: 'pendiente_administrador', texto: 'Administración' }, { estado: 'pendiente_jefe', texto: 'Jefatura' }, { estado: 'autorizada_entrega', texto: 'Entrega' },
];

@Component({ standalone: false, selector: 'app-alp-solicitud-detalle', templateUrl: './solicitud-detalle.page.html' })
export class SolicitudDetallePage extends PaginaAlp {
  private readonly ruta = inject(ActivatedRoute);
  readonly pasos = PASOS;
  readonly tono = tonoSolicitud;
  s: DetalleSolicitudAlp | null = null;
  observacion = '';
  correccion: PedidoAlp | null = null;

  override ngOnInit(): void {
    super.ngOnInit();
    // Un aviso puede llevar de una solicitud a otra sin recrear la pantalla.
    this.ruta.paramMap.subscribe(p => { if (this.s && String(this.s.id) !== p.get('id')) { this.s = null; this.correccion = null; this.observacion = ''; this.cargar(); } });
  }

  protected async traer() {
    const s = await this.api.get<DetalleSolicitudAlp>(`solicitudes/${this.ruta.snapshot.paramMap.get('id')}`);
    return () => { this.s = s; };
  }

  get paso(): number { return this.s?.estado === 'entregada' ? PASOS.length : PASOS.findIndex(p => p.estado === this.s?.estado); }
  get aprueba(): boolean { return Boolean(this.s?.atender) && ['pendiente_jefe_medico', 'pendiente_administrador', 'pendiente_jefe'].includes(this.s!.estado); }

  descargar(): void { if (this.s?.archivo) this.api.descargar(`solicitudes/${this.s.id}/archivo`, this.s.archivo.nombre); }

  corregir(): void {
    if (this.s) this.correccion = { area: this.s.area, fecha: this.s.fecha, lineas: this.s.items.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad, observacion: i.observacion })) };
  }

  async reenviar(datos: FormData): Promise<void> {
    if (await this.guardar(() => this.api.post(`solicitudes/${this.s!.id}/reenviar`, datos), 'Solicitud reenviada.')) this.correccion = null;
  }

  async accion(accion: 'aprobar' | 'verificar' | 'devolver' | 'rechazar' | 'entregar' | 'cancelar'): Promise<void> {
    const observacion = this.observacion.trim();
    if (['devolver', 'rechazar', 'cancelar'].includes(accion) && observacion.length < 4) { this.toast.advertencia('Escribe el motivo en la observación.'); return; }
    const pregunta = {
      rechazar: 'La solicitud quedará rechazada y no se podrá corregir.', cancelar: 'La solicitud quedará cancelada.',
      entregar: 'Se descontarán las existencias y quedará registrado en el Kardex.',
    }[accion as string];
    if (pregunta && !await this.confirmar.confirmar({ titulo: 'Confirmar', mensaje: pregunta, textoConfirmar: 'Sí, continuar', peligroso: accion !== 'entregar' })) return;
    if (await this.guardar(() => this.api.post(`solicitudes/${this.s!.id}/${accion}`, { observacion }), 'Listo.')) this.observacion = '';
  }
}
