import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { OpcionBuscable } from '../../shared/components/select-buscable/select-buscable.component';
import { ToastService } from '../../shared/services/toast.service';
import { AlmacenesPruebaService } from './almacenes-prueba.service';
import { PedidoAlp } from './solicitud.model';

/** Pedido de materiales: se llena aquí o se sube el Excel oficial ya lleno. Emite el cuerpo listo para enviar. */
@Component({ standalone: false, selector: 'app-alp-pedido-form', templateUrl: './pedido-form.component.html' })
export class PedidoFormComponent implements OnInit {
  @Input() pedido: PedidoAlp = { area: '', fecha: '', lineas: [this.lineaVacia()] };
  @Input() enviando = false;
  @Input() textoEnviar = 'Enviar solicitud';
  @Output() enviar = new EventEmitter<FormData>();

  readonly maximo = 32;
  modo: 'formulario' | 'excel' = 'formulario';
  opciones: OpcionBuscable[] = [];
  archivo: File | null = null;

  constructor(private api: AlmacenesPruebaService, private toast: ToastService) {}

  get hoy(): string { return this.api.contexto?.hoy ?? ''; }

  async ngOnInit(): Promise<void> {
    this.pedido.fecha ||= this.hoy;
    try {
      const productos = await this.api.get<{ id: number; codigo: string; nombre: string; unidad: string }[]>('solicitudes/catalogo');
      this.opciones = productos.map(p => ({ valor: p.id, etiqueta: p.nombre, detalle: `${p.codigo} · ${p.unidad}` }));
    } catch (err) { this.api.avisarError(err); }
  }

  agregar(): void { if (this.pedido.lineas.length < this.maximo) this.pedido.lineas.push(this.lineaVacia()); }
  quitar(i: number): void { this.pedido.lineas.splice(i, 1); if (!this.pedido.lineas.length) this.agregar(); }
  elegirArchivo(ev: Event): void { this.archivo = (ev.target as HTMLInputElement).files?.[0] ?? null; }
  formato(): void { this.api.descargar('solicitudes/formato', 'NOTA DE SOLICITUD DE MATERIAL.xlsx'); }

  mandar(): void {
    const datos = new FormData();
    if (this.modo === 'excel') {
      if (!this.archivo) { this.toast.advertencia('Elige el archivo Excel lleno.'); return; }
      datos.append('archivo', this.archivo);
    } else {
      const lineas = this.pedido.lineas.filter(l => l.producto_id || l.cantidad);
      if (!lineas.length || lineas.some(l => !l.producto_id || !l.cantidad)) { this.toast.advertencia('Cada fila necesita un producto y su cantidad.'); return; }
      datos.append('pedido', JSON.stringify({ ...this.pedido, lineas }));
    }
    this.enviar.emit(datos);
  }

  private lineaVacia() { return { producto_id: null, cantidad: null, observacion: '' }; }
}
