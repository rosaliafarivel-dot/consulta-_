import { Component, OnInit } from '@angular/core';
import { ImagenologiaService, EquipoImagen } from '../../../core/services/imagenologia.service';

@Component({
  standalone: false,
  selector: 'app-equipamiento',
  templateUrl: './equipamiento.page.html',
  styleUrls: ['./equipamiento.page.scss']
})
export class EquipamientoPage implements OnInit {
  equipos: EquipoImagen[] = [];
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  filtroEstado = 'todos';
  readonly estados = ['todos', 'operativo', 'mantenimiento', 'fuera_servicio'];
  cargando = true;
  errorCarga = false;

  constructor(private imagenService: ImagenologiaService) {}

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.imagenService.listarEquipos().subscribe({
      next: equipos => {
        this.equipos = equipos;
        this.pagina = 1;
        this.cargando = false;
      },
      error: () => {
        this.errorCarga = true;
        this.cargando = false;
      }
    });
  }

  get filtradosPorEstado(): EquipoImagen[] {
    return this.filtroEstado === 'todos' ? this.equipos : this.equipos.filter(e => e.eqp_estado === this.filtroEstado);
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { operativo: 'success', mantenimiento: 'warning', fuera_servicio: 'danger' };
    return m[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { todos: 'Todos los estados', operativo: 'Operativo', mantenimiento: 'Mantenimiento', fuera_servicio: 'Fuera de servicio' };
    return m[estado] ?? estado;
  }

  iconoTipo(tipo: string): string {
    const m: Record<string, string> = { radiografia: 'scan-outline', ecografia: 'pulse-outline', tomografia: 'layers-outline', resonancia: 'magnet-outline', mamografia: 'heart-outline', fluoroscopia: 'videocam-outline' };
    return m[tipo] ?? 'hardware-chip-outline';
  }

  contar(estado: EquipoImagen['eqp_estado']): number {
    return this.equipos.filter(e => e.eqp_estado === estado).length;
  }
}
