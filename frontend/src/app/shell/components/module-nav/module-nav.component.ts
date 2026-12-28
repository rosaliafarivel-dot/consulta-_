import {
  Component, HostBinding, Input, Output, EventEmitter,
  OnChanges, OnInit, OnDestroy, SimpleChanges, signal
} from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';

import { ModuloService } from '../../../core/services/modulo.service';
import { ContadoresMenuService } from '../../../core/services/contadores-menu.service';
import { ItemMenu } from '../../../core/models/modulo.model';
import { RUTA_VIGENCIA } from '../../../core/utils/navegacion-modulos';

export type OrientacionNav = 'horizontal' | 'vertical';

/**
 * Navegación de secciones dentro de un módulo. Carga los menús del módulo
 * indicado y resalta la sección activa por URL. Reutilizable como columna
 * vertical (escritorio / drawer) o tira horizontal (tablet).
 */
@Component({
  standalone: false,
  selector: 'app-module-nav',
  templateUrl: './module-nav.component.html',
  styleUrls: ['./module-nav.component.scss']
})
export class ModuleNavComponent implements OnInit, OnChanges, OnDestroy {
  @Input() moduloId: number | null = null;
  @Input() moduloNombre = '';
  @Input() moduloIcono = 'apps-outline';
  @Input() orientacion: OrientacionNav = 'vertical';
  /** Emite tras navegar a una sección (útil para cerrar el drawer). */
  @Output() seleccion = new EventEmitter<ItemMenu>();

  readonly secciones = signal<ItemMenu[]>([]);
  readonly urlActual = signal<string>('');
  readonly colapsado = signal(false);

  private readonly destruir$ = new Subject<void>();

  readonly contadores = this.contadoresMenu.porRuta;

  @HostBinding('class.mnav-host--vertical')
  get hostVertical(): boolean { return this.orientacion === 'vertical'; }

  @HostBinding('class.mnav-host--colapsado')
  get hostColapsado(): boolean { return this.orientacion === 'vertical' && this.colapsado(); }

  constructor(private moduloService: ModuloService, private router: Router, private contadoresMenu: ContadoresMenuService) {}

  ngOnInit(): void {
    this.urlActual.set(this.router.url);
    this.router.events
      .pipe(filter(e => e instanceof NavigationEnd), takeUntil(this.destruir$))
      .subscribe(e => this.urlActual.set((e as NavigationEnd).urlAfterRedirects));
  }

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['moduloId']) {
      this.restaurarEstadoSidebar();
      this.cargar();
    }
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  esActivo(ruta: string): boolean {
    const urlCompleta = this.urlActual().replace(/\/+$/, '');
    // Las secciones de RRHH comparten /rrhh y se distinguen por query string.
    // Si se ignora, todas quedan "activas" y parecen tarjetas seleccionadas.
    if (ruta.includes('?')) return urlCompleta === ruta;
    const url = (urlCompleta.split('?')[0] || '').replace(/\/+$/, '');
    // La opción raíz de Vigencia solo queda activa en Consulta, no junto a
    // CIT o Reportes, cuyas rutas cuelgan del mismo módulo.
    if (ruta === RUTA_VIGENCIA) return url === ruta;
    if (ruta === '/fichaje/signos-vitales' && url.startsWith('/consulta-externa/fichaje/signos-vitales')) return true;
    if (ruta === '/consulta-externa/fichaje/signos-vitales' && url === '/consulta-externa/signos-vitales') return true;
    if (ruta === '/consulta-externa/fichaje/consultorios' && url === '/consulta-externa/consulta') return true;
    if (ruta === '/reserva-fichas/agenda' && (url === '/fichaje/turnos' || url === '/fichaje/turnos/solicitudes')) return true;
    if (ruta === '/reserva-fichas/nueva' && url === '/fichaje/turnos/nueva') return true;
    if (ruta === '/fichaje/horarios' && url === '/reserva-fichas/planificacion') return true;
    if (ruta === '/fichaje/gestion-consultorios' && url === '/reserva-fichas/consultorios') return true;
    const rutaBase = (ruta.split('?')[0] || '').replace(/\/+$/, '');
    return url === rutaBase || url.startsWith(rutaBase + '/');
  }

  ir(item: ItemMenu): void {
    this.router.navigateByUrl(item.mns_ruta);
    this.seleccion.emit(item);
  }

  alternarSidebar(): void {
    if (this.orientacion !== 'vertical' || this.moduloId == null) return;
    const nuevoEstado = !this.colapsado();
    this.colapsado.set(nuevoEstado);
    try {
      localStorage.setItem(this.claveEstadoSidebar(this.moduloId), String(nuevoEstado));
    } catch {
      // El sidebar sigue funcionando si el navegador bloquea el almacenamiento local.
    }
  }

  esNuevoGrupo(indice: number): boolean {
    const actual = this.secciones()[indice];
    if (!actual?.mns_grupo) return false;
    const anterior = this.secciones()[indice - 1];
    return actual.mns_grupo !== anterior?.mns_grupo;
  }

  private cargar(): void {
    if (this.moduloId == null) {
      this.secciones.set([]);
      return;
    }
    this.moduloService.obtenerMenusDeModulo(this.moduloId)
      .pipe(takeUntil(this.destruir$))
      .subscribe(menus => this.secciones.set(menus));
  }

  private restaurarEstadoSidebar(): void {
    if (this.moduloId == null) {
      this.colapsado.set(false);
      return;
    }
    try {
      this.colapsado.set(localStorage.getItem(this.claveEstadoSidebar(this.moduloId)) === 'true');
    } catch {
      this.colapsado.set(false);
    }
  }

  private claveEstadoSidebar(moduloId: number): string {
    return `integra_sidebar_modulo_${moduloId}`;
  }
}
