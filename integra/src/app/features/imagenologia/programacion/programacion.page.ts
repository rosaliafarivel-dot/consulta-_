import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { ImagenologiaService, ProgramacionImagen, SolicitudImagen, EquipoImagen } from '../../../core/services/imagenologia.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-programacion-imagen',
  templateUrl: './programacion.page.html',
  styleUrls: ['./programacion.page.scss']
})
export class ProgramacionImagenPage implements OnInit {
  programaciones: ProgramacionImagen[] = [];
  solicitudesPendientes: SolicitudImagen[] = [];
  equipos: EquipoImagen[] = [];
  cargando = true;
  guardando = false;

  vista: 'listado' | 'nuevo' = 'listado';

  form = { solicitudId: 0, equipo: '', fecha: new Date().toISOString().split('T')[0], hora: '08:00' };

  constructor(private imagenService: ImagenologiaService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    combineLatest([
      this.imagenService.listarProgramacion(),
      this.imagenService.listarSolicitudes(),
      this.imagenService.listarEquipos()
    ]).subscribe(([programaciones, solicitudes, equipos]) => {
      this.programaciones = programaciones.sort((a, b) => a.hora.localeCompare(b.hora));
      this.solicitudesPendientes = solicitudes.filter(s => s.estado === 'pendiente');
      this.equipos = equipos;
      this.cargando = false;
    });
  }

  abrirNuevo(): void {
    this.form = { solicitudId: this.solicitudesPendientes[0]?.id ?? 0, equipo: this.equipos[0]?.eqp_nombre ?? '', fecha: new Date().toISOString().split('T')[0], hora: '08:00' };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.solicitudId || !this.form.equipo) {
      this.toastService.advertencia('Selecciona una solicitud y un equipo');
      return;
    }
    this.guardando = true;
    this.imagenService.programar(this.form.solicitudId, { equipo: this.form.equipo, fecha: this.form.fecha, hora: this.form.hora }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Estudio programado correctamente');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo programar el estudio');
      }
    });
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { programada: 'primary', en_curso: 'warning', realizada: 'success', cancelada: 'danger' };
    return m[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { programada: 'Programada', en_curso: 'En curso', realizada: 'Realizada', cancelada: 'Cancelada' };
    return m[estado] ?? estado;
  }

  pendientes(): number {
    return this.programaciones.filter(p => p.estado === 'programada' || p.estado === 'en_curso').length;
  }
}
