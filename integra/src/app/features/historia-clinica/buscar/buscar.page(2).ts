import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { Asegurado } from '../../../core/models/asegurado.model';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-buscar-hc', templateUrl: './buscar.page.html', styleUrls: ['./buscar.page.scss'] })
export class BuscarHcPage {
  termino = '';
  resultados: Asegurado[] = [];
  buscando = false;
  buscado = false;

  constructor(private hcService: HistoriaClinicaService, private router: Router) {}

  buscar(): void {
    if (!this.termino.trim()) return;
    this.buscando = true;
    this.buscado = false;
    this.hcService.buscarPaciente(this.termino).subscribe(r => {
      this.resultados = r;
      this.buscando = false;
      this.buscado = true;
    });
  }

  verHistoria(a: Asegurado): void {
    this.router.navigate(['/historia-clinica/solicitar-acceso'], { queryParams: { id: a.sgr_id } });
  }

  nombreCompleto(a: Asegurado): string {
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`;
  }

  colorEstado(e: string): string { return ({ activo: 'success', suspendido: 'warning', baja: 'danger' } as any)[e] ?? 'medium'; }
}
