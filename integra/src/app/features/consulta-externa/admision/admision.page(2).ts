import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Asegurado } from '../../../core/models/asegurado.model';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-admision',
  templateUrl: './admision.page.html',
  styleUrls: ['./admision.page.scss']
})
export class AdmisionPage {
  constructor(
    private contexto: PacienteContextoService,
    private reservaService: ReservaService,
    private toastService: ToastService,
    private router: Router
  ) {}

  onAdmitido(asegurado: Asegurado): void {
    // El paciente admitido queda "en contexto": su cabecera acompaña al usuario
    // por las demás subpáginas del módulo sin reingresar el CI.
    this.contexto.establecerDesdeAsegurado(asegurado);

    // Si el paciente tenía una reserva de hoy pendiente de atención, esta admisión
    // la cierra el ciclo: queda marcada como 'atendida' en lugar de vencerse en silencio.
    this.reservaService.reservaDeHoyPorAsegurado(asegurado.sgr_id).subscribe(reserva => {
      if (reserva) {
        this.reservaService.actualizarEstado(reserva.rsr_id, 'atendida').subscribe({
          error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.')
        });
      }
    });

    this.router.navigate(['/consulta-externa/signos-vitales']);
  }
}
