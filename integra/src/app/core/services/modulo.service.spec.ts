import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ModuloService } from './modulo.service';
import { PermisosService } from './permisos.service';
import { environment } from '../../../environments/environment';
import { ItemMenu } from '../models/modulo.model';

describe('ModuloService: compatibilidad del menú Reportes Generales', () => {
  it('actualiza la presentación del menú anterior conservando Planillas y sus atributos', () => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ModuloService, { provide: PermisosService, useValue: {} }]
    });
    const http = TestBed.inject(HttpTestingController);
    const base = { mns_modulo_id: 23, mns_icono: 'grid-outline', mns_padre_id: null, mns_activo: true };
    const planillas: ItemMenu = { ...base, mns_id: 1, mns_nombre: 'Gestión de Planillas', mns_ruta: '/cotizaciones/planillas', mns_orden: 1 };
    const matriz: ItemMenu = { ...base, mns_id: 2, mns_nombre: 'Matriz de Mora y Aportes', mns_ruta: '/cotizaciones/matriz', mns_orden: 2 };
    let recibidos: ItemMenu[] = [];
    TestBed.inject(ModuloService).obtenerMenusDeModulo(23).subscribe(items => recibidos = items);
    http.expectOne(`${environment.apiUrl}/modulos/23/menus`).flush({ data: [matriz, planillas] });
    expect(recibidos[0]).toEqual(planillas);
    expect(recibidos[1]).toEqual({ ...matriz, mns_nombre: 'Reportes Generales', mns_ruta: '/cotizaciones/reportes-generales' });
    expect(matriz.mns_ruta).toBe('/cotizaciones/matriz');
    http.verify();
  });
});
