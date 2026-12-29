import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Datos } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { Incapacidad, estadoIncapacidad } from './incapacidades.page';

type Accion = 'programar' | 'salida' | 'anular';

@Component({ standalone: false, selector: 'app-mdt-incapacidad-detalle', templateUrl: './incapacidad-detalle.page.html' })
export class IncapacidadDetallePage extends PaginaMdt {
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly estado = estadoIncapacidad;
  readonly titulos: Record<Accion, string> = { programar: 'Programar cita', salida: 'Registrar entrega', anular: 'Anular trámite' };
  x: Incapacidad | null = null;
  accion: Accion | null = null;
  f: Datos = {};
  destinos: Record<string, boolean> = {};
  corrigiendo = false;

  protected async traer() { const r = await this.api.get<Incapacidad>(`incapacidades/${this.id}`); return () => { this.x = r; }; }

  abrir(accion: Accion): void {
    this.accion = accion;
    this.f = { fecha: this.ctx.hoy, ficha: null, cantidad: 2, motivo: '', cite_salida: this.x?.cite_salida ?? '', fecha_entrega: this.x?.fecha_entrega ?? this.ctx.hoy };
    this.destinos = {};
    for (const d of this.x?.entregado_a ?? []) this.destinos[d] = true;
  }

  entregadoA(e: Incapacidad): string { return e.destinos.filter(([k]) => e.entregado_a.includes(k)).map(([, texto]) => texto).join(', '); }

  async aplicar(): Promise<void> {
    const r = await this.guardar(() => this.api.post<Incapacidad>(`incapacidades/${this.id}/${this.accion}`, { ...this.f, entregado_a: Object.keys(this.destinos).filter(k => this.destinos[k]) }), 'Trámite actualizado.');
    if (r) { this.x = r; this.accion = null; }
  }
}
