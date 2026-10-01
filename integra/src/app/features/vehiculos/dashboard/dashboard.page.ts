import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ResumenVehiculos, Vehiculo } from '../../../core/models/vehiculo.model';
import { VehiculoService } from '../../../core/services/vehiculo.service';

@Component({
  standalone: false,
  selector: 'app-vehiculos-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['../vehiculos.shared.scss']
})
export class DashboardVehiculosPage implements OnInit {
  cargando = true;
  resumen: ResumenVehiculos | null = null;
  ambulancias: Vehiculo[] = [];

  constructor(
    private vehiculoService: VehiculoService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.vehiculoService.resumen().subscribe({
      next: r => { this.resumen = r; this.cargando = false; },
      error: () => { this.cargando = false; }
    });
    this.vehiculoService.listarVehiculos({ tipo: 'ambulancia' }).subscribe({
      next: ambulancias => { this.ambulancias = ambulancias; },
      error: () => { this.ambulancias = []; }
    });
  }

  get ambulanciasConUbicacion(): number {
    return this.ambulancias.filter(a => a.veh_ubicacion_lat != null && a.veh_ubicacion_lng != null).length;
  }

  irA(ruta: string): void { this.router.navigateByUrl(ruta); }
}
