import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { ModuloService } from '../../../core/services/modulo.service';
import { EstadoIngresosService } from './estado-ingresos/estado-ingresos.service';
import { MatrizService } from './matriz/matriz.service';
import { DetalleMoraService } from './detalle-mora/detalle-mora.service';

@Component({ standalone: false, template: '<router-outlet></router-outlet>' })
class ContenedorPruebaComponent {}

describe('Matriz General: navegación del módulo real', () => {
  let fixture: ComponentFixture<ContenedorPruebaComponent>;
  let router: Router;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ContenedorPruebaComponent],
      imports: [
        HttpClientTestingModule,
        RouterTestingModule.withRoutes([{
          path: 'cotizaciones',
          loadChildren: () => import('../cotizaciones.module').then(m => m.CotizacionesModule)
        }])
      ],
      providers: [{ provide: DetalleMoraService, useValue: { listar: () => of({ fechaCorte: '2026-11-25', resumen: { totalEmpresasEnMora: 0, empresasConNotaAviso: 0, empresasConNotaCargo: 0, empresasEnProcesoCoactivo: 0, empresasEnPlanPagos: 0, empresasCongeladas: 0 },
        totalDistribucion: 0, distribucion: { MORA_INICIAL: 0, NOTA_DE_AVISO: 0, NOTA_DE_CARGO: 0,
          PROCESO_COACTIVO: 0, PLAN_DE_PAGOS: 0, CONGELAMIENTO: 0 }, tipos: [], empresas: [], puedeCongelar: false }) } }, { provide: MatrizService, useValue: { listar: () => of({ registros: [], total: 0, pagina: 1, paginas: 1, tamano: 20, resumen: { cobrado: '0.00', liquidado: '0.00', saldo: '0.00', mesesSinImporte: 0, diferencias: 0 }, sectores: [], estados: {}, filtros: { gestion: 2026, vista: 'anual' }, consultadoEn: '2026-11-20T12:00:00Z' }) } }, { provide: EstadoIngresosService, useValue: { listar: () => of({ registros: [], columnas: [], pagina: 1, paginas: 1, tamano: 20, total: 0, resumen: { cobrado: '0.00', liquidado: '0.00', saldo: '0.00' }, rubros: [], filtros: {}, consultadoEn: '2026-11-19T12:00:00Z' }) } }, { provide: ModuloService, useValue: {
        obtenerModulos: () => of([]),
        obtenerMenusDeModulo: () => of([])
      } }]
    }).compileComponents();
    router = TestBed.inject(Router);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ContenedorPruebaComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    fixture.destroy();
  });

  async function navegar(url: string): Promise<void> {
    await fixture.ngZone!.run(() => router.navigateByUrl(url));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('redirige la entrada anterior y muestra cuatro enlaces sin consultar datos financieros', async () => {
    await navegar('/cotizaciones/matriz');
    expect(router.url).toBe('/cotizaciones/reportes-generales/estado-ingresos');
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('h1')?.textContent).toBe('Reportes Generales');
    expect(element.querySelectorAll('nav[aria-label="Secciones de Reportes Generales"] a').length).toBe(4);
    expect(element.querySelector('a[aria-current="page"]')?.textContent).toBe('Estado de Ingresos');
    http.expectNone(req => req.url.includes('/cotizaciones') || req.url.includes('/empresas'));
  });

  it('abre cada URL de sección y permite cambiar mediante sus enlaces', async () => {
    const secciones = [
      ['estado-ingresos', 'Estado de Ingresos'],
      ['matriz', 'Matriz'],
      ['kardex', 'Kardex'],
      ['detalle-mora', 'Detalle Mora']
    ];
    for (const [ruta, titulo] of secciones) {
      await navegar(`/cotizaciones/reportes-generales/${ruta}`);
      const element: HTMLElement = fixture.nativeElement;
      expect(element.querySelector('.panel h2')?.textContent).toBe(ruta === 'matriz' ? 'Matriz de aportes' : titulo);
      expect(element.querySelector('.panel form')).not.toBeNull();
      expect(element.querySelector('a[aria-current="page"]')?.textContent).toBe(titulo);
    }
    const enlace = (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('nav a');
    fixture.ngZone!.run(() => enlace!.click());
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/cotizaciones/reportes-generales/estado-ingresos');
  });
});
