import { Component, OnInit } from '@angular/core';
import { AsussService, EventoAuditoria } from '../../../core/services/asuss.service';

@Component({ standalone: false, selector: 'app-auditoria', templateUrl: './auditoria.page.html', styleUrls: ['./auditoria.page.scss'] })
export class AuditoriaPage implements OnInit {
  eventos: EventoAuditoria[] = [];
  filtrados: EventoAuditoria[] = [];
  filtroTipo = 'todos';
  cargando = true;

  readonly tipos = ['todos', 'acceso', 'modificacion', 'eliminacion', 'exportacion', 'error'];

  constructor(private asussService: AsussService) {}
  ngOnInit(): void { this.asussService.listarAuditoria().subscribe(l => { this.eventos = l; this.filtrados = l; this.cargando = false; }); }

  cambiarFiltro(t: string): void { this.filtroTipo = t; this.filtrados = t === 'todos' ? this.eventos : this.eventos.filter(e => e.tipo === t); }
  colorTipo(t: string): string { return ({ acceso: 'primary', modificacion: 'warning', eliminacion: 'danger', exportacion: 'success', error: 'danger' } as any)[t] ?? 'medium'; }
  colorResultado(r: string): string { return r === 'exitoso' ? 'success' : 'danger'; }
  iconoTipo(t: string): string { return ({ acceso: 'log-in-outline', modificacion: 'create-outline', eliminacion: 'trash-outline', exportacion: 'download-outline', error: 'alert-circle-outline' } as any)[t] ?? 'ellipse-outline'; }
  fallidos(): number { return this.eventos.filter(e => e.resultado === 'fallido').length; }
}
