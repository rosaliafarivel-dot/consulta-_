import { Component, OnInit } from '@angular/core';
import { AsussService, Reporte } from '../../../core/services/asuss.service';

@Component({ standalone: false, selector: 'app-reportes', templateUrl: './reportes.page.html', styleUrls: ['./reportes.page.scss'] })
export class ReportesPage implements OnInit {
  reportes: Reporte[] = [];
  filtrados: Reporte[] = [];
  terminoBusqueda = '';
  cargando = true;

  constructor(private asussService: AsussService) {}
  ngOnInit(): void { this.asussService.listarReportes().subscribe(l => { this.reportes = l; this.filtrados = l; this.cargando = false; }); }

  filtrar(ev: Event): void {
    const t = (ev.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    this.filtrados = this.reportes.filter(r => r.nombre.toLowerCase().includes(t) || r.categoria.toLowerCase().includes(t));
  }

  iconoFormato(f: string): string { return f.includes('PDF') ? 'document-outline' : 'grid-outline'; }
}
