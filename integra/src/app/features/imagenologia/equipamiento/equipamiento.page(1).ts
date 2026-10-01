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
  filtrados: EquipoImagen[] = [];
  terminoBusqueda = '';
  cargando = true;

  constructor(private imagenService: ImagenologiaService) {}

  ngOnInit(): void {
    this.imagenService.listarEquipos().subscribe(lista => {
      this.equipos = lista;
      this.filtrados = lista;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    const termino = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = termino;
    this.filtrados = this.equipos.filter(e =>
      e.eqp_nombre.toLowerCase().includes(termino) ||
      e.eqp_tipo.toLowerCase().includes(termino) ||
      e.eqp_sala.toLowerCase().includes(termino)
    );
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { operativo: 'success', mantenimiento: 'warning', fuera_servicio: 'danger' };
    return m[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { operativo: 'Operativo', mantenimiento: 'Mantenimiento', fuera_servicio: 'Fuera de servicio' };
    return m[estado] ?? estado;
  }

  iconoTipo(tipo: string): string {
    const m: Record<string, string> = { radiografia: 'scan-outline', ecografia: 'pulse-outline', tomografia: 'layers-outline', resonancia: 'magnet-outline', mamografia: 'heart-outline', fluoroscopia: 'videocam-outline' };
    return m[tipo] ?? 'hardware-chip-outline';
  }

  operativos(): number { return this.equipos.filter(e => e.eqp_estado === 'operativo').length; }
  enMantenimiento(): number { return this.equipos.filter(e => e.eqp_estado === 'mantenimiento').length; }
}
