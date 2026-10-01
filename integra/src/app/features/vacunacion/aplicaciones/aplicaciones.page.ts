import { Component, OnInit } from '@angular/core';
import { VacunacionService } from '../../../core/services/vacunacion.service';
import { AplicacionVacuna, Vacuna } from '../../../core/models/vacuna.model';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  ci: '',
  paciente: '',
  vacunaId: 0,
  dosisNumero: 1,
  fechaAplicacion: new Date().toISOString().split('T')[0],
  lote: '',
  sitioAplicacion: '',
  aplicadoPor: '',
};

@Component({
  standalone: false,
  selector: 'app-vacunacion-aplicaciones',
  templateUrl: './aplicaciones.page.html',
  styleUrls: ['./aplicaciones.page.scss']
})
export class AplicacionesPage implements OnInit {
  cargando = true;
  guardando = false;
  mostrarForm = false;

  aplicaciones: AplicacionVacuna[] = [];
  catalogoVacunas: Vacuna[] = [];
  terminoBusquedaCi = '';

  pacienteEncontrado = false;
  buscandoPaciente = false;

  form = { ...FORM_VACIO };

  constructor(
    private vacunacionService: VacunacionService,
    private padron: PadronService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.vacunacionService.listarCatalogo().subscribe(lista => {
      this.catalogoVacunas = lista.filter(v => v.vac_estado === 'activo');
    });
  }

  private cargar(ci?: string): void {
    this.cargando = true;
    this.vacunacionService.listarAplicaciones(ci).subscribe({
      next: lista => {
        this.aplicaciones = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar el listado de aplicaciones');
      }
    });
  }

  buscar(): void {
    const ci = this.terminoBusquedaCi.trim();
    this.cargar(ci || undefined);
  }

  limpiarBusqueda(): void {
    this.terminoBusquedaCi = '';
    this.cargar();
  }

  abrirForm(): void {
    this.form = { ...FORM_VACIO, ci: this.terminoBusquedaCi.trim() };
    this.pacienteEncontrado = false;
    if (this.form.ci) {
      this.buscarPacientePorCi(this.form.ci);
    }
    this.mostrarForm = true;
  }

  cerrarForm(): void {
    this.mostrarForm = false;
  }

  onCiInput(event: any): void {
    const ci = (event.detail.value ?? '').trim();
    this.form.ci = ci;
    this.pacienteEncontrado = false;
    if (ci.length < 6) {
      this.form.paciente = '';
      return;
    }
    this.buscarPacientePorCi(ci);
  }

  private buscarPacientePorCi(ci: string): void {
    this.buscandoPaciente = true;
    this.padron.buscarPorDocumento(ci).subscribe({
      next: encontrado => {
        this.buscandoPaciente = false;
        if (encontrado) {
          this.pacienteEncontrado = true;
          this.form.paciente = encontrado.nombreCompleto;
        } else {
          this.pacienteEncontrado = false;
        }
      },
      error: () => {
        this.buscandoPaciente = false;
        this.pacienteEncontrado = false;
      }
    });
  }

  dosisRequeridasVacunaSeleccionada(): number | null {
    const v = this.catalogoVacunas.find(x => x.vac_id === Number(this.form.vacunaId));
    return v ? v.vac_dosis_requeridas : null;
  }

  formValido(): boolean {
    return !!(
      this.form.ci &&
      this.form.paciente &&
      this.form.vacunaId &&
      this.form.dosisNumero > 0 &&
      this.form.fechaAplicacion &&
      this.form.lote &&
      this.form.aplicadoPor
    );
  }

  guardar(): void {
    if (!this.formValido()) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    this.guardando = true;
    this.vacunacionService.registrarAplicacion({
      ci: this.form.ci,
      paciente: this.form.paciente,
      vacunaId: Number(this.form.vacunaId),
      dosisNumero: Number(this.form.dosisNumero),
      fechaAplicacion: this.form.fechaAplicacion,
      lote: this.form.lote,
      sitioAplicacion: this.form.sitioAplicacion || null,
      aplicadoPor: this.form.aplicadoPor,
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.mostrarForm = false;
        this.toastService.exito('Aplicación registrada correctamente');
        this.cargar(this.terminoBusquedaCi.trim() || undefined);
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la aplicación');
      }
    });
  }

  anular(a: AplicacionVacuna): void {
    if (a.apv_estado === 'anulada') return;
    const confirmado = window.confirm(`¿Anular la aplicación de ${a.apv_vacuna_nombre ?? 'la vacuna'} a ${a.apv_paciente}?`);
    if (!confirmado) return;

    this.vacunacionService.anularAplicacion(a.apv_id).subscribe({
      next: actualizada => {
        a.apv_estado = actualizada.apv_estado;
        this.toastService.exito('Aplicación anulada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo anular la aplicación')
    });
  }

  colorEstado(estado: string): string {
    return estado === 'aplicada' ? 'success' : 'danger';
  }
}
