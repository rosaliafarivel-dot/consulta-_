import { Component, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { EMPTY, Subject, of, timer } from 'rxjs';
import { catchError, switchMap } from 'rxjs/operators';
import { Paciente } from '../../../core/models/persona.model';
import { HistoriaClinicaService } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-buscar-hc', templateUrl: './buscar.page.html', styleUrls: ['./buscar.page.scss'] })
export class BuscarHcPage {
  termino = '';
  resultados: Paciente[] = [];
  buscando = false;
  errorBusqueda = false;
  pagina = 1;
  total = 0;
  readonly porPagina = 5;
  readonly minimo = 3;
  private readonly solicitudes = new Subject<number>();

  constructor(
    private hcService: HistoriaClinicaService,
    private router: Router,
    destroyRef: DestroyRef,
  ) {
    this.solicitudes.pipe(
      switchMap(espera => {
        const q = this.termino.trim();
        this.buscando = q.length >= this.minimo;
        this.errorBusqueda = false;
        this.resultados = [];
        if (!this.buscando) return EMPTY;

        const pagina = this.pagina;
        return timer(espera).pipe(
          switchMap(() => this.hcService.buscarPacientes(q, pagina, this.porPagina)),
          catchError(() => of(null)),
        );
      }),
      takeUntilDestroyed(destroyRef),
    ).subscribe(respuesta => {
      this.buscando = false;
      this.errorBusqueda = respuesta === null;
      if (!respuesta) return;

      this.total = respuesta.total;
      const ultimaPagina = Math.max(1, Math.ceil(this.total / this.porPagina));
      if (this.pagina > ultimaPagina) {
        this.cambiarPagina(ultimaPagina);
        return;
      }
      this.resultados = respuesta.items;
    });
  }

  actualizarTermino(valor: string): void {
    const cambio = this.termino.trim() !== valor.trim();
    this.termino = valor;
    if (!cambio) return;
    this.pagina = 1;
    this.total = 0;
    this.solicitudes.next(250);
  }

  cambiarPagina(pagina: number): void {
    this.pagina = pagina;
    this.solicitudes.next(0);
  }

  documento(p: Paciente): string {
    if (!p.numeroDocumento) return 'Sin documento';
    const complemento = p.complemento?.trim().replace(/^-+/, '');
    const numero = complemento ? `${p.numeroDocumento}-${complemento}` : p.numeroDocumento;
    return [p.tipoDocumento, numero, p.lugarExpedicion].filter(Boolean).join(' ');
  }

  verHistoria(p: Paciente): void {
    this.router.navigate(['/historia-clinica/solicitar-acceso'], { queryParams: { id: p.id } });
  }
}
