import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { PermisosService } from './permisos.service';
import { Modulo, ItemMenu } from '../models/modulo.model';

@Injectable({ providedIn: 'root' })
export class ModuloService {

  constructor(
    private http: HttpClient,
    private permisosService: PermisosService
  ) {}

  obtenerModulos(): Observable<Modulo[]> {
    return this.permisosService.obtenerModulos().pipe(
      map(modulos => modulos.filter(m => m.mdl_activo))
    );
  }

  obtenerModulosPorRol(rolId: number): Observable<Modulo[]> {
    return this.obtenerModulos().pipe(
      map(modulos => modulos
        .filter(m => m.mdl_roles.includes(rolId))
        .sort((a, b) => a.mdl_orden - b.mdl_orden)
      )
    );
  }

  obtenerMenusDeModulo(moduloId: number): Observable<ItemMenu[]> {
    return this.http.get<{ data: ItemMenu[] }>(`${environment.apiUrl}/modulos/${moduloId}/menus`).pipe(
      map(({ data }) => data
        .filter(m => m.mns_activo)
        .map(m => ['/cotizaciones/matriz', '/cotizaciones/matriz-general', '/cotizaciones/reportes-generales'].includes(m.mns_ruta)
          ? { ...m, mns_nombre: 'Reportes Generales', mns_ruta: '/cotizaciones/reportes-generales' }
          : m)
        .sort((a, b) => a.mns_orden - b.mns_orden)
      )
    );
  }
}
