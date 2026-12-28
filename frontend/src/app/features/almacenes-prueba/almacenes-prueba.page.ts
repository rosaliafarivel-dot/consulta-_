import { Component, OnInit, ViewEncapsulation } from '@angular/core';
import { Router } from '@angular/router';
import { AlmacenesPruebaService, AvisoAlp, ContextoAlp, PermisoAlp } from './almacenes-prueba.service';

interface Seccion { ruta: string; permiso: PermisoAlp; }

export const SECCIONES: Seccion[] = [
  { ruta: 'inicio', permiso: 'verInventario' },
  { ruta: 'productos', permiso: 'verInventario' },
  { ruta: 'lotes', permiso: 'verInventario' },
  { ruta: 'movimientos', permiso: 'verInventario' },
  { ruta: 'kardex', permiso: 'verInventario' },
  { ruta: 'solicitudes', permiso: 'verSolicitudes' },
  { ruta: 'vencidos', permiso: 'verVencidos' },
  { ruta: 'reportes', permiso: 'verInventario' },
  { ruta: 'importar', permiso: 'importar' },
  { ruta: 'gestiones', permiso: 'verInventario' },
  { ruta: 'funciones', permiso: 'admin' },
  { ruta: 'auditoria', permiso: 'admin' },
];

/** Marco común: acceso según la función de la persona, gestión elegida y avisos. */
@Component({
  standalone: false,
  selector: 'app-almacenes-prueba',
  templateUrl: './almacenes-prueba.page.html',
  styleUrls: ['./almacenes-prueba.page.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class AlmacenesPruebaPage implements OnInit {
  readonly contexto$ = this.api.contexto$;
  error = '';
  verAvisos = false;

  constructor(private api: AlmacenesPruebaService, private router: Router) {}

  ngOnInit(): void { this.iniciar(); }

  /** Siempre pide el contexto de nuevo: pudo cambiar la persona o la sucursal. */
  async iniciar(): Promise<void> {
    this.error = '';
    this.api.contexto$.next(null);
    try { await this.api.elegirGestion(null); } catch (err) { this.error = this.api.mensajeDe(err); }
  }

  secciones(c: ContextoAlp): Seccion[] { return SECCIONES.filter(p => c.permisos[p.permiso]); }

  /** Sección abierta, si la función de la persona no la permite. */
  sinPermiso(c: ContextoAlp): boolean {
    const abierta = SECCIONES.find(p => this.router.url.startsWith(`/almacenes-prueba/${p.ruta}`));
    return Boolean(abierta && !c.permisos[abierta.permiso]);
  }

  async cambiarGestion(valor: string): Promise<void> {
    try { await this.api.elegirGestion(Number(valor)); } catch (err) { this.api.avisarError(err); }
  }

  abrirAviso(aviso: AvisoAlp): void {
    this.verAvisos = false;
    this.router.navigateByUrl(`/almacenes-prueba/${aviso.ruta}`);
  }
}
