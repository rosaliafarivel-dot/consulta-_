import { Component, OnInit } from '@angular/core';
import { EmergenciaService, RecursoEmergencia } from '../../../core/services/emergencia.service';

@Component({
  standalone: false,
  selector: 'app-recursos-emergencia',
  templateUrl: './recursos.page.html',
  styleUrls: ['./recursos.page.scss']
})
export class RecursosEmergenciaPage implements OnInit {
  recursos: RecursoEmergencia[] = [];
  cargando = true;
  errorCarga = false;

  readonly categorias = ['camilla', 'equipo'];

  constructor(private emergenciaService: EmergenciaService) {}

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.emergenciaService.consultarRecursos().subscribe({
      next: lista => {
        this.recursos = lista;
        this.cargando = false;
      },
      error: () => {
        this.errorCarga = true;
        this.cargando = false;
      }
    });
  }

  porCategoria(cat: string): RecursoEmergencia[] {
    return this.recursos.filter(r => r.categoria === cat);
  }

  etiquetaCategoria(cat: string): string {
    const m: Record<string, string> = { camilla: 'Camillas', equipo: 'Equipamiento' };
    return m[cat] ?? cat;
  }

  iconoCategoria(cat: string): string {
    const m: Record<string, string> = { camilla: 'fitness-outline', equipo: 'hardware-chip-outline' };
    return m[cat] ?? 'cube-outline';
  }

  porcentaje(r: RecursoEmergencia): number {
    return r.total > 0 ? Math.round((r.disponible / r.total) * 100) : 0;
  }

  colorDisponibilidad(r: RecursoEmergencia): string {
    const pct = this.porcentaje(r);
    if (pct >= 50) return 'success';
    if (pct >= 25) return 'warning';
    return 'danger';
  }
}
