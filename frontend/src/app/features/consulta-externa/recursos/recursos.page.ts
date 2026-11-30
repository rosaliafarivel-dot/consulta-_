import { Component, OnInit } from '@angular/core';
import { of } from 'rxjs';

interface RecursoConsulta {
  id: number;
  nombre: string;
  categoria: 'consultorio' | 'camilla' | 'equipo';
  disponible: number;
  total: number;
  unidad: string;
}

@Component({
  standalone: false,
  selector: 'app-recursos-consulta',
  templateUrl: './recursos.page.html',
  styleUrls: ['./recursos.page.scss']
})
export class RecursosConsultaPage implements OnInit {
  recursos: RecursoConsulta[] = [];
  cargando = true;

  readonly categorias: RecursoConsulta['categoria'][] = ['consultorio', 'camilla', 'equipo'];

  ngOnInit(): void {
    of<RecursoConsulta[]>([
      { id: 1,  nombre: 'Consultorios disponibles',       categoria: 'consultorio', disponible: 3, total: 8,  unidad: 'consultorios' },
      { id: 2,  nombre: 'Consultorios de medicina general', categoria: 'consultorio', disponible: 2, total: 5,  unidad: 'consultorios' },
      { id: 3,  nombre: 'Consultorios de especialidad',   categoria: 'consultorio', disponible: 1, total: 3,  unidad: 'consultorios' },
      { id: 4,  nombre: 'Camillas de auscultación',       categoria: 'camilla',     disponible: 5, total: 8,  unidad: 'camillas' },
      { id: 5,  nombre: 'Camillas pediátricas',           categoria: 'camilla',     disponible: 2, total: 3,  unidad: 'camillas' },
      { id: 6,  nombre: 'Tensiómetros',                   categoria: 'equipo',      disponible: 6, total: 8,  unidad: 'equipos' },
      { id: 7,  nombre: 'Oxímetros de pulso',             categoria: 'equipo',      disponible: 5, total: 6,  unidad: 'equipos' },
      { id: 8,  nombre: 'Glucómetros',                    categoria: 'equipo',      disponible: 3, total: 4,  unidad: 'equipos' },
      { id: 9,  nombre: 'Electrocardiógrafos',            categoria: 'equipo',      disponible: 1, total: 2,  unidad: 'equipos' },
      { id: 10, nombre: 'Espirómetros',                   categoria: 'equipo',      disponible: 0, total: 2,  unidad: 'equipos' }
    ]).subscribe(lista => {
      this.recursos = lista;
      this.cargando = false;
    });
  }

  porCategoria(cat: RecursoConsulta['categoria']): RecursoConsulta[] {
    return this.recursos.filter(r => r.categoria === cat);
  }

  etiquetaCategoria(cat: string): string {
    const m: Record<string, string> = {
      consultorio: 'Consultorios',
      camilla:     'Camillas de auscultación',
      equipo:      'Equipamiento'
    };
    return m[cat] ?? cat;
  }

  iconoCategoria(cat: string): string {
    const m: Record<string, string> = {
      consultorio: 'home-outline',
      camilla:     'fitness-outline',
      equipo:      'hardware-chip-outline'
    };
    return m[cat] ?? 'cube-outline';
  }

  porcentaje(r: RecursoConsulta): number {
    return r.total === 0 ? 0 : Math.round((r.disponible / r.total) * 100);
  }

  /** Toma un recurso (decrementa disponible), p.ej. al ocupar un consultorio o equipo. */
  reservar(r: RecursoConsulta): void {
    if (r.disponible <= 0) return;
    r.disponible--;
  }

  /** Libera un recurso previamente tomado (incrementa disponible). */
  liberar(r: RecursoConsulta): void {
    if (r.disponible >= r.total) return;
    r.disponible++;
  }

  colorDisponibilidad(r: RecursoConsulta): string {
    const pct = this.porcentaje(r);
    if (pct >= 50) return 'success';
    if (pct >= 25) return 'warning';
    return 'danger';
  }
}
