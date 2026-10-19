import { Component, OnInit } from '@angular/core';
import { VacunacionService } from '../../../core/services/vacunacion.service';
import { Vacuna, EstadoVacuna } from '../../../core/models/vacuna.model';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  vac_nombre: '',
  vac_fabricante: '',
  vac_enfermedad_prevenida: '',
  vac_dosis_requeridas: 1,
};

@Component({
  standalone: false,
  selector: 'app-vacunacion-catalogo',
  templateUrl: './catalogo.page.html',
  styleUrls: ['./catalogo.page.scss']
})
export class CatalogoPage implements OnInit {
  cargando = true;
  guardando = false;
  mostrarForm = false;

  vacunas: Vacuna[] = [];
  form = { ...FORM_VACIO };

  constructor(
    private vacunacionService: VacunacionService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.vacunacionService.listarCatalogo().subscribe({
      next: lista => {
        this.vacunas = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar el catálogo de vacunas');
      }
    });
  }

  abrirForm(): void {
    this.form = { ...FORM_VACIO };
    this.mostrarForm = true;
  }

  cerrarForm(): void {
    this.mostrarForm = false;
  }

  formValido(): boolean {
    return !!(
      this.form.vac_nombre &&
      this.form.vac_fabricante &&
      this.form.vac_enfermedad_prevenida &&
      this.form.vac_dosis_requeridas > 0
    );
  }

  guardar(): void {
    if (!this.formValido()) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    this.guardando = true;
    this.vacunacionService.crearVacuna(this.form).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Vacuna registrada en el catálogo');
        this.mostrarForm = false;
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la vacuna');
      }
    });
  }

  cambiarEstado(v: Vacuna, estado: EstadoVacuna): void {
    if (v.vac_estado === estado) return;
    this.vacunacionService.actualizarVacuna(v.vac_id, { vac_estado: estado }).subscribe({
      next: actualizada => {
        v.vac_estado = actualizada.vac_estado;
        this.toastService.exito('Estado actualizado');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado')
    });
  }

  colorEstado(estado: EstadoVacuna): string {
    return estado === 'activo' ? 'success' : 'medium';
  }
}
