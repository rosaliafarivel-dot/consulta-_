import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap, takeUntil } from 'rxjs/operators';

import { PadronService } from '../../../core/services/padron.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { Paciente } from '../../../core/models/persona.model';

/**
 * Búsqueda global de paciente con typeahead. La búsqueda la resuelve el padrón
 * en el servidor (titulares y beneficiarios en una sola lista) y, al
 * seleccionar, fija el paciente en contexto para toda la sesión.
 */
@Component({
  standalone: false,
  selector: 'app-global-patient-search',
  templateUrl: './global-patient-search.component.html',
  styleUrls: ['./global-patient-search.component.scss']
})
export class GlobalPatientSearchComponent implements OnInit, OnDestroy {
  /** El padrón no responde con menos caracteres; se refleja en la plantilla. */
  readonly minimoCaracteres = 3;

  readonly consulta = signal<string>('');
  readonly resultados = signal<Paciente[]>([]);
  readonly abierto = signal<boolean>(false);

  private readonly entrada$ = new Subject<string>();
  private readonly destruir$ = new Subject<void>();

  constructor(
    private padron: PadronService,
    private contexto: PacienteContextoService
  ) {}

  ngOnInit(): void {
    this.entrada$
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((texto: string) => this.padron.buscar(texto.trim(), 8).pipe(catchError(() => of([] as Paciente[])))),
        takeUntil(this.destruir$)
      )
      .subscribe((lista: Paciente[]) => {
        this.resultados.set(lista);
        this.abierto.set(this.consulta().trim().length >= this.minimoCaracteres);
      });
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  alEscribir(valor: string | null | undefined): void {
    const texto = valor ?? '';
    this.consulta.set(texto);
    if (texto.trim().length < this.minimoCaracteres) {
      this.resultados.set([]);
      this.abierto.set(false);
    }
    this.entrada$.next(texto);
  }

  seleccionar(p: Paciente): void {
    this.contexto.establecerDesdePaciente(p);
    this.consulta.set('');
    this.resultados.set([]);
    this.abierto.set(false);
  }

  alEnfocar(): void {
    if (this.resultados().length) this.abierto.set(true);
  }

  /** Enter selecciona el primer resultado disponible. */
  alEnter(): void {
    const primero = this.resultados()[0];
    if (primero) this.seleccionar(primero);
  }

  cerrarDiferido(): void {
    // Permite que el click en un resultado se procese antes de cerrar.
    setTimeout(() => this.abierto.set(false), 150);
  }
}
