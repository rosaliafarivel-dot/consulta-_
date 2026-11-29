import {
  Component, Input, Output, EventEmitter,
  OnInit, OnDestroy, computed, signal
} from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { ItemMenu } from '../../../core/models/modulo.model';

/**
 * Barra de pestañas inferior fija (teléfono): Inicio, hasta 4 secciones del
 * módulo activo y un botón "Menú" que abre el drawer completo.
 */
@Component({
  standalone: false,
  selector: 'app-bottom-tab-bar',
  templateUrl: './bottom-tab-bar.component.html',
  styleUrls: ['./bottom-tab-bar.component.scss']
})
export class BottomTabBarComponent implements OnInit, OnDestroy {
  private readonly _secciones = signal<ItemMenu[]>([]);

  @Input() set secciones(valor: ItemMenu[] | null) {
    this._secciones.set(valor ?? []);
  }

  /** Solicita abrir el drawer completo de secciones. */
  @Output() abrirMenu = new EventEmitter<void>();

  /** Máximo 4 secciones en la barra; el resto vive en el drawer. */
  readonly seccionesVisibles = computed(() => this._secciones().slice(0, 4));

  readonly urlActual = signal<string>('');

  private readonly destruir$ = new Subject<void>();

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.urlActual.set(this.router.url);
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.destruir$))
      .subscribe(e => this.urlActual.set((e as NavigationEnd).urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  esActivo(ruta: string): boolean {
    const url = (this.urlActual().split('?')[0] || '').replace(/\/+$/, '');
    return url === ruta || url.startsWith(ruta + '/');
  }

  ir(ruta: string): void {
    this.router.navigateByUrl(ruta);
  }
}
