import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { EstablecimientoService } from '../../../../core/services/establecimiento.service';
import { ToastService } from '../../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-nuevo-establecimiento',
  templateUrl: './nuevo-establecimiento.page.html',
  styleUrls: ['./nuevo-establecimiento.page.scss']
})
export class NuevoEstablecimientoPage {
  form = {
    stb_nombre: '',
    stb_tipo: 'centro de salud',
    stb_departamento: '',
    stb_ciudad: '',
    stb_direccion: '',
    stb_telefono: '',
    stb_nivel: '1',
    stb_ente_gestor: ''
  };

  readonly tipos = ['centro de salud', 'hospital', 'clínica', 'posta sanitaria'];
  readonly niveles = ['1', '2', '3'];

  enviado = false;
  guardando = false;

  constructor(
    private establecimientoService: EstablecimientoService,
    private toastService: ToastService,
    private router: Router
  ) {}

  get formValido(): boolean {
    return !!(this.form.stb_nombre && this.form.stb_departamento && this.form.stb_ciudad && this.form.stb_ente_gestor);
  }

  guardar(): void {
    if (!this.formValido) return;
    this.guardando = true;
    this.establecimientoService.crearEstablecimiento({ ...this.form, stb_estado: 'activo', stb_admin_usuario_id: null }).subscribe({
      next: () => {
        this.guardando = false;
        this.enviado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el establecimiento');
      }
    });
  }

  volver(): void {
    this.router.navigate(['/configurar/establecimientos']);
  }
}
