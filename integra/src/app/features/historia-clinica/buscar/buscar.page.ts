import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Paciente } from '../../../core/models/persona.model';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-buscar-hc', templateUrl: './buscar.page.html', styleUrls: ['./buscar.page.scss'] })
export class BuscarHcPage {
  termino = '';
  resultados: Paciente[] = [];
  buscando = false;
  buscado = false;

  constructor(private hcService: HistoriaClinicaService, private router: Router) {}

  buscar(): void {
    if (!this.termino.trim()) return;
    this.buscando = true;
    this.buscado = false;
    this.hcService.buscarPaciente(this.termino).subscribe({
      next: r => {
        this.resultados = r;
        this.buscando = false;
        this.buscado = true;
      },
      error: () => {
        this.resultados = [];
        this.buscando = false;
        this.buscado = true;
      }
    });
  }

  verHistoria(p: Paciente): void {
    this.router.navigate(['/historia-clinica/solicitar-acceso'], { queryParams: { id: p.id } });
  }
}
