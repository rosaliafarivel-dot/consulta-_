import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, combineLatest, of } from 'rxjs';
import { catchError, filter, finalize, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { PermisosService } from './permisos.service';
import { Modulo, ItemMenu } from '../models/modulo.model';
import { AccesosPropios } from '../models/usuario.model';

interface AccesosDeUsuario extends AccesosPropios {
  usuarioId: number;
}

@Injectable({ providedIn: 'root' })
export class ModuloService {
  /** Excepciones de módulo del usuario que inició sesión (sobre lo que le da su rol). */
  private readonly accesos = new BehaviorSubject<AccesosDeUsuario | null>(null);
  /** Usuario cuyas excepciones se están pidiendo ahora (evita pedidos repetidos, no cruzados). */
  private cargandoPara: number | null = null;

  constructor(
    private http: HttpClient,
    private permisosService: PermisosService,
    private auth: AuthService
  ) {}

  obtenerModulos(): Observable<Modulo[]> {
    return this.permisosService.obtenerModulos().pipe(
      map(modulos => modulos.filter(m => m.mdl_activo))
    );
  }

  /**
   * Módulos del usuario en sesión: los de su rol, más los que un administrador le dio y menos los
   * que le quitó. Sin excepciones, es exactamente lo que da el rol.
   */
  obtenerModulosPorRol(rolId: number): Observable<Modulo[]> {
    return combineLatest([this.obtenerModulos(), this.accesosDelUsuario()]).pipe(
      map(([modulos, acceso]) => modulos
        .filter(m =>
          acceso.permitidos.includes(m.mdl_id) ||
          (m.mdl_roles.includes(rolId) && !acceso.denegados.includes(m.mdl_id))
        )
        .sort((a, b) => a.mdl_orden - b.mdl_orden)
      )
    );
  }

  /** Vuelve a pedir las excepciones del usuario en sesión (tras editar sus propios permisos). */
  refrescarAccesos(): void {
    this.accesos.next(null);
    const id = this.auth.obtenerUsuarioActual()?.srs_id;
    if (id) this.cargarAccesos(id);
  }

  obtenerMenusDeModulo(moduloId: number): Observable<ItemMenu[]> {
    return this.http.get<{ data: ItemMenu[] }>(`${environment.apiUrl}/modulos/${moduloId}/menus`).pipe(
      map(({ data }) => data
        .filter(m => m.mns_activo)
        .sort((a, b) => a.mns_orden - b.mns_orden)
      )
    );
  }

  private accesosDelUsuario(): Observable<AccesosPropios> {
    const usuarioId = this.auth.obtenerUsuarioActual()?.srs_id;
    if (!usuarioId) return of({ permitidos: [], denegados: [] });
    // Las excepciones son de una persona: al entrar otra en el mismo navegador se piden de nuevo.
    if (this.accesos.value?.usuarioId !== usuarioId) this.cargarAccesos(usuarioId);
    return this.accesos.pipe(
      filter((a): a is AccesosDeUsuario => a !== null && a.usuarioId === usuarioId)
    );
  }

  private cargarAccesos(usuarioId: number): void {
    if (this.cargandoPara === usuarioId) return;
    this.cargandoPara = usuarioId;
    this.http.get<{ data: AccesosPropios }>(`${environment.apiUrl}/usuarios/yo/accesos`).pipe(
      map(({ data }) => data),
      // Si falla, el menú sigue con lo del rol en vez de quedarse vacío.
      catchError(() => of<AccesosPropios>({ permitidos: [], denegados: [] })),
      finalize(() => { if (this.cargandoPara === usuarioId) this.cargandoPara = null; })
    ).subscribe(acceso => this.accesos.next({ usuarioId, ...acceso }));
  }
}
