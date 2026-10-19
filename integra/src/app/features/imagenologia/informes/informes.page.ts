import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { ImagenologiaService, InformeImagen, SolicitudImagen } from '../../../core/services/imagenologia.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-informes-imagen',
  templateUrl: './informes.page.html',
  styleUrls: ['./informes.page.scss']
})
export class InformesImagenPage implements OnInit {
  informes: InformeImagen[] = [];
  solicitudesProgramadas: SolicitudImagen[] = [];
  seleccionado: InformeImagen | null = null;
  cargando = true;
  guardando = false;
  firmando = false;

  vista: 'listado' | 'nuevo' = 'listado';
  form = { solicitudId: 0, radiologo: '', hallazgos: '', conclusion: '' };

  constructor(private imagenService: ImagenologiaService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    combineLatest([
      this.imagenService.listarInformes(),
      this.imagenService.listarSolicitudes()
    ]).subscribe(([informes, solicitudes]) => {
      this.informes = informes;
      this.solicitudesProgramadas = solicitudes.filter(s => s.estado === 'programada');
      this.cargando = false;
    });
  }

  verDetalle(inf: InformeImagen): void {
    this.seleccionado = this.seleccionado?.id === inf.id ? null : inf;
  }

  abrirNuevo(): void {
    this.form = { solicitudId: this.solicitudesProgramadas[0]?.id ?? 0, radiologo: '', hallazgos: '', conclusion: '' };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.solicitudId || !this.form.radiologo.trim() || !this.form.hallazgos.trim() || !this.form.conclusion.trim()) {
      this.toastService.advertencia('Completa todos los campos del informe');
      return;
    }
    this.guardando = true;
    this.imagenService.crearInforme(this.form.solicitudId, {
      radiologo: this.form.radiologo, hallazgos: this.form.hallazgos, conclusion: this.form.conclusion
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Informe creado como borrador');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo crear el informe');
      }
    });
  }

  firmar(inf: InformeImagen): void {
    this.firmando = true;
    this.imagenService.firmarInforme(inf.id).subscribe({
      next: actualizado => {
        this.firmando = false;
        this.seleccionado = actualizado;
        this.cargar();
        this.toastService.exito('Informe firmado correctamente');
      },
      error: err => {
        this.firmando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo firmar el informe');
      }
    });
  }

  colorEstado(estado: string): string {
    return estado === 'firmado' ? 'success' : 'warning';
  }
}
