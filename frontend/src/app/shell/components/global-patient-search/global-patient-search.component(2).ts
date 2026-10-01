import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';

import { AseguradoService } from '../../../core/services/asegurado.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { Asegurado } from '../../../core/models/asegurado.model';

/**
 * Búsqueda global de paciente con typeahead. Filtra el padrón por CI o nombre
 * (cliente) y, al seleccionar, fija el paciente en contexto para toda la sesión.
 */
@Component({
  standalone: false,
  selector: 'app-global-patient-search',
  templateUrl: './global-patient-search.component.html',
  styleUrls: ['./global-patient-search.component.scss']
})
export class GlobalPatientSearchComponent implements OnInit, OnDestroy {
  readonly consulta = signal<string>('');
  readonly resultados = signal<Asegurado[]>([]);
  readonly abierto = signal<boolean>(false);

  private todos: Asegurado[] = [];
  private readonly entrada$ = new Subject<string>();
  private readonly destruir$ = new Subject<void>();

  constructor(
    private aseguradoService: AseguradoService,
    private contexto: PacienteContextoService
  ) {}

  ngOnInit(): void {
    this.aseguradoService.listarAsegurados()
      .pipe(takeUntil(this.destruir$))
      .subscribe(lista => this.todos = lista);

    this.entrada$
      .pipe(debounceTime(250), distinctUntilChanged(), takeUntil(this.destruir$))
      .subscribe(texto => this.filtrar(texto));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  alEscribir(valor: string | null | undefined): void {
    const texto = valor ?? '';
    this.consulta.set(texto);
    this.entrada$.next(texto);
  }

  nombreDe(a: Asegurado): string {
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`.trim();
  }

  seleccionar(a: Asegurado): void {
    this.contexto.establecerDesdeAsegurado(a);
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

  private filtrar(texto: string): void {
    const q = texto.trim().toLowerCase();
    if (q.length < 2) {
      this.resultados.set([]);
      this.abierto.set(false);
      return;
    }
    const coincidencias = this.todos.filter(a =>
      a.sgr_ci.toLowerCase().includes(q) ||
      this.nombreDe(a).toLowerCase().includes(q)
    ).slice(0, 8);
    this.resultados.set(coincidencias);
    this.abierto.set(true);
  }
}
