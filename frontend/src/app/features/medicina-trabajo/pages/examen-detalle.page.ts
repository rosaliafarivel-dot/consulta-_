import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { imprimirBoletas, imprimirInterconsulta } from '../boletas';
import { Examen } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { LAB_CONTROL, Tramite } from '../tramites';

@Component({ standalone: false, selector: 'app-mdt-examen-detalle', templateUrl: './examen-detalle.page.html' })
export class ExamenDetallePage extends PaginaMdt {
  private readonly ruta = inject(ActivatedRoute).snapshot;
  private readonly id = this.ruta.paramMap.get('id');
  readonly t = this.ruta.data['tramite'] as Tramite;
  readonly analisis = LAB_CONTROL;
  corrigiendo = false;
  x: Examen | null = null;
  accion: 'reprogramar' | 'anular' | null = null;
  cambio = { fecha_programada: '', fecha_revision: '', fecha_caducidad: '', motivo: '' };

  protected async traer() { const r = await this.api.get<Examen>(`${this.t.ruta}/${this.id}`); return () => { this.x = r; }; }

  abrir(accion: 'reprogramar' | 'anular'): void {
    this.accion = accion;
    this.cambio = { fecha_programada: '', fecha_revision: '', fecha_caducidad: '', motivo: '' };
  }

  async aplicar(): Promise<void> {
    const accion = this.accion;
    if (!accion) return;
    const r = await this.guardar(() => this.api.post<Examen>(`${this.t.ruta}/${this.id}/${accion}`, this.cambio), accion === 'anular' ? 'Trámite anulado.' : 'Trámite reprogramado.');
    if (r) { this.x = r; this.accion = null; }
  }

  get pedidos(): string {
    const x = this.x as Examen & Record<string, unknown>;
    return [...this.analisis.filter(([k]) => x[k]).map(([, nombre]) => nombre), x.lab_otro].filter(Boolean).join(', ') || 'Todos';
  }

  interconsulta(): void { if (this.x) imprimirInterconsulta(this.x); }
  imprimir(laboratorio: boolean, rayosX: boolean): void { if (this.x) imprimirBoletas(this.x, { laboratorio, rayosX }); }
}
