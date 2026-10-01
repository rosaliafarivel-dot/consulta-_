import { Component } from '@angular/core';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { Prescripcion } from '../../../core/models/farmacia.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-dispensacion',
  templateUrl: './dispensacion.page.html',
  styleUrls: ['./dispensacion.page.scss']
})
export class DispensacionPage {
  codigoPrescripcion = '';
  prescripcion: Prescripcion | null = null;
  noEncontrado = false;
  dispensado = false;

  dispensando = false;

  constructor(private prescripcionService: PrescripcionService, private toastService: ToastService) {}

  buscarPrescripcion(): void {
    this.prescripcionService.buscarPorCodigo(this.codigoPrescripcion).subscribe(prescripcion => {
      this.prescripcion = prescripcion;
      this.noEncontrado = !prescripcion;
      this.dispensado = prescripcion?.prs_estado === 'dispensada';
    });
  }

  dispensar(): void {
    if (!this.prescripcion) return;
    this.dispensando = true;
    this.prescripcionService.marcarDispensada(this.prescripcion.prs_id).subscribe({
      next: actualizada => {
        this.dispensando = false;
        this.prescripcion = actualizada;
        this.dispensado = true;
      },
      error: err => {
        this.dispensando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo dispensar la prescripción');
      }
    });
  }

  nueva(): void {
    this.codigoPrescripcion = '';
    this.prescripcion = null;
    this.noEncontrado = false;
    this.dispensado = false;
  }
}
