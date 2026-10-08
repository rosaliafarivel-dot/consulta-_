import { Component } from '@angular/core';
import { DashboardHistoria, HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage {
  datos: DashboardHistoria | null = null;
  cargando = true;
  error = '';

  constructor(private hcService: HistoriaClinicaService) {}

  /** Cada vez que se vuelve a esta pantalla se recalcula: las autorizaciones vencen con las horas. */
  ionViewWillEnter(): void {
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.error = '';
    this.hcService.obtenerDashboard().subscribe({
      next: d => { this.datos = d; this.cargando = false; },
      error: err => {
        this.cargando = false;
        this.error = err?.error?.error?.message ?? 'No se pudo cargar el tablero. Intente nuevamente.';
      }
    });
  }
}
