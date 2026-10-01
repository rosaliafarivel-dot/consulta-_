import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Asegurado } from '../../../core/models/asegurado.model';
import { EmergenciaService } from '../../../core/services/emergencia.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-admision-emergencia',
  templateUrl: './admision.page.html',
  styleUrls: ['./admision.page.scss']
})
export class AdmisionEmergenciaPage {
  constructor(
    private emergenciaService: EmergenciaService,
    private contexto: PacienteContextoService,
    private toast: ToastService,
    private router: Router
  ) {}

  onAdmitido(asegurado: Asegurado): void {
    this.emergenciaService.registrarIngreso(asegurado).subscribe({
      next: () => {
        this.contexto.establecerDesdeAsegurado(asegurado);
        this.toast.exito('Ingreso registrado — pendiente de triaje');
        this.router.navigate(['/emergencias/triaje']);
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar el ingreso a emergencias')
    });
  }
}
