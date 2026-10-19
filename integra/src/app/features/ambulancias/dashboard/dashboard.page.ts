import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { Ambulancia, ServicioAmbulancia } from '../../../core/models/ambulancia.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';

@Component({
  standalone: false,
  selector: 'app-ambulancias-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnInit {
  cargando = true;
  ambulancias: Ambulancia[] = [];
  servicios: ServicioAmbulancia[] = [];

  constructor(private ambulanciaService: AmbulanciaService, private router: Router) {}

  ngOnInit(): void {
    combineLatest([
      this.ambulanciaService.listar(),
      this.ambulanciaService.listarServicios({ estado: 'en_curso' }),
    ]).subscribe(([ambulancias, servicios]) => {
      this.ambulancias = ambulancias;
      this.servicios = servicios;
      this.cargando = false;
    });
  }

  contar(estado: Ambulancia['amb_estado']): number {
    return this.ambulancias.filter(a => a.amb_estado === estado).length;
  }

  etiquetaTipo(valor: string): string {
    const m: Record<string, string> = {
      emergencia: 'Emergencia', traslado_interhospitalario: 'Traslado interhospitalario',
      traslado_programado: 'Traslado programado', otro: 'Otro',
    };
    return m[valor] ?? valor;
  }

  irA(ruta: string): void {
    this.router.navigate([ruta]);
  }
}
