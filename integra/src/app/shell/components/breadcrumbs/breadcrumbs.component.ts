import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { ModuloService } from '../../../core/services/modulo.service';
import { Modulo } from '../../../core/models/modulo.model';

export interface Miga {
  etiqueta: string;
  ruta: string | null;
}

/**
 * Migas de pan derivadas de la URL: Inicio › {módulo} › {sección}. El nombre
 * del módulo se resuelve contra los módulos cargados; la sección se deduce del
 * último segmento (guión→espacio, capitalizado).
 */
@Component({
  standalone: false,
  selector: 'app-breadcrumbs',
  templateUrl: './breadcrumbs.component.html',
  styleUrls: ['./breadcrumbs.component.scss']
})
export class BreadcrumbsComponent implements OnInit, OnDestroy {
  readonly migas = signal<Miga[]>([]);

  private modulos: Modulo[] = [];
  private readonly destruir$ = new Subject<void>();

  constructor(private router: Router, private moduloService: ModuloService) {}

  ngOnInit(): void {
    this.moduloService.obtenerModulos()
      .pipe(takeUntil(this.destruir$))
      .subscribe((mods: Modulo[]) => {
        this.modulos = mods;
        this.construir(this.router.url);
      });

    this.construir(this.router.url);
    this.router.events
      .pipe(
        filter((e: unknown): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntil(this.destruir$)
      )
      .subscribe((e: NavigationEnd) => this.construir(e.urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  private construir(url: string): void {
    const limpia = (url.split('?')[0] || '').replace(/\/+$/, '');
    const migas: Miga[] = [{ etiqueta: 'Inicio', ruta: '/landing' }];

    const segmentos = limpia.split('/').filter(Boolean);
    if (segmentos.length === 0 || limpia === '/landing') {
      this.migas.set(migas);
      return;
    }

    const modulo = this.modulos.find(m => this.coincide(limpia, m.mdl_ruta));
    if (modulo) {
      const hayHijo = limpia !== modulo.mdl_ruta;
      migas.push({ etiqueta: modulo.mdl_nombre, ruta: hayHijo ? modulo.mdl_ruta : null });
    }

    // Sección actual = último segmento (si aporta más que el módulo).
    const rutaModulo = modulo?.mdl_ruta.replace(/^\//, '');
    const ultimo = segmentos[segmentos.length - 1];
    if (ultimo && ultimo !== rutaModulo) {
      migas.push({ etiqueta: this.titular(ultimo), ruta: null });
    } else if (!modulo) {
      migas.push({ etiqueta: this.titular(ultimo), ruta: null });
    }

    this.migas.set(migas);
  }

  private coincide(url: string, ruta: string): boolean {
    return url === ruta || url.startsWith(ruta + '/');
  }

  private titular(segmento: string): string {
    return segmento
      .replace(/-/g, ' ')
      .split(' ')
      .filter(Boolean)
      .map(p => p.charAt(0).toUpperCase() + p.slice(1))
      .join(' ');
  }
}
