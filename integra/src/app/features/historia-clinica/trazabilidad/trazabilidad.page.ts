import { Component, OnInit } from '@angular/core';
import { HistoriaClinicaService, EventoTrazabilidad } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-trazabilidad', templateUrl: './trazabilidad.page.html', styleUrls: ['./trazabilidad.page.scss'] })
export class TrazabilidadPage implements OnInit {
  eventos: EventoTrazabilidad[] = [];
  filtrados: EventoTrazabilidad[] = [];
  filtroTipo = 'todos';
  cargando = true;

  readonly tipos = ['todos', 'acceso', 'modificacion', 'eliminacion', 'exportacion', 'error'];

  constructor(private hcService: HistoriaClinicaService) {}
  ngOnInit(): void { this.hcService.listarTrazabilidad().subscribe(l => { this.eventos = l; this.filtrados = l; this.cargando = false; }); }

  cambiarFiltro(t: string): void { this.filtroTipo = t; this.filtrados = t === 'todos' ? this.eventos : this.eventos.filter(e => e.tipo === t); }
  colorTipo(t: string): string { return ({ acceso: 'primary', modificacion: 'warning', eliminacion: 'danger', exportacion: 'success', error: 'danger' } as any)[t] ?? 'medium'; }
  iconoTipo(t: string): string { return ({ acceso: 'log-in-outline', modificacion: 'create-outline', eliminacion: 'trash-outline', exportacion: 'download-outline', error: 'alert-circle-outline' } as any)[t] ?? 'ellipse-outline'; }
}
